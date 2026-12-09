/**
 * @file 自定义背景（图片、视频与动态 SVG 预设）：设置读写、本地媒体导入、模糊/颜色遮罩、页面应用。
 *
 * - 图片与内置动态 SVG 预设画在 body::before 与 #urppp-clean-root::before（z-index:-1），
 *   模糊与颜色遮罩均隔离在背景层，清爽模式的 clip-path 揭示动画可自然裁切。
 * - 视频背景挂在固定定位的 .urppp-bg-video-layer（内部含 <video> 与遮罩层），本地视频原始 Blob
 *   存入同源 IndexedDB，GM 存储仅保存轻量配置；普通页与清爽模式稳态下始终只解码一路视频。
 */

import { hexToRgb } from '../../core/color.js';
import { openBackgroundCrop } from './background-crop.js';
import { shakeInvalidField } from '../ui-motion/index.js';
import { BACKGROUND_PRESETS, getBackgroundPreset } from './background-presets.js';
import {
  destroyAnimatedPresetCanvas,
  mountAnimatedPresetCanvas,
  preloadAnimatedPreset,
  syncAnimatedPresetHost,
  updateAnimatedPresetAppearance,
  waitAnimatedPresetReady,
} from './background-preset-renderer.js';
import {
  compositeBackgroundColor,
  evaluateBackgroundTone,
  sampleImageUrlGrid,
  sampleVideoElementGrid,
} from './background-contrast.js';
import {
  clearRegionalTextAdaptation,
  syncRegionalTextAdaptation,
} from './background-text-adapt.js';
import {
  VIDEO_IDB_KEY,
  VIDEO_MAX_BYTES,
  clearLocalVideoBlob,
  isVideoStorageSupported,
  loadLocalVideoBlob,
  saveLocalVideoBlob,
} from './background-video-store.js';

export const BACKGROUND_KEY = '{{SECRET_m4t7bg2c}}';
export const BACKGROUND_MAX_EDGE = 1920;
export const BACKGROUND_MAX_DATA_URL = 3 * 1024 * 1024;
export { BACKGROUND_PRESETS, VIDEO_IDB_KEY, VIDEO_MAX_BYTES };

const MAX_BLUR = 24;
const MAX_MASK = 0.85;
const VIDEO_SAMPLE_INTERVAL_MS = 2500;
const VIDEO_EXT_RE = /\.(?:mp4|webm|mov|m4v|ogv)(?:$|[?#])/i;
const VALID_KINDS = new Set(['none', 'url', 'local', 'preset', 'video-url', 'local-video']);

const videoRuntime = {
  token: 0,
  objectUrl: '',
  activeUrl: '',
  activePresetId: '',
  kind: 'none',
  cleanOpen: false,
  bodyPauseTimer: 0,
  visibilityBoundDocs: new WeakSet(),
};

const toneRuntime = {
  token: 0,
  sourceKey: '',
  grid: null,
  baseRgb: null,
  tone: '',
  lastBg: null,
  sampleTimer: 0,
};

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function normalizeHexColor(value) {
  const raw = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : '#000000';
}

export function isVideoUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  return /^data:video\//i.test(raw) || VIDEO_EXT_RE.test(raw);
}

export function isVideoFile(file) {
  if (!file) return false;
  const type = String(file.type || '');
  const name = String(file.name || '');
  return /^video\//i.test(type) || VIDEO_EXT_RE.test(name);
}

export function isVideoBackground(background) {
  const kind = background && background.kind;
  return kind === 'video-url' || kind === 'local-video';
}

/** 去掉脚本协议等不可用形态；支持 http(s)、协议相对、裸域名、data:image 与 data:video */
export function normalizeBackgroundUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^javascript:/i.test(raw)) return '';
  if (/^data:(?:image|video)\//i.test(raw)) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^\/\//.test(raw)) return 'https:' + raw;
  if (/^[\w.-]+\.[a-z]{2,}\//i.test(raw)) return 'https://' + raw;
  return '';
}

function normalizeBackgroundSource(raw) {
  const kind = VALID_KINDS.has(raw.kind) ? raw.kind : 'none';
  if (kind === 'none') return { kind: 'none', value: '' };
  if (kind === 'preset') {
    const preset = getBackgroundPreset(raw.value);
    return preset ? { kind: 'preset', value: preset.id } : { kind: 'none', value: '' };
  }
  if (kind === 'local-video') {
    const rawVal = String(raw.value || '').trim();
    const ok = rawVal === VIDEO_IDB_KEY || /^data:video\//i.test(rawVal);
    if (!ok) return { kind: 'none', value: '' };
    return {
      kind: 'local-video',
      value: rawVal,
      videoSize: Math.max(0, Math.round(Number(raw.videoSize) || 0)),
      videoName: String(raw.videoName || '').trim().slice(0, 80),
    };
  }
  const value = normalizeBackgroundUrl(raw.value);
  if (!value) return { kind: 'none', value: '' };
  if (kind === 'local' && !/^data:image\//i.test(value)) return { kind: 'none', value: '' };
  return { kind, value };
}

/** 归一化自定义背景配置，向后兼容旧版图片配置 */
export function normalizeBackground(raw) {
  if (!raw) return normalizeBackground({});
  if (typeof raw === 'string') {
    try { return normalizeBackground(JSON.parse(raw)); } catch (_) { return normalizeBackground({}); }
  }
  const source = normalizeBackgroundSource(raw);
  const base = {
    kind: source.kind,
    value: source.value,
    blurEnabled: !!raw.blurEnabled,
    blur: clamp(raw.blur == null ? 10 : raw.blur, 0, MAX_BLUR),
    maskEnabled: !!raw.maskEnabled,
    maskColor: normalizeHexColor(raw.maskColor),
    maskOpacity: clamp(raw.maskOpacity == null ? 0.35 : raw.maskOpacity, 0, MAX_MASK),
    darkBoost: !!raw.darkBoost,
    autoTextColor: raw.autoTextColor !== false,
  };
  if (source.kind === 'local-video') {
    base.videoSize = source.videoSize;
    base.videoName = source.videoName;
  }
  return base;
}

export function backgroundCssValue(background) {
  const bg = normalizeBackground(background);
  if (bg.kind === 'none' || isVideoBackground(bg)) return 'none';
  const rawUrl = bg.kind === 'preset' ? (getBackgroundPreset(bg.value)?.dataUrl || '') : bg.value;
  if (!rawUrl) return 'none';
  return 'url("' + rawUrl.replace(/["\\]/g, '\\$&') + '")';
}

/** 颜色遮罩层：关闭或无透明度时返回透明渐变，保持背景层列表结构稳定 */
export function backgroundMaskValue(background) {
  const bg = normalizeBackground(background);
  if (!bg.maskEnabled || !(bg.maskOpacity > 0)) {
    return 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0))';
  }
  const { r, g, b } = hexToRgb(bg.maskColor);
  return 'linear-gradient(rgba(' + r + ',' + g + ',' + b + ',' + bg.maskOpacity + '), rgba(' + r + ',' + g + ',' + b + ',' + bg.maskOpacity + '))';
}

export function backgroundBlurValue(background) {
  const bg = normalizeBackground(background);
  return (bg.blurEnabled ? bg.blur : 0) + 'px';
}

function revokeManagedObjectUrl() {
  if (!videoRuntime.objectUrl) return;
  const oldUrl = videoRuntime.objectUrl;
  videoRuntime.objectUrl = '';
  try {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(oldUrl);
    }
  } catch (_) { /* ignore */ }
}

