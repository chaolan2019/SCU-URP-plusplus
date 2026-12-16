/**
 * @file 从教务培养方案页面读取学分要求与已通过学分，供 GPA 目标反推自动填充剩余学分。
 * 页面结构：教务返回 var zNodes = [...] 树数据（根级模块含 zsxf/yxxf），多方案时入口页给出 getPyfaIndex 链接。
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
  const anchorRe = /<a\b[^>]*href=["'][^"']*getPyfaIndex\/([^"'/?#]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match = anchorRe.exec(source);
  while (match) {
    const code = decodeURIComponent(match[1] || '');
    if (code && !seen.has(code)) {
      seen.add(code);
      links.push({ code, url: '/student/integratedQuery/planCompletion/getPyfaIndex/' + code, name: decodeHtmlText(match[2]) });
    }
    match = anchorRe.exec(source);
  }
  if (!links.length) {
    const looseRe = /getPyfaIndex\/([A-Za-z0-9_-]{6,})/g;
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

function extractBalancedArray(source, start) {
  let depth = 0;
  let quote = '';
  let escaped = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return '';
}

/** 解析教务培养方案页内嵌的 var zNodes = [...] 树数据；没有该变量时返回 null。 */
export function parseZNodesFromHtml(html) {
  const source = String(html || '');
  const marker = /var\s+zNodes\s*=\s*/.exec(source);
  if (!marker) return null;
  const start = source.indexOf('[', marker.index + marker[0].length);
  if (start < 0) return null;
  const raw = extractBalancedArray(source, start);
  if (!raw) throw new Error('培养方案数据格式异常');
  let list;
  try {
    list = JSON.parse(raw);
  } catch (_) {
    throw new Error('培养方案数据解析失败');
  }
  if (!Array.isArray(list)) throw new Error('培养方案数据格式异常');
  return list.map((item) => {
    const data = item && typeof item === 'object' ? item : {};
    const rawName = String(data.name || '');
    return {
      id: String(data.id || ''),
      pId: String(data.pId == null ? '' : data.pId),
      flagId: String(data.flagId || ''),
      flagType: String(data.flagType || ''),
      rawText: decodeHtmlText(rawName),
      earnedCredits: Number(data.yxxf) || 0,
      requiredCredits: Number(data.zsxf) || 0,
      completed: data.sfwc === '是',
    };
  });
}

/** 按教务方案树的根级模块（pId=-1）汇总要求学分与已获学分。 */
export function summarizeZNodeProgress(nodes) {
  const list = Array.isArray(nodes) ? nodes : [];
  let roots = list.filter((node) => String(node && node.pId) === '-1');
  if (!roots.length) roots = list.filter((node) => node && node.flagType !== 'kch');
  const totalRequired = Math.round(roots.reduce((sum, node) => sum + (Number(node.requiredCredits) || 0), 0) * 10) / 10;
  const totalPassed = Math.round(roots.reduce((sum, node) => sum + (Number(node.earnedCredits) || 0), 0) * 10) / 10;
  return {
    totalRequired,
    totalPassed,
    totalGap: Math.max(0, Math.round((totalRequired - totalPassed) * 10) / 10),
    totalInProgress: 0,
    totalGapAfterInProgress: Math.max(0, Math.round((totalRequired - totalPassed) * 10) / 10),
    unmetGroupCount: 0,
  };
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

/** 同一份 HTML 先读 zNodes，再回退解析渲染后的 zTree DOM。 */
function summarizePlanHtml(html, parseHtml) {
  const zNodes = parseZNodesFromHtml(html);
  if (Array.isArray(zNodes) && zNodes.length) {
    const fromZ = summarizeZNodeProgress(zNodes);
    if (fromZ.totalRequired > 0) return fromZ;
  }
  const doc = parseHtml(html);
  return summarizePlanProgress(readPlanNodesFromDoc(doc));
}

/**
 * 读取培养方案进度：单方案时 /index 本身带 var zNodes；多方案时 /index 是选择页，
 * 需要按主修方案名选一个 getPyfaIndex/<方案ID> 详情页再读。结果缓存 6 小时。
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

  const buildResult = (code, summary) => ({
    planCode: code,
    totalRequired: summary.totalRequired,
    totalPassed: summary.totalPassed,
    totalGap: summary.totalGap,
    totalInProgress: summary.totalInProgress,
    totalGapAfterInProgress: summary.totalGapAfterInProgress,
    updatedAt: currentTime,
  });
  const tryCode = async (candidate) => {
    const pageHtml = await fetchText('/student/integratedQuery/planCompletion/getPyfaIndex/' + encodeURIComponent(candidate));
    const summary = summarizePlanHtml(pageHtml, parseHtml);
    if (!(summary.totalRequired > 0)) throw new Error('培养方案未提供总学分要求');
    return buildResult(candidate, summary);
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
    // 单方案账号：/index 直接带 zNodes，不必再请求详情页。
    let indexNodes = null;
    try { indexNodes = parseZNodesFromHtml(indexHtml); } catch (error) { lastError = error; }
    if (Array.isArray(indexNodes) && indexNodes.length) {
      const summary = summarizeZNodeProgress(indexNodes);
      if (summary.totalRequired > 0) result = buildResult(code, summary);
    }
    if (!result) {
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
      if (!result) {
        // 兼容旧结构：/index 直接渲染了 zTree，没有 zNodes 也没有方案链接。
        try {
          const summary = summarizePlanHtml(indexHtml, parseHtml);
          if (summary.totalRequired > 0) result = buildResult(code, summary);
        } catch (error) {
          lastError = error;
        }
      }
    }
  }
  if (!result) throw lastError || new Error('未找到培养方案入口');
  writeCache(store, result);
  return result;
}
