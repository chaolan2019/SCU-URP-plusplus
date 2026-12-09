import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLEAN_SIZE_KEY,
  DEFAULT_CLEAN_SIZE_SETTINGS,
  applyCleanLayoutVars,
  computeCleanLayoutMetrics,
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

test('desktop auto-fit keeps entire clean-mode height within viewport across screen heights', () => {
  const cases = [
    { vw: 1280, vh: 640, leftOverhead: 192 },
    { vw: 1440, vh: 780, leftOverhead: 210 },
    { vw: 1920, vh: 940, leftOverhead: 224 },
  ];
  for (const c of cases) {
    const m = computeCleanLayoutMetrics({
      vw: c.vw,
      vh: c.vh,
      settings: { autoFit: true },
      measured: { leftOverhead: c.leftOverhead },
    });
    assert.equal(m.isMobile, false);
    assert.equal(m.autoFit, true);
    const totalH = m.topH + c.leftOverhead + m.rowH * 12;
    assert.ok(totalH <= c.vh, `expected desktop totalH (${totalH}) <= vh (${c.vh}) at ${c.vw}x${c.vh}`);
    assert.ok(m.rowH >= 26 && m.rowH <= 56);
  }
});

test('mobile auto-fit fits schedule cleanly and prevents tabbar icon/text crowding', () => {
  const cases = [
    { vw: 320, vh: 568, homeOverhead: 196, schedOverhead: 84 },
    { vw: 375, vh: 667, homeOverhead: 204, schedOverhead: 86 },
    { vw: 390, vh: 844, homeOverhead: 210, schedOverhead: 88 },
  ];
  for (const c of cases) {
    const m = computeCleanLayoutMetrics({
      vw: c.vw,
      vh: c.vh,
      settings: { autoFit: true },
      measured: { mobileHomeOverhead: c.homeOverhead, mobileSchedOverhead: c.schedOverhead },
    });
    assert.equal(m.isMobile, true);
    const availH = c.vh - m.topH - m.tabH;
    const schedH = c.schedOverhead + m.rowH * 12;
    assert.ok(schedH <= availH, `expected mobile schedule (${schedH}) <= availH (${availH}) at ${c.vw}x${c.vh}`);
    // 图标 + 文字 + 上下留白必须严格小于底栏内部可用高度（tabH - 8）
    const innerTabH = m.tabH - 8;
    assert.ok(m.tabIco + Math.ceil(m.tabFs * 1.2) + 4 <= innerTabH, `tabbar crowded at tabH=${m.tabH}`);
  }

  // 较长手机屏（390x844）应能在一屏内同时容纳个人信息卡与完整 12 节课表
  const tall = computeCleanLayoutMetrics({
    vw: 390,
    vh: 844,
    settings: { autoFit: true },
    measured: { mobileHomeOverhead: 210, mobileSchedOverhead: 88 },
  });
  assert.ok(tall.topH + tall.tabH + 210 + tall.rowH * 12 <= 844);
});

test('manual custom sizing respects user uiScale, topBar, and tabBar', () => {
  const desktop = computeCleanLayoutMetrics({
    vw: 1440,
    vh: 820,
    settings: { autoFit: false, uiScale: 90, topBar: 46, tabBar: 64 },
  });
  assert.equal(desktop.autoFit, false);
  assert.equal(desktop.uiScale, 90);
  assert.equal(desktop.topH, 46);
  assert.equal(desktop.rowH, Math.round(52 * 0.9));

  const mobile = computeCleanLayoutMetrics({
    vw: 390,
    vh: 844,
    settings: { autoFit: false, uiScale: 105, topBar: 44, tabBar: 72 },
  });
  assert.equal(mobile.isMobile, true);
  assert.equal(mobile.topH, 44);
  assert.equal(mobile.tabH, 72);
  assert.equal(mobile.uiScale, 105);
  assert.ok(mobile.tabIco >= 24 && mobile.tabFs >= 12);
});

test('applyCleanLayoutVars writes CSS vars to root and documentElement', () => {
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
  assert.equal(rootEl.dataset.ucSized, '1');
  assert.equal(weekRow, String(m.rowH));
  assert.equal(docProps.get('--uc-top-h'), '50px');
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
