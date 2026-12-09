/**
 * @file 清爽模式自适应与自定义布局尺寸计算
 */

export const CLEAN_SIZE_KEY = 'urppp_clean_size_v1';

export const CLEAN_SIZE_LIMITS = Object.freeze({
  uiScale: Object.freeze({ min: 70, max: 125, fallback: 100 }),
  topBar: Object.freeze({ min: 42, max: 76, desktopDefault: 56, mobileDefault: 50 }),
  tabBar: Object.freeze({ min: 50, max: 82, default: 60 }),
  rowH: Object.freeze({
    desktopMin: 26,
    desktopMax: 56,
    desktopBase: 52,
    mobileMin: 26,
    mobileMax: 46,
    mobileBase: 38,
  }),
});

export const DEFAULT_CLEAN_SIZE_SETTINGS = Object.freeze({
  autoFit: true,
  uiScale: 100,
  topBar: 0,
  tabBar: 0,
});

function clamp(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function clampInt(value, min, max) {
  return Math.round(clamp(value, min, max));
}

export function normalizeCleanSizeSettings(raw) {
  let obj = raw;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch (_) { obj = null; }
  }
  if (!obj || typeof obj !== 'object') {
    return { ...DEFAULT_CLEAN_SIZE_SETTINGS };
  }
  const autoFit = typeof obj.autoFit === 'boolean' ? obj.autoFit : true;
  const rawScale = Number(obj.uiScale);
  const uiScale = Number.isFinite(rawScale) && rawScale > 0
    ? clampInt(rawScale, CLEAN_SIZE_LIMITS.uiScale.min, CLEAN_SIZE_LIMITS.uiScale.max)
    : CLEAN_SIZE_LIMITS.uiScale.fallback;
  const rawTop = Number(obj.topBar);
  const topBar = Number.isFinite(rawTop) && rawTop > 0
    ? clampInt(rawTop, CLEAN_SIZE_LIMITS.topBar.min, CLEAN_SIZE_LIMITS.topBar.max)
    : 0;
  const rawTab = Number(obj.tabBar);
  const tabBar = Number.isFinite(rawTab) && rawTab > 0
    ? clampInt(rawTab, CLEAN_SIZE_LIMITS.tabBar.min, CLEAN_SIZE_LIMITS.tabBar.max)
    : 0;
  return { autoFit, uiScale, topBar, tabBar };
}

