/**
 * @file 预设动态壁纸单画布预烘焙渲染器（OffscreenCanvas Worker 优先，主线程无缝回退）。
 *
 * 将内置动态 SVG 预设的各层矢量图在初始化时一次性光栅化为高分位图（开启背景模糊时
 * 直接离线烘焙进位图，运行期零实时高斯模糊），优先通过 OffscreenCanvas + 独立 Web Worker
 * 在后台线程以屏幕原生刷新率（60/120Hz、滑动不暂停）合成到唯一 1 张不透明 <canvas>，
 * 让主线程在手机端保持 0ms 背景渲染占用，彻底消除按钮点击迟钝。
 */

import { hexToRgb } from '../../core/color.js';

const DESKTOP_MAX_LONG_EDGE = 1920;
const MOBILE_MAX_LONG_EDGE = 960;
const BLUR_DESKTOP_MAX_LONG_EDGE = 960;
const BLUR_MOBILE_MAX_LONG_EDGE = 540;
const MIN_CANVAS_EDGE = 160;
const RESIZE_DEBOUNCE_MS = 220;
const BLUR_REBAKE_DEBOUNCE_MS = 90;
const MOBILE_BAR_JITTER_PX = 140;
const BAKE_CACHE_LIMIT = 3;

/** 12 条内置图层运动参数（与原 CSS keyframes 保持一致的轨迹与幅度） */
export const PRESET_MOTION_SPECS = Object.freeze({
  urpppBgDriftA:  { type: 'translate', dx: -0.044, dy:  0.036 },
  urpppBgDriftB:  { type: 'translate', dx:  0.038, dy:  0.038 },
  urpppBgDriftC:  { type: 'translate', dx: -0.040, dy: -0.032 },
  urpppBgDriftD:  { type: 'translate', dx:  0.032, dy: -0.040 },
  urpppBgDriftR:  { type: 'translate', dx: -0.046, dy:  0.024 },
  urpppBgDriftL1: { type: 'translate', dx:  0.032, dy:  0.018 },
  urpppBgDriftL2: { type: 'translate', dx:  0.052, dy:  0.028 },
  urpppBgDriftL3: { type: 'translate', dx:  0.040, dy:  0.020 },
  urpppBgSwayA:   { type: 'rotate', t1: 0.42, a1:  3.4, t2: 0.76, a2: -2.2 },
  urpppBgSwayB:   { type: 'rotate', t1: 0.42, a1:  4.8, t2: 0.76, a2: -2.6 },
  urpppBgSwayC:   { type: 'rotate', t1: 0.45, a1: -4.2, t2: 0.78, a2:  2.4 },
  urpppBgSwayD:   { type: 'rotate', t1: 0.45, a1:  4.8, t2: 0.78, a2: -2.4 },
});

/** 缓存每个预设已解码的 SVG Image（缩放或调模糊时无需再次解析 SVG） */
const decodedImageCache = new Map();
/** LRU 缓存已烘焙好的离屏 Canvas 图层（可重复派生 ImageBitmap 移交 Worker 或主线程） */
const bakedLayerCache = new Map();
/** 每个 document 独立的单画布运行态 */
const docRuntimes = new WeakMap();
/** 记录当前环境是否允许 Blob Worker + OffscreenCanvas（被 CSP 拦截时自动置 false 回退） */
let workerPipelineAllowed = true;

function parseDurationMs(dur) {
  const raw = String(dur || '').trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n) || n <= 0) return 12000;
  return /ms$/i.test(raw) ? n : n * 1000;
}

function parseOrigin(origin) {
  const parts = String(origin || '50% 50%').trim().split(/\s+/);
  const parsePart = (s, def) => {
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return def;
    return String(s).includes('%') ? n / 100 : def;
  };
  return {
    ox: parsePart(parts[0], 0.5),
    oy: parsePart(parts[1], 0.5),
  };
}

function easeCosine(u) {
  const clamped = u < 0 ? 0 : (u > 1 ? 1 : u);
  return 0.5 - 0.5 * Math.cos(clamped * Math.PI);
}

/** 根据累积动画时钟计算单个图层在当前时刻的位移比例或旋转角度 */
export function evaluateLayerTransform(animName, elapsedMs, durMs) {
  const spec = PRESET_MOTION_SPECS[animName];
  if (!spec || !(durMs > 0)) return { dx: 0, dy: 0, deg: 0 };
  const phase = (((elapsedMs % durMs) + durMs) % durMs) / durMs;
  if (spec.type === 'translate') {
    const wave = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
    return { dx: spec.dx * wave, dy: spec.dy * wave, deg: 0 };
  }
  let deg = 0;
  if (phase < spec.t1) {
    deg = spec.a1 * easeCosine(phase / spec.t1);
  } else if (phase < spec.t2) {
    const u = (phase - spec.t1) / (spec.t2 - spec.t1);
    deg = spec.a1 + (spec.a2 - spec.a1) * easeCosine(u);
  } else {
    const u = (phase - spec.t2) / (1 - spec.t2);
    deg = spec.a2 * (1 - easeCosine(u));
  }
  return { dx: 0, dy: 0, deg };
}

