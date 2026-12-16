import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_CREDIT_CACHE_KEY,
  loadPlanCreditProgress,
  parsePlanLinksFromHtml,
  pickPlanLink,
  readPlanNodesFromDoc,
  summarizePlanProgress,
} from '../src/features/plan-enhance/plan-credit-reader.js';

function fakePlanDoc(html) {
  const text = String(html);
  const makeLi = (label) => ({
    tagName: 'LI',
    id: 'tree_' + label.slice(0, 2),
    children: [{ tagName: 'A', textContent: label, querySelector: () => null, getAttribute: () => null }],
  });
  const root = makeLi(text);
  return {
    querySelector(selector) {
      if (selector !== '#treeDemo') return null;
      return { children: [root] };
    },
  };
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
}

test('plan links prefer the matching major plan and skip minor plans', () => {
  const html = `<a href="/student/integratedQuery/planCompletion/getPyfaIndex/202503250927">自动化培养方案</a>
    <a href="/student/integratedQuery/planCompletion/getPyfaIndex/202400000001">辅修计算机方案</a>`;
  const links = parsePlanLinksFromHtml(html);
  assert.deepEqual(links.map((item) => item.code), ['202503250927', '202400000001']);
  assert.equal(pickPlanLink(links, '自动化培养方案').code, '202503250927');
  assert.equal(pickPlanLink(links, '自动化').code, '202503250927');
});

test('plan credit reader reads, summarizes and caches the remaining credits', async () => {
  const storage = memoryStorage();
  let calls = 0;
  const fetchText = async (url) => {
    calls += 1;
    if (url.includes('/planCompletion/index')) {
      return '<a href="/student/integratedQuery/planCompletion/getPyfaIndex/202503250927">自动化培养方案</a>';
    }
    if (url.includes('/getPyfaIndex/202503250927')) {
      return '自动化培养方案(最低修读学分:31,通过学分:15,必修课未修读:2)';
    }
    throw new Error('unexpected url ' + url);
  };
  const parseHtml = (html) => fakePlanDoc(html);
  const first = await loadPlanCreditProgress({ fetchText, parseHtml, majorPlan: '自动化培养方案', storage });
  assert.equal(first.totalRequired, 31);
  assert.equal(first.totalPassed, 15);
  assert.equal(first.totalGap, 16);
  assert.equal(calls, 2);
  assert.ok(storage.getItem(PLAN_CREDIT_CACHE_KEY));

  const second = await loadPlanCreditProgress({ fetchText, parseHtml, majorPlan: '自动化培养方案', storage });
  assert.equal(second.cached, true);
  assert.equal(calls, 2);

  const forced = await loadPlanCreditProgress({ fetchText, parseHtml, majorPlan: '自动化培养方案', storage, force: true });
  assert.equal(forced.cached, undefined);
  assert.equal(calls, 4);
});

test('plan credit summary handles a single root node and empty trees', () => {
  const doc = fakePlanDoc('自动化培养方案(最低修读学分:31,通过学分:15,必修课未修读:2)');
  const summary = summarizePlanProgress(readPlanNodesFromDoc(doc));
  assert.equal(summary.totalRequired, 31);
  assert.equal(summary.totalGap, 16);
  assert.deepEqual(summarizePlanProgress([]), {
    totalRequired: 0,
    totalPassed: 0,
    totalGap: 0,
    totalInProgress: 0,
    totalGapAfterInProgress: 0,
    unmetGroupCount: 0,
  });
});

test('a schedule planCode reads the plan page directly without the index request', async () => {
  const storage = memoryStorage();
  const urls = [];
  const fetchText = async (url) => {
    urls.push(url);
    if (url.includes('/getPyfaIndex/202503250927')) {
      return '自动化培养方案(最低修读学分:31,通过学分:15,必修课未修读:2)';
    }
    throw new Error('unexpected url ' + url);
  };
  const result = await loadPlanCreditProgress({
    fetchText,
    parseHtml: fakePlanDoc,
    planCode: '202503250927',
    storage,
  });
  assert.equal(result.totalGap, 16);
  assert.deepEqual(urls, ['/student/integratedQuery/planCompletion/getPyfaIndex/202503250927']);
});
