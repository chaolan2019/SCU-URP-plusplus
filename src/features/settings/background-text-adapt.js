/**
 * @file 区域自适应背景文字控制器：仅作用于直接露在壁纸上的文字节点。
 *
 * 通过逐层检测真实计算样式背景透明度（alpha）与 backdrop-filter 剪枝所有实色/毛玻璃容器
 * （侧边栏、顶栏、弹窗、设置面板、绩点徽章、实色卡片、非透明课程块等），绝不篡改全局
 * CSS 变量 --text，消除样式串染；对直接贴在壁纸上的每个文本/图标节点按视口坐标实时读取
 * 背后局部区域灰度，动态赋予对应灰阶字色。
 */

import {
  blendOver,
  compositeBackgroundColor,
  relativeLuminance,
  resolveGrayscaleInk,
  sampleGridRegionRgb,
} from './background-contrast.js';

const OPAQUE_BG_ALPHA = 0.32;
const TINT_MIN_ALPHA = 0.02;

const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'CANVAS',
  'VIDEO', 'AUDIO', 'IMG', 'IFRAME', 'INPUT', 'TEXTAREA', 'SELECT',
  'OPTION', 'BR', 'HR',
]);

const SKIP_SELECTOR = [
  '#sidebar',
  '#navbar',
  '#urppp-settings-panel',
  '#urppp-settings-mask',
  '#urppp-cal-modal',
  '#urppp-bg-crop',
  '.uc-top',
  '.uc-tabbar',
  '.uc-modal',
  '.uc-mask',
  '.uc-cal-summary',
  '.uc-cal-summary-compact',
  '.uc-gpa',
  '.uc-badge',
  '.modal',
  '.modal-content',
  '.dropdown-menu',
  '.popover',
  '.urppp-bg-video-layer',
  '.urppp-bg-svg-layer',
  '.urppp-sa-chart-wrap',
].join(',');

const SECONDARY_SELECTOR = [
  '.uc-sub',
  '.uc-m span',
  '.uc-lesson i',
  '.uc-week-head .h',
  '.uc-sec-col > div',
  '.urppp-welcome p',
  '.urppp-stat-card .label',
  '.text-muted',
  '.muted',
  '.help-block',
  '.uc-sa-tab:not(.ac)',
  '.fc-day-number',
  'small',
].join(',');

const BORDER_SELECTOR = [
  '.uc-hd',
  '.uc-grid-cell',
  '.uc-score-pane',
  '.uc-svc',
  '.urppp-stat-card',
  '.urppp-card-header',
  '.fc-widget-header',
  '.fc-widget-content',
  '.page-header',
  '#breadcrumbs',
  '.profile-info-row',
].join(',');

const docStates = new WeakMap();

function parseAlphaToken(token) {
  if (token == null || token === '') return 1;
  const s = String(token).trim();
  if (s.endsWith('%')) {
    const p = parseFloat(s.slice(0, -1));
    return Number.isFinite(p) ? Math.min(1, Math.max(0, p / 100)) : 1;
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
}

/**
 * 解析浏览器 getComputedStyle 返回的 backgroundColor。
 * 兼容 rgb/rgba（逗号与空格语法）及 color-mix 产生的 color(srgb r g b / a)。
 * 无法识别的非透明字符串默认按不透明处理（fail-safe，宁可跳过也不误改实色容器）。
 */
export function parseCssRgba(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw || raw === 'transparent' || raw === 'none') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  const rgbMatch = raw.match(
    /^rgba?\(\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
  );
  if (rgbMatch) {
    const parseCh = (tok) => (tok.endsWith('%') ? Math.round((parseFloat(tok) / 100) * 255) : Math.round(parseFloat(tok)));
    return {
      r: Math.min(255, Math.max(0, parseCh(rgbMatch[1]) || 0)),
      g: Math.min(255, Math.max(0, parseCh(rgbMatch[2]) || 0)),
      b: Math.min(255, Math.max(0, parseCh(rgbMatch[3]) || 0)),
      a: parseAlphaToken(rgbMatch[4]),
    };
  }
  const srgbMatch = raw.match(
    /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/
  );
  if (srgbMatch) {
    return {
      r: Math.min(255, Math.max(0, Math.round(parseFloat(srgbMatch[1]) * 255))),
      g: Math.min(255, Math.max(0, Math.round(parseFloat(srgbMatch[2]) * 255))),
      b: Math.min(255, Math.max(0, Math.round(parseFloat(srgbMatch[3]) * 255))),
      a: parseAlphaToken(srgbMatch[4]),
    };
  }
  const slashAlpha = raw.match(/\/\s*([\d.]+%?)\s*\)$/);
  return { r: 128, g: 128, b: 128, a: slashAlpha ? parseAlphaToken(slashAlpha[1]) : 1 };
}

