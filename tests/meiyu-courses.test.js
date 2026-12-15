import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MEIYU_CACHE_KEY,
  loadMeiyuCodes,
  parseMeiyuCourseJson,
} from '../src/features/plan-enhance/meiyu-courses.js';

const jsonText = readFileSync(new URL('../data/meiyu-courses.json', import.meta.url), 'utf8');

test('the meiyu JSON is the single source for the 129-course list', () => {
  const codes = parseMeiyuCourseJson(jsonText);
  assert.equal(codes.length, 129);
  assert.equal(new Set(codes).size, 129);
  assert.equal(codes.includes('305818020'), true);
  assert.equal(codes.includes('101954020'), true);
  assert.deepEqual(parseMeiyuCourseJson('not json'), []);
  assert.deepEqual(parseMeiyuCourseJson({ codes: ['101954020', 'bad', '101954020'] }), ['101954020']);
});

test('loadMeiyuCodes fetches once, caches the list, and falls back to cache when refresh fails', async () => {
  const store = new Map();
  const previousGet = globalThis.GM_getValue;
  const previousSet = globalThis.GM_setValue;
  globalThis.GM_getValue = (key, fallback) => (store.has(key) ? store.get(key) : fallback);
  globalThis.GM_setValue = (key, value) => store.set(key, value);
  try {
    let calls = 0;
    const first = await loadMeiyuCodes({
      sources: ['https://one.example/list.json'],
      fetchText: async () => { calls += 1; return jsonText; },
    });
    assert.equal(first.size, 129);
    assert.equal(calls, 1);
    assert.equal(store.has(MEIYU_CACHE_KEY), true);

    const second = await loadMeiyuCodes({
      fetchText: async () => { calls += 1; return ''; },
    });
    assert.equal(second.size, 129);
    assert.equal(calls, 1);

    const stale = await loadMeiyuCodes({
      forceRefresh: true,
      sources: ['https://offline.example/list.json'],
      fetchText: async () => { calls += 1; throw new Error('offline'); },
    });
    assert.equal(stale.size, 129);
    assert.equal(calls, 2);

    const retried = await loadMeiyuCodes({
      forceRefresh: true,
      sources: ['https://bad.example/list.json', 'https://good.example/list.json'],
      fetchText: async (url) => {
        calls += 1;
        if (url.includes('bad.example')) return 'not json';
        return jsonText;
      },
    });
    assert.equal(retried.size, 129);
    assert.equal(calls, 4);
  } finally {
    if (previousGet === undefined) delete globalThis.GM_getValue;
    else globalThis.GM_getValue = previousGet;
    if (previousSet === undefined) delete globalThis.GM_setValue;
    else globalThis.GM_setValue = previousSet;
  }
});
