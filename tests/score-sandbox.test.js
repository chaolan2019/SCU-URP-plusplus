import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCORE_SNAPSHOT_KEY,
  commitScoreSnapshot,
  detectNewScores,
  extractPendingCourses,
  scoreItemKey,
  simulateGpa,
} from '../src/features/score-analysis/sandbox.js';

function scoreToNumber(raw) {
  const n = Number(String(raw ?? '').trim());
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function scoreToGpa(raw) {
  const n = scoreToNumber(raw);
  if (n == null) return null;
  if (n >= 90) return 4.0;
  if (n >= 85) return 3.7;
  if (n >= 80) return 3.3;
  if (n >= 76) return 3.0;
  if (n >= 73) return 2.7;
  if (n >= 70) return 2.3;
  if (n >= 66) return 2.0;
  if (n >= 63) return 1.7;
  if (n >= 61) return 1.3;
  if (n >= 60) return 1.0;
  return 0;
}

test('new score detection creates silent baseline first, then reports additions and changes', () => {
  const store = new Map();
  const gmGet = (k, d) => (store.has(k) ? store.get(k) : d);
  const gmSet = (k, v) => store.set(k, v);

  const initial = [
    { code: '101', term: '2025-2026-1', name: '高等数学', credit: 5, attr: '必修', score: '88' },
    { code: '102', term: '2025-2026-1', name: '未评教课', credit: 2, attr: '选修', score: '未评教', unevaluated: true },
  ];

  const first = detectNewScores(initial, { gmGet, gmSet });
  assert.equal(first.isBaseline, true);
  assert.equal(first.all.length, 0);
  assert.ok(store.has(SCORE_SNAPSHOT_KEY));

  const next = [
    { code: '101', term: '2025-2026-1', name: '高等数学', credit: 5, attr: '必修', score: '91' },
    { code: '102', term: '2025-2026-1', name: '未评教课', credit: 2, attr: '选修', score: '95' },
    { code: '103', term: '2025-2026-2', name: '线性代数', credit: 3, attr: '必修', score: '90' },
  ];

  const diff = detectNewScores(next, { gmGet, gmSet });
  assert.equal(diff.isBaseline, false);
  assert.equal(diff.added.length, 2);
  assert.equal(diff.changed.length, 1);
  assert.equal(diff.changed[0].prevScore, '88');
  assert.equal(diff.changed[0].score, '91');
  assert.ok(diff.keys.has(scoreItemKey(next[2])));

  commitScoreSnapshot(next, { gmSet });
  const afterCommit = detectNewScores(next, { gmGet, gmSet });
  assert.equal(afterCommit.all.length, 0);
});

test('extractPendingCourses filters out already scored courses and deduplicates schedule items', () => {
  const schedule = [
    { code: '201', name: '电路原理', credit: 4, attr: '必修' },
    { code: '201', name: '电路原理', credit: 4, attr: '必修' },
    { code: '202', name: '大学英语', credit: 2, attr: '必修' },
    { name: '形式与政策', credit: 1, attr: '选修' },
  ];
  const scored = [
    { code: '202', name: '大学英语', credit: 2, attr: '必修', score: '86' },
  ];
  const pending = extractPendingCourses(schedule, scored);
  assert.equal(pending.length, 2);
  assert.equal(pending[0].name, '电路原理');
  assert.equal(pending[0].credit, 4);
  assert.equal(pending[0].required, true);
  assert.equal(pending[1].name, '形式与政策');
  assert.equal(pending[1].required, false);
});

test('simulateGpa computes baseline, simulated GPA, required GPA, and deltas accurately', () => {
  const baseCourses = [
    { name: '高数', credit: 4, attr: '必修', score: '80', officialGpa: 3.0 },
    { name: '通识', credit: 2, attr: '任选', score: '92', officialGpa: 4.0 },
  ];
  const hypothetical = [
    { name: '电路', credit: 4, required: true, score: '95' },
    { name: '未填分课程', credit: 3, required: true, score: '' },
    { name: '等级课', credit: 2, required: false, score: 'A-' },
  ];
  const res = simulateGpa({
    baseCourses,
    hypotheticalCourses: hypothetical,
    scoreToNumber,
    scoreToGpa,
    isValidOfficialGpa: (v) => typeof v === 'number' && v >= 0 && v <= 5,
  });

  assert.equal(res.activeCount, 2);
  assert.equal(res.base.requiredGpa, 3.0);
  // 必修基线 4*3.0 + 模拟 4*4.0 => 28 / 8 = 3.5
  assert.equal(res.sim.requiredGpa, 3.5);
  assert.equal(res.deltaRequiredGpa, 0.5);
  // 总基线 (4*3.0 + 2*4.0) / 6 = 20 / 6 = 3.333
  // 总模拟 (20 + 4*4.0 + 2*3.7) / 12 = 43.4 / 12 = 3.617
  assert.equal(res.base.avgGpa, 3.333);
  assert.equal(res.sim.avgGpa, 3.617);
  assert.equal(res.deltaGpa, 0.284);
});
