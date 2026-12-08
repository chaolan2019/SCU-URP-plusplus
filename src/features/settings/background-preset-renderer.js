/**
 * @file 预设动态壁纸预烘焙三层静态位图渲染器（零每帧 JS / 零 Canvas 同步阻塞）。
 *
 * 将内置动态 SVG 预设的 5 个矢量层在初始化时一次性离线光栅化并合批为 3 张静态位图
 * （1 张不透明底图 + 2 张互补运动层，开启背景模糊时直接离线烘焙进位图，运行期零实时
 * 高斯模糊），交由浏览器原生 GPU 合成器以 CSS `transform` 满刷（60/120Hz）驱动：
 * - 运行期 0 次主线程 rAF、0 次 Worker 线程竞争、0 次 OffscreenCanvas SharedImage 同步，
 *   彻底消除移动端按钮点击迟钝；
 * - 滑动期间持续满帧流动不暂停；
 * - 保持桌面最高 1920px、移动最高 960px 锐利画质与 100lvh 防露白铺满。
 */

const DESKTOP_MAX_LONG_EDGE = 1920;
const MOBILE_MAX_LONG_EDGE = 960;
const BLUR_DESKTOP_MAX_LONG_EDGE = 960;
const BLUR_MOBILE_MAX_LONG_EDGE = 540;
const MIN_CANVAS_EDGE = 160;
const RESIZE_DEBOUNCE_MS = 220;
const BLUR_REBAKE_DEBOUNCE_MS = 90;
const MOBILE_BAR_JITTER_PX = 140;
const BAKE_CACHE_LIMIT = 3;

/** 12 条内置图层运动参数（保留供轨迹校验与计算） */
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

/** 三层合批策略：1 层不透明底景 + 2 层反向/错相运动前景，兼顾立体视差与最小 Overdraw */
export const PRESET_BAKED_GROUPS = Object.freeze({
  'golden-gate': [
    { role: 'base',   indices: [0],    anim: '',              dur: '',      origin: '50% 50%' },
    { role: 'motion', indices: [1, 2], anim: 'urpppBgDriftA', dur: '12s',   origin: '50% 50%' },
    { role: 'motion', indices: [3, 4], anim: 'urpppBgDriftD', dur: '13.5s', origin: '50% 50%' },
  ],
  ventura: [
    { role: 'base',   indices: [0],    anim: '',             dur: '',      origin: '50% 50%' },
    { role: 'motion', indices: [1, 2], anim: 'urpppBgSwayB', dur: '11s',   origin: '50% 122%' },
    { role: 'motion', indices: [3, 4], anim: 'urpppBgSwayC', dur: '12.2s', origin: '54% 124%' },
  ],
  monterey: [
    { role: 'base',   indices: [0],    anim: '',               dur: '',      origin: '50% 50%' },
    { role: 'motion', indices: [1, 2], anim: 'urpppBgDriftR',  dur: '12.5s', origin: '50% 50%' },
    { role: 'motion', indices: [3, 4], anim: 'urpppBgDriftL2', dur: '10.5s', origin: '50% 50%' },
  ],
});

const decodedImageCache = new Map();
const bakedBlobCache = new Map();
const docRuntimes = new WeakMap();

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

/** 计算背景位图尺寸：锐利模式下桌面最高 1920px、移动最高 960px（按 DPR 上探至 1.5x），开启模糊时自动减半降载 */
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
  if (!entry || !Array.isArray(entry.planes)) return;
  for (let i = 0; i < entry.planes.length; i++) {
    const url = entry.planes[i] && entry.planes[i].url;
    if (url && /^blob:/i.test(url) && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try { URL.revokeObjectURL(url); } catch (_) { /* ignore */ }
    }
  }
}

function touchBakeCache(key, entry) {
  if (bakedBlobCache.has(key)) bakedBlobCache.delete(key);
  bakedBlobCache.set(key, entry);
  while (bakedBlobCache.size > BAKE_CACHE_LIMIT) {
    const oldestKey = bakedBlobCache.keys().next().value;
    const oldest = bakedBlobCache.get(oldestKey);
    bakedBlobCache.delete(oldestKey);
    disposeBakedEntry(oldest);
  }
}

function canvasToImageUrl(canvas, opaque) {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const mime = opaque ? 'image/jpeg' : 'image/webp';
      const quality = opaque ? 0.92 : 0.90;
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
          return;
        }
        canvas.toBlob((pngBlob) => {
          resolve(pngBlob ? URL.createObjectURL(pngBlob) : canvas.toDataURL('image/png'));
        }, 'image/png');
      }, mime, quality);
      return;
    }
    try {
      resolve(canvas.toDataURL(opaque ? 'image/jpeg' : 'image/png', 0.92));
    } catch (_) {
      resolve('');
    }
  });
}