/** 计算背景画布尺寸：锐利模式下桌面最高 1920px、移动最高 960px（按 DPR 上探至 1.5x），开启模糊时自动减半降载 */
export function computeCanvasDimensions(vw, vh, isMobile, dpr = 1, blurred = false) {
  const safeW = Math.max(MIN_CANVAS_EDGE, Number(vw) || 1280);
  const safeH = Math.max(MIN_CANVAS_EDGE, Number(vh) || 720);
  const maxLong = blurred
    ? (isMobile ? BLUR_MOBILE_MAX_LONG_EDGE : BLUR_DESKTOP_MAX_LONG_EDGE)
    : (isMobile ? MOBILE_MAX_LONG_EDGE : DESKTOP_MAX_LONG_EDGE);
  const targetDpr = Math.min(Math.max(1, Number(dpr) || 1), 1.5);
  const scale = Math.min(targetDpr, maxLong / Math.max(safeW, safeH));
  return {
    width: Math.max(MIN_CANVAS_EDGE, Math.round(safeW * scale)),
    height: Math.max(MIN_CANVAS_EDGE, Math.round(safeH * scale)),
    scale,
  };
}

/** 构造独立后台渲染 Worker 源码（与主线程共享完全一致的运动曲线与合成公式） */
function buildWorkerSource() {
  return [
    "'use strict';",
    'const SPECS = ' + JSON.stringify(PRESET_MOTION_SPECS) + ';',
    'let canvas = null, ctx = null, items = [], cw = 0, ch = 0;',
    'let maskFill = "", darkBoost = false, hidden = false, reduced = false;',
    'let rafId = 0, animClock = 0, lastTick = 0;',
    'function ease(u){ const c = u < 0 ? 0 : (u > 1 ? 1 : u); return 0.5 - 0.5 * Math.cos(c * Math.PI); }',
    'function evalTf(anim, ms, dur){',
    '  const s = SPECS[anim];',
    '  if (!s || !(dur > 0)) return null;',
    '  const p = (((ms % dur) + dur) % dur) / dur;',
    '  if (s.type === "translate"){ const w = 0.5 - 0.5 * Math.cos(p * Math.PI * 2); return { dx: s.dx * w, dy: s.dy * w, deg: 0 }; }',
    '  let deg = 0;',
    '  if (p < s.t1) deg = s.a1 * ease(p / s.t1);',
    '  else if (p < s.t2) deg = s.a1 + (s.a2 - s.a1) * ease((p - s.t1) / (s.t2 - s.t1));',
    '  else deg = s.a2 * (1 - ease((p - s.t2) / (1 - s.t2)));',
    '  return { dx: 0, dy: 0, deg };',
    '}',
    'function disposeItems(list){',
    '  for (let i = 0; i < list.length; i++){ const s = list[i] && list[i].src; if (s && typeof s.close === "function"){ try { s.close(); } catch(_){} } }',
    '}',
    'function stop(){ if (rafId && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId); rafId = 0; lastTick = 0; }',
    'function paint(){',
    '  if (!ctx || !items.length || cw <= 0 || ch <= 0) return;',
    '  const pw = cw * 1.12, ph = ch * 1.12;',
    '  for (let i = 0; i < items.length; i++){',
    '    const it = items[i];',
    '    if (it.role !== "motion" || !it.anim){ ctx.drawImage(it.src, (cw - it.w) * 0.5, (ch - it.h) * 0.5); continue; }',
    '    const tf = evalTf(it.anim, animClock, it.durMs);',
    '    if (!tf){ ctx.drawImage(it.src, (cw - it.w) * 0.5, (ch - it.h) * 0.5); continue; }',
    '    if (tf.deg !== 0){',
    '      const px = (cw - pw) * 0.5 + it.ox * pw, py = (ch - ph) * 0.5 + it.oy * ph;',
    '      ctx.save(); ctx.translate(px, py); ctx.rotate(tf.deg * Math.PI / 180);',
    '      ctx.drawImage(it.src, cw * 0.5 - px - it.w * 0.5, ch * 0.5 - py - it.h * 0.5); ctx.restore();',
    '    } else {',
    '      ctx.drawImage(it.src, (cw - it.w) * 0.5 + tf.dx * pw, (ch - it.h) * 0.5 + tf.dy * ph);',
    '    }',
    '  }',
    '  if (maskFill){ ctx.fillStyle = maskFill; ctx.fillRect(0, 0, cw, ch); }',
    '  if (darkBoost){ ctx.fillStyle = "rgba(0,0,0,0.42)"; ctx.fillRect(0, 0, cw, ch); }',
    '}',
    'function start(){',
    '  stop();',
    '  if (!ctx || !items.length || hidden) return;',
    '  if (reduced || typeof requestAnimationFrame !== "function"){ paint(); return; }',
    '  lastTick = performance.now();',
    '  const tick = (ts) => {',
    '    rafId = 0;',
    '    if (!ctx || !items.length || hidden) return;',
    '    const now = Number.isFinite(ts) ? ts : performance.now();',
    '    const dt = Math.min(80, Math.max(0, now - (lastTick || now)));',
    '    lastTick = now; animClock += dt;',
    '    paint();',
    '    rafId = requestAnimationFrame(tick);',
    '  };',
    '  rafId = requestAnimationFrame(tick);',
    '}',
    'self.onmessage = (ev) => {',
    '  const m = ev.data || {};',
    '  if (m.type === "init"){',
    '    canvas = m.canvas;',
    '    try { ctx = canvas.getContext("2d", { alpha: false }); } catch (_) { ctx = null; }',
    '    if (!ctx || typeof requestAnimationFrame !== "function"){ self.postMessage({ type: "unsupported" }); return; }',
    '    reduced = !!m.reduced; hidden = !!m.hidden;',
    '  } else if (m.type === "layers"){',
    '    disposeItems(items);',
    '    items = m.items || [];',
    '    cw = m.width | 0; ch = m.height | 0;',
    '    if (canvas && cw > 0 && ch > 0){ if (canvas.width !== cw) canvas.width = cw; if (canvas.height !== ch) canvas.height = ch; }',
    '    maskFill = m.maskFill || ""; darkBoost = !!m.darkBoost; reduced = !!m.reduced;',
    '    paint();',
    '    self.postMessage({ type: "ready", token: m.token });',
    '    start();',
    '  } else if (m.type === "style"){',
    '    maskFill = m.maskFill || ""; darkBoost = !!m.darkBoost;',
    '    paint();',
    '  } else if (m.type === "hidden"){',
    '    hidden = !!m.hidden;',
    '    if (hidden) stop(); else { paint(); start(); }',
    '  } else if (m.type === "dispose"){',
    '    stop(); disposeItems(items); items = [];',
    '  }',
    '};',
  ].join('\n');
}