function mergeTranslucentTint(lower, upper) {
  if (!lower || !(lower.a > 0)) return upper;
  if (!upper || !(upper.a > 0)) return lower;
  const outA = upper.a + lower.a * (1 - upper.a);
  if (!(outA > 0)) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: Math.round((upper.r * upper.a + lower.r * lower.a * (1 - upper.a)) / outA),
    g: Math.round((upper.g * upper.a + lower.g * lower.a * (1 - upper.a)) / outA),
    b: Math.round((upper.b * upper.a + lower.b * lower.a * (1 - upper.a)) / outA),
    a: outA,
  };
}

function matchesSelector(el, selector) {
  try {
    return !!(el && typeof el.matches === 'function' && el.matches(selector));
  } catch (_) {
    return false;
  }
}

function hasDirectVisibleText(el) {
  if (!el || !el.childNodes) return false;
  for (let i = 0; i < el.childNodes.length; i++) {
    const node = el.childNodes[i];
    if (node.nodeType === 3 && /\S/.test(node.nodeValue || '')) return true;
  }
  return false;
}

function isMonochromeUiIconSvg(el) {
  if (!el || String(el.tagName || '').toLowerCase() !== 'svg') return false;
  if (matchesSelector(el, '.uc-svc svg, .uc-btn svg, .uc-hd svg, .urppp-card-title svg, #breadcrumbs svg')) return true;
  const stroke = String(el.getAttribute('stroke') || '').trim().toLowerCase();
  const fill = String(el.getAttribute('fill') || '').trim().toLowerCase();
  return stroke === 'currentcolor' || fill === 'currentcolor';
}

function hasHairlineBorder(cs) {
  if (!cs) return false;
  const sides = [
    [cs.borderTopWidth, cs.borderTopStyle],
    [cs.borderRightWidth, cs.borderRightStyle],
    [cs.borderBottomWidth, cs.borderBottomStyle],
    [cs.borderLeftWidth, cs.borderLeftStyle],
  ];
  for (let i = 0; i < sides.length; i++) {
    const w = parseFloat(sides[i][0]) || 0;
    const st = sides[i][1];
    if (w > 0 && w <= 2 && st && st !== 'none' && st !== 'hidden') return true;
  }
  return false;
}

function resolveScanRoots(doc, view) {
  const cleanRoot = doc.getElementById('urppp-clean-root');
  if (cleanRoot && cleanRoot.classList && cleanRoot.classList.contains('open')) {
    const cs = view.getComputedStyle(cleanRoot);
    if (cs && cs.display !== 'none' && cs.visibility !== 'hidden') {
      const ucBody = doc.getElementById('uc-body');
      return ucBody ? [ucBody] : [cleanRoot];
    }
  }
  const roots = [];
  const bc = doc.getElementById('breadcrumbs');
  const content = doc.querySelector('.page-content') || doc.getElementById('page-content-template') || doc.getElementById('urppp-dashboard');
  if (bc && (!content || !content.contains(bc))) roots.push(bc);
  if (content) roots.push(content);
  return roots;
}

