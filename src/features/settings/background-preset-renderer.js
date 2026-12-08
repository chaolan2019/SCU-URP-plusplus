/**
 * @file 预设动态壁纸单画布预烘焙渲染器。
 *
 * 将内置动态 SVG 预设的各层矢量图在初始化时一次性光栅化为低分辨率 GPU ImageBitmap
 * （开启背景模糊时直接离线烘焙进位图，运行期零实时高斯模糊），运行时在唯一 1 张不透明
 * <canvas> 上按受控帧率（桌面 24fps / 移动 18fps）合成输出，并在滚动/触控滑动与后台
 * 隐藏期间自动暂停（累积动画时钟无缝续播），从底层消除 5 层全屏 SVG 瓦片 overdraw
 * 与 60/120Hz 全屏脏矩形拖垮液态玻璃及移动端帧率的问题。
 */

import { hexToRgb } from '../../core/color.js';

const DESKTOP_MAX_LONG_EDGE = 720;
const MOBILE_MAX_LONG_EDGE = 420;
const MIN_CANVAS_EDGE = 160;
const DESKTOP_FPS = 24;
const MOBILE_FPS = 18;
const SCROLL_PAUSE_MS = 180;
const RESIZE_DEBOUNCE_MS = 220;
const BLUR_REBAKE_DEBOUNCE_MS = 90;
const MOBILE_BAR_JITTER_PX = 120;
const BAKE_CACHE_LIMIT = 4;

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
/** LRU 缓存已烘焙好的低分辨率图层（key -> { items, cssBlurFallback }） */
const bakedLayerCache = new Map();
/** 每个 document 独立的单画布运行态 */
const docRuntimes = new WeakMap();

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

