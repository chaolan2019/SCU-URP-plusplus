/**
 * @file 自定义背景明暗采样与自适应字体色调判定。
 *
 * 按物理渲染顺序将背景基色与颜色遮罩、暗色压暗层做 Alpha 合成，再依据 WCAG 2.1
 * 相对亮度公式配合迟滞阈值输出 'dark' | 'light' 背景色调，避免动态背景或视频在
 * 明暗临界点反复闪烁。
 */

import { hexToRgb } from '../../core/color.js';

const SAMPLE_SIZE = 24;
const DARK_BOOST_ALPHA = 0.42;
const DARK_THRESHOLD = 0.44;
const LIGHT_THRESHOLD = 0.56;
const NEUTRAL_SPLIT = 0.48;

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

function blendOver(base, overlay, alpha) {
  const a = Math.min(1, Math.max(0, Number(alpha) || 0));
  if (!(a > 0)) return base;
  return {
    r: base.r * (1 - a) + overlay.r * a,
    g: base.g * (1 - a) + overlay.g * a,
    b: base.b * (1 - a) + overlay.b * a,
  };
}

/** 将原图/视频基色按 CSS 叠层顺序与颜色遮罩、暗色压暗层做 Alpha 合成 */
export function compositeBackgroundColor(baseRgb, bg, isDarkMode) {
  if (!baseRgb) return null;
  let color = { r: clampChannel(baseRgb.r), g: clampChannel(baseRgb.g), b: clampChannel(baseRgb.b) };
  if (bg && bg.maskEnabled && bg.maskOpacity > 0) {
    color = blendOver(color, hexToRgb(bg.maskColor), bg.maskOpacity);
  }
  if (bg && bg.darkBoost && isDarkMode) {
    color = blendOver(color, { r: 0, g: 0, b: 0 }, DARK_BOOST_ALPHA);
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
  if (!Number.isFinite(lum)) return previousTone === 'dark' || previousTone === 'light' ? previousTone : '';
  if (lum < DARK_THRESHOLD) return 'dark';
  if (lum > LIGHT_THRESHOLD) return 'light';
  if (previousTone === 'dark' || previousTone === 'light') return previousTone;
  return lum < NEUTRAL_SPLIT ? 'dark' : 'light';
}

export function evaluateBackgroundTone(baseRgb, bg, isDarkMode, previousTone) {
  const composite = compositeBackgroundColor(baseRgb, bg, isDarkMode);
  if (!composite) return '';
  return resolveBackgroundTone(relativeLuminance(composite), previousTone);
}

/** 从已加载的 Image / Video 元素做低分辨率像素采样，返回平均 RGB */
export function sampleDrawableRgb(drawable, doc) {
  if (!drawable || !doc || typeof doc.createElement !== 'function') return null;
  try {
    const canvas = doc.createElement('canvas');
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(drawable, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const data = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] / 255;
      if (a <= 0.01) continue;
      rSum += data[i] * a;
      gSum += data[i + 1] * a;
      bSum += data[i + 2] * a;
      weightSum += a;
    }
    if (weightSum <= 0) return null;
    return {
      r: Math.round(rSum / weightSum),
      g: Math.round(gSum / weightSum),
      b: Math.round(bSum / weightSum),
    };
  } catch (_) {
    return null;
  }
}

export function sampleVideoElementRgb(video, doc) {
  if (!video || Number(video.readyState) < 2 || !(video.videoWidth > 0)) return null;
  return sampleDrawableRgb(video, doc);
}

function loadAndSampleImage(url, doc, useCors) {
  return new Promise((resolve) => {
    if (typeof Image !== 'function') { resolve(null); return; }
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    let settled = false;
    const finish = (rgb) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(rgb);
    };
    const timer = setTimeout(() => finish(null), 5000);
    img.onload = () => finish(sampleDrawableRgb(img, doc));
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

/** 采样图片或 SVG data URL 的平均 RGB；网络图 CORS 受限时自动降级 GM 请求 */
export async function sampleImageUrlRgb(url, doc, gmXmlHttp) {
  if (!url || !doc) return null;
  if (/^data:/i.test(url)) {
    return loadAndSampleImage(url, doc, false);
  }
  const direct = await loadAndSampleImage(url, doc, true);
  if (direct) return direct;
  if (typeof gmXmlHttp !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  const blob = await fetchViaGmBlob(url, gmXmlHttp);
  if (!blob) return null;
  const objUrl = URL.createObjectURL(blob);
  try {
    return await loadAndSampleImage(objUrl, doc, false);
  } finally {
    try { URL.revokeObjectURL(objUrl); } catch (_) { /* ignore */ }
  }
}