function safePlay(video) {
  if (!video || typeof video.play !== 'function') return;
  try {
    const p = video.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (_) { /* ignore */ }
}

function safePause(video) {
  if (!video || typeof video.pause !== 'function') return;
  try { video.pause(); } catch (_) { /* ignore */ }
}

function createVideoElement(doc, className) {
  const video = doc.createElement('video');
  video.className = className;
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.autoplay = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('muted', '');
  video.setAttribute('loop', '');
  video.setAttribute('autoplay', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  return video;
}

function stopVideoToneSampling() {
  if (toneRuntime.sampleTimer) {
    clearInterval(toneRuntime.sampleTimer);
    toneRuntime.sampleTimer = 0;
  }
}

function clearToneState(doc) {
  stopVideoToneSampling();
  toneRuntime.tone = '';
  clearRegionalTextAdaptation(doc);
  const root = doc && doc.documentElement;
  if (!root) return;
  root.classList.remove('urppp-bg-auto-text');
  root.removeAttribute('data-urppp-bg-tone');
}

function applyFallbackColor(doc, bg) {
  const root = doc && doc.documentElement;
  if (!root || !root.style) return;
  if (!bg || bg.kind === 'none' || !toneRuntime.baseRgb) {
    root.style.removeProperty('--urppp-bg-fallback');
    return;
  }
  const isDark = root.classList.contains('urppp-theme-dark');
  const rgb = compositeBackgroundColor(toneRuntime.baseRgb, bg, isDark);
  root.style.setProperty('--urppp-bg-fallback', `rgb(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)})`);
}

function commitToneToRoot(doc, bg, options = {}) {
  const root = doc && doc.documentElement;
  if (!root) return;
  applyFallbackColor(doc, bg);
  if (!bg || bg.kind === 'none' || !bg.autoTextColor) {
    clearToneState(doc);
    return;
  }
  if (!toneRuntime.grid || !toneRuntime.baseRgb) return;
  const isDark = root.classList.contains('urppp-theme-dark');
  const nextTone = evaluateBackgroundTone(toneRuntime.baseRgb, bg, isDark, toneRuntime.tone);
  if (nextTone) {
    toneRuntime.tone = nextTone;
    root.dataset.urpppBgTone = nextTone;
  }
  root.classList.add('urppp-bg-auto-text');
  syncRegionalTextAdaptation(doc, toneRuntime.grid, bg, options);
}

function sampleActiveVideoTone(doc) {
  const bg = toneRuntime.lastBg;
  if (!doc || !bg || !bg.autoTextColor || !isVideoBackground(bg)) return;
  if (doc.hidden) return;
  const cleanVideo = doc.querySelector('#urppp-clean-root > .urppp-bg-video-layer video');
  const bodyVideo = doc.querySelector('#urppp-bg-video-layer video');
  const target = (videoRuntime.cleanOpen && cleanVideo) ? cleanVideo : (bodyVideo || cleanVideo);
  const grid = sampleVideoElementGrid(target, doc);
  if (!grid) return;
  toneRuntime.grid = grid;
  toneRuntime.baseRgb = grid.avgRgb;
  commitToneToRoot(doc, bg, { rescan: false });
}

function startVideoToneSampling(doc) {
  stopVideoToneSampling();
  const bg = toneRuntime.lastBg;
  if (!doc || !bg || !bg.autoTextColor || !isVideoBackground(bg)) return;
  sampleActiveVideoTone(doc);
  toneRuntime.sampleTimer = setInterval(() => sampleActiveVideoTone(doc), VIDEO_SAMPLE_INTERVAL_MS);
}

function updateImageContrast(doc, bg, gmXmlHttp) {
  stopVideoToneSampling();
  toneRuntime.lastBg = bg;
  if (!bg || bg.kind === 'none') {
    applyFallbackColor(doc, null);
    clearToneState(doc);
    return;
  }
  const sourceKey = bg.kind + ':' + bg.value;
  if (toneRuntime.sourceKey === sourceKey && toneRuntime.grid) {
    commitToneToRoot(doc, bg, { rescan: true });
    return;
  }
  const myToken = ++toneRuntime.token;
  toneRuntime.sourceKey = sourceKey;
  toneRuntime.grid = null;
  toneRuntime.baseRgb = null;
  toneRuntime.tone = '';
  const url = bg.kind === 'preset' ? (getBackgroundPreset(bg.value)?.dataUrl || '') : bg.value;
  if (!url) {
    applyFallbackColor(doc, null);
    clearToneState(doc);
    return;
  }
  sampleImageUrlGrid(url, doc, gmXmlHttp).then((grid) => {
    if (toneRuntime.token !== myToken) return;
    if (!grid) {
      applyFallbackColor(doc, null);
      clearToneState(doc);
      return;
    }
    toneRuntime.grid = grid;
    toneRuntime.baseRgb = grid.avgRgb;
    commitToneToRoot(doc, toneRuntime.lastBg || bg, { rescan: true, settleMs: 260 });
  });
}

/** 主题亮暗或皮肤切换时立刻重算区域自适应字色并同步预设画布压暗层 */
export function refreshBackgroundContrast(doc, background) {
  const bg = background ? normalizeBackground(background) : toneRuntime.lastBg;
  if (doc && bg && bg.kind === 'preset') {
    updateAnimatedPresetAppearance(doc, bg);
  }
  if (doc) applyFallbackColor(doc, bg);
  if (!doc || !bg || bg.kind === 'none' || !bg.autoTextColor) {
    clearToneState(doc);
    return;
  }
  toneRuntime.lastBg = bg;
  commitToneToRoot(doc, bg, { rescan: true });
}

function ensureHostVideoLayer(doc, host, id) {
  if (!host) return null;
  let layer = id ? doc.getElementById(id) : host.querySelector(':scope > .urppp-bg-video-layer');
  if (!layer) {
    layer = doc.createElement('div');
    if (id) layer.id = id;
    layer.className = 'urppp-bg-video-layer';
    layer.setAttribute('aria-hidden', 'true');
    const video = createVideoElement(doc, 'urppp-bg-video');
    video.addEventListener('loadeddata', () => {
      layer.classList.add('is-ready');
      sampleActiveVideoTone(doc);
    });
    video.addEventListener('canplay', () => layer.classList.add('is-ready'));
    const mask = doc.createElement('div');
    mask.className = 'urppp-bg-video-mask';
    layer.appendChild(video);
    layer.appendChild(mask);
    host.insertBefore(layer, host.firstChild);
  }
  return layer;
}

function removeVideoLayer(layer) {
  if (!layer) return;
  const video = layer.querySelector('video');
  if (video) {
    safePause(video);
    try { video.removeAttribute('src'); video.load(); } catch (_) { /* ignore */ }
  }
  try { layer.remove(); } catch (_) { /* ignore */ }
}

function clearAllVideoLayers(doc) {
  clearTimeout(videoRuntime.bodyPauseTimer);
  videoRuntime.bodyPauseTimer = 0;
  if (!doc) return;
  removeVideoLayer(doc.getElementById('urppp-bg-video-layer'));
  const cleanRoot = doc.getElementById('urppp-clean-root');
  if (cleanRoot) removeVideoLayer(cleanRoot.querySelector('.urppp-bg-video-layer'));
}

function clearAnimatedPresetLayers(doc) {
  videoRuntime.activePresetId = '';
  destroyAnimatedPresetCanvas(doc);
}

function mountAnimatedPreset(doc, preset, bg) {
  if (!doc || !preset || !Array.isArray(preset.layers) || !preset.layers.length) return;
  const root = doc.documentElement;
  if (!root) return;
  videoRuntime.activePresetId = preset.id;
  if (typeof doc.createElement !== 'function') return;
  if (!doc.body) {
    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('DOMContentLoaded', () => {
        if (videoRuntime.kind === 'preset' && videoRuntime.activePresetId === preset.id) {
          mountAnimatedPreset(doc, preset, toneRuntime.lastBg || bg);
        }
      }, { once: true });
    }
    return;
  }
  mountAnimatedPresetCanvas(doc, preset, bg);
}

function bindVideoSource(layer, src, syncFromVideo) {
  if (!layer || !src) return null;
  const video = layer.querySelector('video');
  if (!video) return null;
  if (video.dataset.urpppSrc !== src) {
    layer.classList.remove('is-ready');
    video.dataset.urpppSrc = src;
    video.src = src;
    if (syncFromVideo && Number.isFinite(syncFromVideo.currentTime) && syncFromVideo.currentTime > 0) {
      const targetTime = syncFromVideo.currentTime;
      video.addEventListener('loadedmetadata', () => {
        try {
          if (video.duration && targetTime < video.duration) video.currentTime = targetTime;
        } catch (_) { /* ignore */ }
      }, { once: true });
    }
  } else if (syncFromVideo && Number.isFinite(syncFromVideo.currentTime)) {
    try { video.currentTime = syncFromVideo.currentTime; } catch (_) { /* ignore */ }
  }
  return video;
}

function bindVisibilityWatcher(doc) {
  if (!doc || typeof doc.addEventListener !== 'function') return;
  if (videoRuntime.visibilityBoundDocs.has(doc)) return;
  videoRuntime.visibilityBoundDocs.add(doc);
  doc.addEventListener('visibilitychange', () => {
    const bodyVideo = doc.querySelector('#urppp-bg-video-layer video');
    const cleanVideo = doc.querySelector('#urppp-clean-root > .urppp-bg-video-layer video');
    if (doc.hidden) {
      safePause(bodyVideo);
      safePause(cleanVideo);
      return;
    }
    if (videoRuntime.cleanOpen && cleanVideo) {
      safePlay(cleanVideo);
    } else if (bodyVideo) {
      safePlay(bodyVideo);
    }
  });
}

function mountResolvedVideo(doc, url) {
  if (!doc || !url) return;
  videoRuntime.activeUrl = url;
  if (!doc.body) {
    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('DOMContentLoaded', () => {
        if (videoRuntime.activeUrl === url) mountResolvedVideo(doc, url);
      }, { once: true });
    }
    return;
  }
  bindVisibilityWatcher(doc);
  const bodyLayer = ensureHostVideoLayer(doc, doc.body, 'urppp-bg-video-layer');
  const bodyVideo = bindVideoSource(bodyLayer, url);
  const cleanRoot = doc.getElementById('urppp-clean-root');
  const cleanActive = !!(cleanRoot && (cleanRoot.classList.contains('open') || cleanRoot.classList.contains('closing')));
  videoRuntime.cleanOpen = !!(cleanRoot && cleanRoot.classList.contains('open'));

  if (cleanActive) {
    const cleanLayer = ensureHostVideoLayer(doc, cleanRoot, '');
    const cleanVideo = bindVideoSource(cleanLayer, url, bodyVideo);
    if (!doc.hidden) safePlay(cleanVideo);
    if (videoRuntime.cleanOpen) safePause(bodyVideo);
  } else if (!doc.hidden) {
    safePlay(bodyVideo);
  }
  syncPreviewVideo(doc.getElementById('urppp-bg-preview'), url);
}

