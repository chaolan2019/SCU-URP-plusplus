import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLEAN_SIZE_KEY,
  DEFAULT_CLEAN_SIZE_SETTINGS,
  applyCleanLayoutVars,
  computeCleanLayoutMetrics,
  createCleanSizeController,
  normalizeCleanSizeSettings,
} from '../src/features/clean-mode/layout-size.js';
import { CORE_CONFIG_KEYS } from '../src/features/settings/config-backup.js';
import { buildSettingsPanelHtml } from '../src/features/settings/panel-template.js';

test('normalizeCleanSizeSettings returns safe defaults and clamps out-of-range inputs', () => {
  assert.deepEqual(normalizeCleanSizeSettings(null), DEFAULT_CLEAN_SIZE_SETTINGS);
  assert.deepEqual(normalizeCleanSizeSettings('invalid json'), DEFAULT_CLEAN_SIZE_SETTINGS);

  const clamped = normalizeCleanSizeSettings({
    autoFit: false,
    uiScale: 220,
    topBar: 20,
    tabBar: 120,
  });
  assert.deepEqual(clamped, {
    autoFit: false,
    uiScale: 125,
    topBar: 42,
    tabBar: 82,
  });

  const low = normalizeCleanSizeSettings({ autoFit: false, uiScale: 40 });
  assert.equal(low.uiScale, 65);

  const parsed = normalizeCleanSizeSettings(JSON.stringify({
    autoFit: false,
    uiScale: 84,
    topBar: 48,
    tabBar: 56,
  }));
  assert.deepEqual(parsed, {
    autoFit: false,
    uiScale: 84,
    topBar: 48,
    tabBar: 56,
  });
});

test('desktop auto-fit constrains both width and height proportionally from viewport alone', () => {
  const shortWide = computeCleanLayoutMetrics({ vw: 1440, vh: 780, settings: { autoFit: true } });
  const fullHd = computeCleanLayoutMetrics({ vw: 1920, vh: 1080, settings: { autoFit: true } });
  const narrowTall = computeCleanLayoutMetrics({ vw: 1024, vh: 960, settings: { autoFit: true } });

  // 宽屏矮视口：高度压缩的同时宽度按同一比例收窄，不再拉成扁长条
  assert.equal(shortWide.isMobile, false);
  assert.ok(shortWide.scale < 0.9 && shortWide.scale >= 0.78);
  assert.ok(shortWide.shellW < 1300 && shortWide.shellW >= 1100, `expected proportional shellW, got ${shortWide.shellW}`);
  assert.ok(shortWide.shellW <= shortWide.vw - 24);

  // 1080p 宽屏：放大到舒展比例且宽窄协调
  assert.ok(fullHd.scale > shortWide.scale);
  assert.ok(fullHd.shellW > shortWide.shellW);

  // 窄屏高视口：由宽度主导约束，同时缩小高度与字号避免双列拥挤
  assert.ok(narrowTall.scale <= 0.72, `expected narrow desktop width cap, got ${narrowTall.scale}`);
  assert.ok(narrowTall.shellW <= narrowTall.vw - 24);
});

test('mobile auto-fit fits schedule cleanly, prevents tabbar crowding, and caps tablet width', () => {
  const cases = [
    { vw: 320, vh: 568 },
    { vw: 375, vh: 667 },
    { vw: 390, vh: 844 },
    { vw: 768, vh: 1024 },
  ];
  for (const c of cases) {
    const m = computeCleanLayoutMetrics({ vw: c.vw, vh: c.vh, settings: { autoFit: true } });
    assert.equal(m.isMobile, true);
    const innerTabH = m.tabH - 8;
    assert.ok(m.tabIco + Math.ceil(m.tabFs * 1.2) + 4 <= innerTabH, `tabbar crowded at tabH=${m.tabH}`);
    assert.ok(m.rowH >= 26 && m.rowH <= 46);
  }

  const phone = computeCleanLayoutMetrics({ vw: 390, vh: 844, settings: { autoFit: true } });
  const tablet = computeCleanLayoutMetrics({ vw: 768, vh: 1024, settings: { autoFit: true } });
  assert.equal(phone.shellW, 0);
  assert.ok(tablet.shellW > 0 && tablet.shellW < 768);
});

