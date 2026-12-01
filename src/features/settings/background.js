/**
 * @file 自定义背景图：设置读写、本地图片压缩、模糊/颜色遮罩、应用到页面。
 *
 * 网络图片直接作为 CSS url 使用；本地图片经 canvas 缩放压缩成 data URL 存进 GM 存储，
 * 避免原图几 MB 直接塞进存储把扩展配额撑爆。
 *
 * 背景与遮罩都画在元素的 ::before 上（z-index:-1），这样 filter: blur 不会牵连内容，
 * 清爽模式根层的 clip-path 揭示动画也会把这一层一起裁切。
 */

import { hexToRgb } from '../../core/color.js';
import { openBackgroundCrop } from './background-crop.js';

export const BACKGROUND_KEY = '{{SECRET_m4t7bg2c}}';
export const BACKGROUND_MAX_EDGE = 1920;
export const BACKGROUND_MAX_DATA_URL = 3 * 1024 * 1024;

const DEFAULT_QUALITY = 0.82;
const MAX_BLUR = 24;
const MAX_MASK = 0.85;

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** 去掉协议、相对地址等不可用形态；只接受 http(s)、协议相对、data:image */
export function normalizeBackgroundUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^javascript:/i.test(raw)) return '';
  if (/^data:image\//i.test(raw)) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^\/\//.test(raw)) return 'https:' + raw;
  // 省略协议的「example.com/a.jpg」补成 https
  if (/^[\w.-]+\.[a-z]{2,}\//i.test(raw)) return 'https://' + raw;
  return '';
}

function normalizeHexColor(value) {
  const raw = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : '#000000';
}

/** 归一化成 { kind, value, blurEnabled, blur, maskEnabled, maskColor, maskOpacity, darkBoost } */
export function normalizeBackground(raw) {
  if (!raw) return normalizeBackground({});
  if (typeof raw === 'string') {
    try { return normalizeBackground(JSON.parse(raw)); } catch (_) { return normalizeBackground({}); }
  }
  const kind = raw.kind === 'local' ? 'local' : (raw.kind === 'url' ? 'url' : 'none');
  const value = kind === 'none' ? '' : normalizeBackgroundUrl(raw.value);
  const effectiveKind = value ? kind : 'none';
  if (effectiveKind === 'local' && !/^data:image\//i.test(value)) {
    return normalizeBackground({});
  }
  return {
    kind: effectiveKind,
    value: effectiveKind === 'none' ? '' : value,
    blurEnabled: !!raw.blurEnabled,
    blur: clamp(raw.blur == null ? 10 : raw.blur, 0, MAX_BLUR),
    maskEnabled: !!raw.maskEnabled,
    maskColor: normalizeHexColor(raw.maskColor),
    maskOpacity: clamp(raw.maskOpacity == null ? 0.35 : raw.maskOpacity, 0, MAX_MASK),
    darkBoost: !!raw.darkBoost,
  };
}

export function backgroundCssValue(background) {
  const bg = normalizeBackground(background);
  if (bg.kind === 'none') return 'none';
  const safe = bg.value.replace(/["\\]/g, '\\$&');
  return 'url("' + safe + '")';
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

/** 把背景写到 documentElement：变量给 CSS，类名给样式表挂规则 */
export function applyBackground(doc, background) {
  const root = doc && doc.documentElement;
  if (!root) return false;
  const bg = normalizeBackground(background);
  const value = backgroundCssValue(bg);
  root.classList.toggle('urppp-bg-dark-boost', bg.darkBoost);
  if (value === 'none') {
    root.classList.remove('urppp-custom-bg');
    root.style.removeProperty('--urppp-bg-image');
    root.style.removeProperty('--urppp-bg-mask');
    root.style.removeProperty('--urppp-bg-blur');
    return false;
  }
  root.style.setProperty('--urppp-bg-image', value);
  root.style.setProperty('--urppp-bg-mask', backgroundMaskValue(bg));
  root.style.setProperty('--urppp-bg-blur', backgroundBlurValue(bg));
  root.classList.add('urppp-custom-bg');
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

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

/**
 * 设置面板里的背景区：绑定一次，之后靠 sync 刷新。
 * deps: { read, write, apply, onApplied }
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

  function commit(next, statusText) {
    const bg = normalizeBackground(next);
    try { if (write) write(bg); } catch (_) { /* ignore */ }
    try { if (apply) apply(bg); } catch (_) { /* ignore */ }
    try { if (typeof onApplied === 'function') onApplied(bg); } catch (_) { /* ignore */ }
    setStatus(statusText || (bg.kind === 'none' ? '已恢复纯色背景' : '背景已应用'));
    return bg;
  }

  function sync(panel) {
    if (!panel) return;
    const bg = getBackground();
    const urlInput = panel.querySelector('#urppp-bg-url');
    if (urlInput && doc.activeElement !== urlInput) {
      urlInput.value = bg.kind === 'url' ? bg.value : '';
    }
    const preview = panel.querySelector('#urppp-bg-preview');
    if (preview) {
      if (bg.kind === 'none') {
        preview.style.removeProperty('background-image');
        preview.classList.remove('has-image');
      } else {
        preview.style.backgroundImage = backgroundCssValue(bg);
        preview.classList.add('has-image');
      }
    }
    const clear = panel.querySelector('#urppp-bg-clear');
    if (clear) clear.disabled = bg.kind === 'none';

    const setToggle = (id, label, on, disabled) => {
      const button = panel.querySelector(id);
      if (!button) return;
      button.classList.toggle('ac', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.textContent = label + '：' + (on ? '开' : '关');
      button.disabled = !!disabled;
      button.classList.toggle('urppp-dyn-disabled', !!disabled);
    };
    setToggle('#urppp-bg-blur-toggle', '模糊遮罩', bg.blurEnabled, false);
    setToggle('#urppp-bg-mask-toggle', '颜色遮罩', bg.maskEnabled, false);
    setToggle('#urppp-bg-dark-boost', '暗色模式下压暗', bg.darkBoost, false);

    const setRangeFill = (el) => {
      if (!el || !el.style || typeof el.style.setProperty !== 'function') return;
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      const val = Number(el.value || 0);
      const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
      el.style.setProperty('--urppp-range-pct', pct.toFixed(1) + '%');
    };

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
    if (hint) {
      hint.textContent = bg.kind === 'local'
        ? '当前：本地图片（' + formatSize(bg.value.length) + '）'
        : (bg.kind === 'url' ? '当前：网络图片' : '未设置，使用主题纯色背景');
    }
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
      if (!value) { setStatus('请先填写图片地址'); return; }
      const normalized = normalizeBackgroundUrl(value);
      if (!normalized) { setStatus('地址不可用，只支持 http(s) 或图片直链'); return; }
      commit(Object.assign({}, getBackground(), { kind: 'url', value: normalized }));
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
        if (!file) return;
        if (busy) return;
        busy = true;
        if (pickButton) pickButton.disabled = true;
        setStatus('正在读取图片…');
        try {
          const source = await readAsDataUrl(file);
          if (!/^data:image\//i.test(source)) throw new Error('unsupported-file');
          setStatus('拖动选框选择要用的区域');
          const cropped = await openBackgroundCrop({ doc, dataUrl: source });
          if (!cropped) { setStatus('已取消，背景未更换'); return; }
          commit(Object.assign({}, getBackground(), { kind: 'local', value: cropped }), '本地图片已应用（' + formatSize(cropped.length) + '）');
        } catch (error) {
          const message = String(error && error.message || error);
          setStatus(message === 'unsupported-file' ? '这不是图片文件，换一张试试' : '图片处理失败：' + message);
        } finally {
          busy = false;
          if (pickButton) pickButton.disabled = false;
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

    // 遮罩与模糊：改一项就立即生效并写回
    const patch = (changes, status) => {
      commit(Object.assign({}, getBackground(), changes), status);
      sync(panel);
    };

    const updateRangeFill = (el) => {
      if (!el || !el.style || typeof el.style.setProperty !== 'function') return;
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      const val = Number(el.value || 0);
      const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
      el.style.setProperty('--urppp-range-pct', pct.toFixed(1) + '%');
    };

    const blurToggle = panel.querySelector('#urppp-bg-blur-toggle');
    if (blurToggle) blurToggle.addEventListener('click', () => {
      patch({ blurEnabled: !getBackground().blurEnabled });
    });
    const blurRange = panel.querySelector('#urppp-bg-blur');
    if (blurRange) blurRange.addEventListener('input', () => {
      const blur = clamp(blurRange.value, 0, MAX_BLUR);
      updateRangeFill(blurRange);
      const val = panel.querySelector('#urppp-bg-blur-val');
      if (val) val.textContent = Math.round(blur) + 'px';
      commit(Object.assign({}, getBackground(), { blur, blurEnabled: true }), '模糊遮罩已更新');
    });

    const maskToggle = panel.querySelector('#urppp-bg-mask-toggle');
    if (maskToggle) maskToggle.addEventListener('click', () => {
      patch({ maskEnabled: !getBackground().maskEnabled });
    });
    const maskColor = panel.querySelector('#urppp-bg-mask-color');
    if (maskColor) maskColor.addEventListener('input', () => {
      commit(Object.assign({}, getBackground(), { maskColor: maskColor.value, maskEnabled: true }), '颜色遮罩已更新');
    });
    const maskRange = panel.querySelector('#urppp-bg-mask-opacity');
    if (maskRange) maskRange.addEventListener('input', () => {
      const opacity = clamp(Number(maskRange.value) / 100, 0, MAX_MASK);
      updateRangeFill(maskRange);
      const val = panel.querySelector('#urppp-bg-mask-val');
      if (val) val.textContent = Math.round(opacity * 100) + '%';
      commit(Object.assign({}, getBackground(), { maskOpacity: opacity, maskEnabled: true }), '颜色遮罩已更新');
    });

    const darkBoost = panel.querySelector('#urppp-bg-dark-boost');
    if (darkBoost) darkBoost.addEventListener('click', () => {
      patch({ darkBoost: !getBackground().darkBoost });
    });
  }

  return { bind, sync, getBackground };
}
