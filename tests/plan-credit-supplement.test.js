import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseMeiyuCourseJson } from '../src/features/plan-enhance/meiyu-courses.js';
import {
  assignSupplementCourses,
  classifySupplementCourse,
  loadSupplementOverrides,
  saveSupplementOverrides,
  supplementCredits,
  targetKeyForGroupName,
} from '../src/features/plan-enhance/plan-credit-supplement.js';
import {
  collectPlanCreditSummary,
  collectPlanLeafCodes,
} from '../src/features/plan-enhance/plan-credit-board.js';

const MEIYU_CODES = new Set(parseMeiyuCourseJson(readFileSync(new URL('../data/meiyu-courses.json', import.meta.url), 'utf8')));

const course = (overrides = {}) => ({
  code: '101954020', name: '百年设计经典作品赏析', credit: 2,
  passed: true, inProgress: false, category: '', restriction: '', college: '',
  ...overrides,
});

test('the 2024-2025 meiyu JSON has 129 unique codes and includes the known overlap', () => {
  assert.equal(MEIYU_CODES.size, 129);
  assert.equal(MEIYU_CODES.has('305818020'), true);
  assert.equal(MEIYU_CODES.has('999005020'), true);
  assert.equal(MEIYU_CODES.has('101954020'), true);
});

test('target groups map their real plan names, including manual innovation classification', () => {
  assert.equal(targetKeyForGroupName('美育'), 'meiyu');
  assert.equal(targetKeyForGroupName('通识教育核心课程'), 'general');
  assert.equal(targetKeyForGroupName('跨学科专业教育'), 'cross');
  assert.equal(targetKeyForGroupName('创新创业教育'), 'innovation');
  assert.equal(targetKeyForGroupName('通识先导课（5选1）'), null);
});

test('classification excludes plan leaves, then prefers meiyu over general over cross', () => {
  const leaves = new Set(['999005020']);
  assert.equal(classifySupplementCourse(course({ code: '999005020' }), { planLeafCodes: leaves, studentCollege: '电气工程学院', meiyuCodes: MEIYU_CODES }), null);
  assert.equal(classifySupplementCourse(course({ category: '通识模块-人文与艺术' }), { planLeafCodes: leaves, studentCollege: '电气工程学院', meiyuCodes: MEIYU_CODES }), 'meiyu');
  assert.equal(classifySupplementCourse(course({ code: '106000000', category: '通识模块-自然与科技' }), { planLeafCodes: leaves, studentCollege: '电气工程学院', meiyuCodes: MEIYU_CODES }), 'general');
  assert.equal(classifySupplementCourse(course({ code: '106000000', category: '文化素质公选课' }), { planLeafCodes: leaves, studentCollege: '电气工程学院', meiyuCodes: MEIYU_CODES }), null);
});

test('cross-disciplinary candidates require another college and a blank restriction', () => {
  const base = { code: '106788020', category: '', passed: true };
  assert.equal(classifySupplementCourse(course({ ...base, college: '计算机学院', restriction: '' }), { studentCollege: '电气工程学院' }), 'cross');
  assert.equal(classifySupplementCourse(course({ ...base, college: '计算机学院', restriction: '允许院系专业 电气工程学院' }), { studentCollege: '电气工程学院' }), null);
  assert.equal(classifySupplementCourse(course({ ...base, college: '电气学院', restriction: '' }), { studentCollege: '电气工程学院' }), null);
  assert.equal(classifySupplementCourse(course({ ...base, college: '', restriction: '' }), { studentCollege: '电气工程学院' }), null);
  assert.equal(classifySupplementCourse(course({ ...base, college: '计算机学院', restriction: ';' }), { studentCollege: '电气工程学院' }), 'cross');
  assert.equal(classifySupplementCourse(course({ ...base, college: '计算机学院', restriction: '无' }), { studentCollege: '电气工程学院' }), 'cross');
});

test('manual overrides hide or move a course and prevent double assignment', () => {
  const courses = [
    course({ code: '101954020', category: '通识模块-人文与艺术' }),
    course({ code: '106000000', category: '通识模块-自然与科技', passed: false, inProgress: true }),
    course({ code: '106788020', category: '', college: '计算机学院', restriction: '' }),
  ];
  const first = assignSupplementCourses(courses, { studentCollege: '电气工程学院', meiyuCodes: MEIYU_CODES });
  assert.deepEqual(first.assignments.meiyu.map((item) => item.code), ['101954020']);
  assert.deepEqual(first.assignments.general.map((item) => item.code), ['106000000']);
  assert.deepEqual(first.assignments.cross.map((item) => item.code), ['106788020']);
  assert.equal(first.finalByCode.get('101954020'), 'meiyu');

  const hidden = assignSupplementCourses(courses, { overrides: { '101954020': 'none' }, studentCollege: '电气工程学院', meiyuCodes: MEIYU_CODES });
  assert.equal(hidden.finalByCode.has('101954020'), false);
  const moved = assignSupplementCourses(courses, { overrides: { '101954020': 'general' }, studentCollege: '电气工程学院', meiyuCodes: MEIYU_CODES });
  assert.deepEqual(moved.assignments.general.map((item) => item.code).sort(), ['101954020', '106000000']);
  assert.deepEqual(moved.assignments.meiyu, []);
});

