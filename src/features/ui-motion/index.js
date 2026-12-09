/**
 * @file 全站通用微交互与物理动效引擎（零外部依赖、全皮肤自适应、静止零消耗）
 *
 * 包含：
 * 1. attachTravelingTabs：滑行指示器 + 边缘精准双色裁切 + 键盘方向键瞬切
 * 2. enhanceSwitchesAndSliders：开关横向拖拽切换 + 滑块速度拉伸形变 + 移动端防竖滑误触
 * 3. enhanceClearableInputs：输入框水滴清除按钮
 * 4. shakeInvalidField：校验失败轻摇 + 悬浮胶囊提示
 * 5. swapButtonText：按钮状态文本柔焦平滑替换
 */

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function prefersReducedMotion(win = typeof window !== 'undefined' ? window : null) {
  try {
    return !!(win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

/** 计算水平意图与竖向滚动冲突判定（返回 'horizontal' | 'vertical' | 'pending'） */
export function classifySwipeAxis(dx, dy, threshold = 6) {
  const ax = Math.abs(Number(dx) || 0);
  const ay = Math.abs(Number(dy) || 0);
  if (ax < threshold && ay < threshold) return 'pending';
  if (ay > ax * 1.2) return 'vertical';
  if (ax >= threshold && ax >= ay * 1.15) return 'horizontal';
  return 'pending';
}

/** 计算滑块水平拖动速度对应的物理弹性缩放（squash & stretch） */
export function computeThumbVelocityStretch(velocityPxPerMs) {
  const speed = Math.min(2.4, Math.abs(Number(velocityPxPerMs) || 0));
  const stretch = clamp(speed * 0.14, 0, 0.24);
  return {
    sx: Number((1 + stretch).toFixed(3)),
    sy: Number((1 - stretch * 0.52).toFixed(3)),
  };
}

/**
 * 为选项卡 / 底栏挂载物理滑行指示器与边缘双色裁切层。
 * @param {HTMLElement} container
 * @param {object} [options]
 * @param {string} [options.itemSelector='button']
 * @param {string} [options.activeClass='ac']
 * @param {'underline'|'pill'|'tabbar'} [options.variant='pill']
 * @param {boolean} [options.clipLabels=false] 是否启用边缘精准双色文字裁切
 */
export function attachTravelingTabs(container, {
  itemSelector = 'button',
  activeClass = 'ac',
  variant = 'pill',
  clipLabels = false,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  if (!container || !doc || typeof container.querySelectorAll !== 'function') return null;
  if (container.__urpppTravelTabs) {
    container.__urpppTravelTabs.sync(true);
    return container.__urpppTravelTabs;
  }

  container.classList.add('urppp-travel-host', `urppp-travel-${variant}`);

  const pill = doc.createElement('span');
  pill.className = 'urppp-travel-pill';
  pill.setAttribute('aria-hidden', 'true');
  container.insertBefore(pill, container.firstChild);

  let overlay = null;
  if (clipLabels) {
    overlay = doc.createElement('div');
    overlay.className = 'urppp-travel-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    container.appendChild(overlay);
  }

  let settleTimer = 0;
  let lastKey = '';
  let initialized = false;
  let forceInstantNext = false;

  const getItems = () => Array.from(container.querySelectorAll(itemSelector))
    .filter((el) => el.parentElement === container && el !== pill && el !== overlay);

  const rebuildOverlay = () => {
    if (!overlay) return;
    const items = getItems();
    overlay.innerHTML = '';
    items.forEach((btn) => {
      const span = doc.createElement('span');
      span.className = 'urppp-travel-overlay-item';
      span.textContent = btn.textContent || '';
      overlay.appendChild(span);
    });
  };

  const sync = (instant = false) => {
    const items = getItems();
    const active = items.find((el) => el.classList.contains(activeClass));
    if (!active) {
      pill.style.opacity = '0';
      return;
    }
    const hostRect = container.getBoundingClientRect();
    const itemRect = active.getBoundingClientRect();
    if (!hostRect || hostRect.width <= 0 || itemRect.width <= 0) return;

    const left = itemRect.left - hostRect.left;
    const top = itemRect.top - hostRect.top;
    const width = itemRect.width;
    const height = itemRect.height;
    const key = `${Math.round(left)}:${Math.round(top)}:${Math.round(width)}:${Math.round(height)}`;

    const useInstant = instant || !initialized || forceInstantNext || prefersReducedMotion(win);
    forceInstantNext = false;

    if (useInstant) {
      pill.classList.add('is-instant');
      if (overlay) overlay.classList.add('is-instant');
    } else if (lastKey && lastKey !== key) {
      pill.classList.remove('is-instant');
      if (overlay) overlay.classList.remove('is-instant');
      container.dataset.urpppMoving = '1';
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        delete container.dataset.urpppMoving;
      }, 360);
    }

    pill.style.opacity = '1';
    pill.style.width = `${width.toFixed(1)}px`;
    pill.style.height = `${height.toFixed(1)}px`;
    pill.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;

    if (overlay) {
      if (overlay.children.length !== items.length) rebuildOverlay();
      const rightInset = Math.max(0, hostRect.width - (left + width));
      const radius = variant === 'underline' ? '0px' : '999px';
      overlay.style.clipPath = `inset(0px ${rightInset.toFixed(1)}px 0px ${Math.max(0, left).toFixed(1)}px round ${radius})`;
      Array.from(overlay.children).forEach((clone, idx) => {
        const src = items[idx];
        if (!src) return;
        const r = src.getBoundingClientRect();
        clone.style.left = `${(r.left - hostRect.left).toFixed(1)}px`;
        clone.style.top = `${(r.top - hostRect.top).toFixed(1)}px`;
        clone.style.width = `${r.width.toFixed(1)}px`;
        clone.style.height = `${r.height.toFixed(1)}px`;
        try {
          const cs = getComputedStyle(src);
          clone.style.fontSize = cs.fontSize;
          clone.style.lineHeight = cs.lineHeight;
          clone.style.letterSpacing = cs.letterSpacing;
        } catch (_) {}
      });
    }

    if (useInstant) {
      void pill.offsetWidth;
      pill.classList.remove('is-instant');
      if (overlay) overlay.classList.remove('is-instant');
    }

    lastKey = key;
    initialized = true;
  };

  // 键盘左右方向键切换：遵循无障碍 Radiogroup / Tablist 规范且瞬时落位
  container.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
    const items = getItems().filter((el) => !el.disabled);
    if (items.length < 2) return;
    const curIdx = items.indexOf(doc.activeElement);
    if (curIdx < 0) return;
    event.preventDefault();
    let nextIdx = curIdx;
    if (event.key === 'ArrowRight') nextIdx = (curIdx + 1) % items.length;
    else if (event.key === 'ArrowLeft') nextIdx = (curIdx - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = items.length - 1;
    forceInstantNext = true;
    const target = items[nextIdx];
    if (target) {
      target.focus();
      target.click();
    }
  });

  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(() => sync(false));
    mo.observe(container, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-selected'] });
    container.__urpppTravelMo = mo;
  }
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => sync(true));
    ro.observe(container);
    container.__urpppTravelRo = ro;
  }

  if (overlay) rebuildOverlay();
  sync(true);

  const api = {
    sync,
    destroy() {
      clearTimeout(settleTimer);
      try { container.__urpppTravelMo?.disconnect(); } catch (_) {}
      try { container.__urpppTravelRo?.disconnect(); } catch (_) {}
      pill.remove();
      if (overlay) overlay.remove();
      delete container.__urpppTravelTabs;
    },
  };
  container.__urpppTravelTabs = api;
  return api;
}