/** 扫描当前可见页面，仅收集真正直接露在壁纸上的文本/图标节点与细分隔线 */
export function collectDirectWallpaperTargets(doc) {
  const targets = [];
  if (!doc || !doc.documentElement) return targets;
  const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  if (!view || typeof view.getComputedStyle !== 'function') return targets;

  const roots = resolveScanRoots(doc, view);
  if (!roots.length) return targets;

  const walk = (el, inheritedTint) => {
    if (!el || el.nodeType !== 1) return;
    if (SKIP_TAGS.has(el.tagName)) return;
    if (matchesSelector(el, SKIP_SELECTOR)) return;

    if (String(el.tagName || '').toLowerCase() === 'svg') {
      if (isMonochromeUiIconSvg(el)) {
        const alreadySvg = el.hasAttribute('data-urppp-bg-ink');
        if (alreadySvg || !(el.style && el.style.color)) {
          targets.push({ el, isText: true, isBorder: false, role: 'primary', tint: inheritedTint });
        }
      }
      return;
    }

    const cs = view.getComputedStyle(el);
    if (!cs) return;
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    if ((parseFloat(cs.opacity) || 0) <= 0.02) return;

    const bg = parseCssRgba(cs.backgroundColor);
    const hasBgImg = !!(cs.backgroundImage && cs.backgroundImage !== 'none');
    const hasBackdrop = !!(
      (cs.backdropFilter && cs.backdropFilter !== 'none') ||
      (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none')
    );
    if (hasBgImg || hasBackdrop || bg.a >= OPAQUE_BG_ALPHA) return;

    const nextTint = bg.a > TINT_MIN_ALPHA ? mergeTranslucentTint(inheritedTint, bg) : inheritedTint;
    const alreadyTagged = el.hasAttribute('data-urppp-bg-ink');
    const hasAuthorInlineColor = !alreadyTagged && !!(el.style && el.style.color);
    const isText = !hasAuthorInlineColor && hasDirectVisibleText(el);
    const isBorder = matchesSelector(el, BORDER_SELECTOR) && hasHairlineBorder(cs);

    if (isText || isBorder) {
      const isSecondary =
        matchesSelector(el, SECONDARY_SELECTOR) ||
        (el.tagName === 'SPAN' && matchesSelector(el.parentElement, SECONDARY_SELECTOR));
      targets.push({
        el,
        isText,
        isBorder,
        role: isSecondary ? 'secondary' : 'primary',
        tint: nextTint,
      });
    }

    const children = el.children;
    for (let i = 0; i < children.length; i++) {
      walk(children[i], nextTint);
    }
  };

  for (let i = 0; i < roots.length; i++) {
    const rootEl = roots[i];
    if (rootEl.id === 'breadcrumbs') {
      walk(rootEl, null);
    } else {
      const children = rootEl.children;
      for (let j = 0; j < children.length; j++) {
        walk(children[j], null);
      }
    }
  }
  return targets;
}

function clearElementAdaptation(el) {
  if (!el || !el.style) return;
  if (el.hasAttribute('data-urppp-bg-ink')) {
    el.removeAttribute('data-urppp-bg-ink');
    el.style.removeProperty('color');
    el.style.removeProperty('text-shadow');
  }
  if (el.hasAttribute('data-urppp-bg-border')) {
    el.removeAttribute('data-urppp-bg-border');
    el.style.removeProperty('border-color');
  }
}

function getOrCreateState(doc) {
  let state = docStates.get(doc);
  if (!state) {
    state = {
      grid: null,
      bg: null,
      targets: null,
      applied: new Set(),
      rafId: 0,
      domTimer: 0,
      pendingRescan: false,
      settleTimer: 0,
      listenersBound: false,
      scrollHost: null,
      domObserver: null,
      rootObserver: null,
      lastRootKey: '',
      onViewportChange: null,
      onShellScroll: null,
    };
    docStates.set(doc, state);
  }
  return state;
}

function detachWatchers(doc, state) {
  const view = doc && (doc.defaultView || (typeof window !== 'undefined' ? window : null));
  if (state.rafId && view && typeof view.cancelAnimationFrame === 'function') {
    view.cancelAnimationFrame(state.rafId);
  }
  state.rafId = 0;
  clearTimeout(state.domTimer);
  state.domTimer = 0;
  clearTimeout(state.settleTimer);
  state.settleTimer = 0;
  if (state.listenersBound && view) {
    if (state.onViewportChange) {
      view.removeEventListener('scroll', state.onViewportChange);
      view.removeEventListener('resize', state.onViewportChange);
    }
    state.listenersBound = false;
  }
  if (state.scrollHost && state.onShellScroll) {
    try { state.scrollHost.removeEventListener('scroll', state.onShellScroll); } catch (_) { /* ignore */ }
    state.scrollHost = null;
  }
  if (state.domObserver) {
    try { state.domObserver.disconnect(); } catch (_) { /* ignore */ }
    state.domObserver = null;
  }
  if (state.rootObserver) {
    try { state.rootObserver.disconnect(); } catch (_) { /* ignore */ }
    state.rootObserver = null;
  }
}

function bindShellScroll(doc, state) {
  const shell = doc.querySelector('#urppp-clean-root .uc-shell');
  if (shell === state.scrollHost) return;
  if (state.scrollHost && state.onShellScroll) {
    try { state.scrollHost.removeEventListener('scroll', state.onShellScroll); } catch (_) { /* ignore */ }
  }
  state.scrollHost = shell || null;
  if (shell && state.onShellScroll) {
    shell.addEventListener('scroll', state.onShellScroll, { passive: true });
  }
}

function ensureWatchers(doc, state) {
  const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  if (!state.onViewportChange) {
    state.onViewportChange = () => schedulePaint(doc, state, false);
    state.onShellScroll = () => schedulePaint(doc, state, false);
  }
  if (!state.listenersBound && view && typeof view.addEventListener === 'function') {
    view.addEventListener('scroll', state.onViewportChange, { passive: true });
    view.addEventListener('resize', state.onViewportChange, { passive: true });
    state.listenersBound = true;
  }
  bindShellScroll(doc, state);

  const MO = view && view.MutationObserver ? view.MutationObserver : (typeof MutationObserver === 'function' ? MutationObserver : null);
  if (!MO) return;

  if (!state.rootObserver && doc.documentElement) {
    const readRootKey = () => {
      const root = doc.documentElement;
      const cl = root.classList;
      return [
        root.getAttribute('data-urppp-skin') || '',
        cl.contains('urppp-theme-dark') ? '1' : '0',
        cl.contains('urppp-custom-bg') ? '1' : '0',
        cl.contains('urppp-clean-lock') ? '1' : '0',
      ].join('|');
    };
    state.lastRootKey = readRootKey();
    state.rootObserver = new MO(() => {
      const nextKey = readRootKey();
      if (nextKey === state.lastRootKey) return;
      const prevClean = state.lastRootKey.endsWith('|1');
      const nextClean = nextKey.endsWith('|1');
      const onlyCleanChanged = state.lastRootKey.slice(0, -1) === nextKey.slice(0, -1) && prevClean !== nextClean;
      state.lastRootKey = nextKey;
      // 清爽模式开关首帧绝不抢占做全页 getComputedStyle 扫描，延后至动画推进后再更新直露壁纸文字
      if (onlyCleanChanged) {
        clearTimeout(state.domTimer);
        state.domTimer = setTimeout(() => {
          state.domTimer = 0;
          bindShellScroll(doc, state);
          schedulePaint(doc, state, true);
        }, 200);
        return;
      }
      bindShellScroll(doc, state);
      schedulePaint(doc, state, true);
    });
    state.rootObserver.observe(doc.documentElement, {
      attributes: true,
      attributeFilter: ['data-urppp-skin', 'class'],
    });
  }
  if (!state.domObserver && doc.documentElement) {
    const IGNORED_ROOT_IDS = new Set([
      'urppp-bg-svg-layer',
      'urppp-bg-video-layer',
      'urppp-settings-panel',
      'urppp-settings-mask',
      'urppp-toast',
      'urppp-confirm',
      'urppp-dl-progress',
      'urppp-cal-modal',
      'urppp-lg-svg-defs',
    ]);
    state.domObserver = new MO((records) => {
      for (let i = 0; i < records.length; i++) {
        const t = records[i].target;
        if (!t || t.nodeType !== 1) continue;
        if (t.id && IGNORED_ROOT_IDS.has(t.id)) continue;
        if (typeof t.closest === 'function' && t.closest('#urppp-settings-panel, #urppp-cal-modal, #urppp-toast, #urppp-confirm, #urppp-dl-progress')) continue;
        // 合并按钮点击/切换 Tab 引发的连续 DOM 变更，绝不抢占交互当前帧做全页 getComputedStyle 扫描
        clearTimeout(state.domTimer);
        state.domTimer = setTimeout(() => {
          state.domTimer = 0;
          bindShellScroll(doc, state);
          schedulePaint(doc, state, true);
        }, 120);
        return;
      }
    });
    state.domObserver.observe(doc.documentElement, { childList: true, subtree: true });
  }
}

function paintRegionalInk(doc, state, rescan) {
  const grid = state.grid;
  const bg = state.bg;
  if (!grid || !bg || bg.kind === 'none' || !bg.autoTextColor) {
    clearRegionalTextAdaptation(doc);
    return;
  }
  const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = (view && view.innerWidth) || (doc.documentElement && doc.documentElement.clientWidth) || 0;
  const vh = (view && view.innerHeight) || (doc.documentElement && doc.documentElement.clientHeight) || 0;
  if (!(vw > 0 && vh > 0)) return;

  if (rescan || !state.targets) {
    const nextTargets = collectDirectWallpaperTargets(doc);
    const activeSet = new Set();
    for (let i = 0; i < nextTargets.length; i++) activeSet.add(nextTargets[i].el);
    state.applied.forEach((el) => {
      if (!activeSet.has(el)) {
        clearElementAdaptation(el);
        state.applied.delete(el);
      }
    });
    state.targets = nextTargets;
  }

  const targets = state.targets;
  if (!targets || !targets.length) return;

  // 第一阶段（纯读）：批量读取可见视口矩形，避免读写交替引起强制回流
  const rects = new Array(targets.length);
  for (let i = 0; i < targets.length; i++) {
    const el = targets[i].el;
    if (!el.isConnected) {
      rects[i] = null;
      continue;
    }
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0) || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) {
      rects[i] = null;
      continue;
    }
    rects[i] = r;
  }

  // 第二阶段（计算 + 差异写）：仅在局部灰阶档位变化时写样式
  const viewport = { width: vw, height: vh };
  const isDark = !!(doc.documentElement && doc.documentElement.classList.contains('urppp-theme-dark'));
  const blurPad = bg.blurEnabled && bg.blur > 0 ? Math.min(24, bg.blur * 1.5) : 0;

  for (let i = 0; i < targets.length; i++) {
    const r = rects[i];
    if (!r) continue;
    const target = targets[i];
    const el = target.el;
    const rawRgb = sampleGridRegionRgb(grid, r, viewport, blurPad);
    if (!rawRgb) continue;
    const effectiveRgb = compositeBackgroundColor(rawRgb, bg, isDark, target.tint);
    const lum = relativeLuminance(effectiveRgb);
    const prevTier = el.getAttribute('data-urppp-bg-ink') || el.getAttribute('data-urppp-bg-border') || '';
    const ink = resolveGrayscaleInk(lum, prevTier);

    if (target.isText) {
      const inkKey = ink.tier + ':' + target.role;
      if (el.getAttribute('data-urppp-bg-ink') !== inkKey) {
        el.setAttribute('data-urppp-bg-ink', inkKey);
        el.style.setProperty('color', target.role === 'secondary' ? ink.secondary : ink.primary, 'important');
        if (ink.shadow && ink.shadow !== 'none') {
          el.style.setProperty('text-shadow', ink.shadow, 'important');
        } else {
          el.style.removeProperty('text-shadow');
        }
      }
      state.applied.add(el);
    }

    if (target.isBorder) {
      if (el.getAttribute('data-urppp-bg-border') !== ink.tier) {
        el.setAttribute('data-urppp-bg-border', ink.tier);
        el.style.setProperty('border-color', ink.border, 'important');
      }
      state.applied.add(el);
    }
  }
}