/** 供清爽模式开合同步：视频在进出动画期间对齐两层时间、稳态仅解码一路；动态 SVG 预设层在两宿主间零拷贝迁转 */
export function syncBackgroundVideoForCleanMode(doc, phase) {
  if (!doc) return;
  if (toneRuntime.grid && toneRuntime.lastBg && toneRuntime.lastBg.autoTextColor) {
    syncRegionalTextAdaptation(doc, toneRuntime.grid, toneRuntime.lastBg, {
      rescan: true,
      settleMs: phase === 'open' ? 360 : 120,
    });
  }
  const cleanRoot = doc.getElementById('urppp-clean-root');

  if (videoRuntime.kind === 'preset' && videoRuntime.activePresetId) {
    if (phase === 'open' && cleanRoot) {
      videoRuntime.cleanOpen = true;
      syncAnimatedPresetHost(doc, true);
      return;
    }
    if (phase === 'closing' || phase === 'closed') {
      videoRuntime.cleanOpen = false;
      syncAnimatedPresetHost(doc, false);
      return;
    }
    return;
  }

  if (!isVideoBackground({ kind: videoRuntime.kind }) || !videoRuntime.activeUrl) return;
  clearTimeout(videoRuntime.bodyPauseTimer);
  videoRuntime.bodyPauseTimer = 0;

  const bodyVideo = doc.querySelector('#urppp-bg-video-layer video');

  if (phase === 'open' && cleanRoot) {
    videoRuntime.cleanOpen = true;
    const cleanLayer = ensureHostVideoLayer(doc, cleanRoot, '');
    const cleanVideo = bindVideoSource(cleanLayer, videoRuntime.activeUrl, bodyVideo);
    if (!doc.hidden) safePlay(cleanVideo);
    videoRuntime.bodyPauseTimer = setTimeout(() => {
      if (videoRuntime.cleanOpen) safePause(bodyVideo);
    }, 420);
    return;
  }

  if (phase === 'closing') {
    videoRuntime.cleanOpen = false;
    const cleanVideo = cleanRoot && cleanRoot.querySelector('.urppp-bg-video-layer video');
    if (bodyVideo && cleanVideo && Number.isFinite(cleanVideo.currentTime)) {
      try { bodyVideo.currentTime = cleanVideo.currentTime; } catch (_) { /* ignore */ }
    }
    if (!doc.hidden) safePlay(bodyVideo);
    return;
  }

  if (phase === 'closed') {
    videoRuntime.cleanOpen = false;
    if (cleanRoot) removeVideoLayer(cleanRoot.querySelector('.urppp-bg-video-layer'));
    if (!doc.hidden) safePlay(bodyVideo);
  }
}