function resolveGroups(preset) {
  const configured = PRESET_BAKED_GROUPS[preset.id];
  if (configured) return configured;
  return preset.layers.map((layer, idx) => ({
    role: layer.role,
    indices: [idx],
    anim: layer.anim,
    dur: layer.dur,
    origin: layer.origin || '50% 50%',
  }));
}

function computeBleed(preset, vw, vh) {
  const groups = resolveGroups(preset);
  const hasRotate = groups.some((g) => {
    const spec = PRESET_MOTION_SPECS[g.anim];
    return spec && spec.type === 'rotate';
  });
  const bleedX = hasRotate ? Math.min(1.42, Math.max(1.16, 1 + 0.12 * (vh / Math.max(vw, 1)))) : 1.14;
  const bleedY = hasRotate ? 1.16 : 1.14;
  return { groups, bleedX, bleedY };
}

/** 提前触发预设 SVG 图像解码，缩短首屏烘焙等待 */
export function preloadAnimatedPreset(preset) {
  if (!preset || !Array.isArray(preset.layers) || !preset.layers.length) return Promise.resolve(null);
  return decodePresetImages(preset).catch(() => null);
}

/** 等待当前文档的动态预设背景首次烘焙并解码就绪（带超时兜底，不卡死启动遮罩） */
export function waitAnimatedPresetReady(doc, maxMs = 480) {
  const rt = doc && docRuntimes.get(doc);
  if (!rt || !rt.preset) return Promise.resolve();
  if (rt.layer && rt.layer.classList && rt.layer.classList.contains('is-ready')) return Promise.resolve();
  const pending = rt.readyPromise;
  if (!pending || typeof pending.then !== 'function') return Promise.resolve();
  const limit = Math.max(0, Number(maxMs) || 0);
  if (!limit) return pending.catch(() => {});
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, limit);
    pending.then(done, done);
  });
}

