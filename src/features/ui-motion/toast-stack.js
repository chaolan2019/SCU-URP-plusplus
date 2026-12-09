/**
 * @file 全站堆叠 Toast 通知栈（堆叠露出、点击展开列表、惯性跟手滑走、多主题适配）
 */

const STACK_ID = 'urppp-toast';
const MAX_VISIBLE = 3;

export function createToastStack({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  const items = [];
  let seq = 0;
  let expanded = false;
  let paused = false;
  let host = null;

  function ensureHost() {
    if (!doc) return null;
    if (host && host.isConnected) return host;
    const existing = doc.getElementById(STACK_ID);
    if (existing && existing.classList.contains('urppp-toast-stack')) {
      host = existing;
      return host;
    }
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    host = doc.createElement('div');
    host.id = STACK_ID;
    host.className = 'urppp-toast-stack';
    host.setAttribute('role', 'region');
    host.setAttribute('aria-label', '消息通知');
    host.addEventListener('mouseenter', () => { paused = true; clearAllTimers(); });
    host.addEventListener('mouseleave', () => { paused = false; if (!expanded) scheduleTimers(); });
    host.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.urppp-toast-close')) return;
      if (items.length > 1) {
        expanded = !expanded;
        host.classList.toggle('is-expanded', expanded);
        if (expanded) clearAllTimers();
        else scheduleTimers();
        layout();
      }
    });
    (doc.body || doc.documentElement).appendChild(host);
    return host;
  }

  function clearAllTimers() {
    items.forEach((it) => {
      clearTimeout(it.timer);
      it.timer = 0;
    });
  }

  function scheduleTimers() {
    if (paused || expanded) return;
    items.forEach((it) => {
      if (it.timer || it.leaving) return;
      it.timer = setTimeout(() => dismiss(it.id), it.duration);
    });
  }

  function layout() {
    if (!host) return;
    host.classList.toggle('has-items', items.length > 0);
    host.classList.toggle('is-expanded', expanded && items.length > 1);
    if (!items.length) {
      expanded = false;
      host.style.display = 'none';
      return;
    }
    host.style.display = '';
    // items[0] 为最新，置顶在视觉最前
    let offsetY = 0;
    items.forEach((it, idx) => {
      const el = it.el;
      if (!el || it.leaving) return;
      el.dataset.stackIdx = String(idx);
      const visible = expanded || idx < MAX_VISIBLE;
      el.style.display = visible ? '' : 'none';
      if (!visible) return;

      if (expanded) {
        el.style.zIndex = String(100 - idx);
        el.style.opacity = '1';
        el.style.transform = `translate3d(0, ${-offsetY}px, 0) scale(1)`;
        offsetY += (el.offsetHeight || 44) + 8;
      } else {
        const scale = Math.max(0.88, 1 - idx * 0.045);
        const shift = idx * 10;
        el.style.zIndex = String(100 - idx);
        el.style.opacity = idx === 0 ? '1' : String(Math.max(0.55, 0.88 - idx * 0.16));
        el.style.transform = `translate3d(0, ${-shift}px, 0) scale(${scale.toFixed(3)})`;
      }
    });
  }

  function dismiss(id, velocityX = 0) {
    const idx = items.findIndex((it) => it.id === id);
    if (idx < 0) return;
    const it = items[idx];
    if (it.leaving) return;
    it.leaving = true;
    clearTimeout(it.timer);
    it.timer = 0;

    const el = it.el;
    if (el) {
      el.classList.add('is-leaving');
      const dir = velocityX !== 0 ? Math.sign(velocityX) : 0;
      if (dir !== 0) {
        const flyDist = Math.max(180, Math.min(420, Math.abs(velocityX) * 260));
        const dur = Math.max(120, Math.min(220, Math.round(flyDist / Math.max(0.6, Math.abs(velocityX) * 1.4))));
        el.style.transition = `transform ${dur}ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity ${dur}ms ease-out`;
        el.style.transform = `translate3d(${(dir * flyDist).toFixed(0)}px, 0, 0) scale(.96)`;
        el.style.opacity = '0';
      } else {
        el.style.transition = 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1), opacity 150ms ease-out';
        el.style.transform = 'translate3d(0, 14px, 0) scale(.94)';
        el.style.opacity = '0';
      }
    }
    items.splice(idx, 1);
    if (items.length <= 1) expanded = false;
    layout();
    setTimeout(() => {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }, 240);
  }

  function bindSwipe(item) {
    const el = item.el;
    let pid = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastTs = 0;
    let vx = 0;
    let dragging = false;

    el.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      pid = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      vx = 0;
      dragging = false;
    });

    el.addEventListener('pointermove', (e) => {
      if (pid !== e.pointerId || item.leaving) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!dragging) {
        if (Math.abs(dx) < 8) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.1) { pid = null; return; }
        dragging = true;
        clearTimeout(item.timer);
        item.timer = 0;
        el.style.transition = 'none';
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      }
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const dt = Math.max(8, now - lastTs);
      vx = (e.clientX - lastX) / dt;
      lastX = e.clientX;
      lastTs = now;
      const fade = Math.max(0.25, 1 - Math.abs(dx) / 260);
      el.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
      el.style.opacity = fade.toFixed(3);
    });

    const endDrag = (e) => {
      if (pid !== e.pointerId) return;
      const dx = e.clientX - startX;
      pid = null;
      if (!dragging) return;
      dragging = false;
      if (Math.abs(dx) > 76 || Math.abs(vx) > 0.45) {
        dismiss(item.id, vx || Math.sign(dx) * 0.9);
      } else {
        el.style.transition = 'transform 240ms cubic-bezier(0.22, 1.2, 0.36, 1), opacity 180ms ease';
        layout();
        scheduleTimers();
      }
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
  }

  function push(message, type = 'info') {
    const text = String(message || '').trim();
    if (!text) return 0;
    const container = ensureHost();
    if (!container) return 0;

    const isError = type === 'error' || type === true;
    const id = ++seq;
    const el = doc.createElement('div');
    el.className = 'urppp-toast-item' + (isError ? ' is-error' : '');
    el.setAttribute('role', isError ? 'alert' : 'status');

    const body = doc.createElement('span');
    body.className = 'urppp-toast-msg';
    body.textContent = text;
    el.appendChild(body);

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'urppp-toast-close';
    closeBtn.setAttribute('aria-label', '关闭提示');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismiss(id);
    });
    el.appendChild(closeBtn);

    el.style.opacity = '0';
    el.style.transform = 'translate3d(0, 20px, 0) scale(.92)';
    container.appendChild(el);

    const item = {
      id,
      el,
      duration: isError ? 4200 : 2800,
      timer: 0,
      leaving: false,
    };
    bindSwipe(item);
    items.unshift(item);
    if (items.length > 6) {
      const oldest = items[items.length - 1];
      if (oldest) dismiss(oldest.id);
    }

    container.style.display = '';
    const raf = win && typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame.bind(win) : (fn) => setTimeout(fn, 0);
    raf(() => {
      el.style.transition = 'transform 340ms var(--urppp-spring-snappy, cubic-bezier(0.22, 1.18, 0.36, 1)), opacity 200ms ease';
      layout();
      scheduleTimers();
    });
    return id;
  }

  function clear() {
    items.slice().forEach((it) => {
      clearTimeout(it.timer);
      if (it.el && it.el.parentNode) it.el.parentNode.removeChild(it.el);
    });
    items.length = 0;
    expanded = false;
    if (host) {
      host.classList.remove('has-items', 'is-expanded');
      host.style.display = 'none';
    }
  }

  return {
    push,
    dismiss,
    clear,
    count: () => items.length,
  };
}