function syncPreviewVideo(preview, url) {
  if (!preview) return;
  if (!url) {
    const existing = preview.querySelector('.urppp-bg-preview-video');
    if (existing) {
      safePause(existing);
      try { existing.removeAttribute('src'); existing.load(); } catch (_) { /* ignore */ }
      try { existing.remove(); } catch (_) { /* ignore */ }
    }
    return;
  }
  let video = preview.querySelector('.urppp-bg-preview-video');
  if (!video) {
    video = createVideoElement(preview.ownerDocument || document, 'urppp-bg-preview-video');
    preview.appendChild(video);
  }
  if (video.dataset.urpppSrc !== url) {
    video.dataset.urpppSrc = url;
    video.src = url;
  }
  safePlay(video);
}

const imagePreloadRuntime = {
  url: '',
  promise: null,
  done: false,
};

function startImagePreload(url) {
  if (!url) return Promise.resolve();
  if (imagePreloadRuntime.url === url && imagePreloadRuntime.promise) {
    return imagePreloadRuntime.promise;
  }
  const ImageCtor = typeof Image === 'function' ? Image : null;
  if (!ImageCtor) return Promise.resolve();
  imagePreloadRuntime.url = url;
  imagePreloadRuntime.done = false;
  const p = new Promise((resolve) => {
    const img = new ImageCtor();
    const finish = () => {
      if (imagePreloadRuntime.url === url) imagePreloadRuntime.done = true;
      resolve();
    };
    img.onload = () => {
      if (typeof img.decode === 'function') img.decode().then(finish, finish);
      else finish();
    };
    img.onerror = finish;
    img.src = url;
  });
  imagePreloadRuntime.promise = p;
  return p;
}

