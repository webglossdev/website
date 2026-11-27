(() => {
  'use strict';

  const DATA_URL = '/assets/data/gostos.json';
  const FALLBACK_ACCENTS = ['#7dd3fc', '#f472b6', '#fbbf24', '#c084fc', '#34d399', '#fb7185'];

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function sanitizeColor(color, index = 0) {
    const val = String(color || '').trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(val)) {
      return val;
    }
    return FALLBACK_ACCENTS[index % FALLBACK_ACCENTS.length];
  }

  function sanitizeImageUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    if (/^(\/(?!\/)|\.\/|\.\.\/)/.test(trimmed)) return trimmed;
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed;
    } catch {
      return null;
    }
    return null;
  }

  function normalizeCategories(rawCategories, items) {
    if (Array.isArray(rawCategories) && rawCategories.length > 0) {
      return rawCategories
        .map((cat) => {
          if (typeof cat === 'string') return { id: cat, label: cat };
          if (cat && typeof cat === 'object') {
            const id = String(cat.id || cat.key || cat.label || '');
            const label = String(cat.label || cat.name || cat.id || '');
            return id ? { id, label } : null;
          }
          return null;
        })
        .filter(Boolean);
    }

    const seen = new Set();
    const derived = [];
    items.forEach((item) => {
      if (item.category && !seen.has(item.category)) {
        seen.add(item.category);
        derived.push({ id: item.category, label: item.categoryLabel || item.category });
      }
    });
    return derived;
  }

  function normalizeItem(raw, index, categoryMap) {
    const title = String(raw.title || raw.titulo || raw.name || `Item ${index + 1}`);
    const subtitle = String(raw.subtitle || raw.subtitulo || '');
    const category = String(raw.category || raw.categoria || raw.type || 'outros');
    const categoryLabel = categoryMap.get(category) || category;
    const cover = sanitizeImageUrl(raw.cover || raw.capa || raw.image || null);
    const coverAvif = sanitizeImageUrl(raw.coverAvif || null);
    const coverWebp = sanitizeImageUrl(raw.coverWebp || null);
    const accent = sanitizeColor(raw.accent || raw.cor, index);
    const rankNum = Number.isFinite(raw.favoriteRank) ? raw.favoriteRank : null;
    const badge = String(raw.badge || raw.rating || raw.nota || (rankNum ? `Top #${rankNum}` : ''));
    const year = raw.year || raw.ano || '';
    const tags = Array.isArray(raw.tags) ? raw.tags.map(String) : [];
    const rawChars = raw.characters || raw.personagens || raw.favCharacters || raw.favoriteCharacters || [];
    const characters = Array.isArray(rawChars)
      ? rawChars.map(String)
      : (typeof rawChars === 'string' && rawChars.trim() ? rawChars.split(',').map((s) => s.trim()) : []);
    const comment = String(raw.review || raw.comment || raw.comentario || raw.notes || raw.notaPessoal || raw.description || raw.descricao || '');
    const shortNote = String(raw.shortNote || raw.resumo || '');
    const id = String(raw.id || raw.slug || `gosto-${index}`);

    return {
      id,
      title,
      subtitle,
      category,
      categoryLabel,
      cover,
      coverAvif,
      coverWebp,
      accent,
      favoriteRank: rankNum,
      badge,
      year,
      tags,
      characters,
      comment,
      shortNote
    };
  }

  function createTypoCoverElement(item, large = false) {
    const coverDiv = document.createElement('div');
    coverDiv.className = `gosto-cover gosto-cover--typo${large ? ' gosto-cover--large' : ''}`;
    coverDiv.style.setProperty('--gosto-accent', item.accent);
    coverDiv.style.background = `radial-gradient(circle at 20% 20%, ${item.accent}38 0%, rgba(14, 18, 30, 0.92) 78%)`;
    coverDiv.style.borderColor = `${item.accent}55`;

    const kicker = document.createElement('span');
    kicker.className = 'gosto-cover__kicker';
    kicker.style.color = item.accent;
    kicker.textContent = item.categoryLabel;

    const titleEl = document.createElement('strong');
    titleEl.className = 'gosto-cover__title';
    titleEl.textContent = item.title;

    coverDiv.appendChild(kicker);
    coverDiv.appendChild(titleEl);

    if (item.subtitle || item.year) {
      const subEl = document.createElement('span');
      subEl.className = 'gosto-cover__year';
      subEl.textContent = String(item.year || item.subtitle);
      coverDiv.appendChild(subEl);
    }

    return coverDiv;
  }

  function createCoverMedia(item, large = false) {
    if (!item.cover) {
      return createTypoCoverElement(item, large);
    }

    const wrap = document.createElement('div');
    wrap.className = `gosto-cover${large ? ' gosto-cover--large' : ''}`;
    wrap.style.setProperty('--gosto-accent', item.accent);

    const picture = document.createElement('picture');
    if (item.coverAvif) {
      const srcAvif = document.createElement('source');
      srcAvif.type = 'image/avif';
      srcAvif.srcset = item.coverAvif;
      picture.appendChild(srcAvif);
    }
    if (item.coverWebp) {
      const srcWebp = document.createElement('source');
      srcWebp.type = 'image/webp';
      srcWebp.srcset = item.coverWebp;
      picture.appendChild(srcWebp);
    }

    const img = document.createElement('img');
    img.src = item.cover;
    img.alt = `Capa de ${item.title}`;
    img.loading = large ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.className = 'gosto-cover__img';

    img.addEventListener('error', () => {
      wrap.replaceWith(createTypoCoverElement(item, large));
    }, { once: true });

    picture.appendChild(img);
    wrap.appendChild(picture);
    return wrap;
  }

  function ensureDialog() {
    let dialog = document.getElementById('gosto-dialog');
    if (dialog) return dialog;

    dialog = document.createElement('dialog');
    dialog.id = 'gosto-dialog';
    dialog.className = 'glass-sheet gosto-dialog';
    dialog.setAttribute('aria-labelledby', 'gosto-dialog-title');
    dialog.innerHTML = `
      <article class="gosto-dialog__card">
        <header class="gosto-dialog__head">
          <div class="gosto-dialog__eyebrow">
            <span data-gosto-dialog-category></span>
            <span data-gosto-dialog-badge class="gosto-dialog__badge"></span>
          </div>
          <button type="button" class="glass-pill gosto-dialog__close" data-gosto-close aria-label="Fechar detalhes">
            <svg class="ui-icon" aria-hidden="true"><use href="#ui-close"></use></svg>
          </button>
        </header>
        <div class="gosto-dialog__body">
          <div class="gosto-dialog__media" data-gosto-dialog-media></div>
          <div class="gosto-dialog__content">
            <h2 id="gosto-dialog-title" class="gosto-dialog__title" data-gosto-dialog-title></h2>
            <p class="gosto-dialog__subtitle" data-gosto-dialog-subtitle hidden></p>
            <div class="gosto-dialog__tags" data-gosto-dialog-tags></div>
            <div class="gosto-dialog__chars" data-gosto-dialog-chars hidden>
              <h3>Personagens Favoritos</h3>
              <ul data-gosto-dialog-chars-list></ul>
            </div>
            <div class="gosto-dialog__comment">
              <h3>Nota do Leonardo</h3>
              <p data-gosto-dialog-comment></p>
            </div>
          </div>
        </div>
      </article>
    `;
    document.body.appendChild(dialog);
    return dialog;
  }

  function bindDialogEvents(dialog, getLastTrigger) {
    if (dialog.dataset.gostoBound === 'true') return;
    dialog.dataset.gostoBound = 'true';

    const closeDialog = () => {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    };

    dialog.querySelectorAll('[data-gosto-close], .dialog-close, [data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', closeDialog);
    });

    let pointerDownOutside = false;
    dialog.addEventListener('pointerdown', (event) => {
      const card = dialog.querySelector('.gosto-dialog__card, .dialog-card');
      if (event.target === dialog) {
        pointerDownOutside = true;
      } else if (card) {
        const rect = card.getBoundingClientRect();
        pointerDownOutside = (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      } else {
        pointerDownOutside = false;
      }
    });

    dialog.addEventListener('click', (event) => {
      if (event.target === dialog || pointerDownOutside) {
        pointerDownOutside = false;
        closeDialog();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && dialog.open) {
        closeDialog();
      }
    });

    dialog.addEventListener('close', () => {
      const opener = getLastTrigger();
      if (opener && typeof opener.focus === 'function') {
        opener.focus({ preventScroll: true });
      }
    });
  }

  function populateDialog(dialog, item) {
    dialog.style.setProperty('--gosto-accent', item.accent);

    const mediaSlot = dialog.querySelector('[data-gosto-dialog-media]');
    if (mediaSlot) {
      mediaSlot.innerHTML = '';
      mediaSlot.appendChild(createCoverMedia(item, true));
    }

    const catEl = dialog.querySelector('[data-gosto-dialog-category]');
    if (catEl) {
      catEl.textContent = item.year ? `${item.categoryLabel} · ${item.year}` : item.categoryLabel;
    }

    const badgeEl = dialog.querySelector('[data-gosto-dialog-badge]');
    if (badgeEl) {
      badgeEl.textContent = item.badge || '';
      badgeEl.hidden = !item.badge;
      badgeEl.style.borderColor = `${item.accent}66`;
      badgeEl.style.color = item.accent;
    }

    const titleEl = dialog.querySelector('[data-gosto-dialog-title]') || document.getElementById('gosto-dialog-title');
    if (titleEl) titleEl.textContent = item.title;

    const subtitleEl = dialog.querySelector('[data-gosto-dialog-subtitle]');
    if (subtitleEl) {
      subtitleEl.textContent = item.subtitle;
      subtitleEl.hidden = !item.subtitle;
    }

    const tagsEl = dialog.querySelector('[data-gosto-dialog-tags]');
    if (tagsEl) {
      tagsEl.innerHTML = '';
      item.tags.forEach((tag) => {
        const span = document.createElement('span');
        span.className = 'gosto-tag';
        span.textContent = tag;
        tagsEl.appendChild(span);
      });
      tagsEl.hidden = item.tags.length === 0;
    }

    const charsWrap = dialog.querySelector('[data-gosto-dialog-chars]');
    const charsList = dialog.querySelector('[data-gosto-dialog-chars-list]');
    if (charsWrap && charsList) {
      charsList.innerHTML = '';
      item.characters.forEach((charName) => {
        const li = document.createElement('li');
        li.textContent = charName;
        charsList.appendChild(li);
      });
      charsWrap.hidden = item.characters.length === 0;
    }

    const commentEl = dialog.querySelector('[data-gosto-dialog-comment]');
    if (commentEl) {
      commentEl.textContent = item.comment || item.shortNote || 'Sem comentário adicional registrado ainda.';
    }
  }

  async function initShelf(shelfEl) {
    const tabsContainer = shelfEl.querySelector('[data-gostos-tabs]');
    const searchInput = shelfEl.querySelector('[data-gostos-search]');
    const countEl = shelfEl.querySelector('[data-gostos-count]');
    const gridEl = shelfEl.querySelector('[data-gostos-grid]');
    if (!gridEl) return;

    let items = [];
    let categories = [];
    let activeCategory = 'all';
    let searchQuery = '';
    let lastTrigger = null;

    const dialog = ensureDialog();
    bindDialogEvents(dialog, () => lastTrigger);

    function openItem(item, triggerEl) {
      lastTrigger = triggerEl || document.activeElement;
      populateDialog(dialog, item);
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }

    function renderGrid() {
      const q = normalizeText(searchQuery.trim());
      const filtered = items.filter((item) => {
        const catOk = activeCategory === 'all' || normalizeText(item.category) === normalizeText(activeCategory);
        if (!catOk) return false;
        if (!q) return true;
        const hay = normalizeText(
          `${item.title} ${item.subtitle} ${item.categoryLabel} ${item.tags.join(' ')} ${item.characters.join(' ')} ${item.shortNote} ${item.comment}`
        );
        return hay.includes(q);
      });

      if (countEl) {
        countEl.textContent = filtered.length === items.length
          ? `${items.length} ${items.length === 1 ? 'item' : 'itens'}`
          : `${filtered.length} de ${items.length} itens`;
      }

      gridEl.innerHTML = '';

      if (filtered.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'gostos-empty';
        empty.textContent = 'Nenhum item encontrado para este filtro.';
        gridEl.appendChild(empty);
        return;
      }

      const fragment = document.createDocumentFragment();
      filtered.forEach((item) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'gosto-card glass-card';
        card.dataset.gostoId = item.id;
        card.style.setProperty('--gosto-accent', item.accent);
        card.setAttribute('aria-label', `${item.title} — ${item.categoryLabel}. Abrir detalhes`);

        card.appendChild(createCoverMedia(item, false));

        const info = document.createElement('div');
        info.className = 'gosto-card__info';

        const metaRow = document.createElement('div');
        metaRow.className = 'gosto-card__meta';

        const catBadge = document.createElement('span');
        catBadge.className = 'gosto-card__cat';
        catBadge.textContent = item.categoryLabel;
        metaRow.appendChild(catBadge);

        if (item.badge) {
          const ratingBadge = document.createElement('span');
          ratingBadge.className = 'gosto-card__badge';
          ratingBadge.style.color = item.accent;
          ratingBadge.textContent = item.badge;
          metaRow.appendChild(ratingBadge);
        }

        const titleEl = document.createElement('h3');
        titleEl.className = 'gosto-card__title';
        titleEl.textContent = item.title;

        info.appendChild(metaRow);
        info.appendChild(titleEl);

        if (item.shortNote || item.comment) {
          const excerptEl = document.createElement('p');
          excerptEl.className = 'gosto-card__excerpt';
          const text = item.shortNote || item.comment;
          excerptEl.textContent = text.length > 96 ? `${text.slice(0, 96).trimEnd()}…` : text;
          info.appendChild(excerptEl);
        }

        card.appendChild(info);
        card.addEventListener('click', () => openItem(item, card));
        fragment.appendChild(card);
      });

      gridEl.appendChild(fragment);
    }

    function renderTabs() {
      if (!tabsContainer) return;
      const existingBtns = Array.from(tabsContainer.querySelectorAll('[data-category], [data-gosto-cat]'));

      if (existingBtns.length > 0) {
        existingBtns.forEach((btn) => {
          btn.addEventListener('click', () => {
            activeCategory = btn.dataset.category || btn.dataset.gostoCat || 'all';
            existingBtns.forEach((b) => {
              const active = b === btn;
              b.classList.toggle('is-active', active);
              b.setAttribute('aria-selected', String(active));
            });
            renderGrid();
          });
        });
        return;
      }

      tabsContainer.innerHTML = '';
      tabsContainer.setAttribute('role', 'tablist');

      const tabDefs = [
        { key: 'all', label: `Todas (${items.length})` },
        ...categories.map((cat) => {
          const count = items.filter((it) => normalizeText(it.category) === normalizeText(cat.id)).length;
          return { key: cat.id, label: `${cat.label} (${count})` };
        })
      ];

      tabDefs.forEach((def, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.role = 'tab';
        btn.className = `glass-pill gostos-tab${idx === 0 ? ' is-active' : ''}`;
        btn.dataset.category = def.key;
        btn.setAttribute('aria-selected', String(idx === 0));
        btn.textContent = def.label;
        btn.addEventListener('click', () => {
          activeCategory = def.key;
          tabsContainer.querySelectorAll('.gostos-tab').forEach((b) => {
            const active = b === btn;
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-selected', String(active));
          });
          renderGrid();
        });
        tabsContainer.appendChild(btn);
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', (event) => {
        searchQuery = event.target.value;
        renderGrid();
      });
    }

    try {
      const res = await fetch(`${DATA_URL}?t=${Date.now()}`);
      if (!res.ok) throw new Error('Falha ao carregar gostos.json');
      const payload = await res.json();

      const rawList = Array.isArray(payload)
        ? payload
        : (payload.items || payload.gostos || payload.entries || []);

      const rawCategories = !Array.isArray(payload) ? payload.categories : null;
      const categoryMap = new Map();
      if (Array.isArray(rawCategories)) {
        rawCategories.forEach((cat) => {
          if (cat && typeof cat === 'object' && cat.id) {
            categoryMap.set(String(cat.id), String(cat.label || cat.id));
          }
        });
      }

      items = rawList.map((raw, idx) => normalizeItem(raw, idx, categoryMap));
      categories = normalizeCategories(rawCategories, items);

      renderTabs();
      renderGrid();

      const targetId = new URLSearchParams(window.location.search).get('item');
      if (targetId) {
        const match = items.find((it) => it.id === targetId);
        if (match) openItem(match, null);
      }
    } catch {
      gridEl.innerHTML = '';
      const errMsg = document.createElement('p');
      errMsg.className = 'gostos-empty';
      errMsg.textContent = 'Não foi possível carregar a estante de gostos agora.';
      gridEl.appendChild(errMsg);
    }
  }

  function init() {
    document.querySelectorAll('[data-gostos-shelf]').forEach((shelfEl) => {
      if (shelfEl.dataset.gostosReady === 'true') return;
      shelfEl.dataset.gostosReady = 'true';
      initShelf(shelfEl);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