function detectMobileEnv(doc) {
  const root = doc && doc.documentElement;
  if (root && root.classList && root.classList.contains('urppp-mobile')) return true;
  const view = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  if (!view) return false;
  try {
    if (view.matchMedia && view.matchMedia('(pointer: coarse)').matches && Math.min(view.innerWidth || 0, view.innerHeight || 0) <= 900) {
      return true;
    }
    return /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(view.navigator && view.navigator.userAgent || '');
  } catch (_) {
    return false;
  }
}

function prefersReducedMotion(doc) {
  const view = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  try {
    return !!(view && view.matchMedia && view.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

function resolveStyleOverlay(doc, bg) {
  let maskFill = '';
  if (bg && bg.maskEnabled && bg.maskOpacity > 0) {
    const { r, g, b } = hexToRgb(bg.maskColor);
    maskFill = `rgba(${r},${g},${b},${bg.maskOpacity})`;
  }
  const root = doc && doc.documentElement;
  const darkBoost = !!(bg && bg.darkBoost && root && root.classList && root.classList.contains('urppp-theme-dark'));
  return { maskFill, darkBoost };
}

function decodePresetImages(preset) {
  if (decodedImageCache.has(preset.id)) return decodedImageCache.get(preset.id);
  const ImageCtor = typeof Image === 'function' ? Image : null;
  if (!ImageCtor) return Promise.resolve(null);
  const promise = Promise.all(preset.layers.map((layer) => new Promise((resolve) => {
    const img = new ImageCtor();
    img.decoding = 'async';
    img.onload = () => resolve({
      img,
      natW: img.naturalWidth || 1200,
      natH: img.naturalHeight || 720,
      layer,
      durMs: parseDurationMs(layer.dur),
      origin: parseOrigin(layer.origin),
    });
    img.onerror = () => resolve(null);
    img.src = layer.dataUrl;
  }))).then((results) => {
    const valid = results.filter(Boolean);
    if (valid.length !== preset.layers.length) {
      decodedImageCache.delete(preset.id);
      return null;
    }
    return valid;
  });
  decodedImageCache.set(preset.id, promise);
  return promise;
}

function touchBakeCache(key, entry) {
  if (bakedLayerCache.has(key)) bakedLayerCache.delete(key);
  bakedLayerCache.set(key, entry);
  while (bakedLayerCache.size > BAKE_CACHE_LIMIT) {
    const oldestKey = bakedLayerCache.keys().next().value;
    bakedLayerCache.delete(oldestKey);
  }
}

async function bakePresetCanvases(doc, preset, dims, blurPx) {
  const blurBucket = blurPx > 0 ? Math.round(blurPx * 2) / 2 : 0;
  const cacheKey = `${preset.id}|${dims.width}x${dims.height}|${blurBucket}`;
  if (bakedLayerCache.has(cacheKey)) {
    const hit = bakedLayerCache.get(cacheKey);
    bakedLayerCache.delete(cacheKey);
    bakedLayerCache.set(cacheKey, hit);
    return hit;
  }

  const decoded = await decodePresetImages(preset);
  if (!decoded || !doc || typeof doc.createElement !== 'function') return null;

  const probe = doc.createElement('canvas');
  const pctx = probe && typeof probe.getContext === 'function' ? probe.getContext('2d') : null;
  if (!pctx) return null;

  const supportsCtxFilter = typeof pctx.filter === 'string';
  const useBakedBlur = blurBucket > 0 && supportsCtxFilter;
  const cssBlurFallback = blurBucket > 0 && !supportsCtxFilter;
  const scaledBlur = useBakedBlur ? Math.max(0.5, blurBucket * dims.scale) : 0;
  const pad = useBakedBlur ? Math.ceil(scaledBlur * 2.5) : 0;

  const hasRotate = decoded.some((item) => {
    const spec = PRESET_MOTION_SPECS[item.layer.anim];
    return spec && spec.type === 'rotate';
  });
  const bleedX = hasRotate ? Math.min(1.42, Math.max(1.16, 1 + 0.12 * (dims.height / Math.max(dims.width, 1)))) : 1.14;
  const bleedY = hasRotate ? 1.16 : 1.14;

  const refW = decoded[0].natW || 1200;
  const refH = decoded[0].natH || 720;
  const coverScale = Math.max(
    (dims.width * bleedX + pad * 2) / refW,
    (dims.height * bleedY + pad * 2) / refH
  );

  const items = [];
  for (let i = 0; i < decoded.length; i++) {
    const item = decoded[i];
    const isBase = item.layer.role === 'base';
    const dw = item.natW * coverScale;
    const dh = item.natH * coverScale;

    let finalCanvas;
    if (isBase && useBakedBlur) {
      // 底层扩展 4*pad 后模糊再裁取中心区域，保证四边 100% 不透明无暗边
      const tmpW = dims.width + pad * 4;
      const tmpH = dims.height + pad * 4;
      const baseScale = Math.max(coverScale, tmpW / item.natW, tmpH / item.natH);
      const bdw = item.natW * baseScale;
      const bdh = item.natH * baseScale;
      const tmp = doc.createElement('canvas');
      tmp.width = tmpW;
      tmp.height = tmpH;
      const tctx = tmp.getContext('2d');
      tctx.filter = `blur(${scaledBlur.toFixed(2)}px)`;
      tctx.drawImage(item.img, (tmpW - bdw) * 0.5, (tmpH - bdh) * 0.5, bdw, bdh);

      finalCanvas = doc.createElement('canvas');
      finalCanvas.width = dims.width;
      finalCanvas.height = dims.height;
      const fctx = finalCanvas.getContext('2d', { alpha: false });
      fctx.drawImage(tmp, pad * 2, pad * 2, dims.width, dims.height, 0, 0, dims.width, dims.height);
    } else if (isBase) {
      finalCanvas = doc.createElement('canvas');
      finalCanvas.width = dims.width;
      finalCanvas.height = dims.height;
      const fctx = finalCanvas.getContext('2d', { alpha: false });
      fctx.drawImage(item.img, (dims.width - dw) * 0.5, (dims.height - dh) * 0.5, dw, dh);
    } else {
      const bw = Math.ceil(dims.width * bleedX) + pad * 2;
      const bh = Math.ceil(dims.height * bleedY) + pad * 2;
      finalCanvas = doc.createElement('canvas');
      finalCanvas.width = bw;
      finalCanvas.height = bh;
      const fctx = finalCanvas.getContext('2d');
      if (useBakedBlur) fctx.filter = `blur(${scaledBlur.toFixed(2)}px)`;
      fctx.drawImage(item.img, (bw - dw) * 0.5, (bh - dh) * 0.5, dw, dh);
    }

    items.push({
      canvas: finalCanvas,
      w: finalCanvas.width,
      h: finalCanvas.height,
      role: item.layer.role,
      anim: item.layer.anim,
      durMs: item.durMs,
      ox: item.origin.ox,
      oy: item.origin.oy,
    });
  }

  const entry = { items, cssBlurFallback };
  touchBakeCache(cacheKey, entry);
  return entry;
}

function getOrCreateRuntime(doc) {
  let rt = docRuntimes.get(doc);
  if (!rt) {
    rt = {
      doc,
      layer: null,
      canvas: null,
      ctx: null,
      worker: null,
      workerUrl: '',
      usingWorker: false,
      preset: null,
      bg: null,
      mainItems: null,
      dims: { width: 0, height: 0, scale: 1 },
      lastViewportW: 0,
      lastViewportH: 0,
      isMobile: false,
      blurPx: 0,
      bakeToken: 0,
      rafId: 0,
      animClock: 0,
      lastTickMs: 0,
      resizeTimer: 0,
      blurTimer: 0,
      listenersBound: false,
      onVisibility: null,
      onResize: null,
    };
    docRuntimes.set(doc, rt);
  }
  return rt;
}

function disposeMainItems(rt) {
  if (!rt.mainItems) return;
  for (let i = 0; i < rt.mainItems.length; i++) {
    const src = rt.mainItems[i] && rt.mainItems[i].src;
    if (src && typeof src.close === 'function') {
      try { src.close(); } catch (_) { /* ignore */ }
    }
  }
  rt.mainItems = null;
}

function terminateWorker(rt) {
  if (rt.worker) {
    try { rt.worker.postMessage({ type: 'dispose' }); } catch (_) { /* ignore */ }
    try { rt.worker.terminate(); } catch (_) { /* ignore */ }
    rt.worker = null;
  }
  if (rt.workerUrl) {
    try { URL.revokeObjectURL(rt.workerUrl); } catch (_) { /* ignore */ }
    rt.workerUrl = '';
  }
  rt.usingWorker = false;
}

function stopLoop(rt) {
  if (rt.rafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rt.rafId);
  }
  rt.rafId = 0;
  rt.lastTickMs = 0;
}

function paintCurrentFrameMain(rt) {
  const ctx = rt.ctx;
  const items = rt.mainItems;
  if (!ctx || !items || !items.length) return;
  const cw = rt.dims.width;
  const ch = rt.dims.height;
  if (cw <= 0 || ch <= 0) return;

  const planeW = cw * 1.12;
  const planeH = ch * 1.12;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.role !== 'motion' || !item.anim) {
      ctx.drawImage(item.src, (cw - item.w) * 0.5, (ch - item.h) * 0.5);
      continue;
    }
    const tf = evaluateLayerTransform(item.anim, rt.animClock, item.durMs);
    if (tf.deg !== 0) {
      const px = (cw - planeW) * 0.5 + item.ox * planeW;
      const py = (ch - planeH) * 0.5 + item.oy * planeH;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((tf.deg * Math.PI) / 180);
      ctx.drawImage(item.src, cw * 0.5 - px - item.w * 0.5, ch * 0.5 - py - item.h * 0.5);
      ctx.restore();
    } else {
      const ox = (cw - item.w) * 0.5 + tf.dx * planeW;
      const oy = (ch - item.h) * 0.5 + tf.dy * planeH;
      ctx.drawImage(item.src, ox, oy);
    }
  }

  const overlay = resolveStyleOverlay(rt.doc, rt.bg);
  if (overlay.maskFill) {
    ctx.fillStyle = overlay.maskFill;
    ctx.fillRect(0, 0, cw, ch);
  }
  if (overlay.darkBoost) {
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(0, 0, cw, ch);
  }
}

