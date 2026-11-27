'use strict';

const crypto = require('crypto');

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;
const MAX_TRACKED_IPS = 500;
const MAX_BODY_BYTES = 8192;
const APPROVAL_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const VALID_ORIGINS = new Set(['sobre', 'contato']);

// Armazenamento em memória por instância serverless (proteção leve contra rajadas)
const rateLimitStore = new Map();

function setStandardHeaders(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  setStandardHeaders(res);
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

function getClientIp(req) {
  const xff = req.headers && req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const realIp = req.headers && req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  if (req.socket && req.socket.remoteAddress) {
    return String(req.socket.remoteAddress);
  }
  return 'unknown';
}

function pruneRateLimit(now) {
  if (rateLimitStore.size <= MAX_TRACKED_IPS) return;

  for (const [ip, entry] of rateLimitStore.entries()) {
    if (now - entry.windowStart >= WINDOW_MS) {
      rateLimitStore.delete(ip);
    }
  }

  if (rateLimitStore.size > MAX_TRACKED_IPS) {
    for (const ip of rateLimitStore.keys()) {
      rateLimitStore.delete(ip);
      if (rateLimitStore.size <= MAX_TRACKED_IPS) break;
    }
  }
}

function isRateLimited(ip, now) {
  pruneRateLimit(now);
  const entry = rateLimitStore.get(ip);
  if (!entry) return false;

  if (now - entry.windowStart >= WINDOW_MS) {
    rateLimitStore.delete(ip);
    return false;
  }

  return entry.count >= MAX_REQUESTS_PER_WINDOW;
}

function recordValidSubmission(ip, now) {
  pruneRateLimit(now);
  const entry = rateLimitStore.get(ip);
  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    rateLimitStore.set(ip, { windowStart: now, count: 1 });
    return;
  }
  entry.count += 1;
}

function readRawStream(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        settled = true;
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

async function parseJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        throw err;
      }
      const parsed = JSON.parse(req.body.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Body must be a JSON object');
      }
      return parsed;
    }

    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        throw err;
      }
      const parsed = JSON.parse(req.body);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Body must be a JSON object');
      }
      return parsed;
    }

    if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        throw err;
      }
      return req.body;
    }

    throw new Error('Invalid body type');
  }

  const raw = await readRawStream(req, MAX_BODY_BYTES);
  if (!raw || !raw.trim()) {
    throw new Error('Empty body');
  }
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Body must be a JSON object');
  }
  return parsed;
}

function sanitizeName(rawName) {
  if (rawName === undefined || rawName === null) {
    return { ok: true, value: 'Internauta Anônimo' };
  }
  if (typeof rawName !== 'string') {
    return { ok: false, message: 'O campo nome deve ser um texto válido.' };
  }
  // Remove caracteres de controle e quebras de linha no nome
  const cleaned = rawName.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return { ok: true, value: 'Internauta Anônimo' };
  }
  if (cleaned.length > 60) {
    return { ok: false, message: 'O nome deve ter no máximo 60 caracteres.' };
  }
  return { ok: true, value: cleaned };
}

function sanitizeMessage(rawMessage) {
  if (typeof rawMessage !== 'string') {
    return { ok: false, message: 'A mensagem é obrigatória.' };
  }
  const normalized = rawMessage
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (normalized.length < 3 || normalized.length > 500) {
    return { ok: false, message: 'A mensagem deve ter entre 3 e 500 caracteres.' };
  }
  return { ok: true, value: normalized };
}

function resolveSiteOrigin(req) {
  if (process.env.SITE_ORIGIN && process.env.SITE_ORIGIN.trim()) {
    return process.env.SITE_ORIGIN.trim().replace(/\/+$/, '');
  }
  const headers = req.headers || {};
  const protoHeader = typeof headers['x-forwarded-proto'] === 'string'
    ? headers['x-forwarded-proto'].split(',')[0].trim()
    : '';
  const hostHeader = typeof headers['x-forwarded-host'] === 'string'
    ? headers['x-forwarded-host'].split(',')[0].trim()
    : (typeof headers.host === 'string' ? headers.host.split(',')[0].trim() : '');

  const proto = protoHeader || 'https';
  const host = hostHeader || 'webglossdev.tech';
  return `${proto}://${host}`.replace(/\/+$/, '');
}

