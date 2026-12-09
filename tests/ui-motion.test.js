import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  attachTravelingTabs,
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

test('attachTravelingTabs writes local offset CSS vars without duplicate text overlay', () => {
  const vars = new Map();
  const makeNode = (tag, props = {}) => {
    const cls = new Set(props.classes || []);
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      dataset: {},
      children: [],
      parentElement: null,
      offsetParent: null,
      offsetLeft: props.left || 0,
      offsetTop: props.top || 0,
      offsetWidth: props.width || 0,
      offsetHeight: props.height || 0,
      style: {
        setProperty: (k, v) => vars.set(k, v),
      },
      classList: {
        add: (...names) => names.forEach((n) => cls.add(n)),
        remove: (...names) => names.forEach((n) => cls.delete(n)),
        contains: (n) => cls.has(n),
      },
      setAttribute: () => {},
      addEventListener: () => {},
      insertBefore(child) {
        child.parentElement = node;
        node.children.unshift(child);
        return child;
      },
      querySelectorAll: () => node.children.filter((c) => c.tagName === 'BUTTON'),
      remove: () => {},
    };
    return node;
  };
  const host = makeNode('div');
  const b1 = makeNode('button', { classes: ['ac'], left: 12, top: 8, width: 88, height: 34 });
  const b2 = makeNode('button', { left: 104, top: 8, width: 92, height: 34 });
  b1.parentElement = host; b1.offsetParent = host;
  b2.parentElement = host; b2.offsetParent = host;
  host.children.push(b1, b2);

  const doc = {
    createElement: (tag) => makeNode(tag),
  };
  const api = attachTravelingTabs(host, { itemSelector: 'button', activeClass: 'ac', variant: 'underline', doc, win: {} });
  assert.ok(api);
  // 不得创建会引发文字重影的双层 overlay
  assert.equal(host.children.filter((c) => c.className === 'urppp-travel-overlay').length, 0);
  assert.equal(vars.get('--urppp-pill-x'), '12.0px');
  assert.equal(vars.get('--urppp-pill-y'), '8.0px');
  assert.equal(vars.get('--urppp-pill-w'), '88.0px');
  assert.equal(vars.get('--urppp-pill-h'), '34.0px');

  b1.classList.remove('ac');
  b2.classList.add('ac');
  api.sync(false);
  assert.equal(vars.get('--urppp-pill-x'), '104.0px');
  assert.equal(vars.get('--urppp-pill-w'), '92.0px');
});

test('attachTravelingTabs never toggles pill class or loops under prefers-reduced-motion', () => {
  let pillClassWrites = 0;
  let setPropWrites = 0;
  const makeNode = (tag, props = {}) => {
    const cls = new Set(props.classes || []);
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      dataset: {},
      children: [],
      parentElement: null,
      offsetParent: null,
      offsetLeft: props.left || 0,
      offsetTop: props.top || 0,
      offsetWidth: props.width || 0,
      offsetHeight: props.height || 0,
      style: {
        setProperty: () => { setPropWrites += 1; },
      },
      classList: {
        add: (...names) => {
          if (tag === 'span') pillClassWrites += 1;
          names.forEach((n) => cls.add(n));
        },
        remove: (...names) => {
          if (tag === 'span') pillClassWrites += 1;
          names.forEach((n) => cls.delete(n));
        },
        contains: (n) => cls.has(n),
      },
      setAttribute: () => {},
      addEventListener: () => {},
      insertBefore(child) {
        child.parentElement = node;
        node.children.unshift(child);
        return child;
      },
      querySelectorAll: () => node.children.filter((c) => c.tagName === 'BUTTON'),
      remove: () => {},
    };
    return node;
  };
  const host = makeNode('div');
  const b1 = makeNode('button', { classes: ['ac'], left: 0, top: 0, width: 80, height: 34 });
  b1.parentElement = host; b1.offsetParent = host;
  host.children.push(b1);

  const api = attachTravelingTabs(host, {
    itemSelector: 'button',
    activeClass: 'ac',
    variant: 'underline',
    doc: { createElement: (t) => makeNode(t) },
    win: { matchMedia: () => ({ matches: true }) },
  });
  assert.equal(pillClassWrites, 0, 'reduced-motion 下不得反复读写 pill.classList 诱发 MutationObserver 死循环');
  const writesAfterInit = setPropWrites;
  api.sync(false);
  assert.equal(setPropWrites, writesAfterInit, '位置未变时重复 sync 应短路零写入');
});

test('ui-motion.css keeps only built-in skins and forbids store-skin rules or curved inset underline', () => {
  const css = readFileSync(new URL('../src/styles/ui-motion.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /inset\s+0\s+-2px\s+0/, '圆角滑块不得用 inset 阴影画底边弧线');
  assert.doesNotMatch(css, /\.urppp-travel-overlay/, '不应保留易致文字重影的双层文字克隆样式');
  assert.match(css, /border-radius:\s*var\(--radius-sm/, '默认底栏滑块圆角应跟随 --radius-sm，直角主题不硬编码圆角');
  assert.match(css, /data-urppp-skin="editorial"/, '主脚本应仅保留内置 editorial 皮肤特化');
  for (const storeSkin of ['flat', 'brutal', 'neu', 'organic', 'liquid-glass']) {
    assert.doesNotMatch(css, new RegExp(`data-urppp-skin="${storeSkin}"`), `商店主题 ${storeSkin} 规则应归属商店仓库而非主脚本`);
  }
});

test('ensureStyleOnce inserts built-in styles before store theme styles so store themes always win cascade', () => {
  const entry = readFileSync(new URL('../src/userscripts/urppp.entry.js', import.meta.url), 'utf8');
  assert.match(entry, /firstStoreTheme\s*=\s*head\.querySelector\('style\[data-urppp-store-theme\]'\)/);
  assert.match(entry, /head\.insertBefore\(style,\s*firstStoreTheme\)/);
  const storeSrc = readFileSync(new URL('../src/features/store/index.js', import.meta.url), 'utf8');
  assert.match(storeSrc, /runCheck\(true\)/, '点击商店「检查更新」应强制绕过本地 catalog 缓存拉取最新清单');
});