/** document-start 阶段尽早写入背景 CSS 变量并预解码，缩短首屏等待 */
export function prewarmBackground(doc, background) {
  const root = doc && doc.documentElement;
  if (!root) return false;
  const bg = normalizeBackground(background);
  if (bg.kind === 'none') return false;
  root.classList.toggle('urppp-bg-dark-boost', bg.darkBoost);
  root.classList.toggle('urppp-bg-blur-on', bg.blurEnabled && bg.blur > 0);
  root.style.setProperty('--urppp-bg-mask', backgroundMaskValue(bg));
  root.style.setProperty('--urppp-bg-blur', backgroundBlurValue(bg));
  root.classList.add('urppp-custom-bg');
  if (isVideoBackground(bg)) {
    root.classList.add('urppp-custom-bg-video');
    return true;
  }
  root.style.setProperty('--urppp-bg-image', backgroundCssValue(bg));
  if (bg.kind === 'preset') {
    const preset = getBackgroundPreset(bg.value);
    if (preset) {
      root.classList.add('urppp-custom-bg-animated');
      preloadAnimatedPreset(preset);
    }
  } else if (bg.value) {
    startImagePreload(bg.value);
  }
  return true;
}

/** 等待当前自定义背景首帧就绪（供启动遮罩放行前同步，带超时上限绝不卡死） */
export function waitBackgroundReady(doc, maxMs = 480) {
  const bg = toneRuntime.lastBg;
  if (!bg || bg.kind === 'none') return Promise.resolve();
  const limit = Math.max(0, Number(maxMs) || 0);
  const raceTimeout = (promise) => {
    if (!promise || typeof promise.then !== 'function') return Promise.resolve();
    if (!limit) return promise.catch(() => {});
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, limit);
      promise.then(done, done);
    });
  };
  if (bg.kind === 'preset') {
    return waitAnimatedPresetReady(doc, limit);
  }
  if (bg.kind === 'url' || bg.kind === 'local') {
    if (imagePreloadRuntime.url === bg.value && imagePreloadRuntime.done) return Promise.resolve();
    return raceTimeout(startImagePreload(bg.value));
  }
  if (isVideoBackground(bg)) {
    const layer = doc && (doc.querySelector('#urppp-clean-root > .urppp-bg-video-layer') || doc.getElementById('urppp-bg-video-layer'));
    if (!layer || layer.classList.contains('is-ready')) return Promise.resolve();
    const video = layer.querySelector('video');
    if (!video || video.readyState >= 2) return Promise.resolve();
    return raceTimeout(new Promise((resolve) => {
      const done = () => {
        video.removeEventListener('loadeddata', done);
        video.removeEventListener('canplay', done);
        video.removeEventListener('error', done);
        resolve();
      };
      video.addEventListener('loadeddata', done, { once: true });
      video.addEventListener('canplay', done, { once: true });
      video.addEventListener('error', done, { once: true });
    }));
  }
  return Promise.resolve();
}

