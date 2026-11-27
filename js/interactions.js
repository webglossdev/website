(() => {
  'use strict';

  const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const GH_CACHE_TTL_MS = 60 * 60 * 1000;
  const FALLBACK_ACCENTS = ['#7dd3fc', '#f472b6', '#fbbf24', '#c084fc', '#34d399'];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeColor(color, index = 0) {
    const val = String(color || '').trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(val)) return val;
    return FALLBACK_ACCENTS[index % FALLBACK_ACCENTS.length];
  }

  function sanitizeUrl(rawUrl) {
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

  function parseFrontmatter(raw) {
    const normalized = String(raw || '').replace(/\r\n/g, '\n');
    const match = normalized.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
    if (!match) return { meta: {}, body: normalized };

    const meta = {};
    let currentKey = null;
    for (const line of match[1].split('\n')) {
      const listItem = line.match(/^\s*-\s+(.*)$/);
      if (listItem && currentKey) {
        if (!Array.isArray(meta[currentKey])) meta[currentKey] = [];
        meta[currentKey].push(listItem[1].trim().replace(/^["']|["']$/g, ''));
        continue;
      }
      const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
      if (!kv) continue;
      currentKey = kv[1];
      const val = kv[2].trim();
      if (val.startsWith('[') && val.endsWith(']')) {
        meta[currentKey] = val.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
      } else if (val === '') {
        meta[currentKey] = [];
      } else {
        meta[currentKey] = val.replace(/^["']|["']$/g, '');
      }
    }
    return { meta, body: match[2] };
  }

  function extractPlainExcerpt(body, maxLen = 155) {
    const plain = String(body || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^#+\s+/gm, '')
      .replace(/^>\s+/gm, '')
      .replace(/[*_`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (plain.length <= maxLen) return plain;
    return `${plain.slice(0, maxLen).trimEnd()}…`;
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return '';
    const parts = String(dateStr).split('-');
    if (parts.length < 3) return dateStr;
    const day = parts[2].padStart(2, '0');
    const month = MONTH_SHORT[parseInt(parts[1], 10) - 1] || parts[1];
    return `${day} ${month} ${parts[0]}`;
  }

  // 1. Widget Home: "Último Sinal do Abismo"
  async function initHomeLatestPost() {
    const hosts = Array.from(document.querySelectorAll('[data-home-latest-post]'));
    if (hosts.length === 0) return;

    try {
      const idxRes = await fetch(`/posts/index.json?t=${Date.now()}`);
      if (!idxRes.ok) return;
      const files = await idxRes.json();
      if (!Array.isArray(files) || files.length === 0) return;

      const posts = (await Promise.all(
        files.map(async (filename) => {
          try {
            const res = await fetch(`/posts/${encodeURIComponent(filename)}`);
            if (!res.ok) return null;
            const parsed = parseFrontmatter(await res.text());
            return { filename, meta: parsed.meta, body: parsed.body };
          } catch {
            return null;
          }
        })
      )).filter(Boolean);

      if (posts.length === 0) return;
      posts.sort((a, b) => String(b.meta.date || '').localeCompare(String(a.meta.date || '')));
      const latest = posts[0];
      const slug = latest.filename.replace(/\.md$/i, '');
      const layer = parseInt(latest.meta.layer, 10) || 1;
      const title = latest.meta.title || slug;
      const dateLabel = formatShortDate(latest.meta.date);
      const excerpt = extractPlainExcerpt(latest.body, 150);
      const url = `/blog/?post=${encodeURIComponent(slug)}`;

      hosts.forEach((host) => {
        host.innerHTML = `
          <a href="${url}" class="home-latest-post__link">
            <div class="home-latest-post__meta">
              <span class="home-latest-post__layer">Camada ${layer}</span>
              ${dateLabel ? `<time>${escapeHtml(dateLabel)}</time>` : ''}
            </div>
            <h3 class="home-latest-post__title">${latest.meta.icon ? `${escapeHtml(latest.meta.icon)} ` : ''}${escapeHtml(title)}</h3>
            <p class="home-latest-post__excerpt">${escapeHtml(excerpt)}</p>
            <span class="home-latest-post__cta">
              <span>Ler no /blog/</span>
              <svg class="ui-icon" aria-hidden="true"><use href="#ui-arrow-up-right"></use></svg>
            </span>
          </a>
        `;
      });
    } catch {
      /* keep static fallback inside host */
    }
  }

  // 2. Widget Home: "Mini-Estante"
  async function initHomeGostosPreview() {
    const hosts = Array.from(document.querySelectorAll('[data-home-gostos-preview]'));
    if (hosts.length === 0) return;

    try {
      const res = await fetch(`/assets/data/gostos.json?t=${Date.now()}`);
      if (!res.ok) return;
      const payload = await res.json();
      const rawList = Array.isArray(payload)
        ? payload
        : (payload.items || payload.gostos || payload.entries || []);
      if (!Array.isArray(rawList) || rawList.length === 0) return;

      const categoryMap = new Map();
      if (!Array.isArray(payload) && Array.isArray(payload.categories)) {
        payload.categories.forEach((cat) => {
          if (cat && typeof cat === 'object' && cat.id) {
            categoryMap.set(String(cat.id), String(cat.label || cat.id));
          }
        });
      }

      const ranked = rawList
        .filter((item) => item && item.id !== 'lostinsummer-yowane' && item.slug !== 'lostinsummer-yowane')
        .slice()
        .sort((a, b) => {
          const rA = Number.isFinite(a.favoriteRank) ? a.favoriteRank : 999;
          const rB = Number.isFinite(b.favoriteRank) ? b.favoriteRank : 999;
          if (rA !== rB) return rA - rB;
          const cA = a.cover ? 0 : 1;
          const cB = b.cover ? 0 : 1;
          return cA - cB;
        })
        .slice(0, 4);

      hosts.forEach((host) => {
        host.innerHTML = '';
        const frag = document.createDocumentFragment();

        ranked.forEach((raw, idx) => {
          const title = String(raw.title || raw.titulo || raw.name || 'Item');
          const catId = String(raw.category || raw.categoria || 'Obra');
          const category = categoryMap.get(catId) || catId;
          const cover = sanitizeUrl(raw.cover || raw.capa || raw.image || null);
          const coverAvif = sanitizeUrl(raw.coverAvif || null);
          const coverWebp = sanitizeUrl(raw.coverWebp || null);
          const accent = sanitizeColor(raw.accent || raw.cor, idx);
          const id = raw.id || raw.slug;

          const card = document.createElement('a');
          card.className = 'mini-gosto-card glass-pill';
          card.href = id ? `/sobre/gostos/?item=${encodeURIComponent(id)}` : '/sobre/gostos/';
          card.style.setProperty('--gosto-accent', accent);

          const makeTypo = () => {
            const box = document.createElement('div');
            box.className = 'mini-gosto-card__typo';
            box.style.background = `radial-gradient(circle at 25% 25%, ${accent}38 0%, rgba(14,18,30,0.92) 80%)`;
            const span = document.createElement('span');
            span.textContent = title;
            box.appendChild(span);
            return box;
          };

          if (cover) {
            const picture = document.createElement('picture');
            if (coverAvif) {
              const sAvif = document.createElement('source');
              sAvif.type = 'image/avif';
              sAvif.srcset = coverAvif;
              picture.appendChild(sAvif);
            }
            if (coverWebp) {
              const sWebp = document.createElement('source');
              sWebp.type = 'image/webp';
              sWebp.srcset = coverWebp;
              picture.appendChild(sWebp);
            }
            const img = document.createElement('img');
            img.src = cover;
            img.alt = title;
            img.loading = 'lazy';
            img.decoding = 'async';
            img.className = 'mini-gosto-card__img';
            img.addEventListener('error', () => picture.replaceWith(makeTypo()), { once: true });
            picture.appendChild(img);
            card.appendChild(picture);
          } else {
            card.appendChild(makeTypo());
          }

          const meta = document.createElement('div');
          meta.className = 'mini-gosto-card__info';
          const titleEl = document.createElement('strong');
          titleEl.textContent = title;
          const catEl = document.createElement('small');
          catEl.textContent = category;
          meta.appendChild(titleEl);
          meta.appendChild(catEl);
          card.appendChild(meta);

          frag.appendChild(card);
        });

        host.appendChild(frag);
      });
    } catch {
      /* keep fallback */
    }
  }

  // 3. Filtros & Carrosséis de /projetos/ + GitHub API
  function initProjectFilters() {
    const filterButtons = Array.from(document.querySelectorAll('[data-proj-filter]'));
    const cases = Array.from(document.querySelectorAll('.gosick-case[data-cats]'));
    const statusEl = document.querySelector('[data-proj-status]');
    if (filterButtons.length === 0 || cases.length === 0) return;

    function applyFilter(filterKey) {
      const target = String(filterKey || 'all').trim().toLowerCase();
      let visibleCount = 0;

      cases.forEach((card) => {
        const cats = String(card.dataset.cats || '')
          .toLowerCase()
          .split(/[\s,]+/)
          .filter(Boolean);
        const match = target === 'all' || cats.includes(target);
        card.hidden = !match;
        card.style.display = match ? '' : 'none';
        if (match) visibleCount += 1;
      });

      filterButtons.forEach((btn) => {
        const active = (btn.dataset.projFilter || 'all').toLowerCase() === target;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

      if (statusEl) {
        statusEl.textContent = target === 'all'
          ? `Mostrando todos os ${cases.length} projetos`
          : `Mostrando ${visibleCount} de ${cases.length} projetos`;
      }
    }

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => applyFilter(btn.dataset.projFilter || 'all'));
    });

    const initial = filterButtons.find((b) => b.classList.contains('is-active'))?.dataset.projFilter || 'all';
    applyFilter(initial);
  }

  function initProjectCarousels() {
    document.querySelectorAll('.proj-carousel').forEach((carousel) => {
      if (carousel.dataset.carouselReady === 'true') return;
      carousel.dataset.carouselReady = 'true';

      const slides = Array.from(carousel.querySelectorAll('.proj-carousel__slide, [data-carousel-slide], .carousel-slide'));
      const prevBtn = carousel.querySelector('.proj-carousel__prev, [data-carousel-prev], .prev-btn');
      const nextBtn = carousel.querySelector('.proj-carousel__next, [data-carousel-next], .next-btn');
      const dotsWrap = carousel.querySelector('.proj-carousel__dots, [data-carousel-dots], .carousel-indicators');
      const track = carousel.querySelector('.proj-carousel__track, .carousel-track');

      if (slides.length === 0) return;
      let currentIndex = Math.max(0, slides.findIndex((s) => s.classList.contains('is-active') || s.classList.contains('active')));
      let dots = Array.from(carousel.querySelectorAll('.proj-carousel__dot, [data-carousel-dot], .indicator-dot'));

      if (dotsWrap && dots.length === 0 && slides.length > 1) {
        slides.forEach((_, idx) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'proj-carousel__dot';
          dot.setAttribute('aria-label', `Slide ${idx + 1} de ${slides.length}`);
          dotsWrap.appendChild(dot);
        });
        dots = Array.from(dotsWrap.querySelectorAll('.proj-carousel__dot'));
      }

      if (slides.length <= 1) {
        if (prevBtn) prevBtn.hidden = true;
        if (nextBtn) nextBtn.hidden = true;
        if (dotsWrap) dotsWrap.hidden = true;
        return;
      }

      function goTo(index) {
        const total = slides.length;
        currentIndex = ((index % total) + total) % total;
        carousel.dataset.currentSlide = String(currentIndex);

        slides.forEach((slide, idx) => {
          const active = idx === currentIndex;
          slide.classList.toggle('is-active', active);
          slide.classList.toggle('active', active);
          slide.setAttribute('aria-hidden', String(!active));
        });

        if (track) {
          track.style.transform = `translateX(-${currentIndex * 100}%)`;
        }

        dots.forEach((dot, idx) => {
          const active = idx === currentIndex;
          dot.classList.toggle('is-active', active);
          dot.classList.toggle('active', active);
          dot.setAttribute('aria-current', String(active));
        });
      }

      prevBtn?.addEventListener('click', () => goTo(currentIndex - 1));
      nextBtn?.addEventListener('click', () => goTo(currentIndex + 1));
      dots.forEach((dot, idx) => {
        dot.addEventListener('click', () => goTo(idx));
      });

      if (!carousel.hasAttribute('tabindex')) {
        carousel.tabIndex = 0;
      }
      carousel.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          goTo(currentIndex - 1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          goTo(currentIndex + 1);
        } else if (event.key === 'Home') {
          event.preventDefault();
          goTo(0);
        } else if (event.key === 'End') {
          event.preventDefault();
          goTo(slides.length - 1);
        }
      });

      goTo(currentIndex);
    });
  }

  function renderGitHubMetrics(el, data) {
    const stars = Number(data.stars ?? 0);
    const forks = Number(data.forks ?? 0);
    const lang = data.language ? String(data.language) : '';
    const parts = [`★ ${stars}`, `⑂ ${forks}`];
    if (lang) parts.push(lang);

    el.innerHTML = '';
    parts.forEach((label) => {
      const span = document.createElement('span');
      span.className = 'gh-metric-pill';
      span.textContent = label;
      el.appendChild(span);
    });
    el.dataset.ghLoaded = 'true';
  }

  async function initGitHubRepos() {
    const repoEls = Array.from(document.querySelectorAll('[data-github-repo]'));
    if (repoEls.length === 0) return;

    await Promise.all(repoEls.map(async (el) => {
      const repo = (el.dataset.githubRepo || '').trim();
      if (!repo || !repo.includes('/')) return;

      const cacheKey = `gh_repo_v2_${repo}`;
      try {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (Date.now() - cached.ts < GH_CACHE_TTL_MS) {
            renderGitHubMetrics(el, cached.data);
            return;
          }
        }
      } catch {
        /* ignore storage errors */
      }

      try {
        const res = await fetch(`https://api.github.com/repos/${repo}`);
        if (!res.ok) return;
        const json = await res.json();
        const metrics = {
          stars: json.stargazers_count ?? 0,
          forks: json.forks_count ?? 0,
          language: json.language || ''
        };
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: metrics }));
        } catch {
          /* ignore */
        }
        renderGitHubMetrics(el, metrics);
      } catch {
        /* silent fallback on rate-limit or offline */
      }
    }));
  }

  // 4. Inspetor 3D do Diploma IRS
  function flipIrs(forceSide) {
    const card = document.getElementById('irs-flip-card');
    const btn = document.getElementById('flip-irs-btn');
    if (!card) return false;

    const flipped = typeof forceSide === 'string'
      ? forceSide === 'back'
      : !card.classList.contains('is-flipped');

    card.classList.toggle('is-flipped', flipped);
    if (btn) {
      btn.setAttribute('aria-pressed', String(flipped));
      const labelEl = btn.querySelector('#flip-irs-label, [data-flip-label], span');
      if (labelEl) {
        labelEl.textContent = flipped ? 'Voltar para a Frente' : 'Virar para o Verso';
      }
    }
    return flipped;
  }

  function initIrsFlip() {
    const card = document.getElementById('irs-flip-card');
    const btn = document.getElementById('flip-irs-btn');
    if (!card) return;

    btn?.addEventListener('click', () => flipIrs());
    document.querySelectorAll('[data-irs-side]').forEach((sideBtn) => {
      sideBtn.addEventListener('click', () => {
        flipIrs(sideBtn.dataset.irsSide === 'back' ? 'back' : 'front');
      });
    });
  }

  // 5. Lightbox de Certificados (#media-lightbox & [data-lightbox-src])
  let lastLightboxOpener = null;

  function closeLightbox() {
    const lb = document.getElementById('media-lightbox');
    if (!lb) return;
    if (typeof lb.close === 'function' && lb.tagName === 'DIALOG') {
      if (lb.open) lb.close();
    } else {
      lb.hidden = true;
      lb.classList.remove('is-open');
    }
    if (lastLightboxOpener && typeof lastLightboxOpener.focus === 'function') {
      lastLightboxOpener.focus({ preventScroll: true });
      lastLightboxOpener = null;
    }
  }

  function openLightbox(data, openerEl) {
    const lb = document.getElementById('media-lightbox');
    if (!lb || !data?.src) return;
    lastLightboxOpener = openerEl || document.activeElement;

    const picEl = lb.querySelector('picture');
    const imgEl = lb.querySelector('img');
    const avifEl = lb.querySelector('source[type="image/avif"]');
    const webpEl = lb.querySelector('source[type="image/webp"]');
    const titleEl = lb.querySelector('[data-lightbox-title], #lightbox-title, h2, h3');
    const descEl = lb.querySelector('[data-lightbox-desc], #lightbox-desc, p');

    if (picEl) picEl.hidden = false;
    if (avifEl) avifEl.srcset = data.avif || '';
    if (webpEl) webpEl.srcset = data.webp || '';
    if (imgEl) {
      imgEl.src = data.src;
      imgEl.alt = data.alt || data.title || 'Imagem ampliada';
    }
    if (titleEl) titleEl.textContent = data.title || '';
    if (descEl) descEl.textContent = data.desc || '';

    if (typeof lb.showModal === 'function' && lb.tagName === 'DIALOG') {
      if (!lb.open) lb.showModal();
    } else {
      lb.hidden = false;
      lb.classList.add('is-open');
    }
  }

  function initLightbox() {
    const lb = document.getElementById('media-lightbox');
    if (lb && lb.dataset.lbBound !== 'true') {
      lb.dataset.lbBound = 'true';

      lb.querySelectorAll('[data-lightbox-close], .dialog-close, [data-close-dialog]').forEach((btn) => {
        btn.addEventListener('click', closeLightbox);
      });

      lb.addEventListener('click', (event) => {
        if (event.target === lb) closeLightbox();
      });

      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          const isOpen = lb.tagName === 'DIALOG' ? lb.open : !lb.hidden;
          if (isOpen) closeLightbox();
        }
      });
    }

    document.querySelectorAll('[data-lightbox-src]').forEach((trigger) => {
      if (trigger.dataset.lbTriggerBound === 'true') return;
      trigger.dataset.lbTriggerBound = 'true';
      trigger.addEventListener('click', () => {
        openLightbox({
          src: trigger.dataset.lightboxSrc,
          avif: trigger.dataset.lightboxAvif || '',
          webp: trigger.dataset.lightboxWebp || '',
          title: trigger.dataset.lightboxTitle || '',
          desc: trigger.dataset.lightboxDesc || '',
          alt: trigger.dataset.lightboxAlt || ''
        }, trigger);
      });
    });
  }

  // 6. Filtros de Conquistas ([data-cert-filter])
  function initCertFilters() {
    const buttons = Array.from(document.querySelectorAll('[data-cert-filter]'));
    const cards = Array.from(document.querySelectorAll('[data-cert-cat], [data-cert-inst], [data-cert-item]'));
    const countEl = document.querySelector('[data-cert-count]');
    if (buttons.length === 0 || cards.length === 0) return;

    function applyCertFilter(filterKey) {
      const target = String(filterKey || 'all').trim().toLowerCase();
      let visible = 0;

      cards.forEach((card) => {
        const rawTokens = [
          card.dataset.certCat || '',
          card.dataset.certInst || '',
          card.dataset.year || ''
        ].join(' ');
        const tokens = rawTokens.toLowerCase().split(/[\s,]+/).filter(Boolean);
        const match = target === 'all' || tokens.includes(target);
        card.hidden = !match;
        card.style.display = match ? '' : 'none';
        if (match) visible += 1;
      });

      buttons.forEach((btn) => {
        const active = (btn.dataset.certFilter || 'all').toLowerCase() === target;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

      if (countEl) {
        countEl.textContent = `${visible} de ${cards.length}`;
      }
    }

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => applyCertFilter(btn.dataset.certFilter || 'all'));
    });

    const initial = buttons.find((b) => b.classList.contains('is-active'))?.dataset.certFilter || 'all';
    applyCertFilter(initial);
  }

  // 7. Inspetor de Ferramentas ([data-tool-btn], #arsenal-inspector)
  function initArsenalInspector() {
    const buttons = Array.from(document.querySelectorAll('[data-tool-btn]'));
    const inspector = document.getElementById('arsenal-inspector');
    if (buttons.length === 0 || !inspector) return;

    const titleEl = inspector.querySelector('[data-inspector-title], #inspector-title, h3, h4');
    const badgeEl = inspector.querySelector('[data-inspector-badge], #inspector-badge');
    const descEl = inspector.querySelector('[data-inspector-desc], #inspector-desc, p');

    function selectTool(btn) {
      buttons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      if (titleEl) titleEl.textContent = btn.dataset.toolTitle || btn.textContent.trim();
      if (descEl) descEl.textContent = btn.dataset.toolDesc || '';
      if (badgeEl) {
        const badge = btn.dataset.toolBadge || btn.dataset.toolCat || '';
        badgeEl.textContent = badge;
        badgeEl.hidden = !badge;
      }
      inspector.dataset.activeTool = btn.dataset.toolTitle || btn.textContent.trim();
    }

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => selectTool(btn));
      btn.addEventListener('focus', () => selectTool(btn));
      btn.addEventListener('mouseenter', () => {
        if (window.matchMedia('(hover: hover)').matches) selectTool(btn);
      });
    });

    const initialBtn = buttons.find((b) => b.classList.contains('is-active')) || buttons[0];
    if (initialBtn) selectTool(initialBtn);
  }

  // 8. Botões Copiar 1-clique ([data-copy])
  async function copyText(text) {
    if (!text) return false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        /* fallback below */
      }
    }
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none;';
    document.body.appendChild(field);
    field.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      field.remove();
    }
  }

  function resolveCopyPayload(btn) {
    const raw = btn.dataset.copy;
    if (raw && raw.startsWith('#')) {
      const target = document.getElementById(raw.slice(1));
      if (target) {
        return target.matches('input, textarea') ? target.value : target.textContent.trim();
      }
    }
    if (raw) return raw;
    if (btn.dataset.copyText) return btn.dataset.copyText;
    return btn.textContent.trim();
  }

  function initCopyButtons() {
    document.querySelectorAll('[data-copy]').forEach((btn) => {
      if (btn.dataset.copyBound === 'true') return;
      btn.dataset.copyBound = 'true';

      btn.addEventListener('click', async () => {
        const text = resolveCopyPayload(btn);
        const ok = await copyText(text);
        if (!ok) return;

        const useEl = btn.querySelector('use');
        const labelEl = btn.querySelector('[data-copy-label]');
        if (useEl) useEl.setAttribute('href', '#ui-check');
        if (labelEl) {
          if (!btn.dataset.origLabel) btn.dataset.origLabel = labelEl.textContent;
          labelEl.textContent = 'Copiado!';
        }
        btn.classList.add('is-copied');
        btn.dataset.copied = 'true';

        clearTimeout(btn._copyResetTimer);
        btn._copyResetTimer = setTimeout(() => {
          if (useEl) useEl.setAttribute('href', '#ui-copy');
          if (labelEl && btn.dataset.origLabel) labelEl.textContent = btn.dataset.origLabel;
          btn.classList.remove('is-copied');
          delete btn.dataset.copied;
        }, 2000);
      });
    });
  }

  function initAll() {
    initHomeLatestPost();
    initHomeGostosPreview();
    initProjectFilters();
    initProjectCarousels();
    initGitHubRepos();
    initIrsFlip();
    initLightbox();
    initCertFilters();
    initArsenalInspector();
    initCopyButtons();
  }

  window.WebglossUI = {
    init: initAll,
    copyText,
    openLightbox,
    closeLightbox,
    flipIrs
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
