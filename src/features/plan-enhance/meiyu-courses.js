/**
 * @file 美育课程清单：远程 JSON 拉取 + 本地缓存。
 * 清单独立维护在仓库 data/meiyu-courses.json，脚本只按课程号归类。
 */
import { gmGetJson, gmSetJson } from '../../core/gm.js';
import { httpTextSoft } from '../../core/http.js';

export const MEIYU_CACHE_KEY = 'urppp_meiyu_courses_cache_v1';
const MEIYU_REFRESH_MS = 24 * 60 * 60 * 1000;

export const MEIYU_SOURCES = [
  'https://raw.githubusercontent.com/chaolan2019/SCU-URP-plusplus/main/data/meiyu-courses.json',
  'https://gitee.com/chaolan2026/SCU-URP-plusplus/raw/main/data/meiyu-courses.json',
  'https://cdn.jsdelivr.net/gh/chaolan2019/SCU-URP-plusplus@main/data/meiyu-courses.json',
];

export function parseMeiyuCourseJson(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch (_) { return []; }
  }
  const list = Array.isArray(data) ? data : (data && Array.isArray(data.codes) ? data.codes : []);
  const seen = new Set();
  list.forEach((item) => {
    const code = String(item && typeof item === 'object' ? (item.code || '') : (item || '')).trim();
    if (/^\d{6,}$/.test(code)) seen.add(code);
  });
  return Array.from(seen);
}

export function readMeiyuCache() {
  try {
    const cached = gmGetJson(MEIYU_CACHE_KEY, null);
    if (!cached || !Array.isArray(cached.codes)) return null;
    const codes = parseMeiyuCourseJson(cached.codes);
    if (!codes.length) return null;
    return { codes: new Set(codes), ts: Number(cached.ts) || 0 };
  } catch (_) {
    return null;
  }
}

function writeMeiyuCache(codes) {
  try {
    gmSetJson(MEIYU_CACHE_KEY, { version: 1, codes, ts: Date.now() });
  } catch (_) { /* 缓存不可用时仅本次有效 */ }
}

export async function loadMeiyuCodes({
  forceRefresh = false,
  fetchText = httpTextSoft,
  sources = MEIYU_SOURCES,
  now = Date.now(),
} = {}) {
  const cached = readMeiyuCache();
  if (cached && !forceRefresh && now - cached.ts < MEIYU_REFRESH_MS) return cached.codes;

  if (!Array.isArray(sources) || !sources.length) return cached ? cached.codes : new Set();
  const attempts = sources.map((url) => Promise.resolve()
    .then(() => fetchText(url, 6000))
    .then((text) => {
      const codes = parseMeiyuCourseJson(text);
      if (!codes.length) throw new Error('empty meiyu list');
      return codes;
    }));
  try {
    const codes = await Promise.any(attempts);
    writeMeiyuCache(codes);
    return new Set(codes);
  } catch (_) {
    return cached ? cached.codes : new Set();
  }
}
