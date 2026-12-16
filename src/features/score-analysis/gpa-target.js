/**
 * @file GPA 目标反推：给定当前已修绩点与剩余学分，计算剩余课程需要达到的平均绩点/分数。
 * 纯计算模块，不依赖 DOM；分数为按川大 11 段绩点对照的近似值。
 */
export const GPA_TARGET_STORAGE_KEY = 'urppp_gpa_target_v1';
export const DEFAULT_GPA_TARGET = 3.5;

const GPA_SCORE_THRESHOLDS = Object.freeze([
  { gpa: 4.0, score: 90 },
  { gpa: 3.7, score: 85 },
  { gpa: 3.3, score: 80 },
  { gpa: 3.0, score: 76 },
  { gpa: 2.7, score: 73 },
  { gpa: 2.3, score: 70 },
  { gpa: 2.0, score: 66 },
  { gpa: 1.7, score: 63 },
  { gpa: 1.3, score: 61 },
  { gpa: 1.0, score: 60 },
  { gpa: 0.0, score: 50 },
]);

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const round3 = (value) => Math.round((Number(value) || 0) * 1000) / 1000;

export function approxScoreForGpa(gpa) {
  const value = Number(gpa);
  if (!Number.isFinite(value)) return null;
  if (value >= 4) return 90;
  if (value <= 0) return 50;
  for (let i = 0; i < GPA_SCORE_THRESHOLDS.length - 1; i += 1) {
    const high = GPA_SCORE_THRESHOLDS[i];
    const low = GPA_SCORE_THRESHOLDS[i + 1];
    if (value <= high.gpa && value >= low.gpa) {
      const span = (high.gpa - low.gpa) || 1;
      const ratio = (value - low.gpa) / span;
      return Math.round(low.score + (high.score - low.score) * ratio);
    }
  }
  return null;
}

export function requiredAverageForTarget({ currentGpa = 0, currentCredits = 0, remainingCredits = 0, targetGpa = DEFAULT_GPA_TARGET } = {}) {
  const target = Number(targetGpa);
  const current = Number(currentGpa);
  const credits = Math.max(0, Number(currentCredits) || 0);
  const remaining = Math.max(0, Number(remainingCredits) || 0);
  if (!Number.isFinite(target) || target < 0 || target > 4) {
    return { valid: false, targetGpa: target, alreadyMet: false, possible: false, remainingCredits: remaining, requiredGpa: null, approxScore: null, maxGpa: null };
  }
  if (!(remaining > 0)) {
    const met = credits > 0 && Number.isFinite(current) && current >= target;
    return { valid: true, targetGpa: target, alreadyMet: met, possible: true, remainingCredits: 0, requiredGpa: null, approxScore: null, maxGpa: Number.isFinite(current) ? current : null };
  }
  const cur = Number.isFinite(current) ? Math.max(0, Math.min(4, current)) : 0;
  const weighted = cur * credits;
  const required = (target * (credits + remaining) - weighted) / remaining;
  const alreadyMet = required <= 0;
  const possible = required <= 4;
  const safeRequired = Math.max(0, required);
  return {
    valid: true,
    targetGpa: target,
    alreadyMet,
    possible,
    remainingCredits: remaining,
    requiredGpa: alreadyMet ? 0 : round3(possible ? safeRequired : required),
    approxScore: alreadyMet ? null : approxScoreForGpa(possible ? safeRequired : 4),
    maxGpa: round3(credits + remaining > 0 ? (weighted + 4 * remaining) / (credits + remaining) : 4),
  };
}

function safeStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; }
}

export function loadGpaTargetSettings(storage) {
  const store = safeStorage(storage);
  const fallback = { targetGpa: DEFAULT_GPA_TARGET, remainingCredits: 0 };
  if (!store) return fallback;
  try {
    const raw = store.getItem(GPA_TARGET_STORAGE_KEY);
    if (!raw) return fallback;
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const target = Number(saved && saved.targetGpa);
    const remaining = Number(saved && saved.remainingCredits);
    return {
      targetGpa: Number.isFinite(target) && target >= 0 && target <= 4 ? round2(target) : fallback.targetGpa,
      remainingCredits: Number.isFinite(remaining) && remaining >= 0 ? Math.min(200, remaining) : 0,
    };
  } catch (_) {
    return fallback;
  }
}

export function saveGpaTargetSettings(settings, storage) {
  const store = safeStorage(storage);
  const target = Number(settings && settings.targetGpa);
  const remaining = Number(settings && settings.remainingCredits);
  const normalized = {
    targetGpa: Number.isFinite(target) && target >= 0 && target <= 4 ? round2(target) : DEFAULT_GPA_TARGET,
    remainingCredits: Number.isFinite(remaining) && remaining >= 0 ? Math.min(200, remaining) : 0,
  };
  if (store) {
    try { store.setItem(GPA_TARGET_STORAGE_KEY, JSON.stringify(normalized)); } catch (_) { /* ignore */ }
  }
  return normalized;
}