test('manual custom sizing adjusts both width and height together', () => {
  const smallDesktop = computeCleanLayoutMetrics({
    vw: 1920,
    vh: 1080,
    settings: { autoFit: false, uiScale: 80, topBar: 46, tabBar: 64 },
  });
  const largeDesktop = computeCleanLayoutMetrics({
    vw: 1920,
    vh: 1080,
    settings: { autoFit: false, uiScale: 115, topBar: 68, tabBar: 64 },
  });
  assert.equal(smallDesktop.autoFit, false);
  assert.equal(smallDesktop.topH, 46);
  assert.ok(largeDesktop.shellW > smallDesktop.shellW);
  assert.ok(largeDesktop.rowH > smallDesktop.rowH);
  assert.ok(largeDesktop.topScale > smallDesktop.topScale);

  const narrowManualPhone = computeCleanLayoutMetrics({
    vw: 390,
    vh: 844,
    settings: { autoFit: false, uiScale: 80, topBar: 44, tabBar: 72 },
  });
  assert.equal(narrowManualPhone.topH, 44);
  assert.equal(narrowManualPhone.tabH, 72);
  assert.ok(narrowManualPhone.shellW > 0 && narrowManualPhone.shellW < 390);
});

test('applyCleanLayoutVars writes width, height, and bar CSS vars', () => {
  const rootProps = new Map();
  const docProps = new Map();
  let weekRow = '';
  const rootEl = {
    dataset: {},
    style: { setProperty: (k, v) => rootProps.set(k, v) },
    querySelector: (sel) => (sel === '.uc-week' ? { setAttribute: (_k, v) => { weekRow = v; } } : null),
  };
  const doc = {
    documentElement: { style: { setProperty: (k, v) => docProps.set(k, v) } },
  };
  const m = computeCleanLayoutMetrics({ vw: 1440, vh: 780, settings: { autoFit: false, uiScale: 88, topBar: 50, tabBar: 62 } });
  applyCleanLayoutVars(rootEl, m, doc);

  assert.equal(rootProps.get('--uc-top-h'), '50px');
  assert.equal(rootProps.get('--uc-tabbar-h'), '62px');
  assert.equal(rootProps.get('--uc-row-h'), `${m.rowH}px`);
  assert.equal(rootProps.get('--uc-scale'), String(m.scale));
  assert.equal(rootProps.get('--uc-shell-w'), `${m.shellW}px`);
  assert.ok(Number(rootProps.get('--uc-top-scale')) > 0);
  assert.equal(rootEl.dataset.ucSized, '1');
  assert.equal(weekRow, String(m.rowH));
  assert.equal(docProps.get('--uc-top-h'), '50px');
});

test('auto-fit locks once per viewport and ignores repeated syncs until viewport or settings change', () => {
  let setCount = 0;
  let stored = { autoFit: true };
  const win = { innerWidth: 1440, innerHeight: 780, addEventListener: () => {} };
  const rootEl = {
    dataset: {},
    classList: { contains: () => true },
    style: { setProperty: () => { setCount += 1; } },
    querySelector: () => null,
  };
  const doc = {
    documentElement: { style: { setProperty: () => {} } },
    getElementById: () => null,
  };
  const ctrl = createCleanSizeController({
    doc,
    win,
    read: () => stored,
    write: (v) => { stored = v; },
    getRoot: () => rootEl,
  });

  const first = ctrl.syncLayout();
  const afterFirst = setCount;
  assert.ok(afterFirst > 0);

  // 同一视口下重复同步（如页面数据加载、切成绩分析等）不再重新计算或改写样式
  const second = ctrl.syncLayout();
  assert.equal(setCount, afterFirst);
  assert.deepEqual(second, first);

  // 视口尺寸真正改变后才会重算
  win.innerWidth = 1280;
  win.innerHeight = 720;
  const third = ctrl.syncLayout();
  assert.ok(setCount > afterFirst);
  assert.notEqual(third.shellW, first.shellW);
});

test('clean layout size key is backed up and panel template exposes size controls in system pane', () => {
  assert.ok(CORE_CONFIG_KEYS.includes(CLEAN_SIZE_KEY));
  const html = buildSettingsPanelHtml({ logoData: '', repositoryUrl: 'https://example.com', version: '2.2.0' });
  const sysStart = html.indexOf('data-pane="system"');
  const aboutStart = html.indexOf('data-pane="about"');
  const sysPane = html.slice(sysStart, aboutStart);
  assert.match(sysPane, /id="urppp-set-clean-size"/);
  assert.match(sysPane, /id="urppp-clean-size-auto"/);
  assert.match(sysPane, /id="urppp-clean-ui-scale"/);
  assert.match(sysPane, /id="urppp-clean-top-h"/);
  assert.match(sysPane, /id="urppp-clean-tab-h"/);
});
