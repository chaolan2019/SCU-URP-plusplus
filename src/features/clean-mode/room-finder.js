/**
 * @file 空教室推荐：按校区/时间找空教室、收藏常用教室。
 * 纯函数负责时间解析与结果排序；DOM 交互在 clean-mode/ui.js。
 */
import { timetableSectionRange } from '../schedule-export/ics.js';

export const ROOM_FAVORITES_KEY = 'urppp_classroom_favorites_v1';
export const ROOM_CAMPUS_KEY = 'urppp_classroom_finder_campus_v1';

function safeStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; }
}

function minutesOf(value) {
  const [h, m] = String(value || '').split(':').map((x) => parseInt(x, 10));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function nowMinutes(now) {
  const date = now instanceof Date ? now : new Date(now || Date.now());
  return date.getHours() * 60 + date.getMinutes();
}

function clampSection(section) {
  const value = parseInt(section, 10);
  return Number.isFinite(value) ? Math.min(12, Math.max(1, value)) : 1;
}

function weekTextActive(text, weekNo) {
  if (!weekNo || !text) return false;
  const s = String(text);
  const ranges = [];
  const rangeRe = /(\d{1,2})\s*[-~至到]\s*(\d{1,2})/g;
  let match = rangeRe.exec(s);
  while (match) {
    ranges.push([parseInt(match[1], 10), parseInt(match[2], 10)]);
    match = rangeRe.exec(s);
  }
  if (ranges.length) return ranges.some(([a, b]) => weekNo >= a && weekNo <= b);
  const singles = s.match(/\d{1,2}/g) || [];
  return singles.map((n) => parseInt(n, 10)).includes(weekNo);
}

function courseActive(course, { weekNo, weekBitActive } = {}) {
  if (!course) return false;
  const bits = String(course.classWeek || '');
  if (weekNo && bits) {
    if (typeof weekBitActive === 'function') return !!weekBitActive(bits, weekNo);
    return bits.length >= weekNo && bits.charAt(weekNo - 1) === '1';
  }
  const weekText = String(course.week || '');
  if (weekNo && weekText) return weekTextActive(weekText, weekNo);
  return course.thisWeek !== false;
}

/**
 * 返回指定星期（默认今天）各节次的课程名：Map<section, string[]>。
 * 用于空教室推荐避开个人上课时间，以及显示今日课表空档。
 */
export function personalBusyMap(courses, { weekNo = 0, day = new Date().getDay(), weekBitActive } = {}) {
  const map = new Map();
  const dayIndex = Number(day);
  (Array.isArray(courses) ? courses : []).forEach((course) => {
    if (!course || Number(course.day) !== dayIndex) return;
    if (!courseActive(course, { weekNo, weekBitActive })) return;
    const start = clampSection(course.section);
    const span = Math.max(1, parseInt(course.span, 10) || 1);
    for (let s = start; s < start + span && s <= 12; s += 1) {
      if (!map.has(s)) map.set(s, []);
      const name = String(course.name || '').trim();
      if (name && !map.get(s).includes(name)) map.get(s).push(name);
    }
  });
  return map;
}

export function personalBusySections(courses, options = {}) {
  return new Set(personalBusyMap(courses, options).keys());
}

export function personalGapRanges(busySections) {
  const busy = busySections instanceof Set ? busySections : new Set(busySections || []);
  const ranges = [];
  let start = 0;
  for (let s = 1; s <= 12; s += 1) {
    if (!busy.has(s)) {
      if (!start) start = s;
    } else if (start) {
      ranges.push([start, s - 1]);
      start = 0;
    }
  }
  if (start) ranges.push([start, 12]);
  return ranges;
}

export function resolveRoomTarget({ campus = '', mode = 'now', section = 1, now = new Date(), busySections = null } = {}) {
  const busy = busySections instanceof Set ? busySections : new Set(busySections || []);
  const isFree = (s) => s >= 1 && s <= 12 && !busy.has(s);
  const nextFree = (from) => {
    for (let s = from; s <= 12; s += 1) if (isFree(s)) return s;
    return 0;
  };
  if (mode === 'section') {
    const value = clampSection(section);
    return { section: value, mode: 'section', label: `第${value}节` };
  }
  const nowMin = nowMinutes(now);
  let current = 0;
  let next = 0;
  for (let i = 1; i <= 12; i += 1) {
    const range = timetableSectionRange(campus, i);
    if (!range) continue;
    const start = minutesOf(range.start);
    const end = minutesOf(range.end);
    if (start == null || end == null) continue;
    if (nowMin >= start && nowMin < end) current = i;
    if (!next && nowMin < start) next = i;
  }
  if (mode === 'next') {
    const first = next ? nextFree(next) : 0;
    if (first) return { section: first, mode: 'next', label: `下一节 · 第${first}节` };
    return { section: 12, mode: 'closed', label: '今日课程已结束' };
  }
  if (current) {
    if (isFree(current)) return { section: current, mode: 'now', label: `现在 · 第${current}节` };
    const after = nextFree(current + 1);
    if (after) return { section: after, mode: 'now', label: `下课后 · 第${after}节` };
    return { section: 12, mode: 'closed', label: '今日课程已结束' };
  }
  const upcoming = next ? nextFree(next) : 0;
  if (upcoming) return { section: upcoming, mode: 'now', label: `下一节 · 第${upcoming}节` };
  return { section: 12, mode: 'closed', label: '今日课程已结束' };
}

export function roomFavoriteKey({ campusNumber = '', buildingNumber = '', roomName = '' } = {}) {
  return [String(campusNumber), String(buildingNumber), String(roomName)].join('|');
}

export function loadRoomFavorites(storage) {
  const store = safeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(ROOM_FAVORITES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((item) => typeof item === 'string' && item) : [];
  } catch (_) {
    return [];
  }
}

export function saveRoomFavorites(list, storage) {
  const store = safeStorage(storage);
  const unique = Array.from(new Set((Array.isArray(list) ? list : []).filter((item) => typeof item === 'string' && item)));
  if (!store) return unique;
  try { store.setItem(ROOM_FAVORITES_KEY, JSON.stringify(unique)); } catch (_) { /* ignore */ }
  return unique;
}

export function toggleRoomFavorite(key, storage) {
  if (!key) return loadRoomFavorites(storage);
  const current = loadRoomFavorites(storage);
  const next = current.includes(key) ? current.filter((item) => item !== key) : current.concat(key);
  return saveRoomFavorites(next, storage);
}

export function loadRoomFinderCampus(storage) {
  const store = safeStorage(storage);
  if (!store) return '';
  try { return store.getItem(ROOM_CAMPUS_KEY) || ''; } catch (_) { return ''; }
}

export function saveRoomFinderCampus(value, storage) {
  const store = safeStorage(storage);
  if (!store) return String(value || '');
  try { store.setItem(ROOM_CAMPUS_KEY, String(value || '')); } catch (_) { /* ignore */ }
  return String(value || '');
}

/**
 * sources: [{ building, pack }]，pack.rooms 为 loadBuildingOccupancy 的结果。
 * 空闲房间优先收藏、再按座位数从多到少排序；找不到某节数据时按占用处理。
 */
export function findFreeRooms(sources, { section = 1, favorites = [] } = {}) {
  const sec = clampSection(section);
  const favSet = new Set(Array.isArray(favorites) ? favorites : []);
  const out = [];
  (Array.isArray(sources) ? sources : []).forEach((source) => {
    const building = (source && source.building) || {};
    const pack = (source && source.pack) || {};
    const campusNumber = building.campusNumber || source.campusNumber || '';
    const buildingNumber = building.buildingNumber || source.buildingNumber || '';
    const buildingName = building.name || source.name || building.buildingName || '';
    (pack.rooms || []).forEach((room) => {
      if (!room || !room.name) return;
      const slots = Array.isArray(room.slots) ? room.slots : [];
      const slot = slots.find((item) => Number(item.section) === sec);
      if (!slot || slot.busy) return;
      const seatsNumber = parseInt(room.seats, 10);
      const key = roomFavoriteKey({ campusNumber, buildingNumber, roomName: room.name });
      out.push({
        key,
        favorite: favSet.has(key),
        campusNumber,
        buildingNumber,
        buildingName,
        roomName: room.name,
        seats: Number.isFinite(seatsNumber) ? seatsNumber : 0,
        seatsLabel: room.seats != null && room.seats !== '' ? String(room.seats) : '',
        type: room.type || '',
        path: building.path || source.path || '',
      });
    });
  });
  out.sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    if (b.seats !== a.seats) return b.seats - a.seats;
    const byBuilding = a.buildingName.localeCompare(b.buildingName, 'zh');
    if (byBuilding) return byBuilding;
    return a.roomName.localeCompare(b.roomName, 'zh');
  });
  return out;
}
