/**
 * @file 清爽模式自适应与自定义布局尺寸计算
 *
 * 设计约定：
 * 1. 自适应以「不开启直接显示成绩分析」的标准清爽界面为唯一基准，纯按当前视口宽高 (vw, vh) 计算。
 * 2. 桌面端同时约束宽度与高度，界面尺寸缩放同步调整内容宽度 (--uc-shell-w) 与垂直密度 (--uc-row-h / --uc-scale)。
 * 3. 自适应结果一旦按当前视口尺寸确定即锁定，不随异步数据加载、切换成绩分析选项卡、开启直接显示成绩分析或切换 Tab 抖动；
 *    仅在视口尺寸真正改变或用户主动调整尺寸设置时重新计算。
 */

export const CLEAN_SIZE_KEY = 'urppp_clean_size_v1';

export const CLEAN_SIZE_LIMITS = Object.freeze({
  uiScale: Object.freeze({ min: 65, max: 125, fallback: 100 }),
  topBar: Object.freeze({ min: 42, max: 76, desktopDefault: 56, mobileDefault: 50 }),
  tabBar: Object.freeze({ min: 50, max: 82, default: 60 }),
  desktopBase: Object.freeze({
    width: 1480,
    fixedH: 124,
    scaledH: 774,
    rowH: 52,
    autoMinScale: 0.65,
    autoMaxScale: 1.12,
  }),
  mobileBase: Object.freeze({
    refWidth: 375,
    tabletWidth: 580,
    homeFixedH: 122,
    homeScaledH: 622,
    schedFixedH: 56,
    schedScaledH: 500,
    rowH: 38,
    autoMinScale: 0.68,
    autoMaxScale: 1.10,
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
} = {}) {
  const viewportW = Math.max(280, Math.round(Number(vw) || 1440));
  const viewportH = Math.max(320, Math.round(Number(vh) || 820));
  const mobile = typeof isMobile === 'boolean' ? isMobile : viewportW <= 900;
  const cfg = normalizeCleanSizeSettings(settings);
  const dBase = CLEAN_SIZE_LIMITS.desktopBase;
  const mBase = CLEAN_SIZE_LIMITS.mobileBase;

  let topH;
  let tabH;
  let rowH;
  let scale;
  let uiScale;
  let shellW;

  if (!mobile) {
    if (cfg.autoFit) {
      topH = viewportH < 680 ? 44 : (viewportH < 780 ? 48 : (viewportH < 880 ? 52 : (viewportH < 980 ? 56 : 60)));
      const availH = Math.max(320, viewportH - topH);
      const availW = Math.max(320, viewportW - 24);
      const scaleH = (availH - dBase.fixedH) / dBase.scaledH;
      const scaleW = availW / dBase.width;
      const rawScale = clamp(Math.min(scaleH, scaleW), dBase.autoMinScale, dBase.autoMaxScale);
      uiScale = clampInt(Math.floor(rawScale * 100), Math.round(dBase.autoMinScale * 100), Math.round(dBase.autoMaxScale * 100));
      scale = uiScale / 100;
      rowH = clampInt(Math.floor(dBase.rowH * scale), 26, 60);
      shellW = clampInt(Math.round(dBase.width * scale), 760, Math.min(Math.round(dBase.width * dBase.autoMaxScale), availW));
      tabH = CLEAN_SIZE_LIMITS.tabBar.default;
    } else {
      uiScale = cfg.uiScale;
      scale = uiScale / 100;
      rowH = clampInt(Math.round(dBase.rowH * scale), 26, 68);
      shellW = clampInt(Math.round(dBase.width * scale), 760, Math.round(dBase.width * (CLEAN_SIZE_LIMITS.uiScale.max / 100)));
      topH = cfg.topBar > 0
        ? clampInt(cfg.topBar, CLEAN_SIZE_LIMITS.topBar.min, CLEAN_SIZE_LIMITS.topBar.max)
        : clampInt(Math.round(CLEAN_SIZE_LIMITS.topBar.desktopDefault * clamp(scale, 0.85, 1.15)), CLEAN_SIZE_LIMITS.topBar.min, CLEAN_SIZE_LIMITS.topBar.max);
      tabH = cfg.tabBar > 0
        ? clampInt(cfg.tabBar, CLEAN_SIZE_LIMITS.tabBar.min, CLEAN_SIZE_LIMITS.tabBar.max)
        : CLEAN_SIZE_LIMITS.tabBar.default;
    }
  } else {
    const isTablet = viewportW > 540;
    if (cfg.autoFit) {
      topH = viewportH < 640 ? 44 : (viewportH < 760 ? 48 : 52);
      tabH = viewportH < 640 ? 54 : (viewportH < 760 ? 58 : 62);
      const availH = Math.max(300, viewportH - topH - tabH);
      const widthCap = viewportW < mBase.refWidth ? (viewportW / mBase.refWidth) : mBase.autoMaxScale;
      const fitHomeScale = (availH - mBase.homeFixedH) / mBase.homeScaledH;
      const fitSchedScale = (availH - mBase.schedFixedH) / mBase.schedScaledH;
      let rawScale;
      if (fitHomeScale >= mBase.autoMinScale) {
        rawScale = clamp(Math.min(fitHomeScale, widthCap), mBase.autoMinScale, mBase.autoMaxScale);
      } else {
        rawScale = clamp(Math.min(fitSchedScale, widthCap), mBase.autoMinScale, 0.92);
      }
      uiScale = clampInt(Math.floor(rawScale * 100), Math.round(mBase.autoMinScale * 100), Math.round(mBase.autoMaxScale * 100));
      scale = uiScale / 100;
      rowH = clampInt(Math.floor(mBase.rowH * scale), 26, 46);
      shellW = isTablet ? clampInt(Math.round(mBase.tabletWidth * scale), 420, Math.max(420, viewportW - 24)) : 0;
    } else {
      uiScale = cfg.uiScale;
      scale = uiScale / 100;
      rowH = clampInt(Math.round(mBase.rowH * scale), 24, 52);
      topH = cfg.topBar > 0
        ? clampInt(cfg.topBar, CLEAN_SIZE_LIMITS.topBar.min, CLEAN_SIZE_LIMITS.topBar.max)
        : CLEAN_SIZE_LIMITS.topBar.mobileDefault;
      tabH = cfg.tabBar > 0
        ? clampInt(cfg.tabBar, CLEAN_SIZE_LIMITS.tabBar.min, CLEAN_SIZE_LIMITS.tabBar.max)
        : CLEAN_SIZE_LIMITS.tabBar.default;
      shellW = isTablet
        ? clampInt(Math.round(mBase.tabletWidth * scale), 380, Math.round(mBase.tabletWidth * (CLEAN_SIZE_LIMITS.uiScale.max / 100)))
        : (uiScale < 100 ? clampInt(Math.round(viewportW * clamp(scale, 0.78, 1)), 296, viewportW) : 0);
    }
  }

  const baseTopH = mobile ? CLEAN_SIZE_LIMITS.topBar.mobileDefault : CLEAN_SIZE_LIMITS.topBar.desktopDefault;
  const topScale = Number(clamp(topH / baseTopH, 0.78, 1.30).toFixed(3));
  const tabIco = clampInt(Math.round(tabH * 0.36), 18, 26);
  const tabFs = clampInt(Math.round(tabH * 0.185), 10, 13);

  return {
    vw: viewportW,
    vh: viewportH,
    isMobile: mobile,
    autoFit: cfg.autoFit,
    uiScale,
    scale: Number(scale.toFixed(3)),
    shellW,
    rowH,
    topH,
    topScale,
    tabH,
    tabIco,
    tabFs,
  };
}

export function applyCleanLayoutVars(rootEl, metrics, doc) {
  if (!metrics) return;
  if (rootEl && rootEl.style && typeof rootEl.style.setProperty === 'function') {
    rootEl.style.setProperty('--uc-top-h', `${metrics.topH}px`);
    rootEl.style.setProperty('--uc-top-scale', String(metrics.topScale || 1));
    rootEl.style.setProperty('--uc-tabbar-h', `${metrics.tabH}px`);
    rootEl.style.setProperty('--uc-tab-ico', `${metrics.tabIco}px`);
    rootEl.style.setProperty('--uc-tab-fs', `${metrics.tabFs}px`);
    rootEl.style.setProperty('--uc-row-h', `${metrics.rowH}px`);
    rootEl.style.setProperty('--uc-scale', String(metrics.scale));
    rootEl.style.setProperty('--uc-shell-w', metrics.shellW > 0 ? `${metrics.shellW}px` : '100%');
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

function isEditableFocused(doc) {
  try {
    const active = doc && doc.activeElement;
    if (!active || !active.tagName) return false;
    const tag = String(active.tagName).toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!active.isContentEditable;
  } catch (_) {
    return false;
  }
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
  let lockedKey = '';
  let resizeRaf = 0;

  function readSettings() {
    try { return normalizeCleanSizeSettings(typeof read === 'function' ? read() : null); } catch (_) { return { ...DEFAULT_CLEAN_SIZE_SETTINGS }; }
  }

  function writeSettings(next) {
    const normalized = normalizeCleanSizeSettings(next);
    try { if (typeof write === 'function') write(normalized); } catch (_) { /* ignore */ }
    return normalized;
  }

  function getViewport() {
    const vw = Math.max(280, Math.round((win && win.innerWidth) || (doc && doc.documentElement && doc.documentElement.clientWidth) || 1440));
    const vh = Math.max(320, Math.round((win && win.innerHeight) || (doc && doc.documentElement && doc.documentElement.clientHeight) || 820));
    return { vw, vh, isMobile: vw <= 900 };
  }

  function settingsKey(vp, settings) {
    return `${vp.vw}x${vp.vh}:${vp.isMobile ? 1 : 0}:${settings.autoFit ? 'A' : `M${settings.uiScale}_${settings.topBar}_${settings.tabBar}`}`;
  }

  function syncPanel(panelOverride) {
    const panel = panelOverride || (doc && doc.getElementById ? doc.getElementById('urppp-settings-panel') : null);
    if (!panel || typeof panel.querySelector !== 'function') return;
    const settings = readSettings();
    const vp = getViewport();
    const key = settingsKey(vp, settings);
    const metrics = (lastMetrics && lockedKey === key)
      ? lastMetrics
      : computeCleanLayoutMetrics({ vw: vp.vw, vh: vp.vh, isMobile: vp.isMobile, settings });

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

  function syncLayout({ force = false } = {}) {
    const settings = readSettings();
    const vp = getViewport();
    const root = typeof getRoot === 'function' ? getRoot() : null;
    const nextKey = settingsKey(vp, settings);

    // 同一视口与配置下自适应尺寸已锁定，不再重复改写
    if (!force && lastMetrics && lockedKey === nextKey) {
      if (root && (!root.dataset || root.dataset.ucSized !== '1')) {
        applyCleanLayoutVars(root, lastMetrics, doc);
      }
      return lastMetrics;
    }

    const metrics = computeCleanLayoutMetrics({
      vw: vp.vw,
      vh: vp.vh,
      isMobile: vp.isMobile,
      settings,
    });
    lastMetrics = metrics;
    lockedKey = nextKey;

    if (root) {
      applyCleanLayoutVars(root, metrics, doc);
      if (typeof onSidebarSync === 'function') {
        try { onSidebarSync(); } catch (_) { /* ignore */ }
      }
    }
    syncPanel();
    return metrics;
  }

  function ensureResizeBound() {
    if (!win || typeof win.addEventListener !== 'function' || win.__urpppCleanSizeResizeBound) return;
    win.__urpppCleanSizeResizeBound = true;
    win.addEventListener('resize', () => {
      if (resizeRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(resizeRaf);
      const run = () => {
        resizeRaf = 0;
        const vp = getViewport();
        // 移动端软键盘弹起只压低 vh 而 vw 未变时，不打断已锁定的自适应尺寸
        if (vp.isMobile && lastMetrics && lastMetrics.isMobile && lastMetrics.vw === vp.vw && vp.vh < lastMetrics.vh) {
          const root = typeof getRoot === 'function' ? getRoot() : null;
          const modalOpen = !!(root && typeof root.querySelector === 'function' && root.querySelector('.uc-modal.open'));
          if (modalOpen || isEditableFocused(doc)) return;
        }
        const root = typeof getRoot === 'function' ? getRoot() : null;
        const panel = doc && doc.getElementById ? doc.getElementById('urppp-settings-panel') : null;
        const rootOpen = !!(root && root.classList && root.classList.contains('open'));
        const panelOpen = !!(panel && panel.classList && panel.classList.contains('open'));
        if (rootOpen) syncLayout();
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
      syncLayout({ force: true });
    };

    const autoBtn = panel.querySelector('#urppp-clean-size-auto');
    if (autoBtn && !autoBtn.__urpppBound) {
      autoBtn.__urpppBound = true;
      autoBtn.addEventListener('click', () => {
        const prev = readSettings();
        if (prev.autoFit) {
          commitManualPatch({});
        } else {
          writeSettings(Object.assign({}, prev, { autoFit: true }));
          syncLayout({ force: true });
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
