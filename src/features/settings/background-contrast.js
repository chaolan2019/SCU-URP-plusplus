/**
 * @file 自定义背景区域亮度采样与多阶灰度自适应字色计算。
 *
 * 将壁纸（图片、动态 SVG 预设、视频帧）采样为 32×20 空间 RGB 网格，
 * 按 CSS background-size: cover; background-position: center 精确映射每个文字元素的视口矩形，
 * 叠加颜色遮罩、暗色压暗与元素自身半透明衬色后，按 WCAG 2.1 相对亮度映射至 6 档灰度字色，
 * 并在明暗临界区加入迟滞带防止滚动或视频播放时闪烁。
 */

import { hexToRgb } from '../../core/color.js';

export const SAMPLE_GRID_WIDTH = 32;
export const SAMPLE_GRID_HEIGHT = 20;
const DARK_BOOST_ALPHA = 0.42;
// sRGB 中灰 (rgb 128) 的 WCAG 相对亮度约 0.216；白字与黑字等对比交点在 0.179，
// 结合高背光屏幕的观感把明暗翻转迟滞带设在 [0.27, 0.33]
const DARK_THRESHOLD = 0.27;
const LIGHT_THRESHOLD = 0.33;
const NEUTRAL_SPLIT = 0.30;

const INK_LEVELS = {
  'dark-0': {
    tier: 'dark-0',
    polarity: 'dark',
    primary: '#e8ecf4',
    secondary: 'rgba(232,236,244,0.74)',
    shadow: '0 1px 2px rgba(0,0,0,0.22)',
    border: 'rgba(232,236,244,0.20)',
  },
  'dark-1': {
    tier: 'dark-1',
    polarity: 'dark',
    primary: '#f4f6fa',
    secondary: 'rgba(244,246,250,0.82)',
    shadow: '0 1px 2px rgba(0,0,0,0.38)',
    border: 'rgba(244,246,250,0.24)',
  },
  'dark-2': {
    tier: 'dark-2',
    polarity: 'dark',
    primary: '#ffffff',
    secondary: 'rgba(255,255,255,0.92)',
    shadow: '0 1px 3px rgba(0,0,0,0.58)',
    border: 'rgba(255,255,255,0.30)',
  },
  'light-2': {
    tier: 'light-2',
    polarity: 'light',
    primary: '#0a0d14',
    secondary: 'rgba(10,13,20,0.86)',
    shadow: '0 1px 3px rgba(255,255,255,0.58)',
    border: 'rgba(10,13,20,0.24)',
  },
  'light-1': {
    tier: 'light-1',
    polarity: 'light',
    primary: '#181c24',
    secondary: 'rgba(24,28,36,0.78)',
    shadow: '0 1px 2px rgba(255,255,255,0.34)',
    border: 'rgba(24,28,36,0.18)',
  },
  'light-0': {
    tier: 'light-0',
    polarity: 'light',
    primary: '#262a34',
    secondary: 'rgba(38,42,52,0.70)',
    shadow: 'none',
    border: 'rgba(38,42,52,0.14)',
  },
};

function clampChannel(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(255, Math.max(0, Math.round(n)));
}

