/**
 * @file 教学周换算：以学期起始日（校历第一教学周周一）为唯一时间基准。
 * 只做纯日期运算，不读 DOM、不读存储，便于单测与多源复用。
 */

const DAY_MS = 86400000;
const WEEK_MS = DAY_MS * 7;

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function parseIsoDate(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  const match = String(value || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toIsoDate(value) {
  const date = parseIsoDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** 该日期所在周的周一（本地零点）。周一为一周起点，避免跨时区与 DST 造成的半周误差。 */
export function mondayOf(value) {
  const date = parseIsoDate(value);
  if (!date) return null;
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return date;
}

/**
 * 从学期起始日推算教学周。
 * 起始日之前返回 0；起始日所在周为第 1 周。
 */
export function weekFromTermStart(startIso, todayIso) {
  const start = mondayOf(startIso);
  const today = mondayOf(todayIso);
  if (!start || !today) return 0;
  const weeks = Math.round((today.getTime() - start.getTime()) / WEEK_MS);
  return weeks < 0 ? 0 : weeks + 1;
}

/**
 * 缓存周次自推进：把「观测到 week 的那一天」作为锚点，按经过的整周数向前推进。
 * 用于跨会话的持久缓存，避免上周写入的周次在本周继续生效。
 */
export function advanceWeek(week, observedIso, todayIso) {
  const base = Number(week);
  if (!(base >= 1)) return 0;
  const observed = mondayOf(observedIso);
  const today = mondayOf(todayIso);
  if (!observed || !today) return 0;
  const elapsed = Math.round((today.getTime() - observed.getTime()) / WEEK_MS);
  return Math.max(1, base + elapsed);
}

/** 学期起止校验：返回给定日期是否落在 [start, start + weeks*7) 内 */
export function isWithinTerm(startIso, weeks, todayIso) {
  const start = mondayOf(startIso);
  const today = mondayOf(todayIso);
  const total = Number(weeks);
  if (!start || !today || !(total >= 1)) return false;
  const elapsed = Math.round((today.getTime() - start.getTime()) / WEEK_MS);
  return elapsed >= 0 && elapsed < total;
}
