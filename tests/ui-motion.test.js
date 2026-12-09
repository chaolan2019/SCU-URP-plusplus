import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySwipeAxis,
  computeThumbVelocityStretch,
  swapButtonText,
} from '../src/features/ui-motion/index.js';
import { createToastStack } from '../src/features/ui-motion/toast-stack.js';
import { warmThemeTransition } from '../src/features/settings/theme-transition.js';

test('classifySwipeAxis cleanly separates horizontal drag from vertical page scroll', () => {
  assert.equal(classifySwipeAxis(2, 3), 'pending');
  assert.equal(classifySwipeAxis(3, 12), 'vertical');
  assert.equal(classifySwipeAxis(-16, 4), 'horizontal');
  assert.equal(classifySwipeAxis(14, -18), 'vertical');
});

test('computeThumbVelocityStretch scales smoothly and stays bounded', () => {
  const rest = computeThumbVelocityStretch(0);
  const fast = computeThumbVelocityStretch(1.2);
  const extreme = computeThumbVelocityStretch(20);

  assert.deepEqual(rest, { sx: 1, sy: 1 });
  assert.ok(fast.sx > 1 && fast.sy < 1);
  assert.ok(extreme.sx <= 1.24 && extreme.sy >= 0.87);
});

test('swapButtonText writes immediately on initial render and swaps cleanly under reduced motion', () => {
  const classes = new Set();
  const btn = {
    textContent: '应用主题',
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
    },
  };
  swapButtonText(btn, '使用中', { win: { matchMedia: () => ({ matches: true }) } });
  assert.equal(btn.textContent, '使用中');
  assert.equal(classes.size, 0);
});

test('createToastStack pushes, stacks, dismisses, and clears items cleanly', () => {
  const children = [];
  const makeEl = (tag) => {
    const cls = new Set();
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      dataset: {},
      style: {},
      isConnected: true,
      offsetHeight: 44,
      children: [],
      classList: {
        add: (...names) => names.forEach((n) => cls.add(n)),
        remove: (...names) => names.forEach((n) => cls.delete(n)),
        toggle: (n, f) => (f ? cls.add(n) : cls.delete(n)),
        contains: (n) => cls.has(n),
      },
      setAttribute: () => {},
      addEventListener: () => {},
      appendChild(child) {
        child.parentNode = el;
        el.children.push(child);
        return child;
      },
      removeChild(child) {
        const i = el.children.indexOf(child);
        if (i >= 0) el.children.splice(i, 1);
      },
    };
    return el;
  };
  const body = makeEl('body');
  const doc = {
    body,
    documentElement: body,
    getElementById: (id) => children.find((c) => c.id === id) || null,
    createElement: (tag) => {
      const el = makeEl(tag);
      children.push(el);
      return el;
    },
  };
  const win = { requestAnimationFrame: (fn) => { fn(); return 1; } };
  const stack = createToastStack({ doc, win });

  const id1 = stack.push('第一条通知');
  const id2 = stack.push('第二条通知', 'error');
  assert.ok(id1 > 0 && id2 > id1);
  assert.equal(stack.count(), 2);

  stack.dismiss(id2);
  assert.equal(stack.count(), 1);

  stack.clear();
  assert.equal(stack.count(), 0);
});

test('warmThemeTransition safely skips when reduced motion is enabled', () => {
  const scheduled = warmThemeTransition(
    { startViewTransition: () => {} },
    { matchMedia: () => ({ matches: true }) }
  );
  assert.equal(scheduled, false);
});
