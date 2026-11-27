'use strict';

const crypto = require('crypto');

const DEFAULT_GITHUB_REPO = 'webglossdev/website';
const DEFAULT_GITHUB_BRANCH = 'main';
const RECADO_FILE_PATH = 'assets/data/recados.json';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function setSecurityHeaders(res, contentType) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
}

function renderHtmlPage({ title, heading, message, details = null, isError = false }) {
  const accent = isError ? '#f87171' : '#f472b6';
  const badgeLabel = isError ? 'MODERAÇÃO // ERRO' : 'MODERAÇÃO // PUBLICADO';
  const detailsHtml = details
    ? `<div class="card-preview">
        <div class="meta"><strong>${escapeHtml(details.nome)}</strong> · <span>${escapeHtml(details.createdAt)}</span></div>
        <p>${escapeHtml(details.mensagem).replace(/\n/g, '<br>')}</p>
      </div>`
    : '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)} | webglossdev</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      font-family: Inter, system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at top, #1f1630 0%, #0b0b12 65%);
      color: #f4f4f8;
    }
    main {
      width: 100%;
      max-width: 560px;
      background: rgba(24, 24, 36, 0.85);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 20px;
      padding: 28px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
    }
    .kicker {
      display: inline-block;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.08em;
      color: ${accent};
      margin-bottom: 10px;
    }
    h1 {
      margin: 0 0 12px;
      font-size: 1.5rem;
      line-height: 1.25;
    }
    p {
      margin: 0 0 14px;
      color: #c8c8d8;
      line-height: 1.6;
    }
    .card-preview {
      margin: 18px 0;
      padding: 16px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.1);
    }
    .card-preview .meta {
      font-size: 0.85rem;
      color: #a8a8be;
      margin-bottom: 8px;
    }
    .card-preview .meta strong {
      color: #ffffff;
    }
    .card-preview p {
      margin: 0;
      color: #ececf4;
    }
    .btn {
      display: inline-block;
      margin-top: 8px;
      padding: 10px 16px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.18);
      color: #ffffff;
      text-decoration: none;
      font-size: 0.9rem;
      font-weight: 500;
    }
    .btn:hover { background: rgba(255, 255, 255, 0.14); }
  </style>
</head>
<body>
  <main>
    <span class="kicker">${escapeHtml(badgeLabel)}</span>
    <h1>${escapeHtml(heading)}</h1>
    <p>${escapeHtml(message)}</p>
    ${detailsHtml}
    <a class="btn" href="/">Voltar ao site</a>
  </main>
