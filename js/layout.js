(() => {
  'use strict';

  const PRIMARY_LINKS = [
    { label: 'Início', href: '/' },
    { label: 'Sobre', href: '/sobre/' },
    { label: 'Projetos', href: '/projetos/' },
    { label: 'Blog', href: '/blog/' },
    { label: 'Links', href: 'https://linktr.ee/webglossdev', external: true, originalHref: '/links/' },
    { label: 'Contato', href: '/contato/' }
  ];

  const SOBRE_ROOMS = [
    { label: '01 · Quem Sou & Mural', href: '/sobre/' },
    { label: '02 · Gostos & Estante', href: '/sobre/gostos/' },
    { label: '03 · Setup & Bancada', href: '/sobre/setup/' },
    { label: '04 · Conquistas & Diplomas', href: '/sobre/conquistas/' }
  ];

  const THEME_CREDITS = {
    chuunibyou: 'Chuunibyou Demo Koi ga Shitai!',
    gosick: 'Gosick',
    abyss: 'Made in Abyss',
    madoka: 'Puella Magi Madoka Magica',
    mahoako: 'Mahou Shoujo ni Akogarete (MahoAko)',
    rezero: 'Re:Zero kara Hajimeru Isekai Seikatsu',
    kon: 'K-ON!'
  };

  const TONE_LABELS = {
    auto: 'Contraste Automático',
    dark: 'Vidro Escuro',
    balanced: 'Vidro Equilibrado',
    daylight: 'Vidro Diurno'
  };

  const UI_SPRITE_HTML = `
    <svg xmlns="http://www.w3.org/2000/svg" id="ui-icons-sprite" style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;" aria-hidden="true">
      <defs>
        <symbol id="ui-menu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <line x1="4" y1="7" x2="20" y2="7" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="17" x2="20" y2="17" />
        </symbol>
        <symbol id="ui-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </symbol>
        <symbol id="ui-shuffle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="16 3 21 3 21 8" />
          <line x1="4" y1="20" x2="21" y2="3" />
          <polyline points="21 16 21 21 16 21" />
          <line x1="15" y1="15" x2="21" y2="21" />
          <line x1="4" y1="4" x2="9" y2="9" />
        </symbol>
        <symbol id="ui-contrast" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3v18" />
          <path d="M12 7l5 5-5 5" />
        </symbol>
        <symbol id="ui-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </symbol>
        <symbol id="ui-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </symbol>
        <symbol id="ui-arrow-up-right" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <line x1="7" y1="17" x2="17" y2="7" />
          <polyline points="7 7 17 7 17 17" />
        </symbol>
        <symbol id="ui-flip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 12a9 9 0 0 1 15.5-6.3L21 8" />
          <polyline points="21 3 21 8 16 8" />
          <path d="M21 12a9 9 0 0 1-15.5 6.3L3 16" />
          <polyline points="3 21 3 16 8 16" />
        </symbol>
        <symbol id="ui-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </symbol>
        <symbol id="ui-send" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </symbol>
      </defs>
    </svg>
  `;

  function normalizePath(path) {
    const cleaned = (path || '/')
      .toLowerCase()
      .replace(/\/index\.html$/, '/')
      .replace(/\/+$/, '');
    return cleaned || '/';
  }

  function isPrimaryLinkActive(href, currentPath) {
    if (!href || /^https?:\/\//i.test(href)) return false;
    const target = normalizePath(href);
    if (target === '/') return currentPath === '/';
    if (target === '/blog' && currentPath.startsWith('/posts')) return true;
    return currentPath === target || currentPath.startsWith(`${target}/`);
  }

  function isRoomLinkActive(href, currentPath) {
    return normalizePath(href) === currentPath;
  }

  function getThemeName() {
    return (document.body?.dataset?.theme || document.documentElement?.dataset?.theme || '').toLowerCase();
  }

  function isBackgroundDisabled() {
    const bgKey = (document.body?.dataset?.bgKey || '').toLowerCase();
    const theme = getThemeName();
    return bgKey === 'none' || theme === 'executive';
  }

  function buildWallpaperAndAmbience() {
    if (document.querySelector('.wallpaper-layer')) return;
    const isChuu = getThemeName() === 'chuunibyou';
    const ambienceContent = isChuu
      ? `
        <div class="mabinogion-stage">
          <span class="mabinogion-ring mabinogion-ring--outer"></span>
          <span class="mabinogion-ring mabinogion-ring--mid"></span>
          <span class="mabinogion-ring mabinogion-ring--inner"></span>
        </div>
      `
      : '';

    const html = `
      <div class="wallpaper-layer" aria-hidden="true">
        <img id="wallpaper-img" class="wallpaper-layer__img" alt="" decoding="async" />
        <div class="wallpaper-layer__scrim"></div>
      </div>
      <div class="world-ambience" aria-hidden="true">${ambienceContent}</div>
    `;
    document.body.insertAdjacentHTML('afterbegin', html);
  }

  function buildHeader(currentPath) {
    if (document.getElementById('site-header')) return;

    const navLinksHtml = PRIMARY_LINKS.map(({ label, href, external, originalHref }) => {
      const active = !external && isPrimaryLinkActive(href, currentPath);
      const extAttrs = external
        ? ` target="_blank" rel="noopener noreferrer"${originalHref ? ` data-original-href="${originalHref}"` : ''}`
        : '';
      return `<a href="${href}" class="glass-pill floating-nav__link${active ? ' is-active' : ''}"${active ? ' aria-current="page"' : ''}${extAttrs}>${label}</a>`;
    }).join('');

    const mobileLinksHtml = PRIMARY_LINKS.map(({ label, href, external, originalHref }) => {
      const active = !external && isPrimaryLinkActive(href, currentPath);
      const extAttrs = external
        ? ` target="_blank" rel="noopener noreferrer"${originalHref ? ` data-original-href="${originalHref}"` : ''}`
        : '';
      return `<a href="${href}" class="mobile-nav-drawer__link${active ? ' is-active' : ''}"${active ? ' aria-current="page"' : ''}${extAttrs}><span>${label}</span><svg class="ui-icon" aria-hidden="true"><use href="#ui-arrow-up-right"></use></svg></a>`;
    }).join('');

    const isSobre = currentPath === '/sobre' || currentPath.startsWith('/sobre/');
    const mobileSobreSubHtml = isSobre
      ? `
        <div class="mobile-nav-drawer__group">
          <p class="mobile-nav-drawer__eyebrow">Salas de /sobre/</p>
          <div class="mobile-nav-drawer__sublinks">
            ${SOBRE_ROOMS.map(({ label, href }) => {
              const active = isRoomLinkActive(href, currentPath);
              return `<a href="${href}" class="mobile-nav-drawer__sublink${active ? ' is-active' : ''}"${active ? ' aria-current="page"' : ''}>${label}</a>`;
            }).join('')}
          </div>
        </div>
      `
      : '';

    const hideBgBtn = isBackgroundDisabled();
    const headerHtml = `
      <header class="site-header" id="site-header">
        <nav class="floating-nav" aria-label="Navegação principal">
          <a href="/" class="glass-identity floating-nav__brand" aria-label="Página inicial — webglossdev">
            <img src="/assets/svg/logo.svg" alt="" width="22" height="22" decoding="async" />
            <span>webglossdev</span>
          </a>

          <div class="floating-nav__links">
            ${navLinksHtml}
          </div>

          <div class="floating-nav__actions">
            <button
              type="button"
              class="glass-pill floating-nav__action"
              data-action="bg-next"
              aria-label="Próximo wallpaper"
              title="Próximo Wallpaper"
              ${hideBgBtn ? 'hidden style="display:none;"' : ''}
            >
              <svg class="ui-icon" aria-hidden="true"><use href="#ui-shuffle"></use></svg>
              <span class="floating-nav__action-label">Wallpaper</span>
            </button>

            <button
              type="button"
              class="glass-pill floating-nav__action"
              data-action="tone-cycle"
              aria-label="Alternar contraste do vidro"
              title="Contraste do Vidro"
            >
              <svg class="ui-icon" aria-hidden="true"><use href="#ui-contrast"></use></svg>
              <span class="floating-nav__action-label" data-tone-label>Contraste</span>
            </button>

            <button
              type="button"
              id="mobile-menu-trigger"
              class="glass-pill floating-nav__menu-btn"
              aria-label="Abrir menu de navegação"
              aria-expanded="false"
              aria-controls="mobile-nav-drawer"
            >
              <svg class="ui-icon" aria-hidden="true"><use href="#ui-menu"></use></svg>
            </button>
          </div>
        </nav>

        <div class="mobile-nav-backdrop" id="mobile-nav-backdrop" hidden></div>
        <aside
          id="mobile-nav-drawer"
          class="mobile-nav-drawer glass-panel"
          aria-label="Menu móvel"
          hidden
        >
          <div class="mobile-nav-drawer__head">
            <span class="mobile-nav-drawer__title">Navegação</span>
            <button
              type="button"
              class="glass-pill mobile-nav-drawer__close"
              id="mobile-menu-close"
              aria-label="Fechar menu"
            >
              <svg class="ui-icon" aria-hidden="true"><use href="#ui-close"></use></svg>
            </button>
          </div>

          <div class="mobile-nav-drawer__links">
            ${mobileLinksHtml}
          </div>

          ${mobileSobreSubHtml}

          <div class="mobile-nav-drawer__footer">
            <a href="/contrate-me.html" class="mobile-nav-drawer__pro">
              <span>Perfil Profissional</span>
              <strong>Contrate-me</strong>
            </a>
          </div>
        </aside>
      </header>
    `;

    const wrapper = document.querySelector('.wallpaper-layer') || document.getElementById('ui-icons-sprite');
    if (wrapper && wrapper.parentNode === document.body) {
      const ambience = document.querySelector('.world-ambience');
      (ambience || wrapper).insertAdjacentHTML('afterend', headerHtml);
    } else {
      document.body.insertAdjacentHTML('afterbegin', headerHtml);
    }
  }

  function injectSobreSubnav(currentPath) {
    if (currentPath !== '/sobre' && !currentPath.startsWith('/sobre/')) return;
    if (document.getElementById('sobre-subnav')) return;

    const target = document.querySelector('main, .page-stage');
    if (!target) return;

    const linksHtml = SOBRE_ROOMS.map(({ label, href }) => {
      const active = isRoomLinkActive(href, currentPath);
      return `<a href="${href}" class="glass-pill sobre-subnav__link${active ? ' is-active' : ''}"${active ? ' aria-current="page"' : ''}>${label}</a>`;
    }).join('');

    const navHtml = `
      <nav id="sobre-subnav" class="sobre-subnav" aria-label="Salas da seção Sobre Mim">
        ${linksHtml}
      </nav>
    `;

    target.insertAdjacentHTML('afterbegin', navHtml);
  }

  function buildFooter() {
    if (document.getElementById('site-footer')) return;

    const theme = getThemeName();
    const isExecutive = theme === 'executive';
    const animeName = THEME_CREDITS[theme] || '';
    const animeCreditHtml = !isExecutive && animeName
      ? `<p class="site-footer__anime">Design desta página inspirado no anime "${animeName}".</p>`
      : '';

    const footerHtml = `
      <footer class="site-footer" id="site-footer">
        <div class="site-footer__inner">
          <div class="site-footer__links">
            <a href="https://github.com/webglossdev" target="_blank" rel="noopener noreferrer" class="glass-pill site-footer__pill">
              <span>GitHub</span>
              <svg class="ui-icon" aria-hidden="true"><use href="#ui-arrow-up-right"></use></svg>
            </a>
            <a href="https://linktr.ee/webglossdev" data-original-href="/links/" target="_blank" rel="noopener noreferrer" class="glass-pill site-footer__pill">Links</a>
            <a href="/contato/" class="glass-pill site-footer__pill">Contato</a>
            <a href="/contrate-me.html" class="glass-pill site-footer__pill site-footer__pill--pro">Contrate-me</a>
          </div>

          <div class="site-footer__legal">
            <p>
              Hospedado na Vercel com deploy automático via GitHub.<br />
              © 2026 Leonardo P. Soares. Conteúdo protegido pela
              <a href="https://www.planalto.gov.br/ccivil_03/leis/l9610.htm" target="_blank" rel="noopener noreferrer">Lei 9.610/98</a>.
              Código-fonte sob licença
              <a href="https://github.com/monanadmin/MONAN-Model/blob/main/licenca-gpl-3.0.pt-br.md" target="_blank" rel="noopener noreferrer">GNU GPLv3</a>.
            </p>
            ${animeCreditHtml}
          </div>
        </div>
      </footer>
    `;

    const mainTarget = document.querySelector('main, .page-stage, .content-wrapper');
    if (mainTarget && mainTarget.parentNode === document.body) {
      mainTarget.insertAdjacentHTML('afterend', footerHtml);
    } else {
      document.body.insertAdjacentHTML('beforeend', footerHtml);
    }
  }

  function syncBgControls(bgState) {
    const nextBtn = document.querySelector('[data-action="bg-next"]');
    const toneBtn = document.querySelector('[data-action="tone-cycle"]');
    const toneLabel = document.querySelector('[data-tone-label]');

    if (nextBtn) {
      const disabled = isBackgroundDisabled() || bgState?.bgKey === 'none';
      nextBtn.hidden = disabled;
      nextBtn.style.display = disabled ? 'none' : '';
    }

    if (toneBtn && bgState) {
      const modeLabel = TONE_LABELS[bgState.toneMode] || 'Contraste do Vidro';
      toneBtn.setAttribute('title', `${modeLabel} (atual: ${bgState.tone})`);
      toneBtn.setAttribute('aria-label', `${modeLabel} — atual ${bgState.tone}`);
      toneBtn.dataset.toneMode = bgState.toneMode;
      toneBtn.dataset.tone = bgState.tone;
      if (toneLabel) {
        toneLabel.textContent = bgState.toneMode === 'auto' ? 'Auto' : modeLabel.replace('Vidro ', '');
      }
    }
  }

  function bindHeaderControls() {
    const nextBtn = document.querySelector('[data-action="bg-next"]');
    const toneBtn = document.querySelector('[data-action="tone-cycle"]');
    const trigger = document.getElementById('mobile-menu-trigger');
    const drawer = document.getElementById('mobile-nav-drawer');
    const backdrop = document.getElementById('mobile-nav-backdrop');
    const closeBtn = document.getElementById('mobile-menu-close');

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        window.WebglossBG?.next();
      });
    }

    if (toneBtn) {
      toneBtn.addEventListener('click', () => {
        window.WebglossBG?.cycleTone();
      });
    }

    function setMenuOpen(open) {
      if (!drawer || !trigger) return;
      drawer.hidden = !open;
      drawer.classList.toggle('is-open', open);
      if (backdrop) {
        backdrop.hidden = !open;
        backdrop.classList.toggle('is-open', open);
      }
      trigger.setAttribute('aria-expanded', String(open));
      document.body.classList.toggle('is-menu-open', open);

      if (open) {
        closeBtn?.focus({ preventScroll: true });
      } else {
        trigger.focus({ preventScroll: true });
      }
    }

    if (trigger && drawer) {
      trigger.addEventListener('click', () => {
        const isOpen = trigger.getAttribute('aria-expanded') === 'true';
        setMenuOpen(!isOpen);
      });

      closeBtn?.addEventListener('click', () => setMenuOpen(false));
      backdrop?.addEventListener('click', () => setMenuOpen(false));

      drawer.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', () => setMenuOpen(false));
      });

      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !drawer.hidden) {
          setMenuOpen(false);
        }
      });
    }

    document.addEventListener('webgloss:bg-changed', (event) => {
      syncBgControls(event.detail);
    });

    if (window.WebglossBG && typeof window.WebglossBG.getState === 'function') {
      syncBgControls(window.WebglossBG.getState());
    }
  }

  function injectLayout() {
    if (!document.body) return;
    if (document.body.dataset.layoutInjected === 'true') return;
    document.body.dataset.layoutInjected = 'true';

    const currentPath = normalizePath(window.location.pathname);

    if (!document.getElementById('ui-icons-sprite')) {
      document.body.insertAdjacentHTML('afterbegin', UI_SPRITE_HTML);
    }

    buildWallpaperAndAmbience();
    buildHeader(currentPath);
    injectSobreSubnav(currentPath);
    buildFooter();
    bindHeaderControls();

    document.dispatchEvent(new CustomEvent('webgloss:layout-ready', { bubbles: true }));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectLayout);
  } else {
    injectLayout();
  }
})();
