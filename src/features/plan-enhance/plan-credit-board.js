/**
 * @file 培养方案学分缺口看板（基于 zTree / #treeDemo 解析要求学分、已通过、在修与缺口）
 */
import { escapeHtml } from '../../core/html.js';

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
export function collectPlanCreditSummary({ nodes = [], inProgressCourses = [] } = {}) {
  const validRoots = (Array.isArray(nodes) ? nodes : []).filter(Boolean);
  if (!validRoots.length) {
    return {
      rootTitle: '',
      totalRequired: 0,
      totalPassed: 0,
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
    const rawInProg = collectNodeInProgressCredits(node, index, matchedGlobal);
    const gap = Math.max(0, round1(metrics.required - metrics.passed));
    const effectiveInProgress = gap > 0 ? Math.min(rawInProg, gap) : 0;
    const gapAfterInProgress = Math.max(0, round1(gap - effectiveInProgress));
    const done = gap <= 0 && metrics.unstudiedRequired <= 0;
    groups.push({
      id: node.tId || node.id || ('group_' + idx),
      name: metrics.name,
      required: round1(metrics.required),
      passed: round1(metrics.passed),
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
  const sumInProgress = round1(groups.reduce((acc, g) => acc + g.effectiveInProgress, 0));

  const totalRequired = rootMetrics && rootMetrics.required > 0 ? round1(rootMetrics.required) : sumRequired;
  const totalPassed = rootMetrics && rootMetrics.passed >= 0 ? round1(rootMetrics.passed) : sumPassed;
  const totalGap = Math.max(0, round1(totalRequired - totalPassed));
  const totalInProgress = totalGap > 0 ? Math.min(sumInProgress, totalGap) : 0;
  const totalGapAfterInProgress = Math.max(0, round1(totalGap - totalInProgress));
  const unmetGroupCount = groups.filter((g) => !g.done).length;

  return {
    rootTitle,
    totalRequired,
    totalPassed,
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
      ? Array.from(childUl.querySelectorAll(':scope > li')).map(mapLi)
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
  return Array.from(tree.querySelectorAll(':scope > li')).map(mapLi);
}

export function mountPlanCreditBoard({ tree, header, scrollCtx, getInProgressCourses, onFocusGroup }) {
  if (!tree || !header) return { refresh() {}, dispose() {} };
  const boardId = 'urppp-plan-credit-board';
  let onlyUnmet = false;
  let collapsed = false;
  let cachedInProgress = [];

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

  const render = () => {
    const nodes = readNodesFromZTree(tree) || readNodesFromDom(tree);
    const summary = collectPlanCreditSummary({ nodes, inProgressCourses: cachedInProgress });
    if (!summary.groups.length && !(summary.totalRequired > 0)) return;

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
        const badge = g.done
          ? '<span class="urppp-pb-badge ok">已达标</span>'
          : (g.gap > 0
            ? `<span class="urppp-pb-badge gap">缺 ${g.gap} 学分</span>`
            : `<span class="urppp-pb-badge warn">必修未修 ${g.unstudiedRequired} 门</span>`);
        const extra = [];
        if (g.inProgress > 0) extra.push(`<span class="urppp-pb-tag prog">本学期在修 +${g.inProgress}</span>`);
        if (g.unstudiedRequired > 0 && g.gap > 0) extra.push(`<span class="urppp-pb-tag warn">必修未修 ${g.unstudiedRequired} 门</span>`);
        return `<button type="button" class="urppp-pb-card${g.done ? ' is-done' : ''}" data-pb-group-id="${escapeHtml(g.id)}" data-pb-group-name="${escapeHtml(g.name)}">
          <div class="urppp-pb-card-top"><strong title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</strong>${badge}</div>
          <div class="urppp-pb-bar"><i class="pass" style="width:${gPass.toFixed(1)}%"></i><i class="prog" style="width:${gProg.toFixed(1)}%"></i></div>
          <div class="urppp-pb-card-meta"><span>已通过 <b>${g.passed}</b> / ${g.required} 学分</span>${extra.join('')}</div>
        </button>`;
      }).join('')
      : '<div class="urppp-pb-empty">当前所有课组均已达标</div>';

    board.innerHTML = `
      <div class="urppp-pb-head">
        <div class="urppp-pb-summary">
          <span class="urppp-pb-title">学分缺口看板</span>
          <span class="urppp-pb-stat">要求 <b>${summary.totalRequired}</b></span>
          <span class="urppp-pb-stat ok">已通过 <b>${summary.totalPassed}</b></span>
          ${summary.totalInProgress > 0 ? `<span class="urppp-pb-stat prog">在修 <b>+${summary.totalInProgress}</b></span>` : ''}
          <span class="urppp-pb-stat ${summary.totalGap > 0 ? 'gap' : 'ok'}">${summary.totalGap > 0 ? `仍缺 <b>${summary.totalGap}</b>` : '总学分已达标'}</span>
          ${summary.totalInProgress > 0 && summary.totalGap > 0 ? `<span class="urppp-pb-sub">计入在修后缺 <b>${summary.totalGapAfterInProgress}</b></span>` : ''}
        </div>
        <div class="urppp-pb-ops">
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
    board.querySelectorAll('[data-pb-group-id]').forEach((card) => {
      card.addEventListener('click', () => {
        const gid = card.getAttribute('data-pb-group-id') || '';
        const gname = card.getAttribute('data-pb-group-name') || '';
        if (typeof onFocusGroup === 'function') onFocusGroup({ id: gid, name: gname, scrollCtx });
      });
    });
  };

  render();

  if (typeof getInProgressCourses === 'function') {
    Promise.resolve()
      .then(() => getInProgressCourses())
      .then((courses) => {
        if (Array.isArray(courses) && courses.length) {
          cachedInProgress = courses;
          render();
        }
      })
      .catch(() => { /* ignore */ });
  }

  return {
    refresh: render,
    dispose() {
      const board = document.getElementById(boardId);
      if (board) board.remove();
    },
  };
}