/** 把背景写到 documentElement：图片/SVG 走 CSS 变量，视频挂固定视频层 */
export function applyBackground(doc, background, options = {}) {
  const root = doc && doc.documentElement;
  if (!root) return false;
  const bg = normalizeBackground(background);
  const myToken = ++videoRuntime.token;
  root.classList.toggle('urppp-bg-dark-boost', bg.darkBoost);
  root.classList.toggle('urppp-bg-blur-on', bg.kind !== 'none' && bg.blurEnabled && bg.blur > 0);

  if (bg.kind === 'none') {
    videoRuntime.kind = 'none';
    videoRuntime.activeUrl = '';
    toneRuntime.lastBg = bg;
    toneRuntime.sourceKey = '';
    toneRuntime.grid = null;
    toneRuntime.baseRgb = null;
    clearToneState(doc);
    clearAllVideoLayers(doc);
    clearAnimatedPresetLayers(doc);
    revokeManagedObjectUrl();
    root.classList.remove('urppp-custom-bg', 'urppp-custom-bg-video', 'urppp-bg-blur-on');
    root.style.removeProperty('--urppp-bg-image');
    root.style.removeProperty('--urppp-bg-mask');
    root.style.removeProperty('--urppp-bg-blur');
    root.style.removeProperty('--urppp-bg-fallback');
    return false;
  }

  root.style.setProperty('--urppp-bg-mask', backgroundMaskValue(bg));
  root.style.setProperty('--urppp-bg-blur', backgroundBlurValue(bg));
  root.classList.add('urppp-custom-bg');

  if (!isVideoBackground(bg)) {
    videoRuntime.kind = bg.kind;
    videoRuntime.activeUrl = '';
    clearAllVideoLayers(doc);
    revokeManagedObjectUrl();
    root.classList.remove('urppp-custom-bg-video');
    root.style.setProperty('--urppp-bg-image', backgroundCssValue(bg));
    if (bg.kind === 'preset') {
      const preset = getBackgroundPreset(bg.value);
      if (preset) mountAnimatedPreset(doc, preset, bg);
      else clearAnimatedPresetLayers(doc);
    } else {
      clearAnimatedPresetLayers(doc);
      if (bg.value) startImagePreload(bg.value);
    }
    updateImageContrast(doc, bg, options.gmXmlHttp);
    return true;
  }

  clearAnimatedPresetLayers(doc);
  videoRuntime.kind = bg.kind;
  const videoKey = bg.kind + ':' + bg.value + ':' + (bg.videoSize || 0);
  toneRuntime.lastBg = bg;
  if (toneRuntime.sourceKey !== videoKey) {
    toneRuntime.sourceKey = videoKey;
    toneRuntime.grid = null;
    toneRuntime.baseRgb = null;
    toneRuntime.tone = '';
  }
  root.style.removeProperty('--urppp-bg-image');
  root.classList.add('urppp-custom-bg-video');
  if (!bg.autoTextColor) {
    clearToneState(doc);
  } else {
    commitToneToRoot(doc, bg);
    startVideoToneSampling(doc);
  }

  if (bg.kind === 'video-url' || /^data:video\//i.test(bg.value)) {
    revokeManagedObjectUrl();
    mountResolvedVideo(doc, bg.value);
    return true;
  }

  // local-video：优先复用刚导入的 Blob 或现有 ObjectURL，否则异步从 IndexedDB 读取
  if (options.videoBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    revokeManagedObjectUrl();
    videoRuntime.objectUrl = URL.createObjectURL(options.videoBlob);
    mountResolvedVideo(doc, videoRuntime.objectUrl);
    return true;
  }
  if (videoRuntime.objectUrl) {
    mountResolvedVideo(doc, videoRuntime.objectUrl);
    return true;
  }
  loadLocalVideoBlob().then((blob) => {
    if (videoRuntime.token !== myToken) return;
    if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
    revokeManagedObjectUrl();
    videoRuntime.objectUrl = URL.createObjectURL(blob);
    mountResolvedVideo(doc, videoRuntime.objectUrl);
  });
  return true;
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('read-failed'));
    reader.readAsDataURL(file);
  });
}

function probePlayableVideo(doc, blob) {
  if (!doc || typeof doc.createElement !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const probe = doc.createElement('video');
    let done = false;
    const finish = (ok, err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { probe.removeAttribute('src'); probe.load(); } catch (_) { /* ignore */ }
      try { URL.revokeObjectURL(url); } catch (_) { /* ignore */ }
      if (ok) resolve();
      else reject(err);
    };
    const timer = setTimeout(() => finish(false, new Error('video-timeout')), 6000);
    probe.muted = true;
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      if (probe.videoWidth > 0 && probe.videoHeight > 0) finish(true);
      else finish(false, new Error('video-codec-unsupported'));
    };
    probe.onerror = () => finish(false, new Error('video-codec-unsupported'));
    probe.src = url;
  });
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

function formatBackgroundHint(bg) {
  if (bg.kind === 'local') return '当前：本地图片（' + formatSize(bg.value.length) + '）';
  if (bg.kind === 'url') return '当前：网络图片';
  if (bg.kind === 'video-url') return '当前：网络视频';
  if (bg.kind === 'local-video') {
    const sizeText = bg.videoSize ? formatSize(bg.videoSize) : '已缓存';
    return '当前：本地视频（' + (bg.videoName ? bg.videoName + ' · ' : '') + sizeText + '）';
  }
  if (bg.kind === 'preset') {
    const preset = getBackgroundPreset(bg.value);
    return '当前：动态预设 · ' + (preset ? preset.name : bg.value);
  }
  return '未设置，使用主题纯色背景';
}

function setRangeFill(el) {
  if (!el || !el.style || typeof el.style.setProperty !== 'function') return;
  const min = Number(el.min || 0);
  const max = Number(el.max || 100);
  const val = Number(el.value || 0);
  const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
  el.style.setProperty('--urppp-range-pct', pct.toFixed(1) + '%');
}

/**
 * 设置面板里的背景区：绑定一次，之后靠 sync 刷新。
 * deps: { doc, read, write, apply, onApplied }
 */
