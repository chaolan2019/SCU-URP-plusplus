/**
 * @file 自定义背景图：设置读写、本地图片压缩、应用到页面。
 *
 * 网络图片直接作为 CSS url 使用；本地图片经 canvas 缩放压缩成 data URL 存进 GM 存储，
 * 避免原图几 MB 直接塞进存储把扩展配额撑爆。
 */

export const BACKGROUND_KEY = '{{SECRET_m4t7bg2c}}';
export const BACKGROUND_MAX_EDGE = 1920;
export const BACKGROUND_MAX_DATA_URL = 3 * 1024 * 1024;

const DEFAULT_QUALITY = 0.82;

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

/** 归一化成 { kind: 'none'|'url'|'local', value } */
export function normalizeBackground(raw) {
  if (!raw) return { kind: 'none', value: '' };
  if (typeof raw === 'string') {
    try { return normalizeBackground(JSON.parse(raw)); } catch (_) { return { kind: 'none', value: '' }; }
  }
  const kind = raw.kind === 'local' ? 'local' : (raw.kind === 'url' ? 'url' : 'none');
  if (kind === 'none') return { kind: 'none', value: '' };
  const value = normalizeBackgroundUrl(raw.value);
  if (!value) return { kind: 'none', value: '' };
  if (kind === 'local' && !/^data:image\//i.test(value)) return { kind: 'none', value: '' };
  return { kind, value };
}

export function backgroundCssValue(background) {
  const bg = normalizeBackground(background);
  if (bg.kind === 'none') return 'none';
  const safe = bg.value.replace(/["\\]/g, '\\$&');
  return 'url("' + safe + '")';
}

/** 把背景写到 documentElement：变量给 CSS，类名给样式表挂规则 */
export function applyBackground(doc, background) {
  const root = doc && doc.documentElement;
  if (!root) return false;
  const value = backgroundCssValue(background);
  if (value === 'none') {
    root.classList.remove('urppp-custom-bg');
    root.style.removeProperty('--urppp-bg-image');
    return false;
  }
  root.style.setProperty('--urppp-bg-image', value);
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

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image-decode-failed'));
    img.src = src;
  });
}

function canvasToDataUrl(canvas, quality) {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (/^data:image\/webp/i.test(webp)) return webp;
  } catch (_) { /* ignore */ }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * 本地图片压缩：按最长边缩放，优先 webp，超出体积再降质量与尺寸。
 * 返回 data URL。
 */
export async function compressImageFile(file, options = {}) {
  if (!file) throw new Error('empty-file');
  const maxEdge = Number(options.maxEdge) || BACKGROUND_MAX_EDGE;
  const maxBytes = Number(options.maxBytes) || BACKGROUND_MAX_DATA_URL;
  const source = await readAsDataUrl(file);
  const img = await loadImage(source);
  let edge = maxEdge;
  let quality = options.quality || DEFAULT_QUALITY;
  let result = '';
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const scale = Math.min(1, edge / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 1) * scale));
    const height = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas-unavailable');
    ctx.drawImage(img, 0, 0, width, height);
    result = canvasToDataUrl(canvas, quality);
    if (result.length <= maxBytes) return result;
    edge = Math.round(edge * 0.75);
    quality = Math.max(0.55, quality - 0.12);
  }
  return result;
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
    try { return normalizeBackground(read ? read() : null); } catch (_) { return { kind: 'none', value: '' }; }
  }

  function commit(next, statusText) {
    const bg = normalizeBackground(next);
    try { if (write) write(bg); } catch (_) { /* ignore */ }
    try { if (apply) apply(bg); } catch (_) { /* ignore */ }
    try { if (typeof onApplied === 'function') onApplied(bg); } catch (_) { /* ignore */ }
    setStatus(statusText || (bg.kind === 'none' ? '已恢复纯色背景' : '背景已应用'));
    return bg;
  }

  function setStatus(text) {
    const el = doc.getElementById('urppp-bg-status');
    if (el) el.textContent = String(text || '');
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
      commit({ kind: 'url', value: normalized });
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
        setStatus('正在处理图片…');
        if (pickButton) pickButton.disabled = true;
        try {
          const dataUrl = await compressImageFile(file);
          if (!dataUrl) throw new Error('empty-result');
          commit({ kind: 'local', value: dataUrl }, '本地图片已应用（' + formatSize(dataUrl.length) + '）');
        } catch (error) {
          const message = String(error && error.message || error);
          setStatus(message === 'image-decode-failed' ? '这张图片无法解析，换一张试试' : '图片处理失败：' + message);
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
        commit({ kind: 'none', value: '' });
        sync(panel);
      });
    }
  }

  return { bind, sync, getBackground };
}