function startLoopMain(rt) {
  stopLoop(rt);
  if (rt.usingWorker || !rt.mainItems || !rt.canvas || !rt.canvas.isConnected) return;
  if (rt.doc && rt.doc.hidden) return;
  if (prefersReducedMotion(rt.doc)) {
    paintCurrentFrameMain(rt);
    return;
  }
  if (typeof requestAnimationFrame !== 'function') return;

  const nowFn = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  rt.lastTickMs = nowFn();

  const tick = (ts) => {
    rt.rafId = 0;
    if (rt.usingWorker || !rt.mainItems || !rt.canvas || !rt.canvas.isConnected || (rt.doc && rt.doc.hidden)) return;
    const now = Number.isFinite(ts) ? ts : nowFn();
    const dt = Math.min(80, Math.max(0, now - (rt.lastTickMs || now)));
    rt.lastTickMs = now;
    rt.animClock += dt;
    paintCurrentFrameMain(rt);
    rt.rafId = requestAnimationFrame(tick);
  };
  rt.rafId = requestAnimationFrame(tick);
}

function fallbackFromWorkerToMain(rt) {
  workerPipelineAllowed = false;
  terminateWorker(rt);
  if (!rt.layer || !rt.doc) return;
  // 已调过 transferControlToOffscreen 的 canvas 无法再取 2D 上下文，替换一块新 canvas 无缝接管
  const fresh = rt.doc.createElement('canvas');
  fresh.className = 'urppp-bg-svg-canvas';
  if (rt.canvas && rt.canvas.parentNode === rt.layer) {
    rt.layer.replaceChild(fresh, rt.canvas);
  } else {
    rt.layer.appendChild(fresh);
  }
  rt.canvas = fresh;
  try { rt.ctx = fresh.getContext('2d', { alpha: false }); } catch (_) { rt.ctx = null; }
  if (rt.preset && rt.ctx) rebuildBakedBuffers(rt);
}

