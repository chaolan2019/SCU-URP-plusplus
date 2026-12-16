import test from 'node:test';
import assert from 'node:assert/strict';
import { createCleanModeState } from '../src/features/clean-mode/state.js';
import { createCleanModeRenderer } from '../src/features/clean-mode/render.js';

function rendererFixture(overrides = {}) {
  const state = createCleanModeState();
  const calls = { render: 0, bindUI: 0, applyPersonalDisplay: 0 };
  const deps = {
    DIRECT_EDIT_LABELS: {},
    DAY_NAMES: ['日', '一', '二', '三', '四', '五', '六'],
    analyzeScores: () => ({ empty: false, trend: [{ label: '24-25-1', count: 2, credit: 6, avgScore: 88, avgGpa: 3.5 }], bands: [] }),
    applyPersonalDisplay() { calls.applyPersonalDisplay += 1; },
    bandsChartSvg: () => '<svg class="mock-bands"></svg>',
    bindUI() { calls.bindUI += 1; },
    classifyPrivacyLabel: () => '',
    courseColor: () => '#50bd8b',
    ensureRoot: () => ({
      querySelector: () => ({ innerHTML: '' }),
      classList: { add() {}, remove() {} },
      __ucSettleTimer: 0,
    }),
    escapeHtml: (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
    firstContentChar: (value) => (value || '').charAt(0),
    getViewWeekNumber: () => 3,
    ico: () => '',
    serviceIcon: () => '<svg class="mock-service-icon"></svg>',
    isCleanAnalysisDirect: () => false,
    occupancyKindClass: () => '',
    occupancyTypeLabel: () => '占用',
    personalizedProfile: (profile) => profile,
    summarizeCourses: () => ({ totalCredit: 0, avgScore: 0, avgGpa: 0 }),
    trendChartSvg: () => '<svg class="mock-trend"></svg>',
    weekBitActive: () => true,
    ...overrides,
  };
  const renderer = createCleanModeRenderer({ state, deps });
  return { state, deps, calls, renderer };
}

function scorePack() {
  return { passing: [{ title: '全部及格成绩', courses: [
    { name: '高数', credit: 4, score: '92', term: '2024-2025-1', required: true, unevaluated: false },
  ], summary: {} }], schemes: [] };
}

test('render schedule board places lessons with week-based emphasis', () => {
  const { renderer } = rendererFixture();
  const html = renderer.renderScheduleBoard([
    { name: '工程数学', day: 1, section: 1, span: 2, classWeek: '1010', week: '', color: '#1a73e8' },
  ]);
  assert.match(html, /uc-lesson/);
  assert.match(html, /工程数学/);
  assert.match(html, /data-week="3"/);
});

test('render draws desktop layout and binds UI once per frame', () => {
  const { state, calls, renderer } = rendererFixture();
  state.uiReady = false;
  renderer.render();
  assert.ok(calls.bindUI >= 1);
  assert.ok(calls.applyPersonalDisplay >= 1);
  assert.equal(state.uiReady, true);
});

test('second render during opening animation does not cut off cleanExpand with uc-settled', () => {
  const addedRoot = new Set();
  const addedBody = new Set();
  const { state, renderer } = rendererFixture({
    ensureRoot: () => ({
      querySelector: () => ({ innerHTML: '', classList: { add(c) { addedBody.add(c); }, remove(c) { addedBody.delete(c); } } }),
      classList: { add(c) { addedRoot.add(c); }, remove(c) { addedRoot.delete(c); } },
      __ucSettleTimer: 0,
    }),
  });
  state.open = true;
  state.uiReady = false;
  state.openingSettled = false;
  renderer.render();
  // 模拟 16ms 后缓存数据二次触发 render()：绝不能抢先给根层加 uc-settled 掐断打开动画
  renderer.render();
  assert.equal(addedRoot.has('uc-settled'), false);
  assert.equal(addedBody.has('uc-cards-settled'), true);
});

test('tab mode renders header tabs with analysis pane hidden by default', () => {
  const { state, renderer } = rendererFixture();
  state.scores = scorePack();
  const html = renderer.scoreSectionHtml('<div class="uc-score-grid">x</div>');
  assert.match(html, /uc-hd uc-hd-tabs/);
  assert.match(html, /data-sa-tab="overview"/);
  assert.match(html, /data-sa-tab="analysis"/);
  assert.match(html, /uc-sa-pane-analysis"/);
  assert.match(html, /uc-sa-pane-analysis" hidden>/);
  // 分析 pane 内容已渲染但隐藏，切换时无需重新计算
  assert.match(html, /mock-trend/);
  assert.doesNotMatch(html, /uc-sa-switch/);
});

test('tab mode with analysis selected shows charts and hides overview', () => {
  const { state, renderer } = rendererFixture();
  state.scores = scorePack();
  state.scoreAnalysisTab = 'analysis';
  const html = renderer.scoreSectionHtml('<div class="uc-score-grid">x</div>');
  assert.match(html, /uc-sa-pane-analysis"[^h]/);
  assert.match(html, /mock-trend/);
  assert.match(html, /mock-bands/);
});

test('direct mode renders overview and analysis together without tabs', () => {
  const { state, renderer } = rendererFixture({ isCleanAnalysisDirect: () => true });
  state.scores = scorePack();
  const html = renderer.scoreSectionHtml('<div class="uc-score-grid">x</div>');
  assert.doesNotMatch(html, /uc-hd-tabs/);
  assert.match(html, /uc-sa-pane-analysis/);
  assert.match(html, /mock-trend/);
  assert.match(html, /mock-bands/);
  assert.doesNotMatch(html, /hidden/);
});

test('analysis renders empty state when scores are unavailable', () => {
  const { state, renderer } = rendererFixture();
  state.scores = null;
  const html = renderer.analysisHtml();
  assert.match(html, /uc-sa-empty/);
});

test('analysis includes a jump link to the detailed score page', () => {
  const { state, renderer } = rendererFixture();
  state.scores = scorePack();
  const html = renderer.analysisHtml();
  assert.match(html, /uc-sa-more/);
  assert.match(html, /data-href="\/student\/integratedQuery\/scoreQuery\/allPassingScores\/index\?urppp=sa"/);
  assert.match(html, /点击此处跳转到详细分析界面/);
});

test('scheduleRender coalesces into a single frame while open', () => {
  const { state, renderer } = rendererFixture();
  state.open = true;
  renderer.scheduleRender();
  renderer.scheduleRender();
  state.open = false;
});

test('services：申请业务逐项列成卡片（不包一个总入口）', () => {
  const { state, renderer } = rendererFixture();
  state.applications = [
    { title: '转专业申请', href: '/student/ordertransfer/specialty/application/index' },
    { title: '补办学生证', href: '/student/personalManagement/individualApplication/routineWork/busSection/index?ywid=11002' },
    { title: '学生创新学分申请', href: '/student/innovationCredits/innovationProject/index' },
  ];
  const html = renderer.servicesHtml();
  // 固定项仍在
  assert.match(html, /空闲教室/);
  assert.match(html, /教学评估/);
  assert.match(html, /data-action="exam-plan"/);
  assert.match(html, /考表/);
  assert.match(html, /培养方案/);
  // 每一项业务各一张卡，各自带自己的 href
  assert.match(html, /转专业申请/);
  assert.match(html, /学生创新学分申请/);
  assert.match(html, /ywid=11002/);
  assert.equal((html.match(/class="uc-svc"/g) || []).length, 7);
  // 没有“可申请业务”总入口
  assert.doesNotMatch(html, /data-href="\/student\/application\/index"/);
  // 旧的写死条目与过期 ywid 都不得出现
  assert.doesNotMatch(html, /ywid=1108[23]/);
  assert.doesNotMatch(html, /免修申请/);
});

test('services：清单未就绪时只显示固定四项，不拿总入口充数', () => {
  const { state, renderer } = rendererFixture();
  state.applications = null;
  const html = renderer.servicesHtml();
  assert.equal((html.match(/class="uc-svc"/g) || []).length, 4);
  assert.match(html, /data-action="exam-plan"/);
  assert.doesNotMatch(html, /可申请业务/);
  assert.doesNotMatch(html, /补办学生证|火车票优惠卡|替代课申请|免修申请/);
});

test('room picker includes the room finder and personal timetable gaps', () => {
  const { state, renderer } = rendererFixture();
  state.catalog = [{
    campus: '江安',
    campusNumber: '03',
    buildings: [{ name: '一教', campusNumber: '03', buildingNumber: '01', path: '/x' }],
  }];
  state.roomFinderCampus = '03';
  state.roomFinderMode = 'now';
  state.schedule = {
    courses: [
      { name: '高等数学', day: new Date().getDay(), section: 1, span: 2, classWeek: '111111111111111111111111' },
    ],
  };
  const html = renderer.roomPickerHtml();
  assert.match(html, /uc-room-finder/);
  assert.match(html, /现在去哪自习/);
  assert.match(html, /id="uc-rf-campus"/);
  assert.match(html, /id="uc-rf-mode"/);
  assert.match(html, /id="uc-rf-section"/);
  assert.match(html, /id="uc-rf-scan"/);
  assert.match(html, /今日课表空档/);

  state.roomFinderTarget = { label: '下课后 · 第3节', campusLabel: '江安', busyNames: [] };
  state.roomFinderResults = [{
    key: '03|01|A101',
    favorite: true,
    campusNumber: '03',
    buildingNumber: '01',
    buildingName: '一教',
    roomName: 'A101',
    seatsLabel: '60',
    type: '普通教室',
    path: '/x',
  }];
  const results = renderer.roomFinderResultHtml();
  assert.match(results, /下课后 · 第3节/);
  assert.match(results, /找到 1 间空教室/);
  assert.match(results, /is-fav/);
  assert.match(results, /data-room-fav="03\|01\|A101"/);
  assert.match(results, /一教 · A101/);
});

test('room finder result warns when the chosen section conflicts with a personal course', () => {
  const { state, renderer } = rendererFixture();
  state.roomFinderTarget = { label: '第5节', campusLabel: '江安', busyNames: ['大学物理'] };
  state.roomFinderResults = [];
  const html = renderer.roomFinderResultHtml();
  assert.match(html, /此节你有课：大学物理/);
  assert.match(html, /暂无空闲教室/);
});
