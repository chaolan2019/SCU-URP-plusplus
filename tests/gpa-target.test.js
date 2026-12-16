import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GPA_TARGET,
  approxScoreForGpa,
  loadGpaTargetSettings,
  requiredAverageForTarget,
  saveGpaTargetSettings,
} from '../src/features/score-analysis/gpa-target.js';

test('requiredAverageForTarget reverses the needed GPA for remaining credits', () => {
  const result = requiredAverageForTarget({
    currentGpa: 3.2,
    currentCredits: 40,
    remainingCredits: 30,
    targetGpa: 3.5,
  });
  assert.equal(result.valid, true);
  assert.equal(result.possible, true);
  assert.equal(result.alreadyMet, false);
  assert.ok(Math.abs(result.requiredGpa - (3.5 * 70 - 3.2 * 40) / 30) < 0.002);
  assert.equal(typeof result.approxScore, 'number');
});

test('requiredAverageForTarget reports already-met and impossible goals', () => {
  const met = requiredAverageForTarget({ currentGpa: 4.0, currentCredits: 60, remainingCredits: 20, targetGpa: 3.0 });
  assert.equal(met.alreadyMet, true);
  assert.equal(met.possible, true);

  const impossible = requiredAverageForTarget({ currentGpa: 2.5, currentCredits: 100, remainingCredits: 10, targetGpa: 3.8 });
  assert.equal(impossible.possible, false);
  assert.ok(impossible.maxGpa < 3.8);

  const noRemaining = requiredAverageForTarget({ currentGpa: 3.6, currentCredits: 40, remainingCredits: 0, targetGpa: 3.5 });
  assert.equal(noRemaining.requiredGpa, null);
  assert.equal(noRemaining.alreadyMet, true);
});

test('approxScoreForGpa follows the SCU grade thresholds and storage round-trips', () => {
  assert.equal(approxScoreForGpa(4.0), 90);
  assert.equal(approxScoreForGpa(3.7), 85);
  assert.equal(approxScoreForGpa(3.3), 80);
  assert.equal(approxScoreForGpa(3.5), 83);

  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
  assert.deepEqual(loadGpaTargetSettings(storage), { targetGpa: DEFAULT_GPA_TARGET, remainingCredits: 0 });
  saveGpaTargetSettings({ targetGpa: 3.75, remainingCredits: 12 }, storage);
  assert.deepEqual(loadGpaTargetSettings(storage), { targetGpa: 3.75, remainingCredits: 12 });
});
