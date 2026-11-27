(() => {
  'use strict';

  const RECADOS_URL = '/assets/data/recados.json';
  const API_URL = '/api/recado';
  const DRAFT_KEY = 'recado_draft_v1';
  const DEFAULT_MAX_CHARS = 500;

  function formatDateLabel(rawDate) {
    if (!rawDate) return '';
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return String(rawDate);
    return parsed.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function buildRecadoCard(item) {
    const card = document.createElement('article');
    const isPinned = Boolean(item.pinned || item.fixado);
    card.className = `recado-card glass-card${isPinned ? ' is-pinned' : ''}`;

    const head = document.createElement('header');
    head.className = 'recado-card__head';

    const author = document.createElement('strong');
    author.className = 'recado-card__author';
    author.textContent = (item.nome || item.name || item.author || 'Anônimo').trim() || 'Anônimo';
    head.appendChild(author);

    const metaRight = document.createElement('div');
    metaRight.className = 'recado-card__meta';

    if (item.badge) {
      const roleBadge = document.createElement('span');
      roleBadge.className = 'recado-card__badge';
      roleBadge.textContent = String(item.badge);
      metaRight.appendChild(roleBadge);
    }

    if (isPinned) {
      const pinBadge = document.createElement('span');
      pinBadge.className = 'recado-card__pin';
      pinBadge.textContent = 'Fixado';
      metaRight.appendChild(pinBadge);
    }

    const dateStr = formatDateLabel(item.date || item.createdAt || item.data);
    if (dateStr) {
      const timeEl = document.createElement('time');
      timeEl.className = 'recado-card__date';
      if (item.date || item.createdAt) {
        timeEl.dateTime = String(item.date || item.createdAt);
      }
      timeEl.textContent = dateStr;
      metaRight.appendChild(timeEl);
    }

    head.appendChild(metaRight);
    card.appendChild(head);

    const body = document.createElement('p');
    body.className = 'recado-card__body';
    body.textContent = String(item.mensagem || item.message || item.texto || '');
    card.appendChild(body);

    const replyText = item.reply || item.resposta;
    if (replyText && String(replyText).trim()) {
      const replyBox = document.createElement('div');
      replyBox.className = 'recado-reply';

      const replyAuthor = document.createElement('span');
      replyAuthor.className = 'recado-reply__author';
      replyAuthor.textContent = 'Leonardo (@webglossdev)';

      const replyBody = document.createElement('p');
      replyBody.className = 'recado-reply__body';
      replyBody.textContent = String(replyText).trim();

      replyBox.appendChild(replyAuthor);
      replyBox.appendChild(replyBody);
      card.appendChild(replyBox);
    }

    return card;
  }

  async function loadRecadosList(listEl) {
    try {
      const res = await fetch(`${RECADOS_URL}?t=${Date.now()}`);
      if (!res.ok) throw new Error('Falha ao carregar recados');
      const payload = await res.json();

      const rawItems = Array.isArray(payload)
        ? payload
        : (payload.recados || payload.items || payload.messages || []);

      const approved = rawItems.filter((item) => {
        if (!item || typeof item !== 'object') return false;
        if (typeof item.approved === 'boolean') return item.approved;
        if (typeof item.aprovado === 'boolean') return item.aprovado;
        if (typeof item.status === 'string') return item.status.toLowerCase() === 'approved';
        return true;
      });

      approved.sort((a, b) => {
        const pinA = Boolean(a.pinned || a.fixado) ? 1 : 0;
        const pinB = Boolean(b.pinned || b.fixado) ? 1 : 0;
        if (pinA !== pinB) return pinB - pinA;
        const tA = new Date(a.date || a.createdAt || a.data || 0).getTime() || 0;
        const tB = new Date(b.date || b.createdAt || b.data || 0).getTime() || 0;
        return tB - tA;
      });

      listEl.innerHTML = '';

      if (approved.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'recados-empty';
        empty.textContent = 'Ainda não há bilhetes públicos no mural. Seja o primeiro a deixar um!';
        listEl.appendChild(empty);
        return;
      }

      const fragment = document.createDocumentFragment();
      approved.forEach((item) => {
        fragment.appendChild(buildRecadoCard(item));
      });
      listEl.appendChild(fragment);
    } catch {
      listEl.innerHTML = '';
      const fallback = document.createElement('p');
      fallback.className = 'recados-empty';
      fallback.textContent = 'Mural de recados indisponível no momento.';
      listEl.appendChild(fallback);
    }
  }

  function readDraft() {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveDraft(draft) {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* ignore */
    }
  }

  function clearDraft() {
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  }

  function getVisibilityValue(form) {
    const checkedRadio = form.querySelector('input[name="visibilidade"]:checked');
    if (checkedRadio) return checkedRadio.value === 'publico' ? 'publico' : 'privado';
    const selectEl = form.querySelector('select[name="visibilidade"]');
    if (selectEl) return selectEl.value === 'publico' ? 'publico' : 'privado';
    return 'privado';
  }

  function setVisibilityValue(form, val) {
    const target = val === 'publico' ? 'publico' : 'privado';
    const radios = form.querySelectorAll('input[name="visibilidade"]');
    if (radios.length > 0) {
      radios.forEach((r) => {
        r.checked = r.value === target;
      });
      return;
    }
    const selectEl = form.querySelector('select[name="visibilidade"]');
    if (selectEl) selectEl.value = target;
  }

  function setStatus(statusEl, state, message) {
    if (!statusEl) return;
    statusEl.dataset.state = state;
    statusEl.textContent = message;
    statusEl.hidden = !message;
  }

  function initForm(form) {
    const nomeInput = form.querySelector('[name="nome"]');
    const msgInput = form.querySelector('[name="mensagem"]');
    const honeypotInput = form.querySelector('[name="website"]');
    const charCountEl = form.querySelector('[data-char-count]') || document.querySelector('[data-char-count]');
    const statusEl = form.querySelector('[data-recado-status]') || document.querySelector('[data-recado-status]');
    const submitBtn = form.querySelector('[type="submit"]');
    const maxChars = msgInput && msgInput.maxLength > 0 ? msgInput.maxLength : DEFAULT_MAX_CHARS;

    function updateCharCounter() {
      if (!charCountEl || !msgInput) return;
      const len = msgInput.value.length;
      charCountEl.textContent = `${len} / ${maxChars}`;
      charCountEl.dataset.nearLimit = String(len >= Math.floor(maxChars * 0.9));
    }

    function updateSubmitLabel() {
      if (!submitBtn) return;
      const vis = getVisibilityValue(form);
      const label = vis === 'publico' ? 'Enviar pro Mural →' : 'Mandar pro Discord →';
      const labelSpan = submitBtn.querySelector('[data-submit-label], span');
      if (labelSpan) {
        labelSpan.textContent = label;
      } else {
        submitBtn.textContent = label;
      }
    }

    function persistCurrentDraft() {
      saveDraft({
        nome: nomeInput ? nomeInput.value : '',
        mensagem: msgInput ? msgInput.value : '',
        visibilidade: getVisibilityValue(form)
      });
    }

    const saved = readDraft();
    if (saved) {
      if (nomeInput && typeof saved.nome === 'string' && !nomeInput.value) nomeInput.value = saved.nome;
      if (msgInput && typeof saved.mensagem === 'string' && !msgInput.value) msgInput.value = saved.mensagem;
      if (saved.visibilidade) setVisibilityValue(form, saved.visibilidade);
    }

    updateCharCounter();
    updateSubmitLabel();

    nomeInput?.addEventListener('input', persistCurrentDraft);
    msgInput?.addEventListener('input', () => {
      updateCharCounter();
      persistCurrentDraft();
    });

    form.querySelectorAll('[name="visibilidade"]').forEach((ctrl) => {
      ctrl.addEventListener('change', () => {
        updateSubmitLabel();
        persistCurrentDraft();
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      // Honeypot check: silently absorb bot submissions
      if (honeypotInput && honeypotInput.value.trim() !== '') {
        setStatus(statusEl, 'success', 'Recado recebido!');
        form.reset();
        updateCharCounter();
        updateSubmitLabel();
        return;
      }

      const mensagem = (msgInput?.value || '').trim();
      const nome = (nomeInput?.value || '').trim();
      const visibilidade = getVisibilityValue(form);

      if (!mensagem || mensagem.length < 3) {
        setStatus(statusEl, 'error', 'Escreva pelo menos 3 caracteres antes de enviar.');
        msgInput?.focus();
        return;
      }

      const origem = form.dataset.origem || ((window.location.pathname || '').includes('/contato') ? 'contato' : 'sobre');

      persistCurrentDraft();
      if (submitBtn) submitBtn.disabled = true;
      setStatus(statusEl, 'loading', 'Enviando recado…');

      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: nome || 'Internauta Anônimo',
            mensagem,
            visibilidade,
            origem,
            website: ''
          })
        });

        if (res.status === 404 || res.status === 405 || res.status === 501) {
          throw Object.assign(new Error('Endpoint indisponível'), { isOffline: true });
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || data.message || `Erro HTTP ${res.status}`);
        }

        clearDraft();
        if (msgInput) msgInput.value = '';
        updateCharCounter();

        const successMsg = visibilidade === 'publico'
          ? 'Bilhete enviado! Assim que for aprovado, aparece aqui no mural.'
          : 'Mensagem enviada direto para o Discord do Leonardo!';
        setStatus(statusEl, 'success', successMsg);
      } catch (err) {
        const isStaticOrNetwork = Boolean(err?.isOffline) || err instanceof TypeError;
        if (isStaticOrNetwork) {
          persistCurrentDraft();
          let copiedHint = '';
          if (navigator.clipboard?.writeText) {
            try {
              await navigator.clipboard.writeText(mensagem);
              copiedHint = ' O texto também foi copiado para sua área de transferência.';
            } catch {
              /* clipboard optional */
            }
          }
          setStatus(
            statusEl,
            'offline',
            `Modo estático/local detectado (endpoint /api/recado indisponível). Seu rascunho foi preservado nesta sessão.${copiedHint}`
          );
        } else {
          setStatus(
            statusEl,
            'error',
            err?.message || 'Não foi possível enviar agora. Seu rascunho continua salvo.'
          );
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  function init() {
    document.querySelectorAll('[data-recados-list]').forEach((listEl) => {
      loadRecadosList(listEl);
    });
    document.querySelectorAll('[data-recado-form]').forEach((form) => {
      if (form.dataset.recadoBound === 'true') return;
      form.dataset.recadoBound = 'true';
      initForm(form);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
