/**
 * @file 新成绩变动检测与 GPA 沙盒试算（复用川大 11 段等级制换算规则）
 */

export const SCORE_SNAPSHOT_KEY = 'urppp_score_snapshot_v1';

// 严格对齐川大 2017-2018 秋季学期起官方成绩单 11 段标准（填入值为各段起评门槛分）
export const SANDBOX_LEVEL_PRESETS = Object.freeze([
  { level: 'A',  score: 90, gpa: 4.0, label: 'A (90-100 / 4.0)' },
  { level: 'A-', score: 85, gpa: 3.7, label: 'A- (85-89 / 3.7)' },
  { level: 'B+', score: 80, gpa: 3.3, label: 'B+ (80-84 / 3.3)' },
  { level: 'B',  score: 76, gpa: 3.0, label: 'B (76-79 / 3.0)' },
  { level: 'B-', score: 73, gpa: 2.7, label: 'B- (73-75 / 2.7)' },
  { level: 'C+', score: 70, gpa: 2.3, label: 'C+ (70-72 / 2.3)' },
  { level: 'C',  score: 66, gpa: 2.0, label: 'C (66-69 / 2.0)' },
  { level: 'C-', score: 63, gpa: 1.7, label: 'C- (63-65 / 1.7)' },
  { level: 'D+', score: 61, gpa: 1.3, label: 'D+ (61-62 / 1.3)' },
  { level: 'D',  score: 60, gpa: 1.0, label: 'D (60 / 1.0)' },
  { level: 'F',  score: 50, gpa: 0.0, label: 'F (<60 / 0.0)' },
]);

const LEVEL_TO_SCORE = Object.freeze(
  SANDBOX_LEVEL_PRESETS.reduce((map, item) => {
    map[item.level] = item.score;
    return map;
  }, { '优秀': 90, 'A+': 95, '良好': 80, '中等': 73, '合格': 63, '及格': 63, '不合格': 50, '不及格': 50 }),
);

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function round3(value) {
  return Math.round((Number(value) || 0) * 1000) / 1000;
}

function normalizeCourseName(name) {
  return String(name || '').replace(/\s+/g, '').replace(/[（(][^）)]*[）)]/g, (m) => m.replace(/（/g, '(').replace(/）/g, ')')).trim().toLowerCase();
}

export function scoreItemKey(course) {
  if (!course) return '';
  const code = String(course.code || course.courseNumber || '').trim();
  const term = String(course.term || '').trim();
  const name = String(course.name || '').trim();
  if (code) return term ? `${code}|${term}` : code;
  return `${name}|${Number(course.credit) || 0}|${String(course.attr || '').trim()}`;
}

function isEffectiveScoredCourse(course) {
  if (!course || course.unevaluated) return false;
  const raw = String(course.score ?? '').trim();
  if (!raw || raw === '—' || raw === '-' || /未评教|未评估/.test(raw)) return false;
  return true;
}

function buildSnapshotItems(courses) {
  const items = {};
  (Array.isArray(courses) ? courses : []).forEach((course) => {
    if (!isEffectiveScoredCourse(course)) return;
    const key = scoreItemKey(course);
    if (!key) return;
    items[key] = {
      name: String(course.name || '').trim(),
      score: String(course.score ?? '').trim(),
      credit: Number(course.credit) || 0,
      attr: String(course.attr || '').trim(),
    };
  });
  return items;
}

export function commitScoreSnapshot(courses, { gmSet, now = new Date() } = {}) {
  if (typeof gmSet !== 'function') return null;
  const items = buildSnapshotItems(courses);
  const snapshot = {
    version: 1,
    updatedAt: (now instanceof Date ? now : new Date()).toISOString(),
    items,
  };
  try { gmSet(SCORE_SNAPSHOT_KEY, JSON.stringify(snapshot)); } catch (_) { /* ignore */ }
  return snapshot;
}

