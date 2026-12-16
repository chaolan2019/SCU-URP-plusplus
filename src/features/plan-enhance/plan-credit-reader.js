/**
 * @file 从教务培养方案页面读取学分要求与已通过学分，供 GPA 目标反推自动填充剩余学分。
 * 页面结构：培养方案首页链接带 planCode，沙箱页 #treeDemo 下的课组文本包含最低修读学分与通过学分。
 */
import { collectPlanCreditSummary } from './plan-credit-board.js';

export const PLAN_CREDIT_CACHE_KEY = 'urppp_plan_credit_progress_v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function safeStorage(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; }
}

function normalizeName(value) {
  return String(value || '')
    .replace(/\s+/g, '')
    .replace(/培养方案|教学计划/g, '')
    .replace(/[（）()]/g, '')
    .toLowerCase();
}

function isPlanCode(value) {
  return /^\d{6,}$/.test(String(value || '').trim());
}

function decodeHtmlText(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 解析培养方案首页中的方案链接；兼容 href 与 onclick 两种写法。 */
export function parsePlanLinksFromHtml(html) {
  const source = String(html || '');
  const links = [];
  const seen = new Set();
  const anchorRe = /<a\b[^>]*href=["']([^"']*\/planCompletion\/getPyfaIndex\/([^"'/?#]+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match = anchorRe.exec(source);
  while (match) {
    const code = decodeURIComponent(match[2] || '');
    if (code && !seen.has(code)) {
      seen.add(code);
      links.push({ code, url: match[1], name: decodeHtmlText(match[3]) });
    }
    match = anchorRe.exec(source);
  }
  if (!links.length) {
    const looseRe = /\/planCompletion\/getPyfaIndex\/([A-Za-z0-9_-]{6,})/g;
    let loose = looseRe.exec(source);
    while (loose) {
      const code = loose[1];
      if (!seen.has(code)) {
        seen.add(code);
        links.push({ code, url: '/student/integratedQuery/planCompletion/getPyfaIndex/' + code, name: '' });
      }
      loose = looseRe.exec(source);
    }
  }
  return links;
}

export function pickPlanLink(links, majorPlan = '') {
  const list = Array.isArray(links) ? links : [];
  if (!list.length) return null;
  const wanted = normalizeName(majorPlan);
  if (wanted) {
    const exact = list.find((item) => normalizeName(item.name) === wanted);
    if (exact) return exact;
    const partial = list.find((item) => {
      const name = normalizeName(item.name);
      return name && (name.includes(wanted) || wanted.includes(name));
    });
    if (partial) return partial;
  }
  return list.find((item) => !/微专业|辅修|双学位/.test(item.name || '')) || list[0];
}

/** 从解析后的培养方案文档读取 zTree 节点树，不依赖运行中的 zTree 实例。 */
export function readPlanNodesFromDoc(doc) {
  if (!doc) return [];
  const tree = typeof doc.querySelector === 'function'
    ? (doc.querySelector('#treeDemo') || doc.querySelector('ul.ztree'))
    : null;
  if (!tree) return [];
  const mapLi = (li) => {
    const children = Array.from(li.children || []).filter((el) => el && el.tagName === 'LI');
    let a = null;
    let childUl = null;
    Array.from(li.children || []).forEach((el) => {
      if (!el) return;
      if (!a && el.tagName === 'A') a = el;
      if (el.tagName === 'UL') childUl = el;
    });
    if (!a && typeof li.querySelector === 'function') a = li.querySelector('a');
    if (!childUl && typeof li.querySelector === 'function') childUl = li.querySelector('ul');
    const span = a && typeof a.querySelector === 'function' ? (a.querySelector('.node_name') || a) : a;
    const rawText = span ? (span.getAttribute && span.getAttribute('data-urppp-raw')) || span.textContent || '' : '';
    const nested = childUl ? Array.from(childUl.children || []).filter((el) => el && el.tagName === 'LI').map(mapLi) : [];
    return {
      tId: li.id || '',
      id: li.id || '',
      name: String(rawText).trim(),
      rawText: String(rawText).trim(),
      children: nested,
    };
  };
  return Array.from(tree.children || []).filter((el) => el && el.tagName === 'LI').map(mapLi);
}

export function summarizePlanProgress(nodes) {
  const summary = collectPlanCreditSummary({ nodes });
  return {
    totalRequired: Number(summary.totalRequired) || 0,
    totalPassed: Number(summary.totalPassed) || 0,
    totalGap: Number(summary.totalGap) || 0,
    totalInProgress: Number(summary.totalInProgress) || 0,
    totalGapAfterInProgress: Number(summary.totalGapAfterInProgress) || 0,
    unmetGroupCount: Number(summary.unmetGroupCount) || 0,
  };
}

function readCache(store) {
  if (!store) return null;
  try {
    const raw = store.getItem(PLAN_CREDIT_CACHE_KEY);
    if (!raw) return null;
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return data && typeof data === 'object' ? data : null;
  } catch (_) {
    return null;
  }
}

function writeCache(store, data) {
  if (!store) return;
  try { store.setItem(PLAN_CREDIT_CACHE_KEY, JSON.stringify(data)); } catch (_) { /* ignore */ }
}

/**
 * 读取培养方案进度；优先使用调用方给的 planCode（来自课表 programPlanNumber），
 * 没有时再请求培养方案首页按专业名匹配链接。结果缓存 6 小时，force 强制刷新。
 */
export async function loadPlanCreditProgress({
  fetchText,
  parseHtml,
  planCode = '',
  majorPlan = '',
  force = false,
  storage,
  now = Date.now,
} = {}) {
  if (typeof fetchText !== 'function' || typeof parseHtml !== 'function') {
    throw new Error('缺少培养方案读取接口');
  }
  const store = safeStorage(storage);
  const cached = readCache(store);
  const currentTime = typeof now === 'function' ? Number(now()) : Date.now();
  if (!force && cached && cached.totalRequired > 0 && currentTime - Number(cached.updatedAt || 0) < CACHE_TTL_MS) {
    return { ...cached, cached: true };
  }

  const tryCode = async (candidate) => {
    const pageHtml = await fetchText('/student/integratedQuery/planCompletion/getPyfaIndex/' + encodeURIComponent(candidate));
    const doc = parseHtml(pageHtml);
    const nodes = readPlanNodesFromDoc(doc);
    const summary = summarizePlanProgress(nodes);
    if (!(summary.totalRequired > 0)) throw new Error('培养方案未提供总学分要求');
    return {
      planCode: candidate,
      totalRequired: summary.totalRequired,
      totalPassed: summary.totalPassed,
      totalGap: summary.totalGap,
      totalInProgress: summary.totalInProgress,
      totalGapAfterInProgress: summary.totalGapAfterInProgress,
      updatedAt: currentTime,
    };
  };

  let code = isPlanCode(planCode) ? String(planCode).trim() : '';
  let result = null;
  let lastError = null;
  if (code) {
    try {
      result = await tryCode(code);
    } catch (error) {
      lastError = error;
      result = null;
    }
  }
  if (!result) {
    const indexHtml = await fetchText('/student/integratedQuery/planCompletion/index');
    const links = parsePlanLinksFromHtml(indexHtml);
    const picked = pickPlanLink(links, majorPlan);
    if (picked && picked.code !== code) {
      try {
        result = await tryCode(picked.code);
      } catch (error) {
        lastError = error;
        result = null;
      }
    }
    if (!result) throw lastError || new Error('未找到培养方案入口');
  }
  writeCache(store, result);
  return result;
}