function tryAttachWorker(rt, canvas) {
  if (!workerPipelineAllowed) return false;
  if (
    typeof canvas.transferControlToOffscreen !== 'function' ||
    typeof Worker !== 'function' ||
    typeof Blob !== 'function' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    typeof createImageBitmap !== 'function'
  ) {
    return false;
  }
  let url = '';
  let worker = null;
  try {
    url = URL.createObjectURL(new Blob([buildWorkerSource()], { type: 'text/javascript' }));
    worker = new Worker(url);
    const offscreen = canvas.transferControlToOffscreen();
    worker.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.type === 'ready' && m.token === rt.bakeToken && rt.layer) {
        rt.layer.classList.add('is-ready');
      } else if (m.type === 'unsupported') {
        fallbackFromWorkerToMain(rt);
      }
    };
    worker.onerror = () => {
      fallbackFromWorkerToMain(rt);
    };
    worker.postMessage(
      {
        type: 'init',
        canvas: offscreen,
        reduced: prefersReducedMotion(rt.doc),
        hidden: !!(rt.doc && rt.doc.hidden),
      },
      [offscreen]
    );
    rt.worker = worker;
    rt.workerUrl = url;
    rt.usingWorker = true;
    return true;
  } catch (_) {
    if (worker) { try { worker.terminate(); } catch (__) { /* ignore */ } }
    if (url) { try { URL.revokeObjectURL(url); } catch (__) { /* ignore */ } }
    workerPipelineAllowed = false;
    return false;
  }
}