/**
 * 增强表单开关（横向拖拽切换 + 竖滑防误触）与滑块（速度弹性拉伸 + 竖滑防误触）。
 */
export function enhanceSwitchesAndSliders(scope, { win = typeof window !== 'undefined' ? window : null } = {}) {
  if (!scope || typeof scope.querySelectorAll !== 'function') return;

  // 1. 开关横向拖拽切换（支持点击，也支持按住直接横拖过轨道）
  scope.querySelectorAll('.urppp-set-switch').forEach((btn) => {
    if (btn.__urpppSwitchDragBound) return;
    btn.__urpppSwitchDragBound = true;

    let activePointerId = null;
    let startX = 0;
    let startY = 0;
    let axis = 'pending';
    let wasOn = false;
    let dragProgress = 0;
    let dragged = false;

    const resetDrag = () => {
      activePointerId = null;
      axis = 'pending';
      delete btn.dataset.urpppSwDragging;
      btn.style.removeProperty('--urppp-sw-drag');
    };

    btn.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (activePointerId !== null) return; // 屏蔽第二根手指介入
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      axis = 'pending';
      wasOn = btn.classList.contains('ac');
      dragProgress = wasOn ? 1 : 0;
      dragged = false;
    });

    btn.addEventListener('pointermove', (e) => {
      if (activePointerId !== e.pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (axis === 'pending') {
        axis = classifySwipeAxis(dx, dy, 6);
        if (axis === 'vertical') {
          resetDrag();
          return;
        }
        if (axis === 'horizontal') {
          dragged = true;
          btn.dataset.urpppSwDragging = '1';
          try { btn.setPointerCapture(e.pointerId); } catch (_) {}
        }
      }
      if (axis !== 'horizontal') return;
      const trackTravel = 18;
      dragProgress = clamp((wasOn ? 1 : 0) + dx / trackTravel, 0, 1);
      btn.style.setProperty('--urppp-sw-drag', dragProgress.toFixed(3));
    });

    const finishDrag = (e) => {
      if (activePointerId !== e.pointerId) return;
      const didDrag = dragged && axis === 'horizontal';
      const targetOn = dragProgress >= 0.5;
      resetDrag();
      if (didDrag) {
        btn.__urpppSuppressNextClick = true;
        setTimeout(() => { btn.__urpppSuppressNextClick = false; }, 60);
        if (targetOn !== wasOn) {
          btn.click();
        }
      }
    };

    btn.addEventListener('pointerup', finishDrag);
    btn.addEventListener('pointercancel', resetDrag);
    btn.addEventListener('click', (e) => {
      if (btn.__urpppSuppressNextClick) {
        btn.__urpppSuppressNextClick = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    }, true);
  });

  // 2. 滑块速度拉伸形变 + 移动端竖滑防误触
  scope.querySelectorAll('input[type="range"]').forEach((input) => {
    if (input.__urpppSliderFxBound) return;
    input.__urpppSliderFxBound = true;

    let activePointerId = null;
    let startX = 0;
    let startY = 0;
    let startValue = '';
    let axis = 'pending';
    let lastX = 0;
    let lastTs = 0;
    let calmTimer = 0;

    const resetStretch = () => {
      clearTimeout(calmTimer);
      delete input.dataset.urpppSliderActive;
      input.style.setProperty('--urppp-thumb-sx', '1');
      input.style.setProperty('--urppp-thumb-sy', '1');
    };

    input.addEventListener('pointerdown', (e) => {
      if (activePointerId !== null) return;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      startValue = input.value;
      axis = 'pending';
      if (!prefersReducedMotion(win)) {
        input.dataset.urpppSliderActive = '1';
      }
    });

    input.addEventListener('pointermove', (e) => {
      if (activePointerId !== e.pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (axis === 'pending') {
        axis = classifySwipeAxis(dx, dy, 8);
        if (axis === 'vertical' && e.pointerType === 'touch') {
          // 移动端起手为页面竖滑时，回滚误触数值并释放
          if (input.value !== startValue) {
            input.value = startValue;
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }
          activePointerId = null;
          resetStretch();
          return;
        }
      }
      if (prefersReducedMotion(win)) return;
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const dt = Math.max(8, now - lastTs);
      const vel = (e.clientX - lastX) / dt;
      lastX = e.clientX;
      lastTs = now;
      const { sx, sy } = computeThumbVelocityStretch(vel);
      input.style.setProperty('--urppp-thumb-sx', String(sx));
      input.style.setProperty('--urppp-thumb-sy', String(sy));
      clearTimeout(calmTimer);
      calmTimer = setTimeout(() => {
        input.style.setProperty('--urppp-thumb-sx', '1');
        input.style.setProperty('--urppp-thumb-sy', '1');
      }, 90);
    });

    const onUp = (e) => {
      if (activePointerId !== e.pointerId) return;
      activePointerId = null;
      axis = 'pending';
      resetStretch();
    };
    input.addEventListener('pointerup', onUp);
    input.addEventListener('pointercancel', onUp);
  });
}

/**
 * 为指定文本输入框附加「水滴清除按钮」：空时隐藏融入、输入时平滑探出，点击清空并保焦。
 */
export function enhanceClearableInputs(scope, selectors = [], { doc = typeof document !== 'undefined' ? document : null } = {}) {
  if (!scope || !doc || typeof scope.querySelector !== 'function') return;
  selectors.forEach((sel) => {
    const input = scope.querySelector(sel);
    if (!input || input.__urpppClearableBound || !input.parentNode) return;
    input.__urpppClearableBound = true;

    const wrap = doc.createElement('span');
    wrap.className = 'urppp-clearable-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    const clearBtn = doc.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'urppp-clear-drop';
    clearBtn.setAttribute('aria-label', '清空输入');
    clearBtn.setAttribute('tabindex', '-1');
    clearBtn.textContent = '×';
    wrap.appendChild(clearBtn);

    const syncClear = () => {
      const hasVal = String(input.value || '').length > 0 && !input.disabled;
      wrap.classList.toggle('has-value', hasVal);
      clearBtn.hidden = !hasVal;
    };

    clearBtn.addEventListener('mousedown', (e) => e.preventDefault());
    clearBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      input.value = '';
      syncClear();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      try { input.focus(); } catch (_) {}
    });

    input.addEventListener('input', syncClear);
    input.addEventListener('change', syncClear);
    input.__urpppSyncClear = syncClear;
    syncClear();
  });
}