export function detectNewScores(courses, { gmGet, gmSet, now = new Date() } = {}) {
  const empty = { isBaseline: false, added: [], changed: [], all: [], keys: new Set() };
  const currentItems = buildSnapshotItems(courses);
  const currentKeys = Object.keys(currentItems);
  if (!currentKeys.length) return empty;

  let saved = null;
  if (typeof gmGet === 'function') {
    try {
      const raw = gmGet(SCORE_SNAPSHOT_KEY, '');
      if (raw) saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (_) { saved = null; }
  }

  // 首次运行或旧快照为空：静默建立基线，不误报全量历史成绩为「新出分」
  if (!saved || !saved.items || typeof saved.items !== 'object' || !Object.keys(saved.items).length) {
    commitScoreSnapshot(courses, { gmSet, now });
    return { ...empty, isBaseline: true };
  }

  const prevItems = saved.items;
  const added = [];
  const changed = [];
  const diffKeys = new Set();

  currentKeys.forEach((key) => {
    const cur = currentItems[key];
    const prev = prevItems[key];
    if (!prev) {
      added.push({ key, ...cur, kind: 'added' });
      diffKeys.add(key);
    } else if (String(prev.score || '').trim() !== cur.score) {
      changed.push({ key, ...cur, prevScore: String(prev.score || '').trim(), kind: 'changed' });
      diffKeys.add(key);
    }
  });

  return {
    isBaseline: false,
    added,
    changed,
    all: added.concat(changed),
    keys: diffKeys,
  };
}

export function extractPendingCourses(scheduleCourses, scoreCourses) {
  const scoredCodes = new Set();
  const scoredNames = new Set();
  (Array.isArray(scoreCourses) ? scoreCourses : []).forEach((course) => {
    if (!isEffectiveScoredCourse(course)) return;
    const code = String(course.code || course.courseNumber || '').trim();
    if (code) scoredCodes.add(code);
    const norm = normalizeCourseName(course.name);
    if (norm) scoredNames.add(norm);
  });

  const seen = new Set();
  const pending = [];
  (Array.isArray(scheduleCourses) ? scheduleCourses : []).forEach((course, idx) => {
    const name = String(course && course.name || '').trim();
    if (!name) return;
    const code = String(course.code || course.courseNumber || '').trim();
    const norm = normalizeCourseName(name);
    if ((code && scoredCodes.has(code)) || scoredNames.has(norm)) return;
    const dedupeKey = code || norm;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    const credit = Number(course.credit);
    const attr = String(course.attr || course.attribute || course.coursePropertiesName || '').trim();
    pending.push({
      id: 'pend_' + idx + '_' + dedupeKey.slice(0, 12),
      name,
      credit: Number.isFinite(credit) && credit > 0 ? credit : 2,
      required: attr ? /必修/.test(attr) : true,
      score: '',
    });
  });
  return pending;
}

function parseSandboxNumericScore(raw, scoreToNumber) {
  if (raw === '' || raw == null) return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (typeof scoreToNumber === 'function') {
    const direct = scoreToNumber(str);
    if (direct != null && Number.isFinite(direct)) return direct;
  }
  const upper = str.toUpperCase();
  if (LEVEL_TO_SCORE[upper] != null) return LEVEL_TO_SCORE[upper];
  const n = Number(str);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function parseSandboxGpa(raw, scoreToGpa) {
  if (raw === '' || raw == null) return null;
  const str = String(raw).trim();
  if (!str) return null;
  const upper = str.toUpperCase();
  const preset = SANDBOX_LEVEL_PRESETS.find((p) => p.level === upper);
  if (preset) return preset.gpa;
  if (typeof scoreToGpa === 'function') {
    const g = scoreToGpa(str);
    if (g != null && Number.isFinite(g)) return g;
  }
  return null;
}

export function simulateGpa({
  baseCourses = [],
  hypotheticalCourses = [],
  scoreToNumber,
  scoreToGpa,
  isValidOfficialGpa,
}) {
  const aggregate = (list) => {
    let totalCredit = 0;
    let scoreWeighted = 0;
    let gpaWeighted = 0;
    let gpaCredit = 0;
    let requiredGpaWeighted = 0;
    let requiredGpaCredit = 0;

    list.forEach((course) => {
      if (!course || course.unevaluated) return;
      const credit = Number(course.credit);
      if (!(Number.isFinite(credit) && credit > 0)) return;
      const numScore = parseSandboxNumericScore(course.score, scoreToNumber);
      const hasOfficial = typeof isValidOfficialGpa === 'function' && isValidOfficialGpa(course.officialGpa);
      const gpa = hasOfficial ? Number(course.officialGpa) : parseSandboxGpa(course.score, scoreToGpa);
      if (numScore != null) {
        totalCredit += credit;
        scoreWeighted += numScore * credit;
      }
      if (gpa != null) {
        gpaWeighted += gpa * credit;
        gpaCredit += credit;
        if (course.required) {
          requiredGpaWeighted += gpa * credit;
          requiredGpaCredit += credit;
        }
      }
    });

    return {
      totalCredit: round2(totalCredit),
      avgScore: round2(totalCredit ? scoreWeighted / totalCredit : 0),
      avgGpa: round3(gpaCredit ? gpaWeighted / gpaCredit : 0),
      requiredGpa: round3(requiredGpaCredit ? requiredGpaWeighted / requiredGpaCredit : 0),
    };
  };

  const normalizedBase = (Array.isArray(baseCourses) ? baseCourses : []).map((c) => ({
    ...c,
    required: c.required != null ? !!c.required : /必修/.test(String(c.attr || '')),
  }));

  const activeHypothetical = (Array.isArray(hypotheticalCourses) ? hypotheticalCourses : [])
    .filter((c) => c && String(c.score ?? '').trim() !== '' && Number(c.credit) > 0)
    .map((c) => ({
      name: c.name,
      credit: Number(c.credit),
      required: !!c.required,
      score: String(c.score).trim(),
    }));

  const base = aggregate(normalizedBase);
  const sim = aggregate(normalizedBase.concat(activeHypothetical));

  return {
    base,
    sim,
    activeCount: activeHypothetical.length,
    deltaGpa: round3(sim.avgGpa - base.avgGpa),
    deltaRequiredGpa: round3(sim.requiredGpa - base.requiredGpa),
    deltaAvgScore: round2(sim.avgScore - base.avgScore),
  };
}