</body>
</html>`;
}

function sendResponse(res, statusCode, wantsJson, { jsonPayload, htmlOptions, extraHeaders = {} }) {
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  res.statusCode = statusCode;
  if (wantsJson) {
    setSecurityHeaders(res, 'application/json; charset=utf-8');
    res.end(JSON.stringify(jsonPayload));
    return;
  }
  setSecurityHeaders(res, 'text/html; charset=utf-8');
  res.end(renderHtmlPage(htmlOptions));
}

function getQueryParams(req) {
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const query = req.query && typeof req.query === 'object' ? req.query : {};

  const getParam = (key) => {
    if (query[key] !== undefined) {
      return Array.isArray(query[key]) ? query[key][0] : query[key];
    }
    return urlObj.searchParams.get(key);
  };

  return {
    p: getParam('p'),
    s: getParam('s'),
    format: getParam('format'),
  };
}

function isValidBase64Url(str) {
  return typeof str === 'string' && /^[A-Za-z0-9_-]+$/.test(str);
}

function validatePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  if (payload.v !== 1) return false;
  if (typeof payload.id !== 'string' || !payload.id.trim() || payload.id.length > 100) return false;
  if (typeof payload.nome !== 'string' || !payload.nome.trim() || payload.nome.length > 60) return false;
  if (typeof payload.mensagem !== 'string' || payload.mensagem.trim().length < 3 || payload.mensagem.length > 500) return false;
  if (payload.visibilidade !== 'publico') return false;
  if (typeof payload.createdAt !== 'string' || Number.isNaN(Date.parse(payload.createdAt))) return false;
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return false;
  return true;
}

function githubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'webglossdev-recados-moderator',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function publishRecadoToGitHub({ payload, token, repo, branch }) {
  const baseUrl = `https://api.github.com/repos/${repo}/contents/${RECADO_FILE_PATH}`;
  const headers = githubHeaders(token);

  for (let attempt = 0; attempt < 2; attempt++) {
    const getRes = await fetch(`${baseUrl}?ref=${encodeURIComponent(branch)}`, {
      method: 'GET',
      headers,
    });

    let sha;
    let recadosData;

    if (getRes.status === 404) {
      recadosData = {
        version: 1,
        updatedAt: new Date().toISOString(),
        items: [],
      };
    } else if (!getRes.ok) {
      const errText = await getRes.text().catch(() => '');
      const err = new Error(`GitHub GET failed (${getRes.status}): ${errText}`);
      err.statusCode = 502;
      throw err;
    } else {
      const fileJson = await getRes.json();
      sha = fileJson.sha;
      const decodedContent = Buffer.from(String(fileJson.content || ''), 'base64').toString('utf8');
      const parsed = JSON.parse(decodedContent);
      recadosData = {
        version: 1,
        updatedAt: parsed && typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        items: parsed && Array.isArray(parsed.items) ? parsed.items : [],
      };
    }

    const alreadyExists = recadosData.items.some((item) => item && item.id === payload.id);
    if (alreadyExists) {
      return { alreadyApproved: true };
    }

    const nowIso = new Date().toISOString();
    recadosData.items.unshift({
      id: payload.id,
      nome: payload.nome,
      mensagem: payload.mensagem,
      createdAt: payload.createdAt,
      approvedAt: nowIso,
      visibilidade: 'publico',
      pinned: false,
      badge: 'Visitante',
      reply: null,
    });
    recadosData.version = 1;
    recadosData.updatedAt = nowIso;

    const updatedB64 = Buffer.from(`${JSON.stringify(recadosData, null, 2)}\n`, 'utf8').toString('base64');
    const putBody = {
      message: `chore(recados): aprovar recado ${payload.id.slice(0, 8)}`,
      content: updatedB64,
      branch,
      ...(sha ? { sha } : {}),
    };

    const putRes = await fetch(baseUrl, {
      method: 'PUT',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(putBody),
    });

    if (putRes.status === 409 && attempt === 0) {
      continue;
    }

    if (!putRes.ok) {
      const errText = await putRes.text().catch(() => '');
      const err = new Error(`GitHub PUT failed (${putRes.status}): ${errText}`);
      err.statusCode = 502;
      throw err;
    }

    return { alreadyApproved: false };
  }

  const conflictErr = new Error('GitHub conflict after retry');
  conflictErr.statusCode = 502;
  throw conflictErr;
}