function bindListeners(rt) {
  if (rt.listenersBound) return;
  const doc = rt.doc;
  const view = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  if (!doc || typeof doc.addEventListener !== 'function') return;
  rt.listenersBound = true;

  rt.onVisibility = () => {
    const isHidden = !!doc.hidden;
    if (rt.usingWorker && rt.worker) {
      try { rt.worker.postMessage({ type: 'hidden', hidden: isHidden }); } catch (_) { /* ignore */ }
      return;
    }
    if (isHidden) {
      stopLoop(rt);
    } else if (rt.mainItems) {
      paintCurrentFrameMain(rt);
      startLoopMain(rt);
    }
  };
  rt.onResize = () => {
    if (!view || !rt.preset) return;
    const vw = view.innerWidth || 0;
    const vh = Math.max(view.innerHeight || 0, (rt.layer && rt.layer.clientHeight) || 0);
    // 忽略手机浏览器地址栏收放引起的小幅纵向抖动，避免滑动期间反复重建画布
    if (vw === rt.lastViewportW && Math.abs(vh - rt.lastViewportH) < MOBILE_BAR_JITTER_PX) return;
    clearTimeout(rt.resizeTimer);
    rt.resizeTimer = setTimeout(() => {
      if (!rt.preset || !rt.layer || !rt.layer.isConnected) return;
      rebuildBakedBuffers(rt);
    }, RESIZE_DEBOUNCE_MS);
  };

  doc.addEventListener('visibilitychange', rt.onVisibility);
  if (view && typeof view.addEventListener === 'function') {
    view.addEventListener('resize', rt.onResize, { passive: true });
  }
}

function unbindListeners(rt) {
  if (!rt.listenersBound) return;
  rt.listenersBound = false;
  const doc = rt.doc;
  const view = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  if (doc && typeof doc.removeEventListener === 'function' && rt.onVisibility) {
    doc.removeEventListener('visibilitychange', rt.onVisibility);
  }
  if (view && typeof view.removeEventListener === 'function' && rt.onResize) {
    view.removeEventListener('resize', rt.onResize);
  }
  rt.onVisibility = null;
  rt.onResize = null;
}