export function computeCleanLayoutMetrics({
  vw = 1440,
  vh = 820,
  isMobile,
  settings,
  measured,
} = {}) {
  const viewportW = Math.max(280, Number(vw) || 1440);
  const viewportH = Math.max(320, Number(vh) || 820);
  const mobile = typeof isMobile === 'boolean' ? isMobile : viewportW <= 900;
  const cfg = normalizeCleanSizeSettings(settings);
  const m = measured && typeof measured === 'object' ? measured : null;

  let topH;
  let tabH;
  let rowH;
  let scale;
  let uiScale;

  if (!mobile) {
    if (cfg.autoFit) {
      topH = viewportH < 700 ? 46 : (viewportH < 820 ? 50 : (viewportH < 940 ? 54 : 58));
      const availH = Math.max(320, viewportH - topH);
      const leftOverhead = m && Number.isFinite(m.leftOverhead) && m.leftOverhead > 80
        ? m.leftOverhead
        : (viewportH < 740 ? 196 : 216);
      const rawRowH = Math.floor((availH - leftOverhead - 2) / 12);
      rowH = clampInt(rawRowH, CLEAN_SIZE_LIMITS.rowH.desktopMin, CLEAN_SIZE_LIMITS.rowH.desktopMax);
      let nextScale = clamp(rowH / CLEAN_SIZE_LIMITS.rowH.desktopBase, 0.72, 1.12);
      if (m && Number.isFinite(m.rightHeight) && m.rightHeight > availH - 2 && Number.isFinite(m.currentScale) && m.currentScale > 0) {
        const rightFitScale = clamp(m.currentScale * ((availH - 6) / m.rightHeight), 0.72, nextScale);
        nextScale = Math.min(nextScale, rightFitScale);
      }
      scale = nextScale;
      uiScale = clampInt(Math.round(scale * 100), 72, 112);
      tabH = CLEAN_SIZE_LIMITS.tabBar.default;
    } else {
      uiScale = cfg.uiScale;
      scale = uiScale / 100;
      rowH = clampInt(Math.round(CLEAN_SIZE_LIMITS.rowH.desktopBase * scale), 26, 68);
      topH = cfg.topBar > 0
        ? clampInt(cfg.topBar, CLEAN_SIZE_LIMITS.topBar.min, CLEAN_SIZE_LIMITS.topBar.max)
        : clampInt(Math.round(CLEAN_SIZE_LIMITS.topBar.desktopDefault * clamp(scale, 0.85, 1.15)), CLEAN_SIZE_LIMITS.topBar.min, CLEAN_SIZE_LIMITS.topBar.max);
      tabH = cfg.tabBar > 0
        ? clampInt(cfg.tabBar, CLEAN_SIZE_LIMITS.tabBar.min, CLEAN_SIZE_LIMITS.tabBar.max)
        : CLEAN_SIZE_LIMITS.tabBar.default;
    }
  } else {
    if (cfg.autoFit) {
      topH = viewportH < 640 ? 44 : (viewportH < 760 ? 48 : 52);
      tabH = viewportH < 640 ? 54 : (viewportH < 760 ? 58 : 62);
      const availH = Math.max(300, viewportH - topH - tabH);
      const homeOverhead = m && Number.isFinite(m.mobileHomeOverhead) && m.mobileHomeOverhead > 90
        ? m.mobileHomeOverhead
        : 206;
      const schedOverhead = m && Number.isFinite(m.mobileSchedOverhead) && m.mobileSchedOverhead > 40
        ? m.mobileSchedOverhead
        : 86;
      const fitAllRowH = Math.floor((availH - homeOverhead - 2) / 12);
      const fitSchedRowH = Math.floor((availH - schedOverhead - 2) / 12);
      if (fitAllRowH >= 28) {
        rowH = clampInt(fitAllRowH, 28, CLEAN_SIZE_LIMITS.rowH.mobileMax);
      } else {
        rowH = clampInt(fitSchedRowH, CLEAN_SIZE_LIMITS.rowH.mobileMin, 42);
      }
      scale = clamp(rowH / CLEAN_SIZE_LIMITS.rowH.mobileBase, 0.74, 1.12);
      uiScale = clampInt(Math.round(scale * 100), 74, 112);
    } else {
      uiScale = cfg.uiScale;
      scale = uiScale / 100;
      rowH = clampInt(Math.round(CLEAN_SIZE_LIMITS.rowH.mobileBase * scale), 24, 54);
      topH = cfg.topBar > 0
        ? clampInt(cfg.topBar, CLEAN_SIZE_LIMITS.topBar.min, CLEAN_SIZE_LIMITS.topBar.max)
        : CLEAN_SIZE_LIMITS.topBar.mobileDefault;
      tabH = cfg.tabBar > 0
        ? clampInt(cfg.tabBar, CLEAN_SIZE_LIMITS.tabBar.min, CLEAN_SIZE_LIMITS.tabBar.max)
        : CLEAN_SIZE_LIMITS.tabBar.default;
    }
  }

  const tabIco = clampInt(Math.round(tabH * 0.36), 18, 26);
  const tabFs = clampInt(Math.round(tabH * 0.185), 10, 13);

  return {
    isMobile: mobile,
    autoFit: cfg.autoFit,
    uiScale,
    scale: Number(scale.toFixed(3)),
    rowH,
    topH,
    tabH,
    tabIco,
    tabFs,
  };
}

export function measureCleanLayoutOverhead(rootEl, isMobile) {
  if (!rootEl || typeof rootEl.querySelector !== 'function') return null;
  const shell = rootEl.querySelector('.uc-shell');
  if (!shell) return null;
  let shellPadY = 0;
  try {
    if (typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(shell);
      shellPadY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    }
  } catch (_) { /* ignore */ }

  const dayCol = rootEl.querySelector('.uc-day-col');
  const dayH = dayCol ? Number(dayCol.offsetHeight) || 0 : 0;
  if (!dayH) return null;

  if (!isMobile) {
    const leftCol = rootEl.querySelector('.uc-desktop > .uc-col:first-child');
    const rightCol = rootEl.querySelector('.uc-desktop > .uc-col:last-child');
    const leftH = leftCol ? Number(leftCol.offsetHeight) || 0 : 0;
    if (!leftH) return null;
    const rightH = rightCol ? (Number(rightCol.offsetHeight) || 0) + shellPadY : 0;
    const rawScale = rootEl.style && typeof rootEl.style.getPropertyValue === 'function'
      ? parseFloat(rootEl.style.getPropertyValue('--uc-scale'))
      : NaN;
    return {
      leftOverhead: Math.max(0, leftH - dayH) + shellPadY,
      rightHeight: rightH,
      currentScale: Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1,
    };
  }

  const mobileWrap = rootEl.querySelector('.uc-mobile');
  const mobileH = mobileWrap ? Number(mobileWrap.offsetHeight) || 0 : 0;
  if (!mobileH) return null;
  const schedCard = dayCol && typeof dayCol.closest === 'function' ? dayCol.closest('.uc-card') : null;
  const schedCardH = schedCard ? Number(schedCard.offsetHeight) || 0 : 0;
  return {
    mobileHomeOverhead: Math.max(0, mobileH - dayH) + shellPadY,
    mobileSchedOverhead: schedCardH > dayH ? (schedCardH - dayH) + shellPadY : 86,
  };
}

