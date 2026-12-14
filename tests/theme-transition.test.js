import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClipPercents,
  computeMaxRadius,
  computeRefractionFrame,
  evalCubicBezier,
  resolveTransitionOrigin,
  runThemeRefreshTransition,
  shouldUseSvgRefraction,
  warmThemeTransition,
} from '../src/features/settings/theme-transition.js';
import { buildSettingsPanelHtml } from '../src/features/settings/panel-template.js';
import { CORE_CONFIG_KEYS } from '../src/features/settings/config-backup.js';

test('evalCubicBezier is monotonic and accurate at endpoints', () => {
  assert.equal(evalCubicBezier(0.24, 0.68, 0.28, 1, 0), 0);
  assert.equal(evalCubicBezier(0.24, 0.68, 0.28, 1, 1), 1);
  const p25 = evalCubicBezier(0.24, 0.68, 0.28, 1, 0.25);
  const p50 = evalCubicBezier(0.24, 0.68, 0.28, 1, 0.5);
  const p75 = evalCubicBezier(0.24, 0.68, 0.28, 1, 0.75);
  assert.ok(p25 > 0.25 && p25 < p50 && p50 < p75 && p75 < 1);
});

test('resolveTransitionOrigin prioritizes pointer coords, falls back to element rect then viewport center', () => {
  assert.deepEqual(
    resolveTransitionOrigin({ event: { clientX: 240, clientY: 360 }, vw: 1280, vh: 720 }),
    { x: 240, y: 360 }
  );
  assert.deepEqual(
    resolveTransitionOrigin({
      event: { clientX: 0, clientY: 0 },
      element: { getBoundingClientRect: () => ({ left: 100, top: 200, width: 80, height: 32 }) },
      vw: 1280,
      vh: 720,
    }),
    { x: 140, y: 216 }
  );
  assert.deepEqual(
    resolveTransitionOrigin({ vw: 1000, vh: 600 }),
    { x: 500, y: 300 }
  );
  assert.ok(computeMaxRadius(0, 0, 800, 600) >= 1036);
});

test('computeRefractionFrame strictly enforces no-fold optical displacement cap and smooth decay', () => {
  const early = computeRefractionFrame(40, 0.04, 300, 200);
  const mid = computeRefractionFrame(420, 0.45, 300, 200);
  const end = computeRefractionFrame(1200, 1, 300, 200);

  assert.ok(early.scale <= early.sigmaPx * 0.82 + 0.01);
  assert.ok(mid.scale > 10 && mid.scale <= mid.sigmaPx * 0.82 + 0.01);
  // 中段连续变化不锁死平台常量，避免部分 GPU 合成器跳过滤镜重绘
  const mid2 = computeRefractionFrame(520, 0.52, 300, 200);
  assert.notEqual(mid.scale, mid2.scale);
  // 超大贴图尺寸自动渐隐保护，避免击穿 GPU 纹理上限
  const huge = computeRefractionFrame(2400, 0.5, 300, 200);
  assert.equal(huge.scale, 0);
  assert.equal(end.scale, 0);
  assert.ok(Math.abs((mid.x + mid.size / 2) - 300) < 0.01);
  assert.ok(Math.abs((mid.y + mid.size / 2) - 200) < 0.01);
});

test('macOS skips the snapshot filter and its prewarm even on a high-core desktop', () => {
  const win = {
    navigator: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', hardwareConcurrency: 10 },
    matchMedia: () => ({ matches: false }),
  };
  const doc = { documentElement: {}, startViewTransition() {} };
  assert.equal(shouldUseSvgRefraction(win, doc), false);
  assert.equal(warmThemeTransition(doc, win), false);
});

