/**
 * @file 培养方案学分补充：美育名单、通识模块与跨学科候选的本地识别。
 * 识别只写入浏览器本地覆盖，不修改教务方案，也不改变学校官方通过学分。
 */
import { isBlankRestriction, normalizeCollegeName } from './plan-course-evidence.js';

// 2024-2025 学年美育类选修课程清单（129 门）。
const MEIYU_COURSE_LIST = [
  '101001020', '101003020', '101004030', '101011020', '101015020', '101018020', '101019020',
  '101021020', '101022020', '101023020', '101024020', '101025015', '101025020', '101026020',
  '101028020', '101029020', '101030020', '101039020', '101075020', '101101020', '101103020',
  '101641030', '101642020', '101643020', '101800030', '101801030', '101802020', '101922020',
  '101923020', '101946030', '101947020', '101947030', '101954020', '101970020', '101998020',
  '102590030', '104116020', '104178020', '104211020', '104294020', '104510020', '104511020',
  '104633030', '104634020', '104635020', '104636020', '104662020', '104663020', '104666020',
  '104673020', '104687020', '104688020', '104692030', '104694020', '104708020', '104712020',
  '104737020', '104763020', '104780020', '104781020', '104782020', '105199020', '105235020',
  '105237020', '105267020', '105299020', '105785020', '105798020', '106084020', '106211020',
  '106442020', '106559020', '106560020', '106675020', '106676020', '106777020', '106900020',
  '109069030', '109070020', '202513020', '204005020', '205300020', '301121010', '301150020',
  '301484020', '302356020', '305011020', '305016020', '305017020', '305607020', '305608020',
  '305796020', '305818020', '305972020', '305982020', '305985020', '305993020', '305994020',
  '305997020', '309193020', '309445020', '309560025', '311256010', '503175020', '505101015',
  '914019060', '914022020', '914023020', '914024020', '914025020', '914026020', '998020020',
  '998021020', '998023020', '998027020', '998028020', '998030020', '998031020', '998037010',
  '999005020', '999005030', '999006020', '999006030', '999007020', '999007030', '999008030',
  '999009020', '999009030', '999012020',
];
export const MEIYU_CODES = new Set(MEIYU_COURSE_LIST);

export const SUPPLEMENT_GROUPS = [
  { key: 'meiyu', label: '美育', source: '美育名单' },
  { key: 'general', label: '通识教育核心课程', source: '通识模块' },
  { key: 'cross', label: '跨学科专业教育', source: '跨学科候选' },
];

export function targetKeyForGroupName(name) {
  const normalized = String(name || '').replace(/\s+/g, '');
  if (/^美育(?:$|[（(])/.test(normalized)) return 'meiyu';
  if (/通识教育核心课程/.test(normalized)) return 'general';
  if (/跨学科专业教育/.test(normalized)) return 'cross';
  return null;
}

export function classifySupplementCourse(course, { planLeafCodes, studentCollege } = {}) {
  const code = String(course && course.code || '').trim();
  if (!code) return null;
  if (!course.passed && !course.inProgress) return null;
  if (planLeafCodes && planLeafCodes.has(code)) return null;
  if (MEIYU_CODES.has(code)) return 'meiyu';
  if (/^通识模块[-\s]/.test(String(course.category || '').trim())) return 'general';
  if (!course.college || !studentCollege) return null;
  if (normalizeCollegeName(course.college) === normalizeCollegeName(studentCollege)) return null;
  if (!isBlankRestriction(course.restriction)) return null;
  return 'cross';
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

export function assignSupplementCourses(courses, {
  planLeafCodes,
  studentCollege,
  overrides = {},
  targetKeys = SUPPLEMENT_GROUPS.map((group) => group.key),
} = {}) {
  const allowed = new Set(targetKeys);
  const decisions = normalizeOverrides(overrides);
  const assignments = {};
  targetKeys.forEach((key) => { assignments[key] = []; });
  const finalByCode = new Map();

  (Array.isArray(courses) ? courses : []).forEach((course) => {
    const code = String(course && course.code || '').trim();
    if (!code) return;
    if (planLeafCodes && planLeafCodes.has(code)) return;
    const auto = classifySupplementCourse(course, { planLeafCodes, studentCollege });
    const override = decisions[code];
    const key = override === 'none' ? null : (override || auto);
    if (!key || !allowed.has(key)) return;
    finalByCode.set(code, key);
    assignments[key].push(course);
  });

  Object.keys(assignments).forEach((key) => {
    assignments[key].sort((left, right) => {
      if (left.passed !== right.passed) return left.passed ? -1 : 1;
      return String(left.code || '').localeCompare(String(right.code || ''));
    });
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