module.exports = async (req, res) => {
  setStandardHeaders(res);

  if (req.method !== 'POST') {
    return sendJson(
      res,
      405,
      { ok: false, error: 'method_not_allowed', message: 'Método não permitido. Use POST.' },
      { Allow: 'POST' }
    );
  }

  const now = Date.now();
  const clientIp = getClientIp(req);

  if (isRateLimited(clientIp, now)) {
    return sendJson(
      res,
      429,
      {
        ok: false,
        error: 'rate_limited',
        message: 'Muitos recados enviados em pouco tempo. Aguarde alguns minutos e tente novamente.',
      },
      { 'Retry-After': '600' }
    );
  }

  let body;
  try {
    body = await parseJsonBody(req);
  } catch (err) {
    if (err && err.statusCode === 413) {
      return sendJson(res, 413, {
        ok: false,
        error: 'payload_too_large',
        message: 'O corpo da requisição excede o limite de 8 KB.',
      });
    }
    return sendJson(res, 400, {
      ok: false,
      error: 'invalid_json',
      message: 'Corpo JSON inválido.',
    });
  }

  // Honeypot anti-spam: descarta silenciosamente sem enviar ao Discord
  const honeypot = typeof body.website === 'string' ? body.website.trim() : body.website;
  if (honeypot) {
    return sendJson(res, 200, {
      ok: true,
      id: 'discarded',
      status: 'pending_moderation',
    });
  }

  const nameResult = sanitizeName(body.nome);
  if (!nameResult.ok) {
    return sendJson(res, 400, {
      ok: false,
      error: 'invalid_name',
      message: nameResult.message,
    });
  }

  const msgResult = sanitizeMessage(body.mensagem);
  if (!msgResult.ok) {
    return sendJson(res, 400, {
      ok: false,
      error: 'invalid_message',
      message: msgResult.message,
    });
  }

  let visibilidade = 'privado';
  if (body.visibilidade !== undefined && body.visibilidade !== null && body.visibilidade !== '') {
    if (body.visibilidade !== 'publico' && body.visibilidade !== 'privado') {
      return sendJson(res, 400, {
        ok: false,
        error: 'invalid_visibility',
        message: "Visibilidade inválida. Use 'publico' ou 'privado'.",
      });
    }
    visibilidade = body.visibilidade;
  }

  const origem = typeof body.origem === 'string' && VALID_ORIGINS.has(body.origem.trim())
    ? body.origem.trim()
    : null;

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    return sendJson(res, 503, {
      ok: false,
      error: 'not_configured',
      message: 'Webhook do Discord não configurado no servidor.',
    });
  }

  const isPublic = visibilidade === 'publico';
  if (isPublic && !process.env.RECADO_SECRET) {
    return sendJson(res, 503, {
      ok: false,
      error: 'not_configured',
      message: 'Segredo de moderação não configurado no servidor.',
    });
  }

  const id = crypto.randomUUID();
  const createdAt = new Date(now).toISOString();
  const exp = now + APPROVAL_TTL_MS;

  const fields = [
    { name: 'Autor', value: nameResult.value, inline: true },
    { name: 'Visibilidade', value: isPublic ? 'Público (Aguardando moderação)' : 'Privado', inline: true },
  ];

  if (origem) {
    fields.push({ name: 'Origem', value: origem, inline: true });
  }

  fields.push({ name: 'ID', value: `\`${id}\``, inline: false });

  if (isPublic) {
    const payloadObj = {
      v: 1,
      id,
      nome: nameResult.value,
      mensagem: msgResult.value,
      visibilidade: 'publico',
      createdAt,
      exp,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
    const sigB64 = crypto
      .createHmac('sha256', process.env.RECADO_SECRET)
      .update(payloadB64)
      .digest('base64url');
    const origin = resolveSiteOrigin(req);
    const approvalUrl = `${origin}/api/aprovar-recado?p=${encodeURIComponent(payloadB64)}&s=${encodeURIComponent(sigB64)}`;

    fields.push({
      name: 'Aprovação',
      value: `[✅ Publicar no Mural do Site](${approvalUrl})`,
      inline: false,
    });
  }

  const discordBody = {
    username: 'Mural de Recados · webglossdev',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: isPublic ? '💌 Novo recado público recebido' : '🔒 Novo recado privado recebido',
        description: msgResult.value,
        color: isPublic ? 0xec4899 : 0x38bdf8,
        fields,
        footer: {
          text: isPublic
            ? 'Clique no link de aprovação acima para publicar (válido por 7 dias).'
            : 'Mensagem privada — não será exibida no mural público.',
        },
        timestamp: createdAt,
      },
    ],
  };

  try {
    const discordRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(discordBody),
    });

    if (!discordRes.ok) {
      return sendJson(res, 502, {
        ok: false,
        error: 'discord_upstream_error',
        message: 'Falha ao encaminhar o recado ao Discord.',
      });
    }
  } catch (_err) {
    return sendJson(res, 502, {
      ok: false,
      error: 'discord_network_error',
      message: 'Não foi possível conectar ao serviço de notificação.',
    });
  }

  recordValidSubmission(clientIp, now);

  return sendJson(res, 201, {
    ok: true,
    id,
    visibilidade,
    status: 'pending_moderation',
    message: 'Recado enviado com sucesso.',
  });
};