/** 计算低分辨率背景画布尺寸：桌面长边上限 720px，移动长边上限 420px */
export function computeCanvasDimensions(vw, vh, isMobile) {
  const safeW = Math.max(MIN_CANVAS_EDGE, Number(vw) || 1280);
  const safeH = Math.max(MIN_CANVAS_EDGE, Number(vh) || 720);
  const maxLong = isMobile ? MOBILE_MAX_LONG_EDGE : DESKTOP_MAX_LONG_EDGE;
  const scale = Math.min(1, maxLong / Math.max(safeW, safeH));
  return {
    width: Math.max(MIN_CANVAS_EDGE, Math.round(safeW * scale)),
    height: Math.max(MIN_CANVAS_EDGE, Math.round(safeH * scale)),
    scale,
  };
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

function decodePresetImages(preset) {
  if (decodedImageCache.has(preset.id)) return decodedImageCache.get(preset.id);
  const ImageCtor = typeof Image === 'function' ? Image : null;
  if (!ImageCtor) return Promise.resolve(null);
  const promise = Promise.all(preset.layers.map((layer) => new Promise((resolve) => {
    const img = new ImageCtor();
    img.decoding = 'async';
    img.onload = () => resolve({
      img,
      natW: img.naturalWidth || 960,
      natH: img.naturalHeight || 576,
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

function disposeBakedEntry(entry) {
  if (!entry || !Array.isArray(entry.items)) return;
  for (let i = 0; i < entry.items.length; i++) {
    const src = entry.items[i] && entry.items[i].src;
    if (src && typeof src.close === 'function') {
      try { src.close(); } catch (_) { /* ignore */ }
    }
  }
}

function touchBakeCache(key, entry) {
  if (bakedLayerCache.has(key)) bakedLayerCache.delete(key);
  bakedLayerCache.set(key, entry);
  while (bakedLayerCache.size > BAKE_CACHE_LIMIT) {
    const oldestKey = bakedLayerCache.keys().next().value;
    const oldest = bakedLayerCache.get(oldestKey);
    bakedLayerCache.delete(oldestKey);
    disposeBakedEntry(oldest);
  }
}

async function toGpuDrawable(canvas) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(canvas);
    } catch (_) { /* fallback to offscreen canvas */ }
  }
  return canvas;
}

async function bakePresetLayers(doc, preset, dims, blurPx) {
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

  const refW = decoded[0].natW || 960;
  const refH = decoded[0].natH || 576;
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

    const src = await toGpuDrawable(finalCanvas);
    items.push({
      src,
      w: finalCanvas.width,
      h: finalCanvas.height,
      role: item.layer.role,
      anim: item.layer.anim,
      durMs: item.durMs,
      origin: item.origin,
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
      preset: null,
      bg: null,
      baked: null,
      dims: { width: 0, height: 0, scale: 1 },
      lastViewportW: 0,
      lastViewportH: 0,
      isMobile: false,
      blurPx: 0,
      bakeToken: 0,
      rafId: 0,
      animClock: 0,
      lastTickMs: 0,
      lastDrawMs: 0,
      pauseUntilMs: 0,
      resizeTimer: 0,
      blurTimer: 0,
      listenersBound: false,
      onInteract: null,
      onVisibility: null,
      onResize: null,
    };
    docRuntimes.set(doc, rt);
  }
  return rt;
}

function stopLoop(rt) {
  if (rt.rafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rt.rafId);
  }
  rt.rafId = 0;
  rt.lastTickMs = 0;
}

function paintCurrentFrame(rt) {
  const ctx = rt.ctx;
  const baked = rt.baked;
  if (!ctx || !baked || !baked.items || !baked.items.length) return;
  const cw = rt.dims.width;
  const ch = rt.dims.height;
  if (cw <= 0 || ch <= 0) return;

  const planeW = cw * 1.12;
  const planeH = ch * 1.12;

  for (let i = 0; i < baked.items.length; i++) {
    const item = baked.items[i];
    if (item.role !== 'motion' || !item.anim) {
      ctx.drawImage(item.src, (cw - item.w) * 0.5, (ch - item.h) * 0.5);
      continue;
    }
    const tf = evaluateLayerTransform(item.anim, rt.animClock, item.durMs);
    if (tf.deg !== 0) {
      const px = (cw - planeW) * 0.5 + item.origin.ox * planeW;
      const py = (ch - planeH) * 0.5 + item.origin.oy * planeH;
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

  // 直接在同一不透明画布内合成颜色遮罩与暗色压暗，消除额外全屏 DOM 叠层
  const bg = rt.bg;
  if (bg && bg.maskEnabled && bg.maskOpacity > 0) {
    const { r, g, b } = hexToRgb(bg.maskColor);
    ctx.fillStyle = `rgba(${r},${g},${b},${bg.maskOpacity})`;
    ctx.fillRect(0, 0, cw, ch);
  }
  const root = rt.doc && rt.doc.documentElement;
  if (bg && bg.darkBoost && root && root.classList && root.classList.contains('urppp-theme-dark')) {
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(0, 0, cw, ch);
  }
}

function startLoop(rt) {
  stopLoop(rt);
  if (!rt.baked || !rt.canvas || !rt.canvas.isConnected) return;
  if (rt.doc && rt.doc.hidden) return;
  if (prefersReducedMotion(rt.doc)) {
    paintCurrentFrame(rt);
    return;
  }
  if (typeof requestAnimationFrame !== 'function') return;

  const minInterval = 1000 / (rt.isMobile ? MOBILE_FPS : DESKTOP_FPS);
  const nowFn = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  rt.lastTickMs = nowFn();
  rt.lastDrawMs = 0;

  const tick = (ts) => {
    rt.rafId = 0;
    if (!rt.baked || !rt.canvas || !rt.canvas.isConnected || (rt.doc && rt.doc.hidden)) return;
    const now = Number.isFinite(ts) ? ts : nowFn();
    const dt = Math.min(80, Math.max(0, now - (rt.lastTickMs || now)));
    rt.lastTickMs = now;

    // 滚动/触控滑动期间暂停更新背景画布，让出 100% GPU 带宽，松手后沿累积时钟无缝续播
    if (now >= rt.pauseUntilMs) {
      rt.animClock += dt;
      if (!rt.lastDrawMs || now - rt.lastDrawMs >= minInterval) {
        rt.lastDrawMs = now;
        paintCurrentFrame(rt);
      }
    }
    rt.rafId = requestAnimationFrame(tick);
  };
  rt.rafId = requestAnimationFrame(tick);
}

function bindListeners(rt) {
  if (rt.listenersBound) return;
  const doc = rt.doc;
  const view = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  if (!doc || typeof doc.addEventListener !== 'function') return;
  rt.listenersBound = true;

  rt.onInteract = () => {
    const now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
    rt.pauseUntilMs = now + SCROLL_PAUSE_MS;
  };
  rt.onVisibility = () => {
    if (doc.hidden) {
      stopLoop(rt);
    } else if (rt.baked) {
      paintCurrentFrame(rt);
      startLoop(rt);
    }
  };
  rt.onResize = () => {
    if (!view || !rt.preset) return;
    const vw = view.innerWidth || 0;
    const vh = view.innerHeight || 0;
    // 忽略手机浏览器地址栏收放引起的小幅纵向抖动，避免滑动期间反复重建画布
    if (vw === rt.lastViewportW && Math.abs(vh - rt.lastViewportH) < MOBILE_BAR_JITTER_PX) return;
    clearTimeout(rt.resizeTimer);
    rt.resizeTimer = setTimeout(() => {
      if (!rt.preset || !rt.layer || !rt.layer.isConnected) return;
      rebuildBakedBuffers(rt);
    }, RESIZE_DEBOUNCE_MS);
  };

  doc.addEventListener('scroll', rt.onInteract, { capture: true, passive: true });
  doc.addEventListener('wheel', rt.onInteract, { capture: true, passive: true });
  doc.addEventListener('touchmove', rt.onInteract, { capture: true, passive: true });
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
  if (doc && typeof doc.removeEventListener === 'function') {
    if (rt.onInteract) {
      doc.removeEventListener('scroll', rt.onInteract, { capture: true });
      doc.removeEventListener('wheel', rt.onInteract, { capture: true });
      doc.removeEventListener('touchmove', rt.onInteract, { capture: true });
    }
    if (rt.onVisibility) doc.removeEventListener('visibilitychange', rt.onVisibility);
  }
  if (view && typeof view.removeEventListener === 'function' && rt.onResize) {
    view.removeEventListener('resize', rt.onResize);
  }
  rt.onInteract = null;
  rt.onVisibility = null;
  rt.onResize = null;
}

function rebuildBakedBuffers(rt) {
  const doc = rt.doc;
  const preset = rt.preset;
  if (!doc || !preset || !rt.canvas || !rt.ctx) return;

  const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = (view && view.innerWidth) || 1280;
  const vh = (view && view.innerHeight) || 720;
  rt.lastViewportW = vw;
  rt.lastViewportH = vh;
  rt.isMobile = detectMobileEnv(doc);

  const dims = computeCanvasDimensions(vw, vh, rt.isMobile);
  const blurPx = (rt.bg && rt.bg.blurEnabled && rt.bg.blur > 0) ? rt.bg.blur : 0;
  rt.blurPx = blurPx;
  const myToken = ++rt.bakeToken;

  bakePresetLayers(doc, preset, dims, blurPx).then((baked) => {
    if (rt.bakeToken !== myToken || !baked || !rt.canvas || !rt.layer) return;
    rt.dims = dims;
    rt.baked = baked;
    if (rt.canvas.width !== dims.width) rt.canvas.width = dims.width;
    if (rt.canvas.height !== dims.height) rt.canvas.height = dims.height;
    rt.layer.classList.toggle('urppp-bg-svg-css-blur', !!baked.cssBlurFallback);
    paintCurrentFrame(rt);
    rt.layer.classList.add('is-ready');
    startLoop(rt);
  });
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
  if (!layer || !canvas) {
    if (layer) {
      try { layer.remove(); } catch (_) { /* ignore */ }
    }
    layer = doc.createElement('div');
    layer.id = 'urppp-bg-svg-layer';
    layer.className = 'urppp-bg-svg-layer';
    layer.setAttribute('aria-hidden', 'true');
    canvas = doc.createElement('canvas');
    canvas.className = 'urppp-bg-svg-canvas';
    layer.appendChild(canvas);
  }
  layer.dataset.urpppPreset = preset.id;
  if (layer.parentNode !== targetHost) {
    targetHost.insertBefore(layer, targetHost.firstChild);
  }

  rt.layer = layer;
  rt.canvas = canvas;
  if (!rt.ctx && typeof canvas.getContext === 'function') {
    try { rt.ctx = canvas.getContext('2d', { alpha: false }); } catch (_) { rt.ctx = null; }
  }

  root.classList.add('urppp-custom-bg-animated');
  root.classList.toggle('urppp-bg-in-clean', inClean);
  bindListeners(rt);

  if (!rt.ctx) return;

  if (prevPresetId !== preset.id || !rt.baked) {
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

  // 仅遮罩或暗色压暗变化时零重烘焙、直接瞬时重绘一帧
  paintCurrentFrame(rt);
  if (!rt.rafId) startLoop(rt);
}

/** 亮暗切换或遮罩微调时即时重绘当前画布帧 */
export function updateAnimatedPresetAppearance(doc, bg) {
  const rt = doc && docRuntimes.get(doc);
  if (!rt || !rt.preset || !rt.baked) return;
  if (bg) rt.bg = bg;
  paintCurrentFrame(rt);
}

/** 清爽模式开合时零拷贝迁转单画布容器，不打断播放与缓存 */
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
  if (rt && rt.baked) {
    paintCurrentFrame(rt);
    if (!rt.rafId) startLoop(rt);
  }
}

/** 切离预设或恢复纯色背景时彻底释放循环、监听与 DOM */
export function destroyAnimatedPresetCanvas(doc) {
  if (!doc) return;
  const rt = docRuntimes.get(doc);
  if (rt) {
    rt.bakeToken += 1;
    stopLoop(rt);
    clearTimeout(rt.resizeTimer);
    clearTimeout(rt.blurTimer);
    rt.resizeTimer = 0;
    rt.blurTimer = 0;
    unbindListeners(rt);
    rt.preset = null;
    rt.bg = null;
    rt.baked = null;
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
