/**
 * @file 本地背景图的选区对话框：拖拽/缩放选框，导出选中的区域。
 *
 * 选框坐标统一用「显示像素」，确认时按 naturalWidth / clientWidth 换算回原图，
 * 这样不同 DPR 与缩放级别都不影响裁切结果。
 */

const ASPECTS = [
  { id: 'free', label: '自由', ratio: 0 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '16:10', label: '16:10', ratio: 16 / 10 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
];

const MIN_SIZE = 32;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** 把选框限制在画布内 */
export function clampCropRect(rect, bounds) {
  const width = Math.min(rect.width, bounds.width);
  const height = Math.min(rect.height, bounds.height);
  return {
    x: clamp(rect.x, 0, bounds.width - width),
    y: clamp(rect.y, 0, bounds.height - height),
    width,
    height,
  };
}

/**
 * 按句柄拖动缩放选框。
 * handle: nw/ne/sw/se；aspect>0 时保持比例。
 */
export function resizeCropRect(rect, handle, dx, dy, bounds, aspect) {
  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.width;
  let bottom = rect.y + rect.height;
  if (handle.includes('w')) left = clamp(left + dx, 0, right - MIN_SIZE);
  if (handle.includes('e')) right = clamp(right + dx, left + MIN_SIZE, bounds.width);
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - MIN_SIZE);
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + MIN_SIZE, bounds.height);
  let width = right - left;
  let height = bottom - top;
  if (aspect > 0) {
    // 以宽度为基准推高度，靠近上边时向上生长
    const target = width / aspect;
    if (handle.includes('n')) top = clamp(bottom - target, 0, bounds.height - MIN_SIZE);
    else bottom = clamp(top + target, MIN_SIZE, bounds.height);
    height = bottom - top;
    width = height * aspect;
    if (handle.includes('w')) left = clamp(right - width, 0, bounds.width);
    else right = clamp(left + width, MIN_SIZE, bounds.width);
    width = right - left;
    height = bottom - top;
  }
  return clampCropRect({ x: left, y: top, width, height }, bounds);
}

/** 在画布内按比例取最大的居中选框 */
export function centeredCropRect(bounds, aspect) {
  if (!(aspect > 0)) return { x: 0, y: 0, width: bounds.width, height: bounds.height };
  let width = bounds.width;
  let height = width / aspect;
  if (height > bounds.height) {
    height = bounds.height;
    width = height * aspect;
  }
  return {
    x: (bounds.width - width) / 2,
    y: (bounds.height - height) / 2,
    width,
    height,
  };
}

function canvasToDataUrl(canvas, quality) {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (/^data:image\/webp/i.test(webp)) return webp;
  } catch (_) { /* ignore */ }
  return canvas.toDataURL('image/jpeg', quality);
}

/** 把原图按选框裁出来，缩到 maxEdge 以内并压成 data URL */
export function exportCrop(img, rect, options = {}) {
  const scale = (img.naturalWidth || 1) / Math.max(1, img.clientWidth || img.naturalWidth || 1);
  const sx = Math.round(rect.x * scale);
  const sy = Math.round(rect.y * scale);
  const sw = Math.max(1, Math.round(rect.width * scale));
  const sh = Math.max(1, Math.round(rect.height * scale));
  const maxEdge = Number(options.maxEdge) || 1920;
  const maxBytes = Number(options.maxBytes) || 3 * 1024 * 1024;
  let edge = maxEdge;
  let quality = options.quality || 0.86;
  let result = '';
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const fit = Math.min(1, edge / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * fit));
    canvas.height = Math.max(1, Math.round(sh * fit));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas-unavailable');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    result = canvasToDataUrl(canvas, quality);
    if (result.length <= maxBytes) return result;
    edge = Math.round(edge * 0.75);
    quality = Math.max(0.55, quality - 0.12);
  }
  return result;
}

/**
 * 打开选区对话框。resolve 裁好的 data URL；取消时 resolve null。
 */