export function applyCleanLayoutVars(rootEl, metrics, doc) {
  if (!metrics) return;
  if (rootEl && rootEl.style && typeof rootEl.style.setProperty === 'function') {
    rootEl.style.setProperty('--uc-top-h', `${metrics.topH}px`);
    rootEl.style.setProperty('--uc-tabbar-h', `${metrics.tabH}px`);
    rootEl.style.setProperty('--uc-tab-ico', `${metrics.tabIco}px`);
    rootEl.style.setProperty('--uc-tab-fs', `${metrics.tabFs}px`);
    rootEl.style.setProperty('--uc-row-h', `${metrics.rowH}px`);
    rootEl.style.setProperty('--uc-scale', String(metrics.scale));
    if (rootEl.dataset) rootEl.dataset.ucSized = '1';
    if (typeof rootEl.querySelector === 'function') {
      const weekEl = rootEl.querySelector('.uc-week');
      if (weekEl && typeof weekEl.setAttribute === 'function') {
        weekEl.setAttribute('data-row', String(metrics.rowH));
      }
    }
  }
  const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
  if (targetDoc && targetDoc.documentElement && targetDoc.documentElement.style && typeof targetDoc.documentElement.style.setProperty === 'function') {
    targetDoc.documentElement.style.setProperty('--uc-top-h', `${metrics.topH}px`);
  }
}

function setSliderFill(input) {
  if (!input || !input.style) return;
  const min = Number(input.min);
  const max = Number(input.max);
  const val = Number(input.value);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min || !Number.isFinite(val)) return;
  const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
  input.style.setProperty('--urppp-range-pct', `${pct.toFixed(1)}%`);
}

