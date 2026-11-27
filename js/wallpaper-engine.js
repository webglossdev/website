(() => {
  'use strict';

  const MANIFEST_URL = '/assets/backgrounds/manifest.json';
  const MANIFEST_CACHE_KEY = 'bg_manifest_data_v3';
  const TONE_STORAGE_KEY = 'glass_tone_override_v1';
  const IMAGE_SUPPORT_KEY = 'img_support_v1';

  const TONE_MODES = ['auto', 'dark', 'balanced', 'daylight'];
  const CONCRETE_TONES = ['dark', 'balanced', 'daylight'];

  const CANONICAL_FALLBACKS = {
    landing: {
      orig: '/assets/wallpapers/original/bg-chuunibyou.jpg',
      avif: '/assets/wallpapers/avif/bg-chuunibyou.avif',
      webp: '/assets/wallpapers/webp/bg-chuunibyou.webp'
    },
    sobre: {
      orig: '/assets/wallpapers/original/bg-madoka.jpg',
      avif: '/assets/wallpapers/avif/bg-madoka.avif',
      webp: '/assets/wallpapers/webp/bg-madoka.webp'
    },
    projetos: {
      orig: '/assets/wallpapers/original/bg-gosick.jpg',
      avif: '/assets/wallpapers/avif/bg-gosick.avif',
      webp: '/assets/wallpapers/webp/bg-gosick.webp'
    },
    contato: {
      orig: '/assets/wallpapers/original/bg-kon.jpg',
      avif: '/assets/wallpapers/avif/bg-kon.avif',
      webp: '/assets/wallpapers/webp/bg-kon.webp'
    },
    blog: {
      orig: '/assets/wallpapers/original/bg-abyss.jpg',
      avif: '/assets/wallpapers/avif/bg-abyss.avif',
      webp: '/assets/wallpapers/webp/bg-abyss.webp'
    },
    'contrate-me': {
      orig: '/assets/wallpapers/original/bg-contrate.jpg',
      avif: '/assets/wallpapers/avif/bg-contrate.avif',
      webp: '/assets/wallpapers/webp/bg-contrate.webp'
    },
    links: {
      orig: '/assets/wallpapers/original/bg-utena.png',
      avif: '/assets/wallpapers/avif/bg-utena.avif',
      webp: '/assets/wallpapers/webp/bg-utena.webp'
    }
  };

  const state = {
    bgKey: 'landing',
    folder: 'desktop',
    currentFile: null,
    currentUrl: null,
    isVideo: false,
    isCanonical: false,
    luminance: null,
    measuredTone: 'dark',
    tone: 'dark',
    toneMode: 'auto'
  };

  let manifestCache = null;
  let imageSupportPromise = null;
  let loadToken = 0;
  let initialized = false;

  function safeStorageGet(storage, key) {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeStorageSet(storage, key, value) {
    try {
      storage.setItem(key, value);
    } catch {
      /* ignore restricted storage */
    }
  }

  function resolveBgKey() {
    const bodyKey = document.body?.dataset?.bgKey;
    if (bodyKey) return bodyKey.trim().toLowerCase();

    const theme = document.body?.dataset?.theme || document.documentElement?.dataset?.theme || '';
    if (theme === 'executive') return 'none';

    const path = (window.location.pathname || '/').toLowerCase();
    if (path.includes('contrate-me')) return 'none';
    if (path.includes('/sobre')) return 'sobre';
    if (path.includes('/projetos')) return 'projetos';
    if (path.includes('/blog') || path.includes('/posts/')) return 'blog';
    if (path.includes('/contato')) return 'contato';
    if (path.includes('/links')) return 'links';
    return 'landing';
  }

  function getSavedToneMode() {
    const saved = safeStorageGet(localStorage, TONE_STORAGE_KEY);
    return TONE_MODES.includes(saved) ? saved : 'auto';
  }

  function luminanceToTone(lum) {
    if (typeof lum !== 'number' || Number.isNaN(lum)) return 'dark';
    if (lum < 105) return 'dark';
    if (lum <= 160) return 'balanced';
    return 'daylight';
  }

  function applyToneAttributes() {
    const mode = getSavedToneMode();
    state.toneMode = mode;
    if (mode !== 'auto') {
      state.tone = mode;
    } else if (state.bgKey === 'none') {
      state.tone = 'dark';
    } else {
      state.tone = state.measuredTone || 'dark';
    }

    document.documentElement.setAttribute('data-glass-tone', state.tone);
    document.documentElement.setAttribute('data-glass-tone-mode', state.toneMode);
    if (document.body) {
      document.body.setAttribute('data-glass-tone', state.tone);
      document.body.setAttribute('data-glass-tone-mode', state.toneMode);
    }
  }

  function dispatchChange() {
    const snapshot = getState();
    document.dispatchEvent(new CustomEvent('webgloss:bg-changed', {
      detail: snapshot,
      bubbles: true
    }));
  }

  function getState() {
    return { ...state };
  }

  function detectWebpSync() {
    try {
      const canvas = document.createElement('canvas');
      return Boolean(canvas.getContext && canvas.toDataURL('image/webp').indexOf('data:image/webp') === 0);
    } catch {
      return false;
    }
  }

  function detectImageFormatSupport() {
    if (imageSupportPromise) return imageSupportPromise;

    const cachedRaw = safeStorageGet(sessionStorage, IMAGE_SUPPORT_KEY);
    if (cachedRaw) {
      try {
        const parsed = JSON.parse(cachedRaw);
        imageSupportPromise = Promise.resolve(parsed);
        return imageSupportPromise;
      } catch {
        /* ignore corrupted cache */
      }
    }

    const hasWebp = detectWebpSync();
    imageSupportPromise = new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => {
        const result = { avif: probe.width > 0, webp: hasWebp };
        safeStorageSet(sessionStorage, IMAGE_SUPPORT_KEY, JSON.stringify(result));
        resolve(result);
      };
      probe.onerror = () => {
        const result = { avif: false, webp: hasWebp };
        safeStorageSet(sessionStorage, IMAGE_SUPPORT_KEY, JSON.stringify(result));
        resolve(result);
      };
      probe.src = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfBJ5+';
    });
    return imageSupportPromise;
  }

  function getEntryKey(entry) {
    if (!entry) return '';
    return typeof entry === 'string' ? entry : (entry.orig || '');
  }

  function isVideoFile(fileName) {
    return Boolean(fileName) && /\.(mp4|webm|ogv|m4v|mov)(\?.*)?$/i.test(fileName);
  }

  function isGifFile(fileName) {
    return Boolean(fileName) && /\.gif(\?.*)?$/i.test(fileName);
  }

  function formatBgTierUrl(bgKey, folder, tier, fileName) {
    return `/assets/backgrounds/${bgKey}/${folder}/${tier}/${encodeURIComponent(fileName)}`;
  }

  function getBgCandidates(bgKey, folder, entry, support) {
    const origName = getEntryKey(entry);
    if (!origName) return [];
    if (isVideoFile(origName) || isGifFile(origName)) {
      return [formatBgTierUrl(bgKey, folder, 'original', origName)];
    }

    const candidates = [];
    const avifName = typeof entry === 'object' && entry.avif ? entry.avif : null;
    const webpName = typeof entry === 'object' && entry.webp ? entry.webp : null;

    if (support?.avif && avifName) {
      candidates.push(formatBgTierUrl(bgKey, folder, 'avif', avifName));
    }
    if (support?.webp && webpName) {
      candidates.push(formatBgTierUrl(bgKey, folder, 'webp', webpName));
    }
    candidates.push(formatBgTierUrl(bgKey, folder, 'original', origName));
    return candidates;
  }

  function selectPool(pageManifest) {
    if (!pageManifest) return { folder: 'desktop', files: [] };
    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    if (isMobile && Array.isArray(pageManifest.mobile) && pageManifest.mobile.length > 0) {
      return { folder: 'mobile', files: pageManifest.mobile };
    }
    if (Array.isArray(pageManifest.desktop) && pageManifest.desktop.length > 0) {
      return { folder: 'desktop', files: pageManifest.desktop };
    }
    return { folder: 'desktop', files: [] };
  }

  /**
   * Non-repeating Fisher-Yates deck per pageKey + device folder.
   */
  function drawFromDeck(files, bgKey, folder) {
    if (!Array.isArray(files) || files.length === 0) return null;
    if (files.length === 1) return files[0];

    const deckKey = `bg_deck_v3_${bgKey}_${folder}`;
    const lastKey = `bg_last_v3_${bgKey}_${folder}`;

    const entryByKey = new Map();
    for (const item of files) {
      const key = getEntryKey(item);
      if (key) entryByKey.set(key, item);
    }
    const validKeys = Array.from(entryByKey.keys());
    if (validKeys.length === 0) return null;

    let deck = [];
    const rawDeck = safeStorageGet(localStorage, deckKey);
    if (rawDeck) {
      try {
        const parsed = JSON.parse(rawDeck);
        if (Array.isArray(parsed)) {
          deck = parsed.filter((k) => entryByKey.has(k));
        }
      } catch {
        deck = [];
      }
    }

    if (deck.length === 0) {
      deck = [...validKeys];
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const lastShown = safeStorageGet(localStorage, lastKey);
      if (lastShown && deck.length > 1 && deck[deck.length - 1] === lastShown) {
        const swapIdx = Math.floor(Math.random() * (deck.length - 1));
        [deck[deck.length - 1], deck[swapIdx]] = [deck[swapIdx], deck[deck.length - 1]];
      }
    }

    const chosenKey = deck.pop();
    safeStorageSet(localStorage, deckKey, JSON.stringify(deck));
    safeStorageSet(localStorage, lastKey, chosenKey);

    return entryByKey.get(chosenKey) || null;
  }

  function removeFromDeck(bgKey, folder, badKey) {
    const deckKey = `bg_deck_v3_${bgKey}_${folder}`;
    const raw = safeStorageGet(localStorage, deckKey);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        safeStorageSet(localStorage, deckKey, JSON.stringify(parsed.filter((k) => k !== badKey)));
      }
    } catch {
      /* ignore */
    }
  }

  function measureLuminance(sourceEl) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(sourceEl, 0, 0, 16, 16);
      const { data } = ctx.getImageData(0, 0, 16, 16);
      let total = 0;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha < 12) continue;
        total += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        count += 1;
      }
      if (count === 0) return null;
      return Math.round(total / count);
    } catch {
      return null;
    }
  }

  function getMediaElements() {
    const layer = document.querySelector('.wallpaper-layer');
    const imgEl = document.getElementById('wallpaper-img') || document.querySelector('.wallpaper-layer__img');
    const legacyBg = document.getElementById('theme-bg');
    let videoEl = document.getElementById('wallpaper-video') || document.getElementById('theme-bg-video');
    return { layer, imgEl, legacyBg, videoEl };
  }

  function syncLegacyBg(url) {
    const legacyBg = document.getElementById('theme-bg');
    if (legacyBg) {
      if (url) {
        const cssUrl = `url("${url}")`;
        legacyBg.style.setProperty('background-image', cssUrl, 'important');
        document.documentElement.style.setProperty('--theme-bg-image', cssUrl, 'important');
        document.body?.style.setProperty('--theme-bg-image', cssUrl, 'important');
      } else {
        legacyBg.style.removeProperty('background-image');
      }
    }
  }

  function hideAllWallpaperMedia() {
    const { imgEl, legacyBg, videoEl } = getMediaElements();
    if (imgEl) {
      imgEl.classList.remove('is-loaded');
      imgEl.style.display = 'none';
      imgEl.removeAttribute('src');
    }
    if (videoEl) {
      videoEl.pause();
      videoEl.classList.remove('is-loaded');
      videoEl.style.display = 'none';
      videoEl.removeAttribute('src');
    }
    if (legacyBg) {
      legacyBg.style.display = 'none';
      legacyBg.style.removeProperty('background-image');
    }
  }

  function applyNoneMode() {
    loadToken += 1;
    state.bgKey = 'none';
    state.currentFile = null;
    state.currentUrl = null;
    state.isVideo = false;
    state.isCanonical = false;
    state.luminance = null;
    state.measuredTone = 'dark';
    hideAllWallpaperMedia();
    applyToneAttributes();
    dispatchChange();
  }

  function ensureVideoElement(layer, legacyBg) {
    const existing = document.getElementById('wallpaper-video') || document.getElementById('theme-bg-video');
    if (existing) return existing;
    const host = layer || legacyBg;
    if (!host) return null;
    const video = document.createElement('video');
    video.id = 'wallpaper-video';
    video.className = 'wallpaper-layer__img wallpaper-layer__video';
    video.autoplay = true;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('aria-hidden', 'true');
    host.insertBefore(video, host.firstChild);
    return video;
  }

  function applyCanonicalFallback(bgKey, support, token) {
    const fallback = CANONICAL_FALLBACKS[bgKey] || CANONICAL_FALLBACKS.landing;
    const url = support?.avif ? fallback.avif : (support?.webp ? fallback.webp : fallback.orig);
    const { imgEl, videoEl } = getMediaElements();

    if (videoEl) {
      videoEl.pause();
      videoEl.style.display = 'none';
      videoEl.removeAttribute('src');
    }

    state.currentFile = fallback.orig.split('/').pop();
    state.currentUrl = url;
    state.isVideo = false;
    state.isCanonical = true;

    if (!imgEl) {
      syncLegacyBg(url);
      applyToneAttributes();
      dispatchChange();
      return;
    }

    imgEl.style.display = '';
    imgEl.classList.remove('is-loaded');
    imgEl.onload = () => {
      if (token !== loadToken) return;
      imgEl.classList.add('is-loaded');
      const lum = measureLuminance(imgEl);
      state.luminance = lum;
      state.measuredTone = luminanceToTone(lum);
      syncLegacyBg(url);
      applyToneAttributes();
      dispatchChange();
    };
    imgEl.onerror = () => {
      if (token !== loadToken) return;
      applyToneAttributes();
      dispatchChange();
    };
    imgEl.src = url;
  }

  function applyEntryToDOM(bgKey, folder, entry, remainingFiles, support, token) {
    if (token !== loadToken) return;
    if (!entry) {
      applyCanonicalFallback(bgKey, support, token);
      return;
    }

    const fileKey = getEntryKey(entry);
    const { layer, imgEl, legacyBg } = getMediaElements();

    if (isVideoFile(fileKey)) {
      const videoUrl = formatBgTierUrl(bgKey, folder, 'original', fileKey);
      const videoEl = ensureVideoElement(layer, legacyBg);
      if (!videoEl) {
        applyCanonicalFallback(bgKey, support, token);
        return;
      }

      if (imgEl) {
        imgEl.classList.remove('is-loaded');
        imgEl.style.display = 'none';
      }

      state.folder = folder;
      state.currentFile = fileKey;
      state.currentUrl = videoUrl;
      state.isVideo = true;
      state.isCanonical = false;

      videoEl.onloadeddata = () => {
        if (token !== loadToken) return;
        videoEl.style.display = 'block';
        videoEl.classList.add('is-loaded');
        syncLegacyBg('');
        const lum = measureLuminance(videoEl);
        state.luminance = lum;
        state.measuredTone = luminanceToTone(lum);
        applyToneAttributes();
        dispatchChange();
        const playPromise = videoEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      };

      videoEl.onerror = () => {
        if (token !== loadToken) return;
        removeFromDeck(bgKey, folder, fileKey);
        const rest = remainingFiles.filter((f) => getEntryKey(f) !== fileKey);
        const nextEntry = drawFromDeck(rest, bgKey, folder);
        applyEntryToDOM(bgKey, folder, nextEntry, rest, support, token);
      };

      videoEl.src = videoUrl;
      videoEl.load();
      return;
    }

    const videoEl = document.getElementById('wallpaper-video') || document.getElementById('theme-bg-video');
    if (videoEl) {
      videoEl.pause();
      videoEl.classList.remove('is-loaded');
      videoEl.style.display = 'none';
      videoEl.removeAttribute('src');
    }

    const candidates = getBgCandidates(bgKey, folder, entry, support);
    let idx = 0;

    function tryCandidate() {
      if (token !== loadToken) return;
      if (idx >= candidates.length) {
        removeFromDeck(bgKey, folder, fileKey);
        const rest = remainingFiles.filter((f) => getEntryKey(f) !== fileKey);
        const nextEntry = drawFromDeck(rest, bgKey, folder);
        applyEntryToDOM(bgKey, folder, nextEntry, rest, support, token);
        return;
      }

      const url = candidates[idx++];
      state.folder = folder;
      state.currentFile = fileKey;
      state.currentUrl = url;
      state.isVideo = false;
      state.isCanonical = false;

      if (!imgEl) {
        const probe = new Image();
        probe.onload = () => {
          if (token !== loadToken) return;
          const lum = measureLuminance(probe);
          state.luminance = lum;
          state.measuredTone = luminanceToTone(lum);
          syncLegacyBg(url);
          applyToneAttributes();
          dispatchChange();
        };
        probe.onerror = tryCandidate;
        probe.src = url;
        return;
      }

      imgEl.style.display = '';
      imgEl.classList.remove('is-loaded');
      imgEl.onload = () => {
        if (token !== loadToken) return;
        imgEl.classList.add('is-loaded');
        const lum = measureLuminance(imgEl);
        state.luminance = lum;
        state.measuredTone = luminanceToTone(lum);
        syncLegacyBg(url);
        applyToneAttributes();
        dispatchChange();
      };
      imgEl.onerror = tryCandidate;
      imgEl.src = url;
    }

    tryCandidate();
  }

  function readCachedManifest() {
    if (manifestCache) return manifestCache;
    const raw = safeStorageGet(localStorage, MANIFEST_CACHE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        manifestCache = parsed;
        return parsed;
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  async function loadAndApply({ forceNext = false } = {}) {
    const bgKey = resolveBgKey();
    state.bgKey = bgKey;

    if (bgKey === 'none') {
      applyNoneMode();
      return getState();
    }

    const token = ++loadToken;
    const support = await detectImageFormatSupport();
    if (token !== loadToken) return getState();

    const cached = readCachedManifest();
    let appliedFromCache = false;

    if (cached && cached[bgKey]) {
      const { folder, files } = selectPool(cached[bgKey]);
      state.folder = folder;
      if (files.length > 0) {
        const chosen = drawFromDeck(files, bgKey, folder);
        if (chosen) {
          appliedFromCache = true;
          applyEntryToDOM(bgKey, folder, chosen, files, support, token);
        }
      }
    }

    if (!appliedFromCache && !forceNext) {
      applyCanonicalFallback(bgKey, support, token);
    }

    if (typeof fetch === 'function') {
      fetch(`${MANIFEST_URL}?t=${Date.now()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((remoteManifest) => {
          if (!remoteManifest || typeof remoteManifest !== 'object') return;
          manifestCache = remoteManifest;
          safeStorageSet(localStorage, MANIFEST_CACHE_KEY, JSON.stringify(remoteManifest));

          if (token !== loadToken || state.bgKey === 'none') return;
          const pageManifest = remoteManifest[bgKey];
          const { folder, files } = selectPool(pageManifest);
          if (files.length === 0) return;

          const currentInManifest = files.some((item) => getEntryKey(item) === state.currentFile);
          if (state.isCanonical || !appliedFromCache || (state.currentFile && !currentInManifest)) {
            const chosen = drawFromDeck(files, bgKey, folder);
            if (chosen) {
              applyEntryToDOM(bgKey, folder, chosen, files, support, token);
            }
          }
        })
        .catch(() => {});
    }

    return getState();
  }

  function next() {
    if (resolveBgKey() === 'none') return Promise.resolve(getState());
    return loadAndApply({ forceNext: true });
  }

  function setTone(mode) {
    if (!TONE_MODES.includes(mode)) return getState();
    safeStorageSet(localStorage, TONE_STORAGE_KEY, mode);
    applyToneAttributes();
    dispatchChange();
    return getState();
  }

  function cycleTone() {
    const current = getSavedToneMode();
    const list = state.bgKey === 'none' ? CONCRETE_TONES : TONE_MODES;
    const idx = list.indexOf(current);
    const nextMode = list[(idx + 1) % list.length];
    return setTone(nextMode);
  }

  function init() {
    if (initialized) return;
    const hasLayer = Boolean(
      document.getElementById('wallpaper-img') ||
      document.querySelector('.wallpaper-layer') ||
      document.getElementById('theme-bg-layer')
    );
    if (!document.body || !hasLayer) {
      return;
    }
    initialized = true;
    applyToneAttributes();
    loadAndApply();
  }

  // Apply initial tone immediately to avoid FOUC before DOMContentLoaded
  applyToneAttributes();

  window.WebglossBG = {
    next,
    cycleTone,
    setTone,
    getState
  };

  document.addEventListener('webgloss:layout-ready', () => {
    if (!initialized) {
      init();
      return;
    }
    if (state.bgKey === 'none') {
      hideAllWallpaperMedia();
      applyToneAttributes();
      return;
    }
    const { imgEl } = getMediaElements();
    if (imgEl && !imgEl.getAttribute('src') && state.currentUrl && !state.isVideo) {
      imgEl.style.display = '';
      imgEl.src = state.currentUrl;
      imgEl.classList.add('is-loaded');
    } else if (!state.currentUrl) {
      loadAndApply();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