export function createBackgroundController({ doc = document, read, write, apply, onApplied } = {}) {
  let bound = false;
  let busy = false;

  function getBackground() {
    try { return normalizeBackground(read ? read() : null); } catch (_) { return normalizeBackground({}); }
  }

  function setStatus(text) {
    const el = doc.getElementById('urppp-bg-status');
    if (el) el.textContent = String(text || '');
  }

  function commit(next, statusText, applyOptions) {
    const prev = getBackground();
    const bg = normalizeBackground(next);
    if (prev.kind === 'local-video' && bg.kind !== 'local-video') {
      clearLocalVideoBlob();
    }
    try { if (write) write(bg); } catch (_) { /* ignore */ }
    try { if (apply) apply(bg, applyOptions); } catch (_) { /* ignore */ }
    try { if (typeof onApplied === 'function') onApplied(bg); } catch (_) { /* ignore */ }
    setStatus(statusText || (bg.kind === 'none' ? '已恢复纯色背景' : '背景已应用'));
    return bg;
  }

  function syncPreview(panel, bg) {
    const preview = panel.querySelector('#urppp-bg-preview');
    if (!preview) return;
    if (bg.kind === 'none') {
      preview.style.removeProperty('background-image');
      preview.classList.remove('has-image', 'is-video');
      syncPreviewVideo(preview, '');
      return;
    }
    if (isVideoBackground(bg)) {
      preview.style.removeProperty('background-image');
      preview.classList.add('has-image', 'is-video');
      const src = bg.kind === 'video-url' || /^data:video\//i.test(bg.value)
        ? bg.value
        : (videoRuntime.objectUrl || videoRuntime.activeUrl);
      if (src) {
        syncPreviewVideo(preview, src);
      } else {
        loadLocalVideoBlob().then((blob) => {
          if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
          if (getBackground().kind !== 'local-video') return;
          if (!videoRuntime.objectUrl) videoRuntime.objectUrl = URL.createObjectURL(blob);
          syncPreviewVideo(preview, videoRuntime.objectUrl);
        });
      }
      return;
    }
    syncPreviewVideo(preview, '');
    preview.classList.remove('is-video');
    const previewCss = bg.kind === 'preset'
      ? ('url("' + String(getBackgroundPreset(bg.value)?.thumbUrl || '').replace(/["\\]/g, '\\$&') + '")')
      : backgroundCssValue(bg);
    preview.style.backgroundImage = previewCss;
    preview.classList.add('has-image');
  }

  function sync(panel) {
    if (!panel) return;
    const bg = getBackground();
    const urlInput = panel.querySelector('#urppp-bg-url');
    if (urlInput && doc.activeElement !== urlInput) {
      urlInput.value = (bg.kind === 'url' || bg.kind === 'video-url') ? bg.value : '';
    }
    syncPreview(panel, bg);

    const clear = panel.querySelector('#urppp-bg-clear');
    if (clear) clear.disabled = bg.kind === 'none';

    panel.querySelectorAll('.urppp-bg-preset[data-bg-preset]').forEach((btn) => {
      const active = bg.kind === 'preset' && btn.getAttribute('data-bg-preset') === bg.value;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const setToggle = (id, label, on) => {
      const button = panel.querySelector(id);
      if (!button) return;
      button.classList.toggle('ac', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.textContent = label + '：' + (on ? '开' : '关');
      button.disabled = false;
      button.classList.remove('urppp-dyn-disabled');
    };
    setToggle('#urppp-bg-blur-toggle', '模糊遮罩', bg.blurEnabled);
    setToggle('#urppp-bg-mask-toggle', '颜色遮罩', bg.maskEnabled);
    setToggle('#urppp-bg-dark-boost', '暗色压暗', bg.darkBoost);
    setToggle('#urppp-bg-auto-text', '自适应字色', bg.autoTextColor);

    const blurRange = panel.querySelector('#urppp-bg-blur');
    if (blurRange) {
      blurRange.value = String(bg.blur);
      blurRange.disabled = !bg.blurEnabled;
      setRangeFill(blurRange);
    }
    const blurVal = panel.querySelector('#urppp-bg-blur-val');
    if (blurVal) blurVal.textContent = bg.blur + 'px';

    const maskColor = panel.querySelector('#urppp-bg-mask-color');
    if (maskColor) {
      maskColor.value = bg.maskColor;
      maskColor.disabled = !bg.maskEnabled;
    }
    const maskRange = panel.querySelector('#urppp-bg-mask-opacity');
    if (maskRange) {
      maskRange.value = String(Math.round(bg.maskOpacity * 100));
      maskRange.disabled = !bg.maskEnabled;
      setRangeFill(maskRange);
    }
    const maskVal = panel.querySelector('#urppp-bg-mask-val');
    if (maskVal) maskVal.textContent = Math.round(bg.maskOpacity * 100) + '%';

    const hint = panel.querySelector('#urppp-bg-hint');
    if (hint) hint.textContent = formatBackgroundHint(bg);
  }

  async function handlePickedFile(file, panel) {
    if (isVideoFile(file)) {
      if (!isVideoStorageSupported()) throw new Error('video-storage-unsupported');
      if (file.size > VIDEO_MAX_BYTES) throw new Error('video-too-large');
      setStatus('正在校验并缓存视频…');
      await probePlayableVideo(doc, file);
      await saveLocalVideoBlob(file);
      commit(
        Object.assign({}, getBackground(), {
          kind: 'local-video',
          value: VIDEO_IDB_KEY,
          videoSize: file.size,
          videoName: file.name || '',
        }),
        '本地视频已应用（' + formatSize(file.size) + '）',
        { videoBlob: file }
      );
      return;
    }
    setStatus('正在读取图片…');
    const source = await readAsDataUrl(file);
    if (!/^data:image\//i.test(source)) throw new Error('unsupported-file');
    setStatus('拖动选框选择要用的区域');
    const cropped = await openBackgroundCrop({ doc, dataUrl: source });
    if (!cropped) { setStatus('已取消，背景未更换'); return; }
    commit(
      Object.assign({}, getBackground(), { kind: 'local', value: cropped }),
      '本地图片已应用（' + formatSize(cropped.length) + '）'
    );
    sync(panel);
  }

  function formatImportError(error) {
    const code = String(error && error.message || error);
    if (code === 'unsupported-file') return '不支持该文件类型，请选择图片或 MP4/WebM 视频';
    if (code === 'video-too-large') return '视频体积超过 50 MB 上限，请压缩后再导入';
    if (code === 'video-codec-unsupported' || code === 'video-timeout') {
      return '浏览器无法解码该视频，建议使用 H.264 MP4 或 WebM';
    }
    if (code === 'video-storage-unsupported') return '当前环境不支持本地视频缓存，请改用视频直链';
    return '文件处理失败：' + code;
  }

  function bind(panel) {
    if (!panel || bound) return;
    bound = true;

    const urlInput = panel.querySelector('#urppp-bg-url');
    const applyUrlButton = panel.querySelector('#urppp-bg-apply-url');
    const fileInput = panel.querySelector('#urppp-bg-file');
    const pickButton = panel.querySelector('#urppp-bg-pick');
    const clearButton = panel.querySelector('#urppp-bg-clear');

    const applyUrl = () => {
      const value = String(urlInput ? urlInput.value : '').trim();
      if (!value) {
        setStatus('请先填写图片或视频地址');
        shakeInvalidField(urlInput, '请先填写图片或视频地址');
        return;
      }
      const normalized = normalizeBackgroundUrl(value);
      if (!normalized) {
        setStatus('地址不可用，只支持 http(s) 图片或视频直链');
        shakeInvalidField(urlInput, '只支持 http(s) 图片或视频直链');
        return;
      }
      const kind = isVideoUrl(normalized) ? 'video-url' : 'url';
      commit(
        Object.assign({}, getBackground(), { kind, value: normalized }),
        kind === 'video-url' ? '网络视频已应用' : '网络图片已应用'
      );
      sync(panel);
    };

    if (applyUrlButton) applyUrlButton.addEventListener('click', applyUrl);
    if (urlInput) {
      urlInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); applyUrl(); }
      });
    }

    if (pickButton && fileInput) {
      pickButton.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file || busy) return;
        busy = true;
        pickButton.disabled = true;
        try {
          await handlePickedFile(file, panel);
        } catch (error) {
          setStatus(formatImportError(error));
        } finally {
          busy = false;
          pickButton.disabled = false;
          try { fileInput.value = ''; } catch (_) { /* ignore */ }
          sync(panel);
        }
      });
    }

    if (clearButton) {
      clearButton.addEventListener('click', () => {
        commit(Object.assign({}, getBackground(), { kind: 'none', value: '' }));
        sync(panel);
      });
    }

    panel.querySelectorAll('.urppp-bg-preset[data-bg-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-bg-preset');
        const preset = getBackgroundPreset(id);
        if (!preset) return;
        commit(
          Object.assign({}, getBackground(), { kind: 'preset', value: preset.id }),
          '已应用动态预设：' + preset.name
        );
        sync(panel);
      });
    });

    const patch = (changes, status) => {
      commit(Object.assign({}, getBackground(), changes), status);
      sync(panel);
    };

    const blurToggle = panel.querySelector('#urppp-bg-blur-toggle');
    if (blurToggle) blurToggle.addEventListener('click', () => patch({ blurEnabled: !getBackground().blurEnabled }));

    const blurRange = panel.querySelector('#urppp-bg-blur');
    if (blurRange) blurRange.addEventListener('input', () => {
      const blur = clamp(blurRange.value, 0, MAX_BLUR);
      setRangeFill(blurRange);
      const val = panel.querySelector('#urppp-bg-blur-val');
      if (val) val.textContent = Math.round(blur) + 'px';
      commit(Object.assign({}, getBackground(), { blur, blurEnabled: true }), '模糊遮罩已更新');
    });

    const maskToggle = panel.querySelector('#urppp-bg-mask-toggle');
    if (maskToggle) maskToggle.addEventListener('click', () => patch({ maskEnabled: !getBackground().maskEnabled }));

    const maskColor = panel.querySelector('#urppp-bg-mask-color');
    if (maskColor) maskColor.addEventListener('input', () => {
      commit(Object.assign({}, getBackground(), { maskColor: maskColor.value, maskEnabled: true }), '颜色遮罩已更新');
    });

    const maskRange = panel.querySelector('#urppp-bg-mask-opacity');
    if (maskRange) maskRange.addEventListener('input', () => {
      const opacity = clamp(Number(maskRange.value) / 100, 0, MAX_MASK);
      setRangeFill(maskRange);
      const val = panel.querySelector('#urppp-bg-mask-val');
      if (val) val.textContent = Math.round(opacity * 100) + '%';
      commit(Object.assign({}, getBackground(), { maskOpacity: opacity, maskEnabled: true }), '颜色遮罩已更新');
    });

    const darkBoost = panel.querySelector('#urppp-bg-dark-boost');
    if (darkBoost) darkBoost.addEventListener('click', () => patch({ darkBoost: !getBackground().darkBoost }));

    const autoText = panel.querySelector('#urppp-bg-auto-text');
    if (autoText) autoText.addEventListener('click', () => patch({ autoTextColor: !getBackground().autoTextColor }));
  }

  return { bind, sync, getBackground };
}