async function rebuildBakedBuffers(rt) {
  const doc = rt.doc;
  const preset = rt.preset;
  if (!doc || !preset || !rt.canvas || (!rt.usingWorker && !rt.ctx)) return;

  const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = Math.max((view && view.innerWidth) || 0, (rt.layer && rt.layer.clientWidth) || 0) || 1280;
  // 按 layer 实际高度（含移动端 100lvh）计算目标尺寸，工具栏收起时无纵向拉伸
  const vh = Math.max((view && view.innerHeight) || 0, (rt.layer && rt.layer.clientHeight) || 0) || 720;
  const dpr = (view && view.devicePixelRatio) || 1;
  rt.lastViewportW = (view && view.innerWidth) || vw;
  rt.lastViewportH = vh;
  rt.isMobile = detectMobileEnv(doc);

  const blurPx = (rt.bg && rt.bg.blurEnabled && rt.bg.blur > 0) ? rt.bg.blur : 0;
  const dims = computeCanvasDimensions(vw, vh, rt.isMobile, dpr, blurPx > 0);
  rt.blurPx = blurPx;
  const myToken = ++rt.bakeToken;

  const baked = await bakePresetCanvases(doc, preset, dims, blurPx);
  if (rt.bakeToken !== myToken || !baked || !rt.canvas || !rt.layer) return;

  rt.dims = dims;
  rt.layer.classList.toggle('urppp-bg-svg-css-blur', !!baked.cssBlurFallback);
  const overlay = resolveStyleOverlay(doc, rt.bg);

  if (rt.usingWorker && rt.worker) {
    try {
      const bitmaps = await Promise.all(baked.items.map((it) => createImageBitmap(it.canvas)));
      if (rt.bakeToken !== myToken || !rt.usingWorker || !rt.worker) {
        bitmaps.forEach((bm) => { try { bm.close(); } catch (_) { /* ignore */ } });
        return;
      }
      const payload = baked.items.map((it, idx) => ({
        src: bitmaps[idx],
        w: it.w,
        h: it.h,
        role: it.role,
        anim: it.anim,
        durMs: it.durMs,
        ox: it.ox,
        oy: it.oy,
      }));
      rt.worker.postMessage(
        {
          type: 'layers',
          token: myToken,
          width: dims.width,
          height: dims.height,
          items: payload,
          maskFill: overlay.maskFill,
          darkBoost: overlay.darkBoost,
          reduced: prefersReducedMotion(doc),
        },
        bitmaps
      );
      return;
    } catch (_) {
      fallbackFromWorkerToMain(rt);
      return;
    }
  }

  if (!rt.ctx) return;
  const nextItems = [];
  for (let i = 0; i < baked.items.length; i++) {
    const it = baked.items[i];
    let src = it.canvas;
    if (typeof createImageBitmap === 'function') {
      try { src = await createImageBitmap(it.canvas); } catch (_) { src = it.canvas; }
    }
    nextItems.push({
      src,
      w: it.w,
      h: it.h,
      role: it.role,
      anim: it.anim,
      durMs: it.durMs,
      ox: it.ox,
      oy: it.oy,
    });
  }
  if (rt.bakeToken !== myToken || !rt.ctx) {
    nextItems.forEach((it) => { if (it.src && typeof it.src.close === 'function') { try { it.src.close(); } catch (_) {} } });
    return;
  }
  disposeMainItems(rt);
  rt.mainItems = nextItems;
  if (rt.canvas.width !== dims.width) rt.canvas.width = dims.width;
  if (rt.canvas.height !== dims.height) rt.canvas.height = dims.height;
  paintCurrentFrameMain(rt);
  rt.layer.classList.add('is-ready');
  startLoopMain(rt);
}

