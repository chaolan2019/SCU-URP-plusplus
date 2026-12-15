import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectPlanCreditSummary,
  parsePlanCourseNode,
  parsePlanGroupMetrics,
} from '../src/features/plan-enhance/plan-credit-board.js';

test('parsePlanGroupMetrics parses raw and formatted URP plan group strings', () => {
  const raw = '<i class="ace-icon fa fa-kz"></i>&nbsp;公共基础必修(最低修读学分:42.5, 通过学分:36, 必修课未修读:2, 已及格课程门数:14)';
  const parsed = parsePlanGroupMetrics(raw);
  assert.deepEqual(parsed, {
    name: '公共基础必修',
    required: 42.5,
    passed: 36,
    unstudiedRequired: 2,
    passedCourses: 14,
  });

  assert.equal(parsePlanGroupMetrics('[101001]高等数学[5学分]'), null);
});

test('parsePlanCourseNode extracts course code, name, credit, and pass state', () => {
  const passed = parsePlanCourseNode('[201001]电路原理[4学分,第一学期](必修,92(20260115))');
  assert.deepEqual(passed, { code: '201001', name: '电路原理', credit: 4, passed: true });

  const pending = parsePlanCourseNode('[201002]自动控制原理[3.5学分,第五学期]');
  assert.deepEqual(pending, { code: '201002', name: '自动控制原理', credit: 3.5, passed: false });

  const failed = parsePlanCourseNode('[201003]信号与系统[3学分](必修,52)');
  assert.equal(failed.passed, false);
});

test('collectPlanCreditSummary aggregates root, groups, in-progress overlap, and remaining gaps', () => {
  const nodes = [
    {
      tId: 'treeDemo_1',
      name: '2025级自动化培养方案(最低修读学分:160, 通过学分:60, 必修课未修读:12)',
      children: [
        {
          tId: 'treeDemo_2',
          name: '公共基础必修(最低修读学分:40, 通过学分:40, 必修课未修读:0)',
          children: [
            { tId: 'treeDemo_3', name: '[100001]高等数学[5学分](必修,90)' },
          ],
        },
        {
          tId: 'treeDemo_4',
          name: '专业核心课程(最低修读学分:60, 通过学分:20, 必修课未修读:5)',
          children: [
            { tId: 'treeDemo_5', name: '[201001]电路原理[4学分]' },
            { tId: 'treeDemo_6', name: '[201002]模拟电子技术[3.5学分]' },
            { tId: 'treeDemo_7', name: '[201003]数字电子技术[3学分](必修,88)' },
          ],
        },
        {
          tId: 'treeDemo_8',
          name: '通识选修(最低修读学分:12, 通过学分:0, 必修课未修读:0)',
          children: [
            { tId: 'treeDemo_9', name: '[301001]艺术导论[2学分]' },
          ],
        },
      ],
    },
  ];

  const inProgressCourses = [
    { code: '201001', name: '电路原理', credit: 4 },
    { code: '201002', name: '模拟电子技术', credit: 3.5 },
    { code: '201003', name: '数字电子技术', credit: 3 }, // 已通过，不应重复计入在修
    { code: '301001', name: '艺术导论', credit: 2 },
  ];

  const summary = collectPlanCreditSummary({ nodes, inProgressCourses });
  assert.equal(summary.rootTitle, '2025级自动化培养方案');
  assert.equal(summary.totalRequired, 160);
  assert.equal(summary.totalPassed, 60);
  assert.equal(summary.totalGap, 100);
  assert.equal(summary.totalInProgress, 9.5);
  assert.equal(summary.totalGapAfterInProgress, 90.5);
  assert.equal(summary.unmetGroupCount, 2);

  assert.equal(summary.groups.length, 3);
  assert.equal(summary.groups[0].done, true);
  assert.equal(summary.groups[1].inProgress, 7.5);
  assert.equal(summary.groups[1].gap, 40);
  assert.equal(summary.groups[1].gapAfterInProgress, 32.5);
  assert.equal(summary.groups[2].inProgress, 2);
  assert.equal(summary.groups[2].gapAfterInProgress, 10);
});

test('a group that met its minimum passed credits is done even when required courses remain unread', () => {
  const nodes = [{
    tId: 'g1',
    name: '通识先导课（5选1）(最低修读学分:2, 通过学分:2, 必修课未修读:4)',
    children: [],
  }];
  const summary = collectPlanCreditSummary({ nodes });
  assert.equal(summary.groups[0].gap, 0);
  assert.equal(summary.groups[0].unstudiedRequired, 4);
  assert.equal(summary.groups[0].done, true);
  assert.equal(summary.unmetGroupCount, 0);
});