test('Windows and mobile skip SVG refraction while eligible Linux desktops retain it', () => {
  assert.equal(shouldUseSvgRefraction({ navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36' } }, null), false);
  assert.equal(shouldUseSvgRefraction({ navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/134.0.0.0', hardwareConcurrency: 8 } }, null), false);
  assert.equal(shouldUseSvgRefraction({ navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', hardwareConcurrency: 2 } }, null), false);
  const desktop = { navigator: { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', hardwareConcurrency: 8 } };
  assert.equal(shouldUseSvgRefraction(desktop, null), true);
  assert.equal(shouldUseSvgRefraction(desktop, { documentElement: { classList: { contains: (c) => c === 'urppp-mobile' } } }), false);
});

test('computeClipPercents converts pixel origin and radius into CSS Shapes percentages', () => {
  const pct = computeClipPercents(300, 200, 1000, 1200, 800);
  assert.equal(pct.oxPct, '25.000%');
  assert.equal(pct.oyPct, '25.000%');
  assert.ok(pct.rMidPct.endsWith('%') && pct.rMaxPct.endsWith('%'));
  assert.ok(parseFloat(pct.rMaxPct) > 95 && parseFloat(pct.rMaxPct) < 105);
  assert.ok(Math.abs(parseFloat(pct.rMidPct) * 2 - parseFloat(pct.rMaxPct)) < 0.01);
});

test('runThemeRefreshTransition applies synchronously when disabled or reduced motion is enabled', () => {
  let applied = 0;
  let vtCalled = false;
  const okReduced = runThemeRefreshTransition({
    skinId: 'editorial',
    apply: () => { applied += 1; return true; },
    doc: { documentElement: {}, startViewTransition: () => { vtCalled = true; } },
    win: { matchMedia: () => ({ matches: true }) },
  });
  const okDisabled = runThemeRefreshTransition({
    enabled: false,
    skinId: 'editorial',
    apply: () => { applied += 1; return true; },
    doc: { documentElement: {}, startViewTransition: () => { vtCalled = true; } },
    win: { matchMedia: () => ({ matches: false }) },
  });
  assert.equal(okReduced, true);
  assert.equal(okDisabled, true);
  assert.equal(applied, 2);
  assert.equal(vtCalled, false);
});

test('skin transition toggle is exposed in skin pane with default on and backed up', () => {
  assert.ok(CORE_CONFIG_KEYS.includes('urppp_skin_transition_v1'));
  const html = buildSettingsPanelHtml({ logoData: '', repositoryUrl: 'https://example.com', version: '2.2.0' });
  const skinStart = html.indexOf('data-pane="skin"');
  const sysStart = html.indexOf('data-pane="system"');
  const skinPane = html.slice(skinStart, sysStart);
  assert.match(skinPane, /id="urppp-set-skin-transition"[^>]*aria-pressed="true"/);
});

test('runThemeRefreshTransition drives View Transitions + CSS percentage mask + SVG refraction filter and cleans up cleanly', async () => {
  const classes = new Set();
  const rootVars = new Map();
  const appendedHead = [];
  const appendedRoot = [];
  const appendedBody = [];
  let resolveReady;
  let resolveFinished;
  const feImgAttrs = new Map();
  const feDispAttrs = new Map();
  const mockCtx = {
    setTransform: () => {},
    clearRect: () => {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    arc: () => {},
    stroke: () => {},
    fill: () => {},
    fillRect: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };

  const doc = {
    head: { appendChild: (el) => appendedHead.push(el) },
    body: {
      classList: { contains: () => false },
      appendChild: (el) => {
        el.parentNode = { removeChild: (node) => { const idx = appendedBody.indexOf(node); if (idx >= 0) appendedBody.splice(idx, 1); } };
        appendedBody.push(el);
      },
    },
    documentElement: {
      clientWidth: 1200,
      clientHeight: 800,
      style: {
        setProperty: (k, v) => rootVars.set(k, v),
        removeProperty: (k) => rootVars.delete(k),
      },
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c),
      },
      appendChild: (el) => {
        el.parentNode = { removeChild: (node) => { const idx = appendedRoot.indexOf(node); if (idx >= 0) appendedRoot.splice(idx, 1); } };
        appendedRoot.push(el);
      },
    },
    getAnimations: () => [{ animationName: 'urppp-vt-reveal-new', currentTime: 240 }],
    getElementById: (id) => (
      appendedHead.find((el) => el.id === id)
      || appendedRoot.find((el) => el.id === id)
      || appendedBody.find((el) => el.id === id)
      || null
    ),
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      id: '',
      style: {},
      setAttribute: () => {},
      getContext: () => mockCtx,
      toDataURL: () => 'data:image/png;base64,AAAA',
    }),
    createElementNS: () => ({
      id: '',
      innerHTML: '',
      setAttribute(k, v) { if (k === 'id') this.id = v; },
      querySelector: (sel) => {
        if (sel === '#urppp-refract-img') return { setAttribute: (k, v) => feImgAttrs.set(k, v) };
        if (sel === '#urppp-refract-disp') return { setAttribute: (k, v) => feDispAttrs.set(k, v) };
        return null;
      },
    }),
    startViewTransition: (cb) => {
      cb();
      return {
        ready: new Promise((r) => { resolveReady = r; }),
        finished: new Promise((r) => { resolveFinished = r; }),
        skipTransition: () => {},
      };
    },
  };

  const win = {
    innerWidth: 1200,
    innerHeight: 800,
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  };

  let applyCount = 0;
  const ok = runThemeRefreshTransition({
    skinId: 'liquid-glass',
    event: { clientX: 300, clientY: 260 },
    apply: () => { applyCount += 1; return true; },
    doc,
    win,
  });
  assert.equal(ok, true);
  assert.equal(applyCount, 1);
  assert.equal(classes.has('urppp-skin-vt'), true);
  assert.equal(rootVars.get('--urppp-vt-oxp'), '25.000%');
  assert.equal(rootVars.get('--urppp-vt-s0'), '1.014');
  const vtCss = appendedHead.find((style) => style.id === 'urppp-skin-vt-style')?.textContent || '';
  assert.ok(vtCss.includes('@keyframes urppp-vt-reveal-new'));
  assert.ok(vtCss.includes('::view-transition-new(root){clip-path:none!important;'));
  assert.ok(vtCss.includes('animation-name:urppp-vt-reveal-new!important'));
  assert.ok(vtCss.includes('@property --urppp-vt-reveal-radius'));
  assert.ok(vtCss.includes('0%{--urppp-vt-reveal-radius:0%'));
  assert.ok(vtCss.includes('mask-image:radial-gradient(circle farthest-corner'));
  assert.equal(appendedRoot.length, 1);
  assert.equal(appendedBody.length, 1);

  resolveReady();
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(Number(feDispAttrs.get('scale')) > 0);
  assert.ok(Number(feImgAttrs.get('width')) > 100);

  resolveFinished();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(classes.has('urppp-skin-vt'), false);
  assert.equal(classes.has('urppp-skin-vt-refract'), false);
  assert.equal(rootVars.size, 0);
  assert.equal(appendedRoot.length, 0);
  assert.equal(appendedBody.length, 0);
});

test('runThemeRefreshTransition on Android skips fullscreen SVG filter and runs pure CSS+GPU transition cleanly', async () => {
  const classes = new Set();
  const rootVars = new Map();
  const appendedRoot = [];
  const appendedBody = [];
  let resolveReady;
  let resolveFinished;

  const mockCtx = {
    setTransform: () => {},
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    arc: () => {},
    stroke: () => {},
    fillRect: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };

  const doc = {
    head: { appendChild: () => {} },
    body: {
      classList: { contains: () => false },
      appendChild: (el) => appendedBody.push(el),
    },
    documentElement: {
      clientWidth: 390,
      clientHeight: 844,
      style: {
        setProperty: (k, v) => rootVars.set(k, v),
        removeProperty: (k) => rootVars.delete(k),
      },
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c),
      },
      appendChild: (el) => {
        el.parentNode = { removeChild: (node) => { const idx = appendedRoot.indexOf(node); if (idx >= 0) appendedRoot.splice(idx, 1); } };
        appendedRoot.push(el);
      },
    },
    getAnimations: () => [{ animationName: 'urppp-vt-reveal-new', currentTime: 220 }],
    getElementById: () => null,
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      id: '',
      width: 0,
      height: 0,
      style: {},
      setAttribute: () => {},
      getContext: () => mockCtx,
    }),
    startViewTransition: (cb) => {
      cb();
      return {
        ready: new Promise((r) => { resolveReady = r; }),
        finished: new Promise((r) => { resolveFinished = r; }),
        skipTransition: () => {},
      };
    },
  };

  const win = {
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 3,
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36' },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  };

  const ok = runThemeRefreshTransition({
    skinId: 'editorial',
    event: { clientX: 195, clientY: 422 },
    apply: () => true,
    doc,
    win,
  });
  assert.equal(ok, true);
  assert.equal(classes.has('urppp-skin-vt'), true);
  assert.equal(classes.has('urppp-skin-vt-refract'), false, 'Android 不得挂载全屏 SVG 滤镜');
  assert.equal(appendedBody.length, 0, 'Android 不得插入折射 SVG');
  assert.equal(appendedRoot.length, 1);
  assert.equal(appendedRoot[0].width, 390, '移动端 Canvas 锁定 dpr=1 避免 3x 填充开销');
  assert.equal(rootVars.get('--urppp-vt-oxp'), '50.000%');
  assert.equal(rootVars.get('--urppp-vt-oyp'), '50.000%');
  assert.equal(rootVars.get('--urppp-vt-s0'), '1.022');

  resolveReady();
  await Promise.resolve();
  await Promise.resolve();

  resolveFinished();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(classes.has('urppp-skin-vt'), false);
  assert.equal(rootVars.size, 0);
  assert.equal(appendedRoot.length, 0);
});