async function bakePresetPlanes(doc, preset, dims, blurPx) {
  const blurBucket = blurPx > 0 ? Math.round(blurPx * 2) / 2 : 0;
  const cacheKey = `${preset.id}|${dims.width}x${dims.height}|${blurBucket}`;
  if (bakedBlobCache.has(cacheKey)) {
    const hit = bakedBlobCache.get(cacheKey);
    bakedBlobCache.delete(cacheKey);
    bakedBlobCache.set(cacheKey, hit);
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

  const { groups, bleedX, bleedY } = computeBleed(preset, dims.width, dims.height);

  const refW = decoded[0].natW || 1200;
  const refH = decoded[0].natH || 720;
  const coverScale = Math.max(
    (dims.width * bleedX + pad * 2) / refW,
    (dims.height * bleedY + pad * 2) / refH
  );

  const planes = [];
  for (let g = 0; g < groups.length; g++) {
    const group = groups[g];
    const isBase = group.role === 'base';

    let finalCanvas;
    if (isBase && useBakedBlur) {
      const tmpW = dims.width + pad * 4;
      const tmpH = dims.height + pad * 4;
      const baseScale = Math.max(coverScale, tmpW / refW, tmpH / refH);
      const tmp = doc.createElement('canvas');
      tmp.width = tmpW;
      tmp.height = tmpH;
      const tctx = tmp.getContext('2d');
      tctx.filter = `blur(${scaledBlur.toFixed(2)}px)`;
      for (const idx of group.indices) {
        const it = decoded[idx];
        if (!it) continue;
        const bdw = it.natW * baseScale;
        const bdh = it.natH * baseScale;
        tctx.drawImage(it.img, (tmpW - bdw) * 0.5, (tmpH - bdh) * 0.5, bdw, bdh);
      }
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
      for (const idx of group.indices) {
        const it = decoded[idx];
        if (!it) continue;
        const dw = it.natW * coverScale;
        const dh = it.natH * coverScale;
        fctx.drawImage(it.img, (dims.width - dw) * 0.5, (dims.height - dh) * 0.5, dw, dh);
      }
    } else {
      const bw = Math.ceil(dims.width * bleedX);
      const bh = Math.ceil(dims.height * bleedY);
      finalCanvas = doc.createElement('canvas');
      finalCanvas.width = bw;
      finalCanvas.height = bh;
      const fctx = finalCanvas.getContext('2d');
      if (useBakedBlur) fctx.filter = `blur(${scaledBlur.toFixed(2)}px)`;
      for (const idx of group.indices) {
        const it = decoded[idx];
        if (!it) continue;
        const dw = it.natW * coverScale;
        const dh = it.natH * coverScale;
        fctx.drawImage(it.img, (bw - dw) * 0.5, (bh - dh) * 0.5, dw, dh);
      }
    }

    const url = await canvasToImageUrl(finalCanvas, isBase);
    if (!url) return null;
    planes.push({
      url,
      role: group.role,
      anim: group.anim,
      dur: group.dur,
      origin: group.origin,
      bleedX: isBase ? 1 : bleedX,
      bleedY: isBase ? 1 : bleedY,
    });
  }

  const entry = { planes, cssBlurFallback };
  touchBakeCache(cacheKey, entry);
  return entry;
}

function getOrCreateRuntime(doc) {
  let rt = docRuntimes.get(doc);
  if (!rt) {
    rt = {
      doc,
      layer: null,
      stage: null,
      maskEl: null,
      preset: null,
      bg: null,
      lastViewportW: 0,
      lastViewportH: 0,
      blurPx: 0,
      bakeToken: 0,
      readyPromise: null,
      resizeTimer: 0,
      blurTimer: 0,
      listenersBound: false,
      onResize: null,
    };
    docRuntimes.set(doc, rt);
  }
  return rt;
}

function syncMaskVisibility(rt) {
  if (!rt || !rt.maskEl) return;
  const bg = rt.bg;
  const root = rt.doc && rt.doc.documentElement;
  const isDark = !!(root && root.classList && root.classList.contains('urppp-theme-dark'));
  const needMask = !!(bg && ((bg.maskEnabled && bg.maskOpacity > 0) || (bg.darkBoost && isDark)));
  rt.maskEl.style.display = needMask ? '' : 'none';
}

function bindListeners(rt) {
  if (rt.listenersBound) return;
  const doc = rt.doc;
  const view = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  if (!view || typeof view.addEventListener !== 'function') return;
  rt.listenersBound = true;

  rt.onResize = () => {
    if (!rt.preset) return;
    const vw = view.innerWidth || 0;
    const vh = Math.max(view.innerHeight || 0, (rt.layer && rt.layer.clientHeight) || 0);
    // 忽略手机浏览器地址栏收放引起的小幅纵向抖动，避免滑动期间反复重建位图
    if (vw === rt.lastViewportW && Math.abs(vh - rt.lastViewportH) < MOBILE_BAR_JITTER_PX) return;
    clearTimeout(rt.resizeTimer);
    rt.resizeTimer = setTimeout(() => {
      if (!rt.preset || !rt.layer || !rt.layer.isConnected) return;
      rebuildBakedPlanes(rt);
    }, RESIZE_DEBOUNCE_MS);
  };
  view.addEventListener('resize', rt.onResize, { passive: true });
}

function unbindListeners(rt) {
  if (!rt.listenersBound) return;
  rt.listenersBound = false;
  const doc = rt.doc;
  const view = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  if (view && typeof view.removeEventListener === 'function' && rt.onResize) {
    view.removeEventListener('resize', rt.onResize);
  }
  rt.onResize = null;
}

async function rebuildBakedPlanes(rt) {
  const doc = rt.doc;
  const preset = rt.preset;
  if (!doc || !preset || !rt.layer || !rt.stage) return;

  const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  const vw = Math.max((view && view.innerWidth) || 0, (rt.layer && rt.layer.clientWidth) || 0) || 1280;
  const vh = Math.max((view && view.innerHeight) || 0, (rt.layer && rt.layer.clientHeight) || 0) || 720;
  const dpr = (view && view.devicePixelRatio) || 1;
  const isMobile = detectMobileEnv(doc);
  rt.lastViewportW = (view && view.innerWidth) || vw;
  rt.lastViewportH = vh;

  const blurPx = (rt.bg && rt.bg.blurEnabled && rt.bg.blur > 0) ? rt.bg.blur : 0;
  const dims = computeCanvasDimensions(vw, vh, isMobile, dpr, blurPx > 0);
  // 占位静态底图与预烘焙层保持同构图比例，杜绝未就绪态切到动态层时出现「缩小版跳大」
  const { bleedX, bleedY } = computeBleed(preset, dims.width, dims.height);
  const baseCover = Math.max(dims.width / 1200, dims.height / 720);
  const targetCover = Math.max((dims.width * bleedX) / 1200, (dims.height * bleedY) / 720);
  const placeholderScale = baseCover > 0 ? Math.max(1, targetCover / baseCover) : Math.max(bleedX, bleedY);
  rt.layer.style.setProperty('--urppp-bg-placeholder-scale', placeholderScale.toFixed(4));
  rt.blurPx = blurPx;
  const myToken = ++rt.bakeToken;

  const baked = await bakePresetPlanes(doc, preset, dims, blurPx);
  if (rt.bakeToken !== myToken || !baked || !rt.layer || !rt.stage) return;

  const nodes = baked.planes.map((plane) => {
    const img = doc.createElement('img');
    img.className = 'urppp-bg-svg-img' + (plane.role === 'motion' ? ' is-motion' : '');
    img.alt = '';
    img.decoding = 'async';
    img.src = plane.url;
    if (plane.role === 'motion') {
      const insetX = ((plane.bleedX - 1) * 50).toFixed(2) + '%';
      const insetY = ((plane.bleedY - 1) * 50).toFixed(2) + '%';
      img.style.left = '-' + insetX;
      img.style.top = '-' + insetY;
      img.style.width = (plane.bleedX * 100).toFixed(2) + '%';
      img.style.height = (plane.bleedY * 100).toFixed(2) + '%';
      if (plane.anim) img.style.animationName = plane.anim;
      if (plane.dur) img.style.animationDuration = plane.dur;
      if (plane.origin) img.style.transformOrigin = plane.origin;
    }
    return img;
  });

  // 等 3 张位图解码完再原子切换，消除切换白闪
  await Promise.all(nodes.map((img) => {
    if (typeof img.decode === 'function') return img.decode().catch(() => {});
    return Promise.resolve();
  }));
  if (rt.bakeToken !== myToken || !rt.layer || !rt.stage) return;

  rt.stage.textContent = '';
  for (let i = 0; i < nodes.length; i++) rt.stage.appendChild(nodes[i]);
  rt.layer.classList.toggle('urppp-bg-svg-css-blur', !!baked.cssBlurFallback);
  rt.layer.classList.add('is-ready');
  syncMaskVisibility(rt);
}

/** 挂载或更新三层预烘焙动态预设背景 */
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
  let stage = layer ? layer.querySelector('.urppp-bg-svg-stage') : null;
  let maskEl = layer ? layer.querySelector('.urppp-bg-svg-mask') : null;
  let freshlyCreated = false;
  if (!layer || !stage || !maskEl) {
    if (layer) {
      try { layer.remove(); } catch (_) { /* ignore */ }
    }
    layer = doc.createElement('div');
    layer.id = 'urppp-bg-svg-layer';
    layer.className = 'urppp-bg-svg-layer';
    layer.setAttribute('aria-hidden', 'true');
    stage = doc.createElement('div');
    stage.className = 'urppp-bg-svg-stage';
    maskEl = doc.createElement('div');
    maskEl.className = 'urppp-bg-svg-mask';
    layer.appendChild(stage);
    layer.appendChild(maskEl);
    freshlyCreated = true;
  }
  layer.dataset.urpppPreset = preset.id;
  if (layer.parentNode !== targetHost) {
    targetHost.insertBefore(layer, targetHost.firstChild);
  }

  rt.layer = layer;
  rt.stage = stage;
  rt.maskEl = maskEl;

  root.classList.add('urppp-custom-bg-animated');
  root.classList.toggle('urppp-bg-in-clean', inClean);
  syncMaskVisibility(rt);
  bindListeners(rt);

  if (freshlyCreated || prevPresetId !== preset.id || !stage.childElementCount) {
    layer.classList.remove('is-ready');
    clearTimeout(rt.blurTimer);
    rt.readyPromise = rebuildBakedPlanes(rt);
    return;
  }

  if (Math.abs(nextBlur - prevBlur) >= 0.4) {
    rt.blurPx = nextBlur;
    clearTimeout(rt.blurTimer);
    rt.blurTimer = setTimeout(() => {
      if (rt.preset && rt.preset.id === preset.id) rt.readyPromise = rebuildBakedPlanes(rt);
    }, BLUR_REBAKE_DEBOUNCE_MS);
  }
}