export function openBackgroundCrop({ doc = document, dataUrl, title = '选择背景区域' } = {}) {
  return new Promise((resolve) => {
    const overlay = doc.createElement('div');
    overlay.id = 'urppp-bg-crop';
    overlay.className = 'urppp-crop-mask';
    overlay.innerHTML = [
      '<div class="urppp-crop-dialog" role="dialog" aria-modal="true" aria-label="' + title + '">',
      '  <div class="urppp-crop-head"><span>' + title + '</span><button type="button" class="urppp-crop-close" aria-label="取消">×</button></div>',
      '  <div class="urppp-crop-stage"><div class="urppp-crop-frame"><img alt=""><div class="urppp-crop-box">',
      '    <i data-handle="nw"></i><i data-handle="ne"></i><i data-handle="sw"></i><i data-handle="se"></i>',
      '  </div></div></div>',
      '  <div class="urppp-crop-bar">',
      '    <div class="urppp-crop-aspects">' + ASPECTS.map((a) => '<button type="button" data-aspect="' + a.id + '">' + a.label + '</button>').join('') + '</div>',
      '    <div class="urppp-crop-actions">',
      '      <button type="button" class="urppp-crop-cancel">取消</button>',
      '      <button type="button" class="urppp-crop-ok">使用这块区域</button>',
      '    </div>',
      '  </div>',
      '</div>',
    ].join('');
    doc.documentElement.appendChild(overlay);

    const stage = overlay.querySelector('.urppp-crop-stage');
    const img = overlay.querySelector('img');
    const box = overlay.querySelector('.urppp-crop-box');
    let rect = null;
    let busy = false;
    let aspect = 0;

    const bounds = () => ({ width: img.clientWidth, height: img.clientHeight });
    const paint = () => {
      if (!rect) return;
      box.style.left = rect.x + 'px';
      box.style.top = rect.y + 'px';
      box.style.width = rect.width + 'px';
      box.style.height = rect.height + 'px';
    };
    const close = (value) => {
      try { overlay.remove(); } catch (_) { /* ignore */ }
      resolve(value);
    };

    img.onload = () => {
      rect = centeredCropRect(bounds(), aspect);
      paint();
      overlay.classList.add('ready');
    };
    img.src = dataUrl;

    box.addEventListener('pointerdown', (event) => {
      const handle = event.target && event.target.dataset ? event.target.dataset.handle : '';
      if (!rect) return;
      event.preventDefault();
      box.setPointerCapture(event.pointerId);
      const startX = event.clientX;
      const startY = event.clientY;
      const start = Object.assign({}, rect);
      const onMove = (moveEvent) => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        if (!handle) {
          rect = clampCropRect({ x: start.x + dx, y: start.y + dy, width: start.width, height: start.height }, bounds());
        } else {
          rect = resizeCropRect(start, handle, dx, dy, bounds(), aspect);
        }
        paint();
      };
      const onUp = () => {
        box.removeEventListener('pointermove', onMove);
        box.removeEventListener('pointerup', onUp);
        box.removeEventListener('pointercancel', onUp);
      };
      box.addEventListener('pointermove', onMove);
      box.addEventListener('pointerup', onUp);
      box.addEventListener('pointercancel', onUp);
    });

    overlay.querySelectorAll('[data-aspect]').forEach((button) => {
      button.addEventListener('click', () => {
        overlay.querySelectorAll('[data-aspect]').forEach((b) => b.classList.toggle('ac', b === button));
        const preset = ASPECTS.find((a) => a.id === button.dataset.aspect);
        aspect = preset ? preset.ratio : 0;
        rect = centeredCropRect(bounds(), aspect);
        paint();
      });
    });
    const freeButton = overlay.querySelector('[data-aspect="free"]');
    if (freeButton) freeButton.classList.add('ac');

    const ok = () => {
      if (!rect || busy) return;
      busy = true;
      try {
        const cropped = exportCrop(img, rect);
        close(cropped);
      } catch (_) {
        close(null);
      }
    };
    overlay.querySelector('.urppp-crop-ok').addEventListener('click', ok);
    overlay.querySelector('.urppp-crop-cancel').addEventListener('click', () => close(null));
    overlay.querySelector('.urppp-crop-close').addEventListener('click', () => close(null));
    const onKey = (event) => {
      if (event.key === 'Escape') { doc.removeEventListener('keydown', onKey); close(null); }
      if (event.key === 'Enter') { doc.removeEventListener('keydown', onKey); ok(); }
    };
    doc.addEventListener('keydown', onKey);
  });
}