function schedulePaint(doc, state, rescan) {
  if (rescan) state.pendingRescan = true;
  if (state.rafId) return;
  const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  const run = () => {
    state.rafId = 0;
    const needRescan = state.pendingRescan;
    state.pendingRescan = false;
    paintRegionalInk(doc, state, needRescan);
  };
  if (view && typeof view.requestAnimationFrame === 'function') {
    state.rafId = view.requestAnimationFrame(run);
  } else {
    run();
  }
}

/** 同步启动或刷新区域自适应文字色 */
export function syncRegionalTextAdaptation(doc, grid, bg, options = {}) {
  if (!doc || !doc.documentElement) return;
  if (!grid || !bg || bg.kind === 'none' || !bg.autoTextColor) {
    clearRegionalTextAdaptation(doc);
    return;
  }
  const state = getOrCreateState(doc);
  state.grid = grid;
  state.bg = bg;
  ensureWatchers(doc, state);
  schedulePaint(doc, state, options.rescan !== false);
  if (options.settleMs > 0) {
    clearTimeout(state.settleTimer);
    state.settleTimer = setTimeout(() => {
      bindShellScroll(doc, state);
      schedulePaint(doc, state, true);
    }, options.settleMs);
  }
}

/** 彻底清除所有区域自适应文字内联样式与监听 */
export function clearRegionalTextAdaptation(doc) {
  if (!doc) return;
  const state = docStates.get(doc);
  if (state) {
    detachWatchers(doc, state);
    state.applied.forEach((el) => clearElementAdaptation(el));
    state.applied.clear();
    state.targets = null;
    state.grid = null;
    state.bg = null;
  }
  if (typeof doc.querySelectorAll === 'function') {
    doc.querySelectorAll('[data-urppp-bg-ink], [data-urppp-bg-border]').forEach(clearElementAdaptation);
  }
}
