import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThemeFxProfile,
  computeMaxRadius,
  evalCubicBezier,
  parseCssColorToRgb,
  resolveTransitionOrigin,
  runThemeRefreshTransition,
} from '../src/features/settings/theme-transition.js';

test('evalCubicBezier is monotonic and accurate at endpoints and midpoint', () => {
  assert.equal(evalCubicBezier(0.22, 1, 0.36, 1, 0), 0);
  assert.equal(evalCubicBezier(0.22, 1, 0.36, 1, 1), 1);
  const p25 = evalCubicBezier(0.22, 1, 0.36, 1, 0.25);
  const p50 = evalCubicBezier(0.22, 1, 0.36, 1, 0.5);
  const p75 = evalCubicBezier(0.22, 1, 0.36, 1, 0.75);
  assert.ok(p25 > 0.5 && p25 < p50 && p50 < p75 && p75 < 1);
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
  assert.ok(computeMaxRadius(0, 0, 800, 600) >= 1028);
});

test('parseCssColorToRgb and buildThemeFxProfile tailor optics per skin', () => {
  assert.deepEqual(parseCssColorToRgb('#0af'), [0, 170, 255]);
  assert.deepEqual(parseCssColorToRgb('#B53434'), [181, 52, 52]);
  assert.deepEqual(parseCssColorToRgb('rgb(16, 185, 129)'), [16, 185, 129]);

  const lg = buildThemeFxProfile('liquid-glass', { primary: '#0071E3', dark: false });
  assert.equal(lg.mode, 'prism');
  assert.equal(lg.particleShape, 'streak');
  assert.ok(lg.dispersion >= 5);

  const ed = buildThemeFxProfile('editorial', { primary: '#181714', dark: false });
  assert.equal(ed.mode, 'editorial');
  assert.equal(ed.echoRing, false);

  const brutal = buildThemeFxProfile('brutal', { primary: '#ff2d95', dark: false });
  assert.equal(brutal.mode, 'brutal');
  assert.equal(brutal.particleShape, 'square');

  const custom = buildThemeFxProfile('custom-aurora', { primary: '#10b981', dark: true });
  assert.deepEqual(custom.primary, [16, 185, 129]);
  assert.equal(custom.dark, true);
});

test('runThemeRefreshTransition applies synchronously when reduced motion is enabled', () => {
  let applied = 0;
  const ok = runThemeRefreshTransition({
    skinId: 'editorial',
    apply: () => { applied += 1; return true; },
    doc: { documentElement: {} },
    win: { matchMedia: () => ({ matches: true }) },
  });
  assert.equal(ok, true);
  assert.equal(applied, 1);
});

test('runThemeRefreshTransition drives View Transitions API and cleans up on finish', async () => {
  const classes = new Set();
  const appendedHead = [];
  const appendedRoot = [];
  let resolveReady;
  let resolveFinished;
  let skipped = false;
  let animateCalled = false;

  const mockCtx = {
    setTransform: () => {},
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    arc: () => {},
    moveTo: () => {},
    lineTo: () => {},
    fill: () => {},
    stroke: () => {},
    fillRect: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };

  const doc = {
    head: { appendChild: (el) => appendedHead.push(el) },
    body: { classList: { contains: () => false } },
    documentElement: {
      clientWidth: 1200,
      clientHeight: 800,
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c),
      },
      appendChild: (el) => {
        el.parentNode = { removeChild: (node) => { const idx = appendedRoot.indexOf(node); if (idx >= 0) appendedRoot.splice(idx, 1); } };
        appendedRoot.push(el);
      },
      animate: () => {
        animateCalled = true;
        return { currentTime: 80, cancel: () => {} };
      },
    },
    getElementById: (id) => appendedHead.find((el) => el.id === id) || appendedRoot.find((el) => el.id === id) || null,
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      id: '',
      style: {},
      setAttribute: () => {},
      getContext: () => mockCtx,
    }),
    startViewTransition: (cb) => {
      cb();
      return {
        ready: new Promise((r) => { resolveReady = r; }),
        finished: new Promise((r) => { resolveFinished = r; }),
        skipTransition: () => { skipped = true; },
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
  assert.equal(appendedRoot.length, 1);

  resolveReady();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(animateCalled, true);
  assert.equal(skipped, false);

  resolveFinished();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(classes.has('urppp-skin-vt'), false);
  assert.equal(appendedRoot.length, 0);
});
