/**
 * @file 培养方案学分补充：美育名单、通识模块与跨学科候选的本地识别。
 * 识别只写入浏览器本地覆盖，不修改教务方案，也不改变学校官方通过学分。
 */
import { isBlankRestriction, normalizeCollegeName } from './plan-course-evidence.js';

export const SUPPLEMENT_GROUPS = [
  { key: 'meiyu', label: '美育', source: '美育名单' },
  { key: 'general', label: '通识教育核心课程', source: '通识模块' },
  { key: 'cross', label: '跨学科专业教育', source: '跨学科候选' },
  { key: 'innovation', label: '创新创业教育', source: '手动归类' },
];

export function targetKeyForGroupName(name) {
  const normalized = String(name || '').replace(/\s+/g, '');
  if (/^美育(?:$|[（(])/.test(normalized)) return 'meiyu';
  if (/通识教育核心课程/.test(normalized)) return 'general';
  if (/跨学科专业教育/.test(normalized)) return 'cross';
  if (/创新创业教育/.test(normalized)) return 'innovation';
  return null;
}

function matchesMeiyu(course, meiyuCodes) {
  return !!(meiyuCodes && meiyuCodes.has && meiyuCodes.has(String(course && course.code || '').trim()));
}

function matchesGeneral(course) {
  return /^通识模块[-\s]/.test(String(course && course.category || '').trim());
}

function matchesCross(course, studentCollege) {
  if (!course || !course.college || !studentCollege) return false;
  if (normalizeCollegeName(course.college) === normalizeCollegeName(studentCollege)) return false;
  return isBlankRestriction(course.restriction);
}

/** 按优先级返回课程可能落入的课组；美育与通识可同时满足，由分配阶段按额度分流。 */
export function supplementAutoCandidates(course, { planLeafCodes, studentCollege, meiyuCodes } = {}) {
  const code = String(course && course.code || '').trim();
  if (!code) return [];
  if (!course.passed && !course.inProgress) return [];
  if (planLeafCodes && planLeafCodes.has(code)) return [];
  const candidates = [];
  if (matchesMeiyu(course, meiyuCodes)) candidates.push('meiyu');
  if (matchesGeneral(course)) candidates.push('general');
  if (matchesCross(course, studentCollege)) candidates.push('cross');
  return candidates;
}

export function classifySupplementCourse(course, options = {}) {
  return supplementAutoCandidates(course, options)[0] || null;
}

function normalizeOverrides(overrides) {
  const keys = new Set(SUPPLEMENT_GROUPS.map((group) => group.key));
  const result = {};
  Object.keys(overrides || {}).forEach((code) => {
    const value = overrides[code];
    if (value === 'none' || keys.has(value)) result[code] = value;
  });
  return result;
}

function courseCredit(course) {
  return Number(course && course.credit) || 0;
}

function sortSupplementCourses(left, right) {
  if (left.passed !== right.passed) return left.passed ? -1 : 1;
  return String(left.code || '').localeCompare(String(right.code || ''));
}

export function assignSupplementCourses(courses, {
  planLeafCodes,
  studentCollege,
  meiyuCodes,
  overrides = {},
  targetKeys = SUPPLEMENT_GROUPS.map((group) => group.key),
  groupRequired = {},
  groupPassed = {},
} = {}) {
  const allowed = new Set(targetKeys);
  const decisions = normalizeOverrides(overrides);
  const assignments = {};
  targetKeys.forEach((key) => { assignments[key] = []; });
  const finalByCode = new Map();

  const meiyuRequired = Number(groupRequired.meiyu);
  const meiyuLimit = Number.isFinite(meiyuRequired) ? meiyuRequired : Infinity;
  let meiyuCovered = Number(groupPassed.meiyu) || 0;

  const assign = (course, key) => {
    finalByCode.set(course.code, key);
    assignments[key].push(course);
    if (key === 'meiyu') meiyuCovered += courseCredit(course);
  };

  const list = (Array.isArray(courses) ? courses : [])
    .filter((course) => {
      const code = String(course && course.code || '').trim();
      return !!code && !(planLeafCodes && planLeafCodes.has(code));
    })
    .sort(sortSupplementCourses);

  // 先落实手动归类，让手动放入美育的课程占用美育额度。
  list.forEach((course) => {
    const override = decisions[course.code];
    if (!override || override === 'none' || !allowed.has(override)) return;
    assign(course, override);
  });

  // 自动识别：美育未达最低通过学分时优先美育，达到后同时满足通识的课程转入通识。
  list.forEach((course) => {
    if (decisions[course.code]) return;
    const candidates = supplementAutoCandidates(course, { planLeafCodes, studentCollege, meiyuCodes })
      .filter((key) => allowed.has(key));
    if (!candidates.length) return;
    let key = candidates[0];
    if (key === 'meiyu' && candidates.includes('general') && meiyuCovered >= meiyuLimit) {
      key = 'general';
    }
    assign(course, key);
  });

  Object.keys(assignments).forEach((key) => {
    assignments[key].sort(sortSupplementCourses);
  });
  return { assignments, finalByCode };
}

export function supplementCredits(courses) {
  let passedCredits = 0;
  let inProgressCredits = 0;
  (Array.isArray(courses) ? courses : []).forEach((course) => {
    const credit = Number(course.credit) || 0;
    if (course.passed) passedCredits += credit;
    else if (course.inProgress) inProgressCredits += credit;
  });
  return {
    passedCredits: Math.round(passedCredits * 10) / 10,
    inProgressCredits: Math.round(inProgressCredits * 10) / 10,
  };
}

export function supplementSourceLabel(course, groupKey, overrides = {}) {
  const override = overrides && overrides[course.code];
  if (override === groupKey) return '手动添加';
  const group = SUPPLEMENT_GROUPS.find((item) => item.key === groupKey);
  return group ? group.source : '本地识别';
}

const STORAGE_PREFIX = 'urppp_plan_credit_supplement_v1:';

export function supplementStorageKey(planCode) {
  return STORAGE_PREFIX + String(planCode || 'main');
}

export function loadSupplementOverrides(planCode, storage) {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return {};
    const raw = store.getItem(supplementStorageKey(planCode));
    const parsed = raw ? JSON.parse(raw) : {};
    return normalizeOverrides(parsed && parsed.overrides ? parsed.overrides : parsed);
  } catch (_) {
    return {};
  }
}

export function saveSupplementOverrides(planCode, overrides, storage) {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    const normalized = normalizeOverrides(overrides);
    if (!Object.keys(normalized).length) {
      store.removeItem(supplementStorageKey(planCode));
      return;
    }
    store.setItem(supplementStorageKey(planCode), JSON.stringify({ version: 1, overrides: normalized }));
  } catch (_) { /* 本地存储不可用时仅本次有效 */ }
}
