(() => {
  'use strict';

  const MAX_DEPTH = 20000;
  const MONTH_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const LAYER_GUIDE = {
    1: {
      layerNum: 1,
      name: '1ª Camada',
      title: 'Borda do Abismo',
      whistle: 'Apito Vermelho',
      kindLabel: 'Notas Rápidas & Opiniões',
      min: 0,
      max: 1350,
      color: '#ef4444',
      bg: 'rgba(239, 68, 68, 0.14)',
      border: 'rgba(239, 68, 68, 0.42)'
    },
    2: {
      layerNum: 2,
      name: '2ª Camada',
      title: 'Floresta dos Tentáculos',
      whistle: 'Apito Azul',
      kindLabel: 'Guias & Explorações',
      min: 1350,
      max: 2600,
      color: '#38bdf8',
      bg: 'rgba(56, 189, 248, 0.14)',
      border: 'rgba(56, 189, 248, 0.42)'
    },
    3: {
      layerNum: 3,
      name: '3ª Camada',
      title: 'Grande Falha',
      whistle: 'Apito da Lua',
      kindLabel: 'Projetos & Arquitetura',
      min: 2600,
      max: 7000,
      color: '#c084fc',
      bg: 'rgba(192, 132, 252, 0.14)',
      border: 'rgba(192, 132, 252, 0.42)'
    },
    4: {
      layerNum: 4,
      name: '4ª Camada',
      title: 'Taças Gigantes',
      whistle: 'Apito Negro',
      kindLabel: 'Hardware & Mods Avançados',
      min: 7000,
      max: 12000,
      color: '#cbd5e1',
      bg: 'rgba(30, 41, 59, 0.72)',
      border: 'rgba(148, 163, 184, 0.5)'
    },
    5: {
      layerNum: 5,
      name: '5ª Camada',
      title: 'Mar de Cadáveres',
      whistle: 'Apito Branco',
      kindLabel: 'Sistemas & Infra Profunda',
      min: 12000,
      max: 13000,
      color: '#f8fafc',
      bg: 'rgba(255, 255, 255, 0.16)',
      border: 'rgba(255, 255, 255, 0.5)'
    },
    6: {
      layerNum: 6,
      name: '6ª Camada',
      title: 'Capital dos Não-Retornáveis',
      whistle: 'Apito Branco',
      kindLabel: 'Pesquisa & Baixo Nível',
      min: 13000,
      max: 15500,
      color: '#fef08a',
      bg: 'rgba(254, 240, 138, 0.14)',
      border: 'rgba(254, 240, 138, 0.48)'
    },
    7: {
      layerNum: 7,
      name: '7ª Camada',
      title: 'O Vórtice Final',
      whistle: 'Apito Branco',
      kindLabel: 'Arquivo Experimental',
      min: 15500,
      max: 20000,
      color: '#fb7185',
      bg: 'rgba(251, 113, 133, 0.14)',
      border: 'rgba(251, 113, 133, 0.48)'
    }
  };

  let allPosts = [];
  let currentPost = null;
  let scrollQueued = false;

  const filterState = {
    search: '',
    layer: 'all',
    date: 'all',
    tag: 'all',
    sortBy: 'date-desc'
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function decodeBasicEntities(str) {
    return String(str || '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  function sanitizeUrl(rawUrl) {
    const trimmed = decodeBasicEntities(String(rawUrl || '')).trim();
    if (!trimmed) return '#';
    if (/^(\/(?!\/)|\.\/|\.\.\/|#)/.test(trimmed)) {
      return trimmed;
    }
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
        return trimmed;
      }
    } catch {
      return '#';
    }
    return '#';
  }

  function getLayerData(layerNum) {
    const num = parseInt(layerNum, 10) || 1;
    return LAYER_GUIDE[num] || LAYER_GUIDE[1];
  }

  function getLayerFromDepth(depth) {
    if (depth <= 1350) return LAYER_GUIDE[1];
    if (depth <= 2600) return LAYER_GUIDE[2];
    if (depth <= 7000) return LAYER_GUIDE[3];
    if (depth <= 12000) return LAYER_GUIDE[4];
    if (depth <= 13000) return LAYER_GUIDE[5];
    if (depth <= 15500) return LAYER_GUIDE[6];
    return LAYER_GUIDE[7];
  }

  function formatDepthRange(layerData) {
    if (layerData.layerNum === 7) return '15.500m+';
    return `${layerData.min.toLocaleString('pt-BR')}m – ${layerData.max.toLocaleString('pt-BR')}m`;
  }

  function parseFrontmatter(raw) {
    const normalized = String(raw || '').replace(/\r\n/g, '\n');
    const match = normalized.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
    if (!match) return { meta: {}, body: normalized };

    const meta = {};
    const lines = match[1].split('\n');
    let currentKey = null;

    for (const line of lines) {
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
        meta[currentKey] = val
          .slice(1, -1)
          .split(',')
          .map((item) => item.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      } else if (val === '') {
        meta[currentKey] = [];
      } else {
        meta[currentKey] = val.replace(/^["']|["']$/g, '');
      }
    }

    return { meta, body: match[2] };
  }

  function formatInline(escapedText) {
    return escapedText
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
  }

  /**
   * XSS-safe Markdown renderer: escapes raw HTML before formatting
   * and enforces a strict URL protocol whitelist.
   */
  function parseMarkdown(rawMd) {
    const codeBlocks = [];
    const inlineCodes = [];
    const images = [];
    const links = [];

    let md = String(rawMd || '').replace(/\r\n/g, '\n');

    md = md.replace(/```([A-Za-z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      codeBlocks.push({
        lang: (lang || 'text').toLowerCase(),
        rawCode: code.replace(/\n$/, ''),
        escapedCode: escapeHtml(code.replace(/\n$/, ''))
      });
      return `\n\n%%CB${codeBlocks.length - 1}%%\n\n`;
    });

    md = md.replace(/`([^`\n]+)`/g, (_, code) => {
      inlineCodes.push(escapeHtml(code));
      return `%%IC${inlineCodes.length - 1}%%`;
    });

    // Escape all raw HTML before applying any formatting rules
    md = escapeHtml(md);

    md = md.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, rawSrc) => {
      const safeSrc = sanitizeUrl(rawSrc);
      if (safeSrc === '#') return '';
      const escapedSrc = escapeHtml(safeSrc);
      const origMatch = safeSrc.match(/^(.*)\/original\/([^/]+)\.(png|jpe?g|webp|avif)$/i);
      let html;
      if (origMatch) {
        const base = escapeHtml(origMatch[1]);
        const stem = escapeHtml(origMatch[2]);
        html = `<picture><source type="image/avif" srcset="${base}/avif/${stem}.avif"><source type="image/webp" srcset="${base}/webp/${stem}.webp"><img alt="${alt}" src="${escapedSrc}" loading="lazy" decoding="async" class="post-image"></picture>`;
      } else {
        html = `<img alt="${alt}" src="${escapedSrc}" loading="lazy" decoding="async" class="post-image">`;
      }
      images.push(html);
      return `%%IMG${images.length - 1}%%`;
    });

    md = md.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawHref) => {
      const safeHref = sanitizeUrl(rawHref);
      const formattedLabel = formatInline(label);
      if (safeHref === '#') {
        links.push(formattedLabel);
      } else {
        const isExternal = /^https?:\/\//i.test(safeHref);
        const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
        links.push(`<a href="${escapeHtml(safeHref)}" class="post-link"${attrs}>${formattedLabel}</a>`);
      }
      return `%%LNK${links.length - 1}%%`;
    });

    md = md.replace(/^####\s+(.*)$/gm, (_, t) => `<h5 class="post-h5">${formatInline(t)}</h5>`);
    md = md.replace(/^###\s+(.*)$/gm, (_, t) => `<h4 class="post-h4">${formatInline(t)}</h4>`);
    md = md.replace(/^##\s+(.*)$/gm, (_, t) => `<h3 class="post-h3">${formatInline(t)}</h3>`);
    md = md.replace(/^#\s+(.*)$/gm, (_, t) => `<h2 class="post-h2">${formatInline(t)}</h2>`);
    md = md.replace(/^(?:---|\*\*\*|___)\s*$/gm, '<hr class="post-divider">');

    md = md.replace(/((?:^&gt;\s+.*(?:\n|$))+)/gm, (block) => {
      const inner = block
        .trim()
        .split('\n')
        .map((line) => `<p>${formatInline(line.replace(/^&gt;\s+/, ''))}</p>`)
        .join('');
      return `\n<blockquote class="post-quote">${inner}</blockquote>\n`;
    });

    md = md.replace(/((?:^[\-\*]\s+.*(?:\n|$))+)/gm, (block) => {
      const items = block
        .trim()
        .split('\n')
        .map((line) => `<li>${formatInline(line.replace(/^[\-\*]\s+/, ''))}</li>`)
        .join('');
      return `\n<ul class="post-list">${items}</ul>\n`;
    });

    md = md.replace(/((?:^\d+\.\s+.*(?:\n|$))+)/gm, (block) => {
      const items = block
        .trim()
        .split('\n')
        .map((line) => `<li>${formatInline(line.replace(/^\d+\.\s+/, ''))}</li>`)
        .join('');
      return `\n<ol class="post-list post-list--ordered">${items}</ol>\n`;
    });

    md = md
      .split(/\n{2,}/)
      .map((block) => {
        const trimmed = block.trim();
        if (!trimmed) return '';
        if (/^<(h[1-6]|ul|ol|blockquote|hr|div|picture)|^%%(?:CB|IMG)\d+%%$/.test(trimmed)) {
          return trimmed;
        }
        return `<p class="post-p">${formatInline(trimmed.replace(/\n/g, ' '))}</p>`;
      })
      .join('\n');

    md = md.replace(/<p class="post-p">%%CB(\d+)%%<\/p>|%%CB(\d+)%%/g, (_, i1, i2) => {
      const idx = parseInt(i1 ?? i2, 10);
      const { lang, escapedCode } = codeBlocks[idx];
      const displayLang = escapeHtml(lang.toUpperCase());
      return `
        <div class="code-terminal">
          <div class="terminal-bar">
            <span class="terminal-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="terminal-lang">${displayLang}</span>
            <button type="button" class="terminal-copy-btn glass-pill" data-copy-code="${idx}" aria-label="Copiar bloco de código">
              <svg class="ui-icon" aria-hidden="true"><use href="#ui-copy"></use></svg>
              <span>Copiar</span>
            </button>
          </div>
          <pre tabindex="0"><code class="lang-${escapeHtml(lang)}">${escapedCode}</code></pre>
        </div>
      `;
    });

    md = md.replace(/%%IMG(\d+)%%/g, (_, i) => images[parseInt(i, 10)] || '');
    md = md.replace(/%%LNK(\d+)%%/g, (_, i) => links[parseInt(i, 10)] || '');
    md = md.replace(/%%IC(\d+)%%/g, (_, i) => `<code class="post-inline-code">${inlineCodes[parseInt(i, 10)] || ''}</code>`);

    return { html: md, codeBlocks };
  }

  function extractExcerpt(body, maxLength) {
    const plain = String(body || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^#+\s+/gm, '')
      .replace(/^>\s+/gm, '')
      .replace(/[*_`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (plain.length <= maxLength) return plain;
    return `${plain.slice(0, maxLength).trimEnd()}…`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const parts = String(dateStr).split('-');
    if (parts.length < 3) return dateStr;
    const day = parseInt(parts[2], 10);
    const month = MONTH_NAMES[parseInt(parts[1], 10) - 1] || '';
    const year = parts[0];
    return `${day} de ${month} de ${year}`;
  }

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function isValidCssColor(val) {
    if (!val || typeof val !== 'string') return false;
    return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(val.trim());
  }

  function updateAbyssAltimeter() {
    const scrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const progress = Math.min(1, Math.max(0, scrollY / maxScroll));

    let depth = Math.round(progress * MAX_DEPTH);
    let layer = getLayerFromDepth(depth);

    if (currentPost) {
      layer = getLayerData(currentPost.meta.layer);
      depth = Math.round(layer.min + progress * Math.max(350, layer.max - layer.min));
    }

    const metersText = `${depth.toLocaleString('pt-BR')}m`;
    const whistleText = `${layer.whistle} · ${layer.name}`;

    if (document.body) {
      document.body.style.setProperty('--abyss-depth', progress.toFixed(4));
      document.body.dataset.abyssLayer = String(layer.layerNum);
    }

    const abyssMeters = document.getElementById('abyss-meters');
    const abyssWhistle = document.getElementById('abyss-whistle');
    if (abyssMeters) {
      abyssMeters.textContent = metersText;
      abyssMeters.style.color = layer.color;
    }
    if (abyssWhistle) {
      abyssWhistle.textContent = whistleText;
      abyssWhistle.style.color = layer.color;
    }

    // Legacy / alternate HUD element compatibility
    const readout = document.getElementById('gauge-readout');
    const track = document.getElementById('gauge-track');
    const marker = document.getElementById('gauge-marker');
    const badge = document.getElementById('gauge-layer-badge');
    const mobileReadout = document.getElementById('mobile-depth-readout');
    const mobileLayer = document.getElementById('mobile-layer-readout');
    const mobilePill = document.getElementById('mobile-depth-pill');
    const viewerDepth = document.getElementById('viewer-depth');

    if (readout) {
      readout.textContent = metersText;
      readout.style.color = layer.color;
    }
    if (marker) {
      marker.style.backgroundColor = layer.color;
      marker.style.boxShadow = `0 0 12px ${layer.color}, 0 0 0 2px rgba(8, 10, 18, 0.85)`;
    }
    if (badge) {
      badge.textContent = `${layer.name} // ${metersText}`;
      badge.style.color = layer.color;
    }
    if (mobileReadout) mobileReadout.textContent = metersText;
    if (mobileLayer) mobileLayer.textContent = layer.name;
    if (mobilePill) mobilePill.classList.toggle('visible', scrollY > 60);
    if (viewerDepth && currentPost) viewerDepth.textContent = `${metersText} · ${layer.whistle}`;
  }

  function renderPosts(posts) {
    const container = document.getElementById('posts-container');
    const empty = document.getElementById('empty-state');
    if (!container) return;

    if (posts.length === 0) {
      container.innerHTML = '';
      if (empty) {
        empty.hidden = false;
        empty.style.display = 'block';
      }
      updateAbyssAltimeter();
      return;
    }

    if (empty) {
      empty.hidden = true;
      empty.style.display = 'none';
    }

    container.innerHTML = posts.map((post, idx) => {
      const layerData = getLayerData(post.meta.layer);
      const isSurface = layerData.layerNum === 1;
      const slug = post.filename.replace(/\.md$/i, '');
      const wordCount = post.body.trim().split(/\s+/).filter(Boolean).length;
      const readTime = Math.max(1, Math.ceil(wordCount / 180));
      const excerpt = extractExcerpt(post.body, isSurface ? 260 : 155);
      const tags = Array.isArray(post.meta.tags) ? post.meta.tags : [];
      const tagsHtml = tags.map((t) => `<span class="relic-tag">${escapeHtml(t)}</span>`).join('');
      const iconHtml = post.meta.icon
        ? `<span class="post-card-icon">${escapeHtml(post.meta.icon)}</span> `
        : '';

      const layerBadge = isSurface
        ? `Camada 1 · Nota Rápida`
        : `${layerData.name} · ${layerData.whistle}`;
      const depthBadge = isSurface
        ? `${readTime} min · Leitura Ágil`
        : `${formatDepthRange(layerData)} · ${readTime} min`;

      return `
        <article
          class="relic-card glass-card${isSurface ? ' relic-card--surface is-layer-1' : ' relic-card--deep'}"
          data-layer="${layerData.layerNum}"
          data-depth-index="${idx}"
          data-slug="${encodeURIComponent(slug)}"
          tabindex="0"
          role="article"
        >
          <div class="relic-card__top">
            <div class="relic-badge-row">
              <span
                class="relic-grade"
                style="color:${layerData.color};background:${layerData.bg};border-color:${layerData.border};"
              >${layerBadge}</span>
              <span class="relic-depth-coord" style="color:${layerData.color};">${depthBadge}</span>
            </div>
            <h3 class="relic-card__title">${iconHtml}${escapeHtml(post.meta.title || slug)}</h3>
            <p class="relic-card__excerpt">${escapeHtml(excerpt)}</p>
          </div>
          <div class="relic-footer">
            <span class="relic-date">${escapeHtml(formatDate(post.meta.date))}</span>
            <div class="relic-tags">${tagsHtml}</div>
          </div>
        </article>
      `;
    }).join('');

    container.querySelectorAll('.relic-card').forEach((card) => {
      const open = () => openPost(decodeURIComponent(card.dataset.slug || ''), true);
      card.addEventListener('click', open);
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      });
    });

    updateAbyssAltimeter();
  }

  function applyFiltersAndSort() {
    const searchNorm = normalizeText(filterState.search);
    const filtered = allPosts.filter((post) => {
      if (searchNorm) {
        const hay = normalizeText(
          `${post.meta.title || ''} ${(post.meta.tags || []).join(' ')} ${post.body}`
        );
        if (!hay.includes(searchNorm)) return false;
      }
      if (filterState.layer !== 'all') {
        const postLayer = String(parseInt(post.meta.layer, 10) || 1);
        if (postLayer !== String(filterState.layer)) return false;
      }
      if (filterState.date !== 'all') {
        if (!post.meta.date || !String(post.meta.date).startsWith(filterState.date)) return false;
      }
      if (filterState.tag !== 'all') {
        const target = normalizeText(filterState.tag);
        const tags = Array.isArray(post.meta.tags) ? post.meta.tags : [];
        if (!tags.some((t) => normalizeText(t) === target)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const dateA = a.meta.date || '0000-00-00';
      const dateB = b.meta.date || '0000-00-00';
      const layerA = parseInt(a.meta.layer, 10) || 1;
      const layerB = parseInt(b.meta.layer, 10) || 1;
      const titleA = a.meta.title || a.filename;
      const titleB = b.meta.title || b.filename;

      switch (filterState.sortBy) {
        case 'date-asc':
        case 'oldest':
          return dateA.localeCompare(dateB);
        case 'layer-asc':
          return layerA - layerB;
        case 'layer-desc':
        case 'deepest':
          return layerB - layerA;
        case 'title-asc':
          return titleA.localeCompare(titleB, 'pt-BR', { sensitivity: 'base' });
        case 'title-desc':
          return titleB.localeCompare(titleA, 'pt-BR', { sensitivity: 'base' });
        case 'date-desc':
        case 'newest':
        default:
          return dateB.localeCompare(dateA);
      }
    });

    renderPosts(filtered);
  }

  function populateDropdowns() {
    const dateSelect = document.getElementById('filter-date');
    if (dateSelect) {
      const yearMonths = new Map();
      allPosts.forEach((post) => {
        if (typeof post.meta.date === 'string') {
          const parts = post.meta.date.split('-');
          if (parts.length >= 2) {
            const key = `${parts[0]}-${parts[1]}`;
            const monthName = MONTH_NAMES[parseInt(parts[1], 10) - 1] || parts[1];
            yearMonths.set(key, `${monthName} de ${parts[0]}`);
          }
        }
      });
      dateSelect.innerHTML = '<option value="all">Todas as datas</option>';
      Array.from(yearMonths.entries())
        .sort((a, b) => b[0].localeCompare(a[0]))
        .forEach(([key, label]) => {
          const opt = document.createElement('option');
          opt.value = key;
          opt.textContent = label;
          dateSelect.appendChild(opt);
        });
    }

    const tagSelect = document.getElementById('filter-tag');
    if (tagSelect) {
      const counts = new Map();
      allPosts.forEach((post) => {
        const tags = Array.isArray(post.meta.tags) ? post.meta.tags : [];
        tags.forEach((tag) => {
          const clean = String(tag).trim();
          if (clean) counts.set(clean, (counts.get(clean) || 0) + 1);
        });
      });
      tagSelect.innerHTML = '<option value="all">Todas as tags</option>';
      Array.from(counts.entries())
        .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
        .forEach(([tag, count]) => {
          const opt = document.createElement('option');
          opt.value = tag;
          opt.textContent = `${tag} (${count})`;
          tagSelect.appendChild(opt);
        });
    }
  }

  function bindCodeCopyButtons(container, codeBlocks) {
    container.querySelectorAll('[data-copy-code]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.dataset.copyCode, 10);
        const text = codeBlocks[idx]?.rawCode || '';
        if (!text) return;

        let copied = false;
        try {
          await navigator.clipboard.writeText(text);
          copied = true;
        } catch {
          const area = document.createElement('textarea');
          area.value = text;
          area.setAttribute('readonly', '');
          area.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
          document.body.appendChild(area);
          area.select();
          try {
            copied = document.execCommand('copy');
          } catch {
            copied = false;
          }
          area.remove();
        }

        if (!copied) return;
        const useEl = btn.querySelector('use');
        const labelEl = btn.querySelector('span');
        if (useEl) useEl.setAttribute('href', '#ui-check');
        if (labelEl) labelEl.textContent = 'Copiado!';
        btn.classList.add('is-copied');
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(() => {
          if (useEl) useEl.setAttribute('href', '#ui-copy');
          if (labelEl) labelEl.textContent = 'Copiar';
          btn.classList.remove('is-copied');
        }, 2000);
      });
    });
  }

  function setFeedVisibility(showFeed) {
    const hero = document.getElementById('blog-hero');
    const controls = document.getElementById('blog-controls');
    const postsSection = document.getElementById('posts-section');
    const viewer = document.getElementById('post-viewer');

    [hero, controls, postsSection].forEach((el) => {
      if (!el) return;
      el.hidden = !showFeed;
      el.style.display = showFeed ? '' : 'none';
    });

    if (viewer) {
      viewer.hidden = showFeed;
      viewer.style.display = showFeed ? 'none' : 'block';
    }
  }

  function openPost(slugOrFilename, pushState = false) {
    const cleanTarget = String(slugOrFilename || '').replace(/\.md$/i, '');
    const post = allPosts.find((p) => p.filename.replace(/\.md$/i, '') === cleanTarget);
    if (!post) return;

    currentPost = post;
    setFeedVisibility(false);

    const viewer = document.getElementById('post-viewer');
    const gradeEl = document.getElementById('viewer-grade');
    const depthEl = document.getElementById('viewer-depth');
    const titleEl = document.getElementById('viewer-title');
    const metaEl = document.getElementById('viewer-meta');
    const bodyEl = document.getElementById('viewer-body');

    const layerData = getLayerData(post.meta.layer);

    if (viewer) {
      if (isValidCssColor(post.meta.accent)) {
        viewer.style.setProperty('--post-accent', post.meta.accent);
      } else {
        viewer.style.removeProperty('--post-accent');
      }
      if (isValidCssColor(post.meta.bg)) {
        viewer.style.setProperty('--post-bg', post.meta.bg);
      } else {
        viewer.style.removeProperty('--post-bg');
      }
    }

    if (gradeEl) {
      gradeEl.textContent = `${layerData.name} · ${layerData.title} (${layerData.whistle})`;
      gradeEl.style.color = layerData.color;
      gradeEl.style.background = layerData.bg;
      gradeEl.style.borderColor = layerData.border;
    }

    if (depthEl) {
      depthEl.textContent = `${layerData.min.toLocaleString('pt-BR')}m · ${layerData.whistle}`;
      depthEl.style.color = layerData.color;
    }

    if (titleEl) {
      const iconPrefix = post.meta.icon ? `${post.meta.icon} ` : '';
      titleEl.textContent = `${iconPrefix}${post.meta.title || cleanTarget}`;
    }

    if (metaEl) {
      const wordCount = post.body.trim().split(/\s+/).filter(Boolean).length;
      const readTime = Math.max(1, Math.ceil(wordCount / 180));
      const tags = Array.isArray(post.meta.tags) ? post.meta.tags : [];
      metaEl.innerHTML = [
        `<span class="viewer-meta__item">${escapeHtml(formatDate(post.meta.date))}</span>`,
        `<span class="viewer-meta__item">${readTime} min de leitura</span>`,
        ...tags.map((t) => `<span class="relic-tag">${escapeHtml(t)}</span>`)
      ].join('');
    }

    if (bodyEl) {
      const { html, codeBlocks } = parseMarkdown(post.body);
      bodyEl.innerHTML = html;
      bindCodeCopyButtons(bodyEl, codeBlocks);
    }

    if (pushState) {
      history.pushState({ post: cleanTarget }, '', `?post=${encodeURIComponent(cleanTarget)}`);
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
    updateAbyssAltimeter();
  }

  function closePost(pushState = true) {
    currentPost = null;
    setFeedVisibility(true);
    if (pushState) {
      history.pushState({}, '', window.location.pathname);
    }
    updateAbyssAltimeter();
  }

  function bindControls() {
    const searchInput = document.getElementById('search-input');
    const searchClear = document.getElementById('search-clear');
    const filterLayer = document.getElementById('filter-layer');
    const filterDate = document.getElementById('filter-date');
    const filterTag = document.getElementById('filter-tag');
    const sortBy = document.getElementById('sort-by');
    const resetBtn = document.getElementById('btn-reset-filters');
    const backTop = document.getElementById('viewer-back');
    const backBottom = document.getElementById('viewer-back-bottom');

    if (searchInput) {
      searchInput.addEventListener('input', (event) => {
        filterState.search = event.target.value;
        if (searchClear) searchClear.style.display = filterState.search ? 'inline-flex' : 'none';
        applyFiltersAndSort();
      });
    }

    if (searchClear) {
      searchClear.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        filterState.search = '';
        searchClear.style.display = 'none';
        applyFiltersAndSort();
      });
    }

    filterLayer?.addEventListener('change', (event) => {
      filterState.layer = event.target.value;
      applyFiltersAndSort();
    });

    filterDate?.addEventListener('change', (event) => {
      filterState.date = event.target.value;
      applyFiltersAndSort();
    });

    filterTag?.addEventListener('change', (event) => {
      filterState.tag = event.target.value;
      applyFiltersAndSort();
    });

    sortBy?.addEventListener('change', (event) => {
      filterState.sortBy = event.target.value;
      applyFiltersAndSort();
    });

    resetBtn?.addEventListener('click', () => {
      filterState.search = '';
      filterState.layer = 'all';
      filterState.date = 'all';
      filterState.tag = 'all';
      filterState.sortBy = 'date-desc';

      if (searchInput) searchInput.value = '';
      if (searchClear) searchClear.style.display = 'none';
      if (filterLayer) filterLayer.value = 'all';
      if (filterDate) filterDate.value = 'all';
      if (filterTag) filterTag.value = 'all';
      if (sortBy) sortBy.value = 'date-desc';

      applyFiltersAndSort();
    });

    backTop?.addEventListener('click', () => closePost(true));
    backBottom?.addEventListener('click', () => closePost(true));

    window.addEventListener('popstate', (event) => {
      const slug = event.state?.post || new URLSearchParams(window.location.search).get('post');
      if (slug) openPost(slug, false);
      else closePost(false);
    });

    window.addEventListener('scroll', () => {
      if (scrollQueued) return;
      scrollQueued = true;
      window.requestAnimationFrame(() => {
        scrollQueued = false;
        updateAbyssAltimeter();
      });
    }, { passive: true });
  }

  async function initBlog() {
    const container = document.getElementById('posts-container');
    if (!container) return;

    const loading = document.getElementById('loading-state');
    const empty = document.getElementById('empty-state');

    bindControls();

    try {
      const indexRes = await fetch(`/posts/index.json?t=${Date.now()}`);
      if (!indexRes.ok) throw new Error('Falha ao carregar /posts/index.json');
      const fileList = await indexRes.json();
      if (!Array.isArray(fileList)) throw new Error('index.json inválido');

      const loaded = await Promise.all(
        fileList.map(async (filename) => {
          try {
            const res = await fetch(`/posts/${encodeURIComponent(filename)}`);
            if (!res.ok) return null;
            const raw = await res.text();
            const parsed = parseFrontmatter(raw);
            return { filename, meta: parsed.meta, body: parsed.body };
          } catch {
            return null;
          }
        })
      );

      allPosts = loaded.filter(Boolean);
      if (loading) {
        loading.hidden = true;
        loading.style.display = 'none';
      }

      populateDropdowns();
      applyFiltersAndSort();

      const initialSlug = new URLSearchParams(window.location.search).get('post');
      if (initialSlug) {
        openPost(initialSlug, false);
      } else {
        updateAbyssAltimeter();
      }
    } catch {
      if (loading) {
        loading.hidden = true;
        loading.style.display = 'none';
      }
      if (empty) {
        empty.hidden = false;
        empty.style.display = 'block';
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBlog);
  } else {
    initBlog();
  }
})();