/** 挂载或更新单画布预烘焙动态预设背景 */
export function mountAnimatedPresetCanvas(doc, preset, bg) {
  if (!doc || !preset || !Array.isArray(preset.layers) || !preset.layers.length) return;
  const root = doc.documentElement;
  if (!root || typeof doc.createElement !== 'function') return;

  const cleanRoot = doc.getElementById('urppp-clean-root');
  const inClean = !!(cleanRoot && cleanRoot.classList && cleanRoot.classList.contains('open'));
  const targetHost = inClean ? cleanRoot : doc.body;
  if (!targetHost) return;

  const rt = getOrCreateRuntime(doc);
  const prevPresetId = rt.preset ? rt.preset.id : '';
  const prevBlur = rt.blurPx;
  const nextBlur = (bg && bg.blurEnabled && bg.blur > 0) ? bg.blur : 0;

  rt.preset = preset;
  rt.bg = bg || null;

  let layer = doc.getElementById('urppp-bg-svg-layer');
  let canvas = layer ? layer.querySelector('.urppp-bg-svg-canvas') : null;
  let freshlyCreated = false;
  if (!layer || !canvas) {
    if (layer) {
      try { layer.remove(); } catch (_) { /* ignore */ }
    }
    terminateWorker(rt);
    stopLoop(rt);
    disposeMainItems(rt);
    rt.ctx = null;

    layer = doc.createElement('div');
    layer.id = 'urppp-bg-svg-layer';
    layer.className = 'urppp-bg-svg-layer';
    layer.setAttribute('aria-hidden', 'true');
    canvas = doc.createElement('canvas');
    canvas.className = 'urppp-bg-svg-canvas';
    layer.appendChild(canvas);
    freshlyCreated = true;
  }
  layer.dataset.urpppPreset = preset.id;
  if (layer.parentNode !== targetHost) {
    targetHost.insertBefore(layer, targetHost.firstChild);
  }

  rt.layer = layer;
  rt.canvas = canvas;
  if (freshlyCreated) {
    if (!tryAttachWorker(rt, canvas) && typeof canvas.getContext === 'function') {
      try { rt.ctx = canvas.getContext('2d', { alpha: false }); } catch (_) { rt.ctx = null; }
    }
  }

  root.classList.add('urppp-custom-bg-animated');
  root.classList.toggle('urppp-bg-in-clean', inClean);
  bindListeners(rt);

  if (!rt.usingWorker && !rt.ctx) return;

  const needsInitialBake = freshlyCreated || prevPresetId !== preset.id || (!rt.usingWorker && !rt.mainItems);
  if (needsInitialBake) {
    layer.classList.remove('is-ready');
    clearTimeout(rt.blurTimer);
    rebuildBakedBuffers(rt);
    return;
  }

  if (Math.abs(nextBlur - prevBlur) >= 0.4) {
    rt.blurPx = nextBlur;
    clearTimeout(rt.blurTimer);
    rt.blurTimer = setTimeout(() => {
      if (rt.preset && rt.preset.id === preset.id) rebuildBakedBuffers(rt);
    }, BLUR_REBAKE_DEBOUNCE_MS);
    return;
  }

  updateAnimatedPresetAppearance(doc, bg);
}

/** 亮暗切换或遮罩微调时即时重绘当前画布帧 */
export function updateAnimatedPresetAppearance(doc, bg) {
  const rt = doc && docRuntimes.get(doc);
  if (!rt || !rt.preset) return;
  if (bg) rt.bg = bg;
  if (rt.usingWorker && rt.worker) {
    const overlay = resolveStyleOverlay(doc, rt.bg);
    try { rt.worker.postMessage({ type: 'style', maskFill: overlay.maskFill, darkBoost: overlay.darkBoost }); } catch (_) { /* ignore */ }
    return;
  }
  if (!rt.mainItems) return;
  paintCurrentFrameMain(rt);
  if (!rt.rafId) startLoopMain(rt);
}

/** 清爽模式开合时零拷贝迁转单画布容器，不打断播放与 Worker */
export function syncAnimatedPresetHost(doc, inClean) {
  if (!doc) return;
  const root = doc.documentElement;
  const cleanRoot = doc.getElementById('urppp-clean-root');
  const layer = doc.getElementById('urppp-bg-svg-layer');
  const targetHost = (inClean && cleanRoot) ? cleanRoot : doc.body;
  if (layer && targetHost && layer.parentNode !== targetHost) {
    targetHost.insertBefore(layer, targetHost.firstChild);
  }
  if (root && root.classList) root.classList.toggle('urppp-bg-in-clean', !!(inClean && cleanRoot));
  const rt = docRuntimes.get(doc);
  if (rt && !rt.usingWorker && rt.mainItems) {
    paintCurrentFrameMain(rt);
    if (!rt.rafId) startLoopMain(rt);
  }
}

/** 切离预设或恢复纯色背景时彻底释放 Worker、循环、监听与 DOM */
export function destroyAnimatedPresetCanvas(doc) {
  if (!doc) return;
  const rt = docRuntimes.get(doc);
  if (rt) {
    rt.bakeToken += 1;
    stopLoop(rt);
    terminateWorker(rt);
    disposeMainItems(rt);
    clearTimeout(rt.resizeTimer);
    clearTimeout(rt.blurTimer);
    rt.resizeTimer = 0;
    rt.blurTimer = 0;
    unbindListeners(rt);
    rt.preset = null;
    rt.bg = null;
    rt.layer = null;
    rt.canvas = null;
    rt.ctx = null;
  }
  const root = doc.documentElement;
  if (root && root.classList) root.classList.remove('urppp-custom-bg-animated', 'urppp-bg-in-clean');
  const existing = doc.getElementById('urppp-bg-svg-layer');
  if (existing) {
    try { existing.remove(); } catch (_) { /* ignore */ }
  }
}