/** 亮暗切换或遮罩微调时即时更新遮罩层显隐 */
export function updateAnimatedPresetAppearance(doc, bg) {
  const rt = doc && docRuntimes.get(doc);
  if (!rt || !rt.preset) return;
  if (bg) rt.bg = bg;
  syncMaskVisibility(rt);
}

/** 清爽模式开合时零拷贝迁转背景层，不打断 GPU 合成动画 */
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
}

/** 切离预设或恢复纯色背景时彻底释放监听与 DOM */
export function destroyAnimatedPresetCanvas(doc) {
  if (!doc) return;
  const rt = docRuntimes.get(doc);
  if (rt) {
    rt.bakeToken += 1;
    clearTimeout(rt.resizeTimer);
    clearTimeout(rt.blurTimer);
    rt.resizeTimer = 0;
    rt.blurTimer = 0;
    unbindListeners(rt);
    rt.preset = null;
    rt.bg = null;
    rt.layer = null;
    rt.stage = null;
    rt.maskEl = null;
  }
  const root = doc.documentElement;
  if (root && root.classList) root.classList.remove('urppp-custom-bg-animated', 'urppp-bg-in-clean');
  const existing = doc.getElementById('urppp-bg-svg-layer');
  if (existing) {
    try { existing.remove(); } catch (_) { /* ignore */ }
  }
}
