/**
 * @file 培养方案学分缺口看板（基于 zTree / #treeDemo 解析要求学分、已通过、在修与缺口）
 */
import { escapeHtml } from '../../core/html.js';
import { buildCourseUniverse } from './plan-course-evidence.js';
import {
  assignSupplementCourses,
  loadSupplementOverrides,
  saveSupplementOverrides,
  supplementCredits,
  supplementSourceLabel,
  targetKeyForGroupName,
} from './plan-credit-supplement.js';

function round1(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

function stripTags(raw) {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCourseName(name) {
  return String(name || '')
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .trim()
    .toLowerCase();
}

/** 从培养方案课组文本提取名称、最低修读学分、通过学分与必修未修门数 */
export function parsePlanGroupMetrics(rawText) {
  const text = stripTags(rawText);
  if (!text) return null;

  const reqMatch = text.match(/最低修读学分[:：]?\s*(\d+(?:\.\d+)?)/);
  const passMatch = text.match(/通过学分[:：]?\s*(\d+(?:\.\d+)?)/);
  const unstudiedMatch = text.match(/必修课未修读[:：]?\s*(\d+)/);
  const passedCountMatch = text.match(/已及格课程门数[:：]?\s*(\d+)/);

  if (!reqMatch && !passMatch) return null;

  const cutIdx = text.search(/\(?\s*最低修读学分/);
  let name = (cutIdx > 0 ? text.slice(0, cutIdx) : text).replace(/\s*\($/, '').trim();
  if (!name) name = '未命名课组';

  const required = reqMatch ? Number(reqMatch[1]) : 0;
  const passed = passMatch ? Number(passMatch[1]) : 0;
  const unstudiedRequired = unstudiedMatch ? parseInt(unstudiedMatch[1], 10) || 0 : 0;
  const passedCourses = passedCountMatch ? parseInt(passedCountMatch[1], 10) || 0 : 0;

  return {
    name,
    required: Number.isFinite(required) ? required : 0,
    passed: Number.isFinite(passed) ? passed : 0,
    unstudiedRequired,
    passedCourses,
  };
}

/** 从培养方案课程叶子节点文本提取课程号、课程名、学分及是否已通过 */
export function parsePlanCourseNode(rawText, statusHint) {
  const text = stripTags(rawText);
  if (!text) return null;
  const codeMatch = text.match(/\[(\d{6,})\]/) || text.match(/(?:^|\s)(\d{6,})(?=\s)/);
  const code = codeMatch ? codeMatch[1] : '';
  const creditMatch = text.match(/(\d+(?:\.\d+)?)\s*学分/);
  const credit = creditMatch ? Number(creditMatch[1]) : 0;

  let name = '';
  const nameFromRaw = text.match(/\[[^\]]+\]\s*([^\[\(]+?)(?=\s*(?:\[|\(|$))/);
  if (nameFromRaw && nameFromRaw[1]) {
    name = nameFromRaw[1].trim();
  } else if (code) {
    const afterCode = text.slice(text.indexOf(code) + code.length).trim();
    name = afterCode.split(/[\[\(]|\d+(?:\.\d+)?\s*学分/)[0].trim();
  }

  let passed = false;
  if (statusHint === 'pass') {
    passed = true;
  } else if (statusHint === 'fail' || statusHint === 'pending') {
    passed = false;
  } else if (/fa-smile-o/.test(String(rawText || ''))) {
    passed = true;
  } else {
    const scoreMatch = text.match(/\((?:必修|任选|限选)\s*,\s*([^)]+)\)/);
    if (scoreMatch && scoreMatch[1]) {
      const grade = scoreMatch[1].replace(/\(\d{6,8}\)/, '').trim();
      const num = parseFloat(grade);
      if (!Number.isNaN(num)) passed = num >= 60;
      else if (/^(?:[A-D][+]?|优秀|良好|中等|及格|通过)/.test(grade)) passed = true;
    }
  }

  if (!code && !name) return null;
  return {
    code,
    name,
    credit: Number.isFinite(credit) ? credit : 0,
    passed,
  };
}

export function collectPlanLeafCodes(nodes) {
  const codes = new Set();
  const walk = (node) => {
    if (!node) return;
    const children = Array.isArray(node.children) ? node.children : [];
    if (children.length) {
      children.forEach(walk);
      return;
    }
    const info = parsePlanCourseNode(node.rawText || node.name || '', node.statusHint);
    if (info && info.code) codes.add(info.code);
  };
  (Array.isArray(nodes) ? nodes : []).forEach(walk);
  return codes;
}

function buildInProgressIndex(inProgressCourses) {
  const byCode = new Map();
  const byName = new Map();
  (Array.isArray(inProgressCourses) ? inProgressCourses : []).forEach((course) => {
    if (!course) return;
    const credit = Number(course.credit);
    const entry = {
      code: String(course.code || course.courseNumber || '').trim(),
      name: String(course.name || '').trim(),
      credit: Number.isFinite(credit) && credit > 0 ? credit : 0,
    };
    if (entry.code && !byCode.has(entry.code)) byCode.set(entry.code, entry);
    const norm = normalizeCourseName(entry.name);
    if (norm && !byName.has(norm)) byName.set(norm, entry);
  });
  return { byCode, byName };
}

function collectNodePassedCredits(node) {
  let sum = 0;
  const walk = (n) => {
    if (!n) return;
    const children = Array.isArray(n.children) ? n.children : [];
    if (children.length) {
      children.forEach(walk);
      return;
    }
    const info = parsePlanCourseNode(n.rawText || n.name || '', n.statusHint);
    if (info && info.passed && info.credit > 0) sum += info.credit;
  };
  walk(node);
  return round1(sum);
}

function collectNodeInProgressCredits(node, index, matchedGlobal) {
  let sum = 0;
  const walk = (n) => {
    if (!n) return;
    const children = Array.isArray(n.children) ? n.children : [];
    if (!children.length) {
      const info = parsePlanCourseNode(n.rawText || n.name || '', n.statusHint);
      if (info && !info.passed) {
        const hit = (info.code && index.byCode.get(info.code))
          || (info.name && index.byName.get(normalizeCourseName(info.name)));
        if (hit) {
          const uniq = info.code || normalizeCourseName(info.name);
          if (!matchedGlobal.has(uniq)) {
            matchedGlobal.add(uniq);
            sum += info.credit > 0 ? info.credit : hit.credit;
          }
        }
      }
      return;
    }
    children.forEach(walk);
  };
  walk(node);
  return round1(sum);
}

/** 统一聚合抽象节点树（可来自 zTree.getNodes() 或 DOM 遍历） */
export function collectPlanCreditSummary({ nodes = [], inProgressCourses = [], supplements = {} } = {}) {
  const validRoots = (Array.isArray(nodes) ? nodes : []).filter(Boolean);
  if (!validRoots.length) {
    return {
      rootTitle: '',
      totalRequired: 0,
      totalPassed: 0,
      totalPassedOfficial: 0,
      totalLocalExtra: 0,
      totalInProgress: 0,
      totalGap: 0,
      totalGapAfterInProgress: 0,
      unmetGroupCount: 0,
      groups: [],
    };
  }

  const index = buildInProgressIndex(inProgressCourses);

  // 若顶层只有 1 个总方案节点且下挂多个子课组，则以该节点作为总方案参考、子课组作为分项看板
  let rootMetrics = null;
  let rootTitle = '';
  let groupNodes = validRoots;
  if (validRoots.length === 1 && Array.isArray(validRoots[0].children) && validRoots[0].children.length) {
    const parsedRoot = parsePlanGroupMetrics(validRoots[0].rawText || validRoots[0].name || '');
    if (parsedRoot) {
      rootMetrics = parsedRoot;
      rootTitle = parsedRoot.name;
    } else {
      rootTitle = stripTags(validRoots[0].rawText || validRoots[0].name || '');
    }
    const childGroups = validRoots[0].children.filter((child) => parsePlanGroupMetrics(child.rawText || child.name || ''));
    if (childGroups.length) groupNodes = childGroups;
  }

  const matchedGlobal = new Set();
  const groups = [];
  groupNodes.forEach((node, idx) => {
    const metrics = parsePlanGroupMetrics(node.rawText || node.name || '');
    if (!metrics) return;
    const gid = node.tId || node.id || ('group_' + idx);
    const extension = supplements && (supplements[gid] || supplements[metrics.name]) || null;
    const officialPassed = round1(metrics.passed);
    const localPassed = round1(extension ? extension.passedCredits : 0);
    const leafPassedCredits = collectNodePassedCredits(node);
    // 官方通过学分若超出方案叶子，说明可能包含未列出的课程；只把超出该重叠额度的本地课程计入。
    const overlapAllowance = Math.max(0, round1(officialPassed - leafPassedCredits));
    const localExtra = Math.max(0, round1(localPassed - overlapAllowance));
    const effectivePassed = round1(officialPassed + localExtra);
    const localInProgress = round1(extension ? extension.inProgressCredits : 0);
    const rawInProg = round1(collectNodeInProgressCredits(node, index, matchedGlobal) + localInProgress);
    const gap = Math.max(0, round1(metrics.required - effectivePassed));
    const effectiveInProgress = gap > 0 ? Math.min(rawInProg, gap) : 0;
    const gapAfterInProgress = Math.max(0, round1(gap - effectiveInProgress));
    const done = gap <= 0 && metrics.unstudiedRequired <= 0;
    groups.push({
      id: gid,
      name: metrics.name,
      required: round1(metrics.required),
      passed: effectivePassed,
      officialPassed,
      localPassed,
      localExtra,
      localInProgress,
      inProgress: round1(rawInProg),
      effectiveInProgress: round1(effectiveInProgress),
      gap,
      gapAfterInProgress,
      unstudiedRequired: metrics.unstudiedRequired,
      passedCourses: metrics.passedCourses,
      done,
    });
  });

  const sumRequired = round1(groups.reduce((acc, g) => acc + g.required, 0));
  const sumPassed = round1(groups.reduce((acc, g) => acc + g.passed, 0));
  const sumOfficialPassed = round1(groups.reduce((acc, g) => acc + g.officialPassed, 0));
  const sumLocalExtra = round1(groups.reduce((acc, g) => acc + g.localExtra, 0));
  const sumInProgress = round1(groups.reduce((acc, g) => acc + g.effectiveInProgress, 0));

  const totalRequired = rootMetrics && rootMetrics.required > 0 ? round1(rootMetrics.required) : sumRequired;
  const totalPassedOfficial = rootMetrics && rootMetrics.passed >= 0 ? round1(rootMetrics.passed) : sumOfficialPassed;
  const totalPassed = rootMetrics
    ? round1(totalPassedOfficial + sumLocalExtra)
    : sumPassed;
  const totalGap = Math.max(0, round1(totalRequired - totalPassed));
  const totalInProgress = totalGap > 0 ? Math.min(sumInProgress, totalGap) : 0;
  const totalGapAfterInProgress = Math.max(0, round1(totalGap - totalInProgress));
  const unmetGroupCount = groups.filter((g) => !g.done).length;

  return {
    rootTitle,
    totalRequired,
    totalPassed,
    totalPassedOfficial,
    totalLocalExtra: sumLocalExtra,
    totalInProgress: round1(totalInProgress),
    totalGap,
    totalGapAfterInProgress,
    unmetGroupCount,
    groups,
  };
}

function readNodesFromZTree(tree) {
  try {
    const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const $ = pageWin.jQuery || pageWin.$ || window.jQuery || window.$;
    const zTree = $ && $.fn && $.fn.zTree && $.fn.zTree.getZTreeObj && $.fn.zTree.getZTreeObj(tree.id || 'treeDemo');
    if (!zTree || typeof zTree.getNodes !== 'function') return null;
    const rawNodes = zTree.getNodes();
    if (!Array.isArray(rawNodes) || !rawNodes.length) return null;
    const mapNode = (n) => ({
      tId: n.tId || '',
      id: n.id != null ? String(n.id) : '',
      name: String(n.name || ''),
      rawText: String(n.name || ''),
      children: Array.isArray(n.children) ? n.children.map(mapNode) : [],
    });
    return rawNodes.map(mapNode);
  } catch (_) {
    return null;
  }
}

function readNodesFromDom(tree) {
  const mapLi = (li) => {
    const a = li.querySelector(':scope > a');
    const span = a ? (a.querySelector('span.node_name') || a) : null;
    const rawText = span ? (span.dataset.urpppRaw || span.textContent || '') : '';
    let statusHint = '';
    if (li.classList.contains('urppp-node-pass')) statusHint = 'pass';
    else if (li.classList.contains('urppp-node-fail')) statusHint = 'fail';
    else if (li.classList.contains('urppp-node-pending')) statusHint = 'pending';
    const childUl = li.querySelector(':scope > ul');
    const children = childUl
      ? Array.from(childUl.querySelectorAll(':scope > li'))
        .filter((child) => !child.hasAttribute('data-urppp-local'))
        .map(mapLi)
      : [];
    return {
      tId: li.id || '',
      id: li.id || '',
      name: rawText,
      rawText,
      statusHint,
      children,
    };
  };
  return Array.from(tree.querySelectorAll(':scope > li'))
    .filter((li) => !li.hasAttribute('data-urppp-local'))
    .map(mapLi);
}

function planCodeFromLocation() {
  try {
    const match = location.pathname.match(/\/planCompletion\/getPyfaIndex\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : 'main';
  } catch (_) {
    return 'main';
  }
}

export function mountPlanCreditBoard({ tree, header, scrollCtx, getInProgressCourses, getCreditEvidence, onFocusGroup }) {
  if (!tree || !header) return { refresh() {}, dispose() {} };
  const boardId = 'urppp-plan-credit-board';
  const planCode = planCodeFromLocation();
  let onlyUnmet = false;
  let collapsed = false;
  let cachedInProgress = [];
  let evidence = null;
  let evidenceLoading = !!(getCreditEvidence || getInProgressCourses);
  let evidenceError = '';
  let overrides = loadSupplementOverrides(planCode);

  const ensureHost = () => {
    let board = document.getElementById(boardId);
    if (board) return board;
    board = document.createElement('section');
    board.id = boardId;
    board.className = 'urppp-plan-board';
    board.setAttribute('aria-label', '培养方案学分缺口看板');
    if (header.parentNode) header.parentNode.insertBefore(board, header.nextSibling);
    else if (tree.parentNode) tree.parentNode.insertBefore(board, tree);
    return board;
  };

  const setOverride = (code, value) => {
    const updated = Object.assign({}, overrides);
    if (!value) delete updated[code];
    else updated[code] = value;
    overrides = updated;
    saveSupplementOverrides(planCode, overrides);
    render();
  };

  const syncTreeLocalNodes = (groups, groupKeyById, groupCourses) => {
    tree.querySelectorAll('li[data-urppp-local="1"]').forEach((node) => node.remove());
    tree.querySelectorAll('ul[data-urppp-local-ul="1"]').forEach((node) => node.remove());
    groups.forEach((group) => {
      const groupCoursesForGroup = groupCourses.get(group.id);
      if (!groupKeyById.has(group.id) || !groupCoursesForGroup || !groupCoursesForGroup.length) return;
      let groupLi = document.getElementById(group.id);
      if (!groupLi) {
        groupLi = Array.from(tree.querySelectorAll('li')).find((li) => {
          const a = li.querySelector(':scope > a');
          const text = a ? a.textContent || '' : '';
          return text.includes(group.name) && /最低修读学分/.test(text);
        });
      }
      if (!groupLi) return;
      let childUl = groupLi.querySelector(':scope > ul');
      if (!childUl) {
        childUl = document.createElement('ul');
        childUl.className = 'urppp-local-ul';
        childUl.setAttribute('data-urppp-local-ul', '1');
        groupLi.appendChild(childUl);
      }
      groupCoursesForGroup.forEach((course) => {
        const li = document.createElement('li');
        li.className = 'urppp-local-course';
        li.setAttribute('data-urppp-local', '1');
        li.setAttribute('data-pb-local-course', course.code);
        const status = course.passed ? '已通过' : '在修';
        li.innerHTML = `<span class="urppp-local-bullet">＋</span>
          <a href="javascript:void(0);" data-urppp-node-done="1"><span class="node_name"><span class="urppp-code">${escapeHtml(course.code)}</span><span class="urppp-title">${escapeHtml(course.name || course.code)}</span><span class="urppp-meta">[${escapeHtml(String(course.credit || 0))}学分]</span><span class="urppp-local-status">${status}</span><span class="urppp-local-source">本地识别</span></span></a>
          <button type="button" class="urppp-local-remove" data-pb-remove-local="${escapeHtml(course.code)}" title="移除本地识别课程" aria-label="移除 ${escapeHtml(course.name || course.code)}">移除</button>`;
        li.querySelector('[data-pb-remove-local]').addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          setOverride(course.code, 'none');
        });
        childUl.appendChild(li);
      });
    });
  };

  const localSectionHtml = (key, localCourses, candidates) => {
    const groupKey = key || '';
    if (!groupKey) return '';
    const items = localCourses.map((course) => {
      const status = course.passed ? '已通过' : '在修';
      const source = supplementSourceLabel(course, groupKey, overrides);
      return `<div class="urppp-pb-local-item">
        <span class="urppp-pb-local-name"><b>${escapeHtml(course.name || course.code)}</b><small>${escapeHtml(course.code)} · ${escapeHtml(String(course.credit || 0))} 学分 · ${status} · ${escapeHtml(source)}</small></span>
        <button type="button" class="urppp-pb-local-x" data-pb-remove="${escapeHtml(course.code)}" title="移除这门课" aria-label="移除 ${escapeHtml(course.name || course.code)}">移除</button>
      </div>`;
    }).join('');
    const pickerItems = candidates.map((course) => {
      const status = course.passed ? '已通过' : '在修';
      const text = ((course.name || '') + ' ' + (course.code || '')).toLowerCase();
      return `<button type="button" class="urppp-pb-add-item" data-pb-add="${escapeHtml(course.code)}" data-pb-add-text="${escapeHtml(text)}">
        <span>${escapeHtml(course.name || course.code)}<small>${escapeHtml(course.code)} · ${escapeHtml(String(course.credit || 0))} 学分 · ${status}</small></span><i>加入</i>
      </button>`;
    }).join('');
    const picker = pickerItems
      ? `<details class="urppp-pb-add"><summary>添加课程</summary><input type="search" class="urppp-pb-add-search" data-pb-add-search placeholder="筛选已修或已选课程" aria-label="筛选可添加课程"><div class="urppp-pb-add-list">${pickerItems}<div class="urppp-pb-add-none" hidden>没有匹配的课程</div></div></details>`
      : '';
    const empty = localCourses.length ? '' : (
      evidenceLoading ? '正在读取修读记录…' : (evidenceError ? '修读记录读取失败，仅显示教务原方案' : '暂无匹配课程')
    );
    return `<div class="urppp-pb-local" data-pb-local-group="${groupKey}">
      <div class="urppp-pb-local-title">本地识别 <small>未写入教务，可增删</small></div>
      <div class="urppp-pb-local-list">${items || `<div class="urppp-pb-local-empty">${empty}</div>`}</div>
      ${picker}
    </div>`;
  };

  const render = () => {
    const nodes = readNodesFromZTree(tree) || readNodesFromDom(tree);
    const baseSummary = collectPlanCreditSummary({ nodes, inProgressCourses: cachedInProgress });
    if (!baseSummary.groups.length && !(baseSummary.totalRequired > 0)) return;

    let courses = [];
    let assignments = {};
    let finalByCode = new Map();
    let planLeafCodes = new Set();
    if (evidence) {
      planLeafCodes = collectPlanLeafCodes(nodes);
      courses = buildCourseUniverse({
        passedCourses: evidence.passedCourses,
        currentCourses: evidence.currentCourses || evidence.inProgressCourses || [],
        termCourses: evidence.termCourses,
        catalog: evidence.catalog,
        planCode,
      });
      const assigned = assignSupplementCourses(courses, {
        planLeafCodes,
        studentCollege: evidence.studentCollege || '',
        overrides,
      });
      assignments = assigned.assignments;
      finalByCode = assigned.finalByCode;
    }

    const groupKeyById = new Map();
    const groupCourses = new Map();
    const supplements = {};
    baseSummary.groups.forEach((group) => {
      const key = targetKeyForGroupName(group.name);
      if (!key || Array.from(groupKeyById.values()).includes(key)) return;
      groupKeyById.set(group.id, key);
      const list = assignments[key] || [];
      groupCourses.set(group.id, list);
      supplements[group.id] = supplementCredits(list);
    });
    const summary = collectPlanCreditSummary({ nodes, inProgressCourses: cachedInProgress, supplements });
    const pickerCandidates = courses.filter((course) => (
      (course.passed || course.inProgress)
      && course.credit > 0
      && !planLeafCodes.has(course.code)
      && !finalByCode.has(course.code)
    ));

    const board = ensureHost();
    const passPct = summary.totalRequired > 0
      ? Math.min(100, (summary.totalPassed / summary.totalRequired) * 100)
      : 0;
    const progPct = summary.totalRequired > 0
      ? Math.min(100 - passPct, (summary.totalInProgress / summary.totalRequired) * 100)
      : 0;

    const visibleGroups = onlyUnmet ? summary.groups.filter((g) => !g.done) : summary.groups;

    const cardsHtml = visibleGroups.length
      ? visibleGroups.map((g) => {
        const gPass = g.required > 0 ? Math.min(100, (g.passed / g.required) * 100) : (g.done ? 100 : 0);
        const gProg = g.required > 0 ? Math.min(100 - gPass, (g.effectiveInProgress / g.required) * 100) : 0;
        const key = groupKeyById.get(g.id) || '';
        const list = groupCourses.get(g.id) || [];
        const badge = g.done
          ? '<span class="urppp-pb-badge ok">已达标</span>'
          : (g.gap > 0
            ? `<span class="urppp-pb-badge gap">缺 ${g.gap} 学分</span>`
            : `<span class="urppp-pb-badge warn">必修未修 ${g.unstudiedRequired} 门</span>`);
        const extra = [];
        if (g.localExtra > 0) extra.push(`<span class="urppp-pb-tag local">本地识别 +${g.localExtra}</span>`);
        if (g.inProgress > 0) extra.push(`<span class="urppp-pb-tag prog">在修 +${g.inProgress}</span>`);
        if (g.unstudiedRequired > 0 && g.gap > 0) extra.push(`<span class="urppp-pb-tag warn">必修未修 ${g.unstudiedRequired} 门</span>`);
        return `<div class="urppp-pb-card${g.done ? ' is-done' : ''}">
          <button type="button" class="urppp-pb-focus" data-pb-group-id="${escapeHtml(g.id)}" data-pb-group-name="${escapeHtml(g.name)}">
            <div class="urppp-pb-card-top"><strong title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</strong>${badge}</div>
            <div class="urppp-pb-bar"><i class="pass" style="width:${gPass.toFixed(1)}%"></i><i class="prog" style="width:${gProg.toFixed(1)}%"></i></div>
            <div class="urppp-pb-card-meta"><span>已通过 <b>${g.passed}</b> / ${g.required} 学分</span>${extra.join('')}</div>
          </button>
          ${localSectionHtml(key, list, pickerCandidates)}
        </div>`;
      }).join('')
      : '<div class="urppp-pb-empty">当前所有课组均已达标</div>';

    const hasOverrides = Object.keys(overrides).length > 0;
    board.innerHTML = `
      <div class="urppp-pb-head">
        <div class="urppp-pb-summary">
          <span class="urppp-pb-title">学分缺口看板</span>
          <span class="urppp-pb-stat">要求 <b>${summary.totalRequired}</b></span>
          <span class="urppp-pb-stat ok">已通过 <b>${summary.totalPassed}</b></span>
          ${summary.totalLocalExtra > 0 ? `<span class="urppp-pb-stat local">含本地识别 <b>+${summary.totalLocalExtra}</b></span>` : ''}
          ${summary.totalInProgress > 0 ? `<span class="urppp-pb-stat prog">在修 <b>+${summary.totalInProgress}</b></span>` : ''}
          <span class="urppp-pb-stat ${summary.totalGap > 0 ? 'gap' : 'ok'}">${summary.totalGap > 0 ? `仍缺 <b>${summary.totalGap}</b>` : '总学分已达标'}</span>
          ${summary.totalInProgress > 0 && summary.totalGap > 0 ? `<span class="urppp-pb-sub">计入在修后缺 <b>${summary.totalGapAfterInProgress}</b></span>` : ''}
        </div>
        <div class="urppp-pb-ops">
          ${hasOverrides ? '<button type="button" class="urppp-pb-btn" data-pb-reset>恢复自动识别</button>' : ''}
          <button type="button" class="urppp-pb-btn${onlyUnmet ? ' ac' : ''}" data-pb-filter="unmet">仅看缺口 (${summary.unmetGroupCount})</button>
          <button type="button" class="urppp-pb-btn" data-pb-toggle="collapse">${collapsed ? '展开' : '收起'}</button>
        </div>
      </div>
      <div class="urppp-pb-total-bar"><i class="pass" style="width:${passPct.toFixed(1)}%"></i><i class="prog" style="width:${progPct.toFixed(1)}%"></i></div>
      <div class="urppp-pb-grid"${collapsed ? ' hidden' : ''}>${cardsHtml}</div>`;

    const filterBtn = board.querySelector('[data-pb-filter="unmet"]');
    if (filterBtn) {
      filterBtn.addEventListener('click', () => {
        onlyUnmet = !onlyUnmet;
        render();
      });
    }
    const collapseBtn = board.querySelector('[data-pb-toggle="collapse"]');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', () => {
        collapsed = !collapsed;
        render();
      });
    }
    const resetBtn = board.querySelector('[data-pb-reset]');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        overrides = {};
        saveSupplementOverrides(planCode, overrides);
        render();
      });
    }
    board.querySelectorAll('[data-pb-group-id]').forEach((focus) => {
      focus.addEventListener('click', () => {
        const gid = focus.getAttribute('data-pb-group-id') || '';
        const gname = focus.getAttribute('data-pb-group-name') || '';
        if (typeof onFocusGroup === 'function') onFocusGroup({ id: gid, name: gname, scrollCtx });
      });
    });
    board.querySelectorAll('[data-pb-remove]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        setOverride(button.getAttribute('data-pb-remove'), 'none');
      });
    });
    board.querySelectorAll('[data-pb-add]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const local = button.closest('[data-pb-local-group]');
        const key = local && local.getAttribute('data-pb-local-group');
        if (key) setOverride(button.getAttribute('data-pb-add'), key);
      });
    });
    board.querySelectorAll('[data-pb-add-search]').forEach((input) => {
      input.addEventListener('input', () => {
        const list = input.closest('.urppp-pb-add');
        const query = input.value.trim().toLowerCase();
        if (!list) return;
        let visible = 0;
        list.querySelectorAll('[data-pb-add]').forEach((item) => {
          const hit = !query || (item.getAttribute('data-pb-add-text') || '').includes(query);
          item.hidden = !hit;
          if (hit) visible += 1;
        });
        const none = list.querySelector('.urppp-pb-add-none');
        if (none) none.hidden = visible > 0;
      });
    });

    syncTreeLocalNodes(summary.groups, groupKeyById, groupCourses);
  };

  render();

  if (typeof getCreditEvidence === 'function') {
    Promise.resolve()
      .then(() => getCreditEvidence())
      .then((data) => {
        if (data && Array.isArray(data)) {
          cachedInProgress = data;
        } else if (data && typeof data === 'object') {
          evidence = data;
          cachedInProgress = Array.isArray(data.currentCourses)
            ? data.currentCourses
            : (Array.isArray(data.inProgressCourses) ? data.inProgressCourses : []);
        }
        evidenceLoading = false;
        render();
      })
      .catch(() => {
        evidenceLoading = false;
        evidenceError = '读取修读记录失败';
        render();
      });
  } else if (typeof getInProgressCourses === 'function') {
    Promise.resolve()
      .then(() => getInProgressCourses())
      .then((courses) => {
        if (Array.isArray(courses)) cachedInProgress = courses;
        evidenceLoading = false;
        render();
      })
      .catch(() => { /* ignore */ });
  }

  return {
    refresh: render,
    dispose() {
      const board = document.getElementById(boardId);
      if (board) board.remove();
      tree.querySelectorAll('li[data-urppp-local="1"]').forEach((node) => node.remove());
      tree.querySelectorAll('ul[data-urppp-local-ul="1"]').forEach((node) => node.remove());
    },
  };
}