module.exports = async (req, res) => {
  const { p, s, format } = getQueryParams(req);
  const wantsJson = format === 'json';

  if (req.method !== 'GET') {
    return sendResponse(res, 405, wantsJson, {
      extraHeaders: { Allow: 'GET' },
      jsonPayload: { ok: false, error: 'method_not_allowed', message: 'Método não permitido. Use GET.' },
      htmlOptions: {
        title: 'Método não permitido',
        heading: 'Método não permitido',
        message: 'Este endpoint aceita apenas requisições GET.',
        isError: true,
      },
    });
  }

  if (!p || !s) {
    return sendResponse(res, 400, wantsJson, {
      jsonPayload: { ok: false, error: 'missing_params', message: 'Parâmetros de aprovação ausentes.' },
      htmlOptions: {
        title: 'Link inválido',
        heading: 'Link de aprovação incompleto',
        message: 'Os parâmetros necessários (p e s) não foram fornecidos na URL.',
        isError: true,
      },
    });
  }

  const secret = process.env.RECADO_SECRET;
  const githubToken = process.env.GITHUB_TOKEN;
  if (!secret || !githubToken) {
    return sendResponse(res, 503, wantsJson, {
      jsonPayload: { ok: false, error: 'not_configured', message: 'Variáveis de moderação não configuradas no servidor.' },
      htmlOptions: {
        title: 'Serviço indisponível',
        heading: 'Servidor não configurado',
        message: 'As variáveis RECADO_SECRET ou GITHUB_TOKEN não estão configuradas no servidor.',
        isError: true,
      },
    });
  }

  if (!isValidBase64Url(p) || !isValidBase64Url(s)) {
    return sendResponse(res, 403, wantsJson, {
      jsonPayload: { ok: false, error: 'invalid_signature', message: 'Assinatura inválida.' },
      htmlOptions: {
        title: 'Acesso negado',
        heading: 'Assinatura inválida',
        message: 'A assinatura criptográfica deste link de aprovação é inválida.',
        isError: true,
      },
    });
  }

  const expectedSig = crypto.createHmac('sha256', secret).update(p).digest();
  const providedSig = Buffer.from(s, 'base64url');

  if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
    return sendResponse(res, 403, wantsJson, {
      jsonPayload: { ok: false, error: 'invalid_signature', message: 'Assinatura HMAC inválida.' },
      htmlOptions: {
        title: 'Assinatura inválida',
        heading: 'Assinatura de verificação falhou',
        message: 'Não foi possível autenticar este link de moderação.',
        isError: true,
      },
    });
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
  } catch (_err) {
    payload = null;
  }

  if (!validatePayload(payload)) {
    return sendResponse(res, 400, wantsJson, {
      jsonPayload: { ok: false, error: 'invalid_payload', message: 'Payload do recado inválido.' },
      htmlOptions: {
        title: 'Payload inválido',
        heading: 'Dados do recado inválidos',
        message: 'O conteúdo assinado do recado não está em um formato válido.',
        isError: true,
      },
    });
  }

  if (Date.now() > payload.exp) {
    return sendResponse(res, 410, wantsJson, {
      jsonPayload: { ok: false, error: 'expired', message: 'Este link de aprovação expirou.' },
      htmlOptions: {
        title: 'Link expirado',
        heading: 'Link de aprovação expirado',
        message: 'O prazo de 7 dias para aprovar este recado já expirou.',
        isError: true,
      },
    });
  }

  const repo = process.env.GITHUB_REPO || DEFAULT_GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || DEFAULT_GITHUB_BRANCH;

  try {
    const result = await publishRecadoToGitHub({
      payload,
      token: githubToken,
      repo,
      branch,
    });

    if (result.alreadyApproved) {
      return sendResponse(res, 200, wantsJson, {
        jsonPayload: {
          ok: true,
          id: payload.id,
          alreadyApproved: true,
          status: 'already_approved',
          message: 'Este recado já havia sido aprovado anteriormente.',
        },
        htmlOptions: {
          title: 'Recado já aprovado',
          heading: 'Recado já publicado anteriormente',
          message: 'Este recado já consta no arquivo do mural. Nenhuma alteração duplicada foi feita.',
          details: payload,
          isError: false,
        },
      });
    }

    return sendResponse(res, 200, wantsJson, {
      jsonPayload: {
        ok: true,
        id: payload.id,
        alreadyApproved: false,
        status: 'approved',
        message: 'Recado publicado com sucesso! O deploy da Vercel atualizará o mural em instantes.',
      },
      htmlOptions: {
        title: 'Recado publicado',
        heading: 'Recado publicado no mural!',
        message: 'O recado foi gravado no repositório com sucesso. O deploy automático da Vercel atualizará o mural do site em instantes.',
        details: payload,
        isError: false,
      },
    });
  } catch (_err) {
    return sendResponse(res, 502, wantsJson, {
      jsonPayload: { ok: false, error: 'github_error', message: 'Erro ao atualizar o mural no GitHub.' },
      htmlOptions: {
        title: 'Erro no GitHub',
        heading: 'Falha ao publicar no GitHub',
        message: 'Não foi possível gravar o recado em assets/data/recados.json no repositório. Tente novamente em instantes.',
        isError: true,
      },
    });
  }
};