export function createCleanSizeController({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  read,
  write,
  getRoot,
  onSidebarSync,
} = {}) {
  let lastMetrics = null;
  let refineRaf = 0;
  let resizeRaf = 0;
  let cachedMeasure = null;

  function readSettings() {
    try { return normalizeCleanSizeSettings(typeof read === 'function' ? read() : null); } catch (_) { return { ...DEFAULT_CLEAN_SIZE_SETTINGS }; }
  }

  function writeSettings(next) {
    const normalized = normalizeCleanSizeSettings(next);
    try { if (typeof write === 'function') write(normalized); } catch (_) { /* ignore */ }
    return normalized;
  }

  function getViewport() {
    const vw = Math.max(280, (win && win.innerWidth) || (doc && doc.documentElement && doc.documentElement.clientWidth) || 1440);
    const vh = Math.max(320, (win && win.innerHeight) || (doc && doc.documentElement && doc.documentElement.clientHeight) || 820);
    return { vw, vh, isMobile: vw <= 900 };
  }

  function resolveMeasured(root, vp, allowMeasure) {
    if (!allowMeasure || !root) return null;
    const fresh = measureCleanLayoutOverhead(root, vp.isMobile);
    if (fresh) {
      cachedMeasure = { key: `${vp.vw}x${vp.vh}:${vp.isMobile ? 1 : 0}`, data: fresh };
      return fresh;
    }
    if (cachedMeasure && cachedMeasure.key === `${vp.vw}x${vp.vh}:${vp.isMobile ? 1 : 0}`) {
      return cachedMeasure.data;
    }
    return null;
  }

  function syncPanel(panelOverride) {
    const panel = panelOverride || (doc && doc.getElementById ? doc.getElementById('urppp-settings-panel') : null);
    if (!panel || typeof panel.querySelector !== 'function') return;
    const settings = readSettings();
    const vp = getViewport();
    const root = typeof getRoot === 'function' ? getRoot() : null;
    const isRootOpen = !!(root && root.classList && root.classList.contains('open'));
    const metrics = lastMetrics && lastMetrics.isMobile === vp.isMobile && lastMetrics.autoFit === settings.autoFit
      ? lastMetrics
      : computeCleanLayoutMetrics({ vw: vp.vw, vh: vp.vh, isMobile: vp.isMobile, settings, measured: resolveMeasured(root, vp, isRootOpen) });

    const autoBtn = panel.querySelector('#urppp-clean-size-auto');
    if (autoBtn) {
      autoBtn.classList.toggle('ac', settings.autoFit);
      autoBtn.setAttribute('aria-pressed', settings.autoFit ? 'true' : 'false');
      autoBtn.textContent = settings.autoFit ? '自适应屏幕尺寸：开' : '自适应屏幕尺寸：关';
    }
    const slidersWrap = panel.querySelector('#urppp-clean-size-sliders');
    if (slidersWrap && slidersWrap.classList) {
      slidersWrap.classList.toggle('is-auto', settings.autoFit);
    }

    const tabRow = panel.querySelector('#urppp-clean-tab-row');
    if (tabRow) {
      tabRow.hidden = !vp.isMobile;
    }

    const prefix = settings.autoFit ? '自动 ' : '';
    const uiInput = panel.querySelector('#urppp-clean-ui-scale');
    const uiVal = panel.querySelector('#urppp-clean-ui-scale-val');
    if (uiInput) {
      uiInput.value = String(metrics.uiScale);
      setSliderFill(uiInput);
    }
    if (uiVal) uiVal.textContent = `${prefix}${metrics.uiScale}%`;

    const topInput = panel.querySelector('#urppp-clean-top-h');
    const topVal = panel.querySelector('#urppp-clean-top-h-val');
    if (topInput) {
      topInput.value = String(metrics.topH);
      setSliderFill(topInput);
    }
    if (topVal) topVal.textContent = `${prefix}${metrics.topH}px`;

    const tabInput = panel.querySelector('#urppp-clean-tab-h');
    const tabVal = panel.querySelector('#urppp-clean-tab-h-val');
    if (tabInput) {
      tabInput.value = String(metrics.tabH);
      setSliderFill(tabInput);
    }
    if (tabVal) tabVal.textContent = `${prefix}${metrics.tabH}px`;
  }

  function syncLayout({ measure = false, refine = false } = {}) {
    const settings = readSettings();
    const vp = getViewport();
    const root = typeof getRoot === 'function' ? getRoot() : null;
    const isRootOpen = !!(root && root.classList && root.classList.contains('open'));
    const measured = resolveMeasured(root, vp, measure && isRootOpen);
    const metrics = computeCleanLayoutMetrics({
      vw: vp.vw,
      vh: vp.vh,
      isMobile: vp.isMobile,
      settings,
      measured,
    });
    lastMetrics = metrics;
    if (root) {
      applyCleanLayoutVars(root, metrics, doc);
      if (typeof onSidebarSync === 'function') {
        try { onSidebarSync(); } catch (_) { /* ignore */ }
      }
    }
    syncPanel();

    if (refine && settings.autoFit && isRootOpen && typeof requestAnimationFrame === 'function') {
      if (refineRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(refineRaf);
      refineRaf = requestAnimationFrame(() => {
        refineRaf = 0;
        const r = typeof getRoot === 'function' ? getRoot() : null;
        if (!r || !r.classList || !r.classList.contains('open')) return;
        const curSettings = readSettings();
        if (!curSettings.autoFit) return;
        const curVp = getViewport();
        const fresh = measureCleanLayoutOverhead(r, curVp.isMobile);
        if (!fresh) return;
        cachedMeasure = { key: `${curVp.vw}x${curVp.vh}:${curVp.isMobile ? 1 : 0}`, data: fresh };
        const refined = computeCleanLayoutMetrics({
          vw: curVp.vw,
          vh: curVp.vh,
          isMobile: curVp.isMobile,
          settings: curSettings,
          measured: fresh,
        });
        let finalMetrics = refined;
        if (!lastMetrics || Math.abs(finalMetrics.rowH - lastMetrics.rowH) >= 1 || Math.abs(finalMetrics.uiScale - lastMetrics.uiScale) >= 1) {
          applyCleanLayoutVars(r, finalMetrics, doc);
        }
        // 精确收敛校验：若 --uc-scale 回升引起几像素溢出，按实测溢出一次性回退 rowH 至单屏严格容纳
        const shellEl = typeof r.querySelector === 'function' ? r.querySelector('.uc-shell') : null;
        if (shellEl && shellEl.clientHeight > 0 && shellEl.scrollHeight > shellEl.clientHeight + 1) {
          const overflow = shellEl.scrollHeight - shellEl.clientHeight;
          if (!curVp.isMobile || overflow <= 48) {
            const minRow = curVp.isMobile ? CLEAN_SIZE_LIMITS.rowH.mobileMin : CLEAN_SIZE_LIMITS.rowH.desktopMin;
            const baseRow = curVp.isMobile ? CLEAN_SIZE_LIMITS.rowH.mobileBase : CLEAN_SIZE_LIMITS.rowH.desktopBase;
            const minScale = curVp.isMobile ? 0.74 : 0.72;
            const adjRow = clampInt(finalMetrics.rowH - Math.max(1, Math.ceil(overflow / 12)), minRow, finalMetrics.rowH);
            if (adjRow < finalMetrics.rowH) {
              const adjScale = Number(clamp(adjRow / baseRow, minScale, 1.12).toFixed(3));
              finalMetrics = {
                ...finalMetrics,
                rowH: adjRow,
                scale: adjScale,
                uiScale: clampInt(Math.round(adjScale * 100), Math.round(minScale * 100), 112),
              };
              applyCleanLayoutVars(r, finalMetrics, doc);
            }
          }
        }
        lastMetrics = finalMetrics;
        if (typeof onSidebarSync === 'function') {
          try { onSidebarSync(); } catch (_) { /* ignore */ }
        }
        syncPanel();
      });
    }
    return metrics;
  }

  function ensureResizeBound() {
    if (!win || typeof win.addEventListener !== 'function' || win.__urpppCleanSizeResizeBound) return;
    win.__urpppCleanSizeResizeBound = true;
    win.addEventListener('resize', () => {
      if (resizeRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(resizeRaf);
      const run = () => {
        resizeRaf = 0;
        cachedMeasure = null;
        const root = typeof getRoot === 'function' ? getRoot() : null;
        const panel = doc && doc.getElementById ? doc.getElementById('urppp-settings-panel') : null;
        const rootOpen = !!(root && root.classList && root.classList.contains('open'));
        const panelOpen = !!(panel && panel.classList && panel.classList.contains('open'));
        if (rootOpen) syncLayout({ measure: true, refine: true });
        else if (panelOpen) syncPanel(panel);
      };
      if (typeof requestAnimationFrame === 'function') resizeRaf = requestAnimationFrame(run);
      else run();
    }, { passive: true });
  }

  function bind(panel) {
    if (!panel || typeof panel.querySelector !== 'function') return;
    ensureResizeBound();

    const commitManualPatch = (patch) => {
      const prev = readSettings();
      const vp = getViewport();
      const baseMetrics = lastMetrics && lastMetrics.isMobile === vp.isMobile
        ? lastMetrics
        : computeCleanLayoutMetrics({ vw: vp.vw, vh: vp.vh, isMobile: vp.isMobile, settings: prev });
      const base = prev.autoFit
        ? { autoFit: false, uiScale: baseMetrics.uiScale, topBar: baseMetrics.topH, tabBar: baseMetrics.tabH }
        : { ...prev, autoFit: false };
      writeSettings(Object.assign(base, patch));
      syncLayout({ measure: false, refine: false });
    };

    const autoBtn = panel.querySelector('#urppp-clean-size-auto');
    if (autoBtn && !autoBtn.__urpppBound) {
      autoBtn.__urpppBound = true;
      autoBtn.addEventListener('click', () => {
        const prev = readSettings();
        if (prev.autoFit) {
          commitManualPatch({});
        } else {
          cachedMeasure = null;
          writeSettings(Object.assign({}, prev, { autoFit: true }));
          syncLayout({ measure: false, refine: true });
        }
      });
    }

    const bindSlider = (selector, field) => {
      const input = panel.querySelector(selector);
      if (!input || input.__urpppBound) return;
      input.__urpppBound = true;
      input.addEventListener('input', () => {
        setSliderFill(input);
        commitManualPatch({ [field]: Number(input.value) });
      });
    };

    bindSlider('#urppp-clean-ui-scale', 'uiScale');
    bindSlider('#urppp-clean-top-h', 'topBar');
    bindSlider('#urppp-clean-tab-h', 'tabBar');
    syncPanel(panel);
  }

  return {
    bind,
    ensureResizeBound,
    readSettings,
    syncLayout,
    syncPanel,
  };
}