test('meiyu fills to its minimum first, then overlapping courses move to general', () => {
  const courses = [
    course({ code: '101954020', credit: 2, passed: true, category: '通识模块-人文与艺术' }),
    course({ code: '305818020', credit: 2, passed: false, inProgress: true, category: '通识模块-人文与艺术' }),
    course({ code: '106000000', credit: 2, passed: true, category: '通识模块-自然与科技' }),
  ];
  const options = {
    studentCollege: '电气工程学院',
    meiyuCodes: MEIYU_CODES,
    targetKeys: ['meiyu', 'general', 'cross', 'innovation'],
    groupRequired: { meiyu: 2, general: 9 },
    groupPassed: { meiyu: 0, general: 2 },
  };
  const first = assignSupplementCourses(courses, options);
  assert.deepEqual(first.assignments.meiyu.map((item) => item.code), ['101954020']);
  assert.deepEqual(first.assignments.general.map((item) => item.code).sort(), ['106000000', '305818020']);

  const alreadyDone = assignSupplementCourses(courses, { ...options, groupPassed: { meiyu: 2, general: 2 } });
  assert.deepEqual(alreadyDone.assignments.meiyu, []);
  assert.deepEqual(alreadyDone.assignments.general.map((item) => item.code).sort(), ['101954020', '106000000', '305818020']);
});

test('credits distinguish passed and in-progress, and local storage round-trips overrides', () => {
  assert.deepEqual(supplementCredits([
    course({ passed: true, inProgress: false, credit: 2 }),
    course({ passed: false, inProgress: true, credit: 1.5 }),
  ]), { passedCredits: 2, inProgressCredits: 1.5 });

  const values = new Map();
  const storage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  saveSupplementOverrides('202503250927', { '101954020': 'none', '106788020': 'cross', bad: 'not-a-group' }, storage);
  assert.deepEqual(loadSupplementOverrides('202503250927', storage), {
    '101954020': 'none',
    '106788020': 'cross',
  });
  saveSupplementOverrides('202503250927', {}, storage);
  assert.deepEqual(loadSupplementOverrides('202503250927', storage), {});
});

test('a group can finish from local recognition without double-counting official passed credits', () => {
  const nodes = [
    {
      tId: 'g1', name: '美育(最低修读学分:2,通过学分:0.0,必修课未修读:0)', children: [],
    },
    {
      tId: 'g2', name: '通识教育核心课程(最低修读学分:9,通过学分:2.0,必修课未修读:0)', children: [
        { tId: 'c1', name: '[918003020]实验室安全[2学分](必修,90)' },
      ],
    },
    {
      tId: 'g3', name: '跨学科专业教育(最低修读学分:4,通过学分:0.0,必修课未修读:0)', children: [],
    },
  ];
  const inProgress = [{ code: '305818020', name: '创造美好生活', credit: 2 }];
  const base = collectPlanCreditSummary({ nodes, inProgressCourses: inProgress });
  assert.equal(base.groups[0].gap, 2);
  assert.equal(collectPlanLeafCodes(nodes).has('918003020'), true);

  const summary = collectPlanCreditSummary({
    nodes,
    inProgressCourses: inProgress,
    supplements: {
      g1: { passedCredits: 2, inProgressCredits: 0 },
      g2: { passedCredits: 2, inProgressCredits: 0 },
      g3: { passedCredits: 4, inProgressCredits: 2 },
    },
  });
  assert.equal(summary.groups[0].passed, 2);
  assert.equal(summary.groups[0].gap, 0);
  assert.equal(summary.groups[0].done, true);
  assert.equal(summary.groups[0].localExtra, 2);
  assert.equal(summary.groups[1].passed, 4);
  assert.equal(summary.groups[1].localExtra, 2);
  assert.equal(summary.groups[2].localExtra, 4);
  assert.equal(summary.groups[2].gapAfterInProgress, 0);
  assert.equal(summary.totalPassedOfficial, 2);
  assert.equal(summary.totalLocalExtra, 8);
  assert.equal(summary.totalPassed, 10);
  assert.equal(summary.totalGap, 5);
});