function linearizeChannel(channel255) {
  const s = clampChannel(channel255) / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** WCAG 2.1 相对亮度（0 = 纯黑，1 = 纯白） */
export function relativeLuminance(rgb) {
  if (!rgb) return 0.5;
  const r = linearizeChannel(rgb.r);
  const g = linearizeChannel(rgb.g);
  const b = linearizeChannel(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 常规 Src-Over Alpha 混合 */
export function blendOver(base, overlay, alpha) {
  const a = Math.min(1, Math.max(0, Number(alpha) || 0));
  if (!(a > 0)) return base;
  return {
    r: base.r * (1 - a) + overlay.r * a,
    g: base.g * (1 - a) + overlay.g * a,
    b: base.b * (1 - a) + overlay.b * a,
  };
}

/** 将壁纸基色按实际叠层顺序依次合成颜色遮罩、暗色压暗层以及可选的轻量半透明元素衬色 */
export function compositeBackgroundColor(baseRgb, bg, isDarkMode, surfaceTint) {
  if (!baseRgb) return null;
  let color = { r: clampChannel(baseRgb.r), g: clampChannel(baseRgb.g), b: clampChannel(baseRgb.b) };
  if (bg && bg.maskEnabled && bg.maskOpacity > 0) {
    color = blendOver(color, hexToRgb(bg.maskColor), bg.maskOpacity);
  }
  if (bg && bg.darkBoost && isDarkMode) {
    color = blendOver(color, { r: 0, g: 0, b: 0 }, DARK_BOOST_ALPHA);
  }
  if (surfaceTint && surfaceTint.a > 0) {
    color = blendOver(color, surfaceTint, surfaceTint.a);
  }
  return {
    r: clampChannel(color.r),
    g: clampChannel(color.g),
    b: clampChannel(color.b),
  };
}

/** 带迟滞区间的明暗判定：返回背景自身色调 'dark'（需浅字）或 'light'（需深字） */
export function resolveBackgroundTone(luminance, previousTone) {
  const lum = Number(luminance);
  const prev = previousTone === 'dark' || previousTone === 'light' ? previousTone : '';
  if (!Number.isFinite(lum)) return prev;
  if (lum < DARK_THRESHOLD) return 'dark';
  if (lum > LIGHT_THRESHOLD) return 'light';
  if (prev) return prev;
  return lum < NEUTRAL_SPLIT ? 'dark' : 'light';
}

export function evaluateBackgroundTone(baseRgb, bg, isDarkMode, previousTone) {
  const composite = compositeBackgroundColor(baseRgb, bg, isDarkMode);
  if (!composite) return '';
  return resolveBackgroundTone(relativeLuminance(composite), previousTone);
}

/** 按局部相对亮度映射 6 档高对比字色，不同灰度区域呈现差异化字色与对比度保护 */
export function resolveGrayscaleInk(luminance, previousTier) {
  const lum = Number(luminance);
  const prevPolarity = String(previousTier || '').startsWith('dark')
    ? 'dark'
    : (String(previousTier || '').startsWith('light') ? 'light' : '');
  const polarity = resolveBackgroundTone(lum, prevPolarity) || 'dark';
  if (polarity === 'dark') {
    if (lum < 0.06) return INK_LEVELS['dark-0'];
    if (lum < 0.16) return INK_LEVELS['dark-1'];
    return INK_LEVELS['dark-2'];
  }
  if (lum < 0.50) return INK_LEVELS['light-2'];
  if (lum < 0.78) return INK_LEVELS['light-1'];
  return INK_LEVELS['light-0'];
}

/** 从采样网格按 background-size: cover; background-position: center 投影提取指定视口矩形的平均 RGB */
export function sampleGridRegionRgb(grid, rect, viewport, padPx = 0) {
  if (!grid || !grid.data || !rect || !viewport) return null;
  const vw = Number(viewport.width) || 0;
  const vh = Number(viewport.height) || 0;
  if (!(vw > 0 && vh > 0)) return null;

  const pad = Math.max(0, Number(padPx) || 0);
  const left = Math.max(0, Math.min(vw, (Number(rect.left) || 0) - pad));
  const top = Math.max(0, Math.min(vh, (Number(rect.top) || 0) - pad));
  const rightRaw = rect.right != null ? Number(rect.right) : ((Number(rect.left) || 0) + (Number(rect.width) || 0));
  const bottomRaw = rect.bottom != null ? Number(rect.bottom) : ((Number(rect.top) || 0) + (Number(rect.height) || 0));
  const right = Math.max(0, Math.min(vw, rightRaw + pad));
  const bottom = Math.max(0, Math.min(vh, bottomRaw + pad));
  if (right <= left || bottom <= top) return null;

  const vr = vw / vh;
  const ar = grid.aspect > 0 ? grid.aspect : vr;
  let uMin = 0;
  let uMax = 1;
  let vMin = 0;
  let vMax = 1;
  if (ar > vr) {
    const span = vr / ar;
    uMin = (1 - span) / 2;
    uMax = 1 - uMin;
  } else if (ar < vr) {
    const span = ar / vr;
    vMin = (1 - span) / 2;
    vMax = 1 - vMin;
  }

  const u0 = uMin + (left / vw) * (uMax - uMin);
  const u1 = uMin + (right / vw) * (uMax - uMin);
  const v0 = vMin + (top / vh) * (vMax - vMin);
  const v1 = vMin + (bottom / vh) * (vMax - vMin);

  const gw = grid.width;
  const gh = grid.height;
  const gx0 = Math.max(0, Math.min(gw - 1, Math.floor(u0 * gw)));
  const gx1 = Math.max(gx0, Math.min(gw - 1, Math.ceil(u1 * gw) - 1));
  const gy0 = Math.max(0, Math.min(gh - 1, Math.floor(v0 * gh)));
  const gy1 = Math.max(gy0, Math.min(gh - 1, Math.ceil(v1 * gh) - 1));

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;
  const data = grid.data;
  for (let y = gy0; y <= gy1; y++) {
    const rowOff = y * gw * 3;
    for (let x = gx0; x <= gx1; x++) {
      const idx = rowOff + x * 3;
      rSum += data[idx];
      gSum += data[idx + 1];
      bSum += data[idx + 2];
      count++;
    }
  }
  if (!count) return grid.avgRgb || null;
  return {
    r: Math.round(rSum / count),
    g: Math.round(gSum / count),
    b: Math.round(bSum / count),
  };
}

/** 从已加载的 Image / Video 元素采样 32×20 空间 RGB 网格及整图均值 */
export function sampleDrawableGrid(drawable, doc) {
  if (!drawable || !doc || typeof doc.createElement !== 'function') return null;
  try {
    const canvas = doc.createElement('canvas');
    canvas.width = SAMPLE_GRID_WIDTH;
    canvas.height = SAMPLE_GRID_HEIGHT;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(drawable, 0, 0, SAMPLE_GRID_WIDTH, SAMPLE_GRID_HEIGHT);
    const pixels = ctx.getImageData(0, 0, SAMPLE_GRID_WIDTH, SAMPLE_GRID_HEIGHT).data;
    const cellCount = SAMPLE_GRID_WIDTH * SAMPLE_GRID_HEIGHT;
    const gridData = new Uint8ClampedArray(cellCount * 3);
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;
    for (let i = 0, j = 0; i < pixels.length; i += 4, j += 3) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const a = pixels[i + 3] / 255;
      gridData[j] = r;
      gridData[j + 1] = g;
      gridData[j + 2] = b;
      if (a > 0.01) {
        rSum += r * a;
        gSum += g * a;
        bSum += b * a;
        weightSum += a;
      }
    }
    if (weightSum <= 0) return null;
    const nw = Number(drawable.naturalWidth || drawable.videoWidth || drawable.width) || SAMPLE_GRID_WIDTH;
    const nh = Number(drawable.naturalHeight || drawable.videoHeight || drawable.height) || SAMPLE_GRID_HEIGHT;
    return {
      width: SAMPLE_GRID_WIDTH,
      height: SAMPLE_GRID_HEIGHT,
      aspect: nw / Math.max(1, nh),
      data: gridData,
      avgRgb: {
        r: Math.round(rSum / weightSum),
        g: Math.round(gSum / weightSum),
        b: Math.round(bSum / weightSum),
      },
    };
  } catch (_) {
    return null;
  }
}

export function sampleDrawableRgb(drawable, doc) {
  const grid = sampleDrawableGrid(drawable, doc);
  return grid ? grid.avgRgb : null;
}

export function sampleVideoElementGrid(video, doc) {
  if (!video || Number(video.readyState) < 2 || !(video.videoWidth > 0)) return null;
  return sampleDrawableGrid(video, doc);
}

export function sampleVideoElementRgb(video, doc) {
  const grid = sampleVideoElementGrid(video, doc);
  return grid ? grid.avgRgb : null;
}

function loadAndSampleImageGrid(url, doc, useCors) {
  return new Promise((resolve) => {
    if (typeof Image !== 'function') { resolve(null); return; }
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    let settled = false;
    const finish = (grid) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(grid);
    };
    const timer = setTimeout(() => finish(null), 5000);
    img.onload = () => finish(sampleDrawableGrid(img, doc));
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function fetchViaGmBlob(url, gmXmlHttp) {
  return new Promise((resolve) => {
    if (typeof gmXmlHttp !== 'function') { resolve(null); return; }
    try {
      gmXmlHttp({
        method: 'GET',
        url,
        responseType: 'blob',
        timeout: 6000,
        onload: (res) => resolve(res && res.status >= 200 && res.status < 300 && res.response ? res.response : null),
        onerror: () => resolve(null),
        ontimeout: () => resolve(null),
      });
    } catch (_) {
      resolve(null);
    }
  });
}

/** 采样图片或 SVG data URL 的空间亮度网格；网络图 CORS 受限时自动降级 GM 请求 */
export async function sampleImageUrlGrid(url, doc, gmXmlHttp) {
  if (!url || !doc) return null;
  if (/^data:/i.test(url)) {
    return loadAndSampleImageGrid(url, doc, false);
  }
  const direct = await loadAndSampleImageGrid(url, doc, true);
  if (direct) return direct;
  if (typeof gmXmlHttp !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  const blob = await fetchViaGmBlob(url, gmXmlHttp);
  if (!blob) return null;
  const objUrl = URL.createObjectURL(blob);
  try {
    return await loadAndSampleImageGrid(objUrl, doc, false);
  } finally {
    try { URL.revokeObjectURL(objUrl); } catch (_) { /* ignore */ }
  }
}

export async function sampleImageUrlRgb(url, doc, gmXmlHttp) {
  const grid = await sampleImageUrlGrid(url, doc, gmXmlHttp);
  return grid ? grid.avgRgb : null;
}