/** 同步刷新容器内所有水滴清除按钮可见态（如外部脚本赋值后调用） */
export function syncClearableInputs(scope) {
  if (!scope || typeof scope.querySelectorAll !== 'function') return;
  scope.querySelectorAll('.urppp-clearable-wrap input').forEach((input) => {
    if (typeof input.__urpppSyncClear === 'function') input.__urpppSyncClear();
  });
}

/**
 * 校验失败时触发输入框轻摇（±2px / 200ms），可选在下方浮出紧凑错误胶囊。
 */
export function shakeInvalidField(targetEl, message = '', { doc = typeof document !== 'undefined' ? document : null, win = typeof window !== 'undefined' ? window : null } = {}) {
  if (!targetEl || !targetEl.classList || typeof targetEl.classList.add !== 'function' || typeof targetEl.classList.remove !== 'function') return;
  const host = (targetEl.closest && targetEl.closest('.urppp-clearable-wrap')) || targetEl;
  if (!prefersReducedMotion(win) && host.classList && typeof host.classList.remove === 'function') {
    host.classList.remove('urppp-field-shake');
    void host.offsetWidth;
    host.classList.add('urppp-field-shake');
    clearTimeout(host.__urpppShakeTimer);
    host.__urpppShakeTimer = setTimeout(() => {
      host.classList.remove('urppp-field-shake');
    }, 240);
  }
  if (message && doc && host.parentNode) {
    let pill = host.parentNode.querySelector('.urppp-field-err-pill');
    if (!pill) {
      pill = doc.createElement('div');
      pill.className = 'urppp-field-err-pill';
      pill.setAttribute('role', 'alert');
      host.parentNode.insertBefore(pill, host.nextSibling);
    }
    pill.textContent = String(message);
    pill.classList.remove('leaving');
    pill.classList.add('show');
    clearTimeout(pill.__urpppErrTimer);
    pill.__urpppErrTimer = setTimeout(() => {
      pill.classList.add('leaving');
      setTimeout(() => {
        if (pill.classList.contains('leaving') && pill.parentNode) pill.remove();
      }, 220);
    }, 2200);
  }
}

/**
 * 按钮文本平滑柔焦替换（首次渲染或 reduced-motion 时直接更新）。
 */
export function swapButtonText(button, nextText, { win = typeof window !== 'undefined' ? window : null } = {}) {
  if (!button) return;
  const text = String(nextText == null ? '' : nextText);
  if (button.textContent === text) return;
  if (!button.__urpppTextReady || prefersReducedMotion(win)) {
    button.textContent = text;
    button.__urpppTextReady = true;
    return;
  }
  button.classList.remove('urppp-btn-swap-in');
  button.classList.add('urppp-btn-swap-out');
  clearTimeout(button.__urpppSwapTimer);
  button.__urpppSwapTimer = setTimeout(() => {
    button.textContent = text;
    button.classList.remove('urppp-btn-swap-out');
    button.classList.add('urppp-btn-swap-in');
    button.__urpppSwapTimer = setTimeout(() => {
      button.classList.remove('urppp-btn-swap-in');
    }, 200);
  }, 85);
}
