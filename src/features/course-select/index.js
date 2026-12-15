/**
 * @file 选课界面增强：时间筛选器重构 + 课余量/已选人数自动展示。
 * 时间筛选器保留站点的点击筛选能力，只把网格视觉与课程标签接管到插件主题；
 * 已选人数通过站点同一接口批量获取，默认开启，可一键刷新。
 */
import { gmGet, gmSet } from '../../core/gm.js';

const SEAT_STORAGE_KEY = 'urppp_course_select_auto_seat_v1';
const EXCLUDE_EMPTY_STORAGE_KEY = 'urppp_course_select_exclude_empty_v1';
const GENERAL_MODULE_VALUE = '__urppp_general_modules__';

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) { return []; }
  }
  return [];
}

function cleanText(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

function courseLabel(name) {
  return cleanText(name);
}

function addSlot(map, day, period, label, type) {
  const d = parseInt(day, 10);
  const p = parseInt(period, 10);
  if (!Number.isFinite(d) || !Number.isFinite(p) || !label) return;
  const key = `${d}_${p}`;
  let slot = map.get(key);
  if (!slot) {
    slot = { selected: [], pending: [] };
    map.set(key, slot);
  }
  const list = slot[type];
  if (!list.includes(label)) list.push(label);
}

/** 把已选课程和勾选待提交课程换算成「星期_节次」的标签表 */
export function buildTimeFilterSlots({ yxkc = [], bxkc = [] } = {}) {
  const slots = new Map();

  asArray(yxkc).forEach((course) => {
    if (!course) return;
    const timeList = Array.isArray(course.timeAndPlaceList)
      ? course.timeAndPlaceList
      : (Array.isArray(course.kcsjddlist) ? course.kcsjddlist : []);
    const label = courseLabel(course.courseName || course.kcm);
    if (!label) return;
    timeList.forEach((place) => {
      if (!place) return;
      const start = parseInt(place.classSessions || place.skjc, 10);
      const count = Math.max(1, parseInt(place.continuingSession || place.cxjc, 10) || 1);
      for (let offset = 0; offset < count; offset += 1) {
        addSlot(slots, place.classDay || place.skxq, start + offset, label, 'selected');
      }
    });
  });

  asArray(bxkc).forEach((item) => {
    let course = item;
    if (typeof course === 'string') {
      try { course = JSON.parse(course); } catch (_) { return; }
    }
    if (!course) return;
    // 自由选课用 sjdd；方案选课用 kcsjddlist，字段名不同但结构一致。
    const timeList = Array.isArray(course.kcsjddlist)
      ? course.kcsjddlist
      : (Array.isArray(course.sjdd) ? course.sjdd : []);
    const label = courseLabel(course.kcm || course.courseName);
    if (!label) return;
    timeList.forEach((place) => {
      if (!place) return;
      const start = parseInt(place.skjc, 10);
      const count = Math.max(1, parseInt(place.cxjc, 10) || 1);
      for (let offset = 0; offset < count; offset += 1) {
        addSlot(slots, place.skxq, start + offset, label, 'pending');
      }
    });
  });

  return slots;
}

export function collectWhenResponses(args, count) {
  const list = Array.from(args || []);
  const responses = [];
  if (list.length > count) {
    for (let index = 0; index + 2 < list.length; index += 3) responses.push(list[index]);
  } else {
    list.forEach((entry) => responses.push(Array.isArray(entry) ? entry[0] : entry));
  }
  return responses;
}

export function mergeCourseListResponses(responses) {
  const list = Array.isArray(responses) ? responses : [];
  const normalized = list.map((item) => {
    if (typeof item !== 'string') return item;
    try { return JSON.parse(item); } catch (_) { return null; }
  }).filter((item) => item && typeof item === 'object');
  const merged = normalized.length ? { ...normalized[0] } : {};

  ['rwfalist', 'rwRxkZlList'].forEach((key) => {
    let present = false;
    const items = [];
    const seen = new Set();
    normalized.forEach((response) => {
      const source = response[key];
      if (!Array.isArray(source)) return;
      present = true;
      source.forEach((item) => {
        const id = item && (item.courseNum || item.kch)
          ? [item.courseNum || item.kch, item.classNum || item.kxh || '', item.termCode || item.zxjxjhh || ''].join('|')
          : '';
        if (id && seen.has(id)) return;
        if (id) seen.add(id);
        items.push(item);
      });
    });
    if (present) merged[key] = items;
  });

  const kylMap = {};
  let hasKylMap = false;
  normalized.forEach((response) => {
    if (!response.kylMap || typeof response.kylMap !== 'object') return;
    hasKylMap = true;
    Object.keys(response.kylMap).forEach((key) => { kylMap[key] = response.kylMap[key]; });
  });
  if (hasKylMap) merged.kylMap = kylMap;

  ['yxkclist', 'kchlist'].forEach((key) => {
    const target = normalized.find((response) => {
      const value = response[key];
      if (value == null) return false;
      if (typeof value === 'string') {
        const text = value.trim();
        return text !== '' && text !== '[]' && text !== 'null';
      }
      if (Array.isArray(value)) return value.length > 0;
      return true;
    });
    if (target) merged[key] = target[key];
  });

  return merged;
}

function generalModuleOptions(doc) {
  const select = doc && doc.getElementById('kclbdm');
  if (!select) return { select: null, options: [] };
  const options = Array.from(select.options || []).filter((option) => (
    option.value && option.value !== GENERAL_MODULE_VALUE && /^通识模块-/.test(cleanText(option.textContent))
  ));
  return { select, options };
}

function ensureGeneralModuleOption(page, doc) {
  const { select, options } = generalModuleOptions(doc);
  if (!select || !options.length) return;
  if (select.querySelector(`option[value="${GENERAL_MODULE_VALUE}"]`)) return;
  const option = doc.createElement('option');
  option.value = GENERAL_MODULE_VALUE;
  option.textContent = '通识模块';
  const first = options[0];
  if (first && first.parentNode) first.parentNode.insertBefore(option, first);
  else select.appendChild(option);
  try {
    const $ = page && (page.jQuery || page.$);
    if ($ && $.fn && typeof $ === 'function' && typeof $(select).data === 'function' && $(select).data('chosen') && typeof $(select).trigger === 'function') {
      $(select).trigger('chosen:updated');
    }
  } catch (_) { /* ignore */ }
}

function installCourseListAjaxFanout(page) {
  if (!page || page.__urpppCourseListAjaxHooked) return;
  const $ = page.jQuery || page.$;
  if (!$ || typeof $.ajax !== 'function') return;
  const originalAjax = $.ajax;
  page.__urpppCourseListAjaxHooked = true;
  $.ajax = function (options) {
    if (!options || typeof options !== 'object' || !options.data || options.data.kclbdm !== GENERAL_MODULE_VALUE) {
      return originalAjax.apply(this, arguments);
    }
    const url = String(options.url || '');
    if (!/\/student\/courseSelect\/(?:planCourse|freeCourse)\/courseList/.test(url)) {
      return originalAjax.apply(this, arguments);
    }
    const { options: modules } = generalModuleOptions(page.document);
    const values = modules.map((option) => option.value);
    if (!values.length) return originalAjax.apply(this, arguments);

    const base = {};
    Object.keys(options).forEach((key) => {
      if (key !== 'data' && key !== 'success' && key !== 'error' && key !== 'complete') base[key] = options[key];
    });
    const context = options.context || options;
    const requests = values.map((value) => originalAjax.call($, {
      ...base,
      data: { ...options.data, kclbdm: value },
    }));
    const deferred = typeof $.Deferred === 'function' ? $.Deferred() : null;

    const finishSuccess = (responses) => {
      const merged = mergeCourseListResponses(responses);
      try {
        if (typeof options.success === 'function') options.success.call(context, merged, 'success', deferred ? deferred.promise() : undefined);
      } catch (error) {
        setTimeout(() => { throw error; }, 0);
      }
      try {
        if (typeof options.complete === 'function') options.complete.call(context, deferred ? deferred.promise() : undefined, 'success');
      } catch (_) { /* ignore */ }
      if (deferred) deferred.resolveWith(context, [merged, 'success', deferred.promise()]);
    };

    const finishError = (xhr, status, error) => {
      try {
        if (typeof options.error === 'function') options.error.call(context, xhr, status, error);
      } catch (_) { /* ignore */ }
      try {
        if (typeof options.complete === 'function') options.complete.call(context, xhr, status);
      } catch (_) { /* ignore */ }
      if (deferred) deferred.rejectWith(context, [xhr, status, error]);
    };

    if (typeof $.when === 'function') {
      $.when.apply($, requests).done(function () {
        finishSuccess(collectWhenResponses(arguments, requests.length));
      }).fail(function (xhr, status, error) {
        finishError(xhr, status, error);
      });
    } else {
      finishError(null, 'error', new Error('jQuery.when unavailable'));
    }
    return deferred ? deferred.promise() : undefined;
  };
}

export function parseViewXkCountArgs(onclick) {
  const match = String(onclick || '').match(/viewXkCount\(\s*['"]([^'"]*)['"]\s*,\s*['"]([^'"]*)['"]\s*,\s*['"]([^'"]*)['"]/);
  if (!match) return null;
  return { zxjxjhh: match[1], kch: match[2], kxh: match[3] };
}

export function buildSeatUrl({ zxjxjhh, kch, kxh }) {
  return '/student/courseSelect/selectCourse/viewXkCount/'
    + [zxjxjhh, kch, kxh].map((part) => encodeURIComponent(String(part || ''))).join('/');
}

export function normalizeSeatValue(raw) {
  let value = String(raw == null ? '' : raw).trim();
  if (!value) return '';
  if (value.startsWith('"')) {
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed === 'number' || typeof parsed === 'string') value = String(parsed).trim();
    } catch (_) { /* 原样检查 */ }
  }
  return /^\d+$/.test(value) ? value : '';
}

function pageWindow(win) {
  if (win && win.document) return win;
  return typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
}

function readSeatEnabled() {
  try { return gmGet(SEAT_STORAGE_KEY, '1') !== '0'; } catch (_) { return true; }
}

function writeSeatEnabled(enabled) {
  try { gmSet(SEAT_STORAGE_KEY, enabled ? '1' : '0'); } catch (_) { /* ignore */ }
}

function readExcludeEmpty() {
  try { return gmGet(EXCLUDE_EMPTY_STORAGE_KEY, '0') === '1'; } catch (_) { return false; }
}

function writeExcludeEmpty(enabled) {
  try { gmSet(EXCLUDE_EMPTY_STORAGE_KEY, enabled ? '1' : '0'); } catch (_) { /* ignore */ }
}

function applyTimeFilterLabels(doc, page) {
  const table = doc.querySelector('#myselectTable #courseTable');
  if (!table) return 0;
  if (!Array.isArray(page.yxkc) && !Array.isArray(page.bxkc)) return 0;
  const slots = buildTimeFilterSlots({ yxkc: page.yxkc, bxkc: page.bxkc });
  let labeled = 0;
  table.querySelectorAll('td[id]').forEach((td) => {
    const slot = slots.get(td.id);
    const selected = slot ? slot.selected : [];
    const pending = slot ? slot.pending : [];
    const labels = pending.length
      ? pending.concat(selected.filter((name) => !pending.includes(name)))
      : selected;
    const type = pending.length ? 'pending' : (selected.length ? 'selected' : 'free');
    const text = labels.join('\n');
    if (td.dataset.urpppSlot !== type) td.dataset.urpppSlot = type;
    if (td.dataset.urpppLabel !== text) td.dataset.urpppLabel = text;
    if (!td.classList.contains('urppp-time-cell')) td.classList.add('urppp-time-cell');
    const aria = labels.join(' / ');
    if (td.getAttribute('aria-label') !== aria) td.setAttribute('aria-label', aria);
    if (text) labeled += 1;
  });
  return labeled;
}

const WEEK_NAMES = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];

function slotLabel(id) {
  const parts = String(id || '').split('_');
  const day = parseInt(parts[0], 10);
  const period = parseInt(parts[1], 10);
  if (!Number.isFinite(day) || !Number.isFinite(period) || day < 1 || day > 7) return String(id || '');
  return `${WEEK_NAMES[day - 1]}第${period}节`;
}

function timeCellText(row) {
  const cells = row && row.cells ? row.cells : [];
  if (cells.length < 2) return '';
  return cleanText(cells[cells.length - 2].textContent || '');
}

function textMatchesSelected(text, selected) {
  const raw = String(text || '');
  if (!raw) return false;
  const dayMatch = raw.match(/星期([一二三四五六日天])/);
  if (!dayMatch) return false;
  const day = '一二三四五六日天'.indexOf(dayMatch[1]) + 1;
  if (day < 1) return false;
  const re = /(\d+)(?:\s*[-~－至]\s*(\d+))?\s*节/g;
  let match;
  while ((match = re.exec(raw))) {
    const start = parseInt(match[1], 10);
    const end = parseInt(match[2] || match[1], 10);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    for (let period = start; period <= end; period += 1) {
      if (selected.has(`${day}_${period}`)) return true;
    }
  }
  return false;
}

function cellTextAt(row, index) {
  if (!row || !row.cells || index < 0 || index >= row.cells.length) return '';
  return cleanText(row.cells[index].textContent || '');
}

function parseSeatCounts(text) {
  const [left = '', right = ''] = cleanText(text).split('/');
  const read = (part) => {
    const match = String(part).match(/-?\d+(?:\.\d+)?/);
    if (!match) return null;
    const value = Number(match[0]);
    return Number.isFinite(value) ? value : null;
  };
  return { remaining: read(left), selected: read(right) };
}

function seatRatioBelowOne(text) {
  const { remaining, selected } = parseSeatCounts(text);
  if (remaining === null || selected === null) return false;
  if (selected <= 0) return false;
  return remaining / selected < 1;
}

function creditMatches(text, query) {
  const wanted = cleanText(query);
  if (!wanted) return true;
  const cell = cleanText(text);
  const wantedNumber = Number(wanted);
  if (Number.isFinite(wantedNumber)) {
    const numbers = (cell.match(/\d+(?:\.\d+)?/g) || []).map((value) => Number(value));
    return numbers.some((value) => Math.abs(value - wantedNumber) < 0.001);
  }
  return cell.includes(wanted);
}

function applyCourseFilter(doc, { selected, examType, creditQuery, excludeEmpty = false } = {}) {
  const tables = Array.from(doc.querySelectorAll('#courseList_div > table, #courseList_table, #rxk_tab'));
  const unique = Array.from(new Set(tables));
  const hasTime = !!(selected && selected.size);
  const exam = cleanText(examType);
  const credit = cleanText(creditQuery);
  const excludeLow = !!excludeEmpty;
  const active = hasTime || !!exam || !!credit || excludeLow;

  unique.forEach((table) => {
    const headers = Array.from(table.querySelectorAll(':scope > thead th')).map((th) => cleanText(th.textContent || ''));
    const examIndex = headers.findIndex((text) => text.includes('考试类型'));
    const creditIndex = headers.findIndex((text) => text === '学分' || text.includes('课程学分'));
    const seatIndex = headers.findIndex((text) => text.includes('课余量') || text.includes('已选人数'));
    const rows = Array.from(table.querySelectorAll(':scope > tbody > tr'));
    let index = 0;
    while (index < rows.length) {
      const row = rows[index];
      let span = 1;
      Array.from(row.cells || []).forEach((cell) => {
        const value = parseInt(cell.getAttribute('rowspan'), 10);
        if (Number.isFinite(value) && value > span) span = value;
      });
      const group = rows.slice(index, index + span);
      index += Math.max(1, span);
      const main = group[0];
      let show = true;
      if (hasTime) show = group.some((item) => textMatchesSelected(timeCellText(item), selected));
      if (show && exam && examIndex >= 0) show = cellTextAt(main, examIndex).includes(exam);
      if (show && credit && creditIndex >= 0) show = creditMatches(cellTextAt(main, creditIndex), credit);
      if (show && excludeLow && seatIndex >= 0) {
        if (seatRatioBelowOne(cellTextAt(main, seatIndex))) show = false;
      }
      if (!active) show = true;
      group.forEach((item) => {
        if (item.hidden === !show) return;
        item.hidden = !show;
      });
    }
  });
}

function createTimeFilterController({ page, doc, excludeEmpty = false }) {
  let panel = null;
  let observer = null;
  let frame = 0;
  let examType = '';
  let creditQuery = '';
  let excludeEmptyEnabled = !!excludeEmpty;
  let examSelect = null;
  let creditInput = null;
  const selected = new Set();

  const markFilterCells = () => {
    const table = doc.querySelector('#myselectTable #courseTable');
    if (!table) return;
    table.querySelectorAll('td[id]').forEach((td) => {
      if (selected.has(td.id)) {
        if (td.dataset.urpppFilter !== '1') td.dataset.urpppFilter = '1';
      } else if (td.dataset.urpppFilter) {
        delete td.dataset.urpppFilter;
      }
    });
  };

  const renderChips = () => {
    const host = doc.getElementById('div-timetj');
    if (!host) return;
    host.querySelectorAll('.urppp-slot-chip').forEach((chip) => chip.remove());
    const sorted = Array.from(selected).sort((left, right) => {
      const [ld, lp] = left.split('_').map((value) => parseInt(value, 10));
      const [rd, rp] = right.split('_').map((value) => parseInt(value, 10));
      return (ld - rd) || (lp - rp);
    });
    sorted.forEach((id) => {
      const chip = doc.createElement('span');
      chip.className = 'urppp-slot-chip';
      chip.dataset.urpppSlot = id;
      const label = doc.createElement('span');
      label.textContent = slotLabel(id);
      const close = doc.createElement('button');
      close.type = 'button';
      close.textContent = '×';
      close.setAttribute('aria-label', `移除 ${slotLabel(id)}`);
      close.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        selected.delete(id);
        syncSelection();
      });
      chip.appendChild(label);
      chip.appendChild(close);
      host.appendChild(chip);
    });
  };

  const applyFilter = () => {
    try { applyCourseFilter(doc, { selected, examType, creditQuery, excludeEmpty: excludeEmptyEnabled }); } catch (_) { /* ignore */ }
  };

  const createFilterControl = (kind) => {
    if (kind === 'exam') {
      const select = doc.createElement('select');
      select.id = 'urppp-exam-type';
      select.className = 'urppp-cf-control';
      select.setAttribute('aria-label', '考试类型');
      select.innerHTML = '<option value="">不限定</option><option value="考试">考试</option><option value="考查">考查</option>';
      return select;
    }
    const input = doc.createElement('input');
    input.id = 'urppp-credit-filter';
    input.className = 'urppp-cf-control';
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.placeholder = '输入学分筛选';
    input.setAttribute('aria-label', '按学分筛选');
    return input;
  };

  const createFilterPair = (labelText, control) => {
    const pair = doc.createElement('div');
    pair.className = 'urppp-query-pair';
    const name = doc.createElement('div');
    name.className = 'profile-info-name';
    name.textContent = labelText;
    const value = doc.createElement('div');
    value.className = 'profile-info-value';
    value.appendChild(control);
    pair.appendChild(name);
    pair.appendChild(value);
    return pair;
  };

  const bindFilterControlEvents = () => {
    if (examSelect && !examSelect.dataset.urpppBound) {
      examSelect.dataset.urpppBound = '1';
      examSelect.addEventListener('change', () => {
        examType = examSelect.value;
        applyFilter();
      });
    }
    if (creditInput && !creditInput.dataset.urpppBound) {
      creditInput.dataset.urpppBound = '1';
      creditInput.addEventListener('input', () => {
        creditQuery = creditInput.value;
        applyFilter();
      });
      creditInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') event.preventDefault();
      });
    }
  };

  const bindFilterControls = () => {
    const root = doc.querySelector('form[name="frm"] .profile-user-info, form .profile-user-info, .profile-user-info');
    if (!root) return;
    if (!doc.getElementById('urppp-exam-type') || !doc.getElementById('urppp-credit-filter')) {
      // 查询表单由 query-forms 模块包装成 pair；未包装时先等下一次 bind。
      const rows = Array.from(root.querySelectorAll(':scope > .profile-info-row'));
      const hasPairs = rows.some((row) => row.querySelector(':scope > .urppp-query-pair'));
      if (!hasPairs) return;
      let cols = 1;
      rows.forEach((row) => {
        const pairCount = row.querySelectorAll(':scope > .urppp-query-pair').length;
        const dataCols = parseInt(row.dataset.urpppQueryCols, 10);
        cols = Math.max(cols, pairCount, Number.isFinite(dataCols) ? dataCols : 1);
      });
      cols = Math.min(cols, 4);
      const exam = createFilterControl('exam');
      const credit = createFilterControl('credit');
      const examPair = createFilterPair('考试类型', exam);
      const creditPair = createFilterPair('学分', credit);
      const lastRow = rows[rows.length - 1];
      const lastCount = lastRow ? lastRow.querySelectorAll(':scope > .urppp-query-pair').length : 0;
      let target = lastRow;
      if (!target || lastCount + 2 > cols) {
        target = doc.createElement('div');
        target.className = 'profile-info-row urppp-query-row';
        target.dataset.urpppQueryDone = '1';
        target.dataset.urpppQueryCols = String(cols);
        root.appendChild(target);
      } else if (!target.dataset.urpppQueryCols) {
        target.dataset.urpppQueryCols = String(cols);
      }
      target.appendChild(examPair);
      target.appendChild(creditPair);
    }
    examSelect = doc.getElementById('urppp-exam-type');
    creditInput = doc.getElementById('urppp-credit-filter');
    if (examSelect) examSelect.value = examType;
    if (creditInput) creditInput.value = creditQuery;
    bindFilterControlEvents();
  };

  const syncSelection = () => {
    const sj = doc.getElementById('sj');
    if (sj) sj.value = '0_0';
    renderChips();
    const host = doc.getElementById('div-timetj');
    const hasChips = !!(host && host.querySelector('.urppp-slot-chip'));
    if (hasChips) {
      const oldPix = doc.getElementById('span-sjpix');
      if (oldPix) oldPix.remove();
      if (selected.size && host && !doc.getElementById('span-sjpix')) {
        const marker = doc.createElement('span');
        marker.id = 'span-sjpix';
        marker.hidden = true;
        marker.style.display = 'none';
        host.appendChild(marker);
      }
    }
    markFilterCells();
    applyFilter();
  };

  const toggleSlot = (id) => {
    if (!id) return;
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    syncSelection();
  };

  const render = () => {
    frame = 0;
    try { applyTimeFilterLabels(doc, page); } catch (_) { /* ignore */ }
    markFilterCells();
  };
  const schedule = () => {
    if (frame) return;
    const raf = page.requestAnimationFrame || ((cb) => setTimeout(cb, 16));
    frame = raf(render);
  };
  const onChange = (event) => {
    const target = event && event.target;
    if (target && target.matches && target.matches('input[name="kcId"]')) schedule();
  };
  const onClick = (event) => {
    if (event && event.__urpppTimeHandled) return;
    const target = event && event.target;
    if (!target || !target.closest) return;
    const td = target.closest('#myselectTable #courseTable td[id]');
    if (!td) return;
    if (td.dataset.urpppSlot === 'pending' || target.closest('.div-kbt-trans')) return;
    if (event) event.__urpppTimeHandled = true;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    page.__urpppLastTimeClick = Date.now();
    toggleSlot(td.id);
  };

  const bind = () => {
    bindFilterControls();
    const nextPanel = doc.getElementById('div_kbt');
    if (!nextPanel) { applyFilter(); return; }
    if (nextPanel === panel) { render(); applyFilter(); return; }
    if (observer) observer.disconnect();
    if (panel) panel.removeEventListener('click', onClick, true);
    panel = nextPanel;
    panel.addEventListener('click', onClick, true);
    observer = new MutationObserver(schedule);
    observer.observe(panel, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'title'],
    });
    render();
    applyFilter();
  };

  doc.addEventListener('change', onChange, true);
  doc.addEventListener('click', onClick, true);
  return {
    bind,
    render,
    applyFilter,
    setExcludeEmpty(value) {
      excludeEmptyEnabled = !!value;
      applyFilter();
    },
    toggleSlot,
    destroy() {
      if (observer) observer.disconnect();
      if (panel) panel.removeEventListener('click', onClick, true);
      doc.removeEventListener('change', onChange, true);
      doc.removeEventListener('click', onClick, true);
    },
  };
}

function createSeatController({ page, doc, excludeEmpty = readExcludeEmpty(), onExcludeEmptyChange } = {}) {
  let enabled = readSeatEnabled();
  let excludeEnabled = !!excludeEmpty;
  let checkbox = null;
  let excludeCheckbox = null;
  let refreshButton = null;
  let status = null;
  let scheduled = false;
  let seq = 0;
  const cache = new Map();
  const pending = new Map();

  const links = () => Array.from(doc.querySelectorAll('a[onclick*="viewXkCount"]'));

  const setStatus = (text) => {
    if (status && status.textContent !== text) status.textContent = text;
  };

  const setSeatText = (link, value, auto = true) => {
    if (!link) return;
    if (link.textContent !== value) link.textContent = value;
    if (auto) link.dataset.urpppSeatAuto = '1';
    link.dataset.urpppSeatState = 'done';
    if (link.getAttribute('title') !== '点击更新') link.setAttribute('title', '点击更新');
  };

  const resetAutoLinks = () => {
    doc.querySelectorAll('a[data-urppp-seat-auto="1"], a[data-urppp-seat-state]').forEach((link) => {
      if (link.textContent !== '点击查看') link.textContent = '点击查看';
      link.removeAttribute('data-urppp-seat-auto');
      delete link.dataset.urpppSeatState;
      if (link.getAttribute('title') !== '点击查看') link.setAttribute('title', '点击查看');
    });
  };

  const requestSeat = async (args) => {
    const url = buildSeatUrl(args);
    const fetchFn = page.fetch || (typeof fetch === 'function' ? fetch : null);
    if (typeof fetchFn !== 'function') throw new Error('fetch unavailable');
    const response = await fetchFn.call(page, url, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    if (!response || !response.ok) throw new Error('seat request failed');
    const value = normalizeSeatValue(await response.text());
    if (!value) throw new Error('invalid seat response');
    return value;
  };

  const hydrate = (force = false) => {
    const allLinks = links();
    if (!allLinks.length) {
      setStatus('');
      return Promise.resolve();
    }
    if (!enabled) return Promise.resolve();
    const mySeq = seq;
    const tasks = [];

    allLinks.forEach((link) => {
      const args = parseViewXkCountArgs(link.getAttribute('onclick'));
      if (!args) return;
      const key = [args.zxjxjhh, args.kch, args.kxh].join('|');
      link.dataset.urpppSeatKey = key;
      if (!force && link.dataset.urpppSeatAuto === '1') return;
      if (!force && link.dataset.urpppSeatState === 'error') return;
      if (!force && cache.has(key)) {
        setSeatText(link, cache.get(key));
        return;
      }
      if (!force && /^\d+$/.test(cleanText(link.textContent))) {
        cache.set(key, cleanText(link.textContent));
        return;
      }
      if (pending.has(key)) {
        tasks.push(pending.get(key).then((value) => {
          if (value && mySeq === seq && link.isConnected) setSeatText(link, value);
        }));
        return;
      }

      if (link.textContent !== '…') link.textContent = '…';
      link.dataset.urpppSeatState = 'loading';
      const task = requestSeat(args)
        .then((value) => {
          if (mySeq !== seq) return '';
          cache.set(key, value);
          links().forEach((item) => {
            if (item.dataset.urpppSeatKey === key) setSeatText(item, value);
          });
          return value;
        })
        .catch(() => {
          if (mySeq !== seq) return '';
          links().forEach((item) => {
            if (item.dataset.urpppSeatKey !== key) return;
            if (item.textContent === '…') item.textContent = '点击查看';
            item.dataset.urpppSeatState = 'error';
            item.setAttribute('title', '获取失败，点击重试');
          });
          return '';
        })
        .finally(() => {
          if (pending.get(key) === task) pending.delete(key);
        });
      pending.set(key, task);
      tasks.push(task);
    });

    return Promise.all(tasks).then(() => {
      if (mySeq === seq && enabled) {
        const failed = allLinks.some((link) => link.dataset.urpppSeatState === 'error');
        setStatus(failed ? '部分课程获取失败' : '');
      }
    });
  };

  const schedule = () => {
    if (scheduled || !enabled) return;
    scheduled = true;
    const raf = page.requestAnimationFrame || ((cb) => setTimeout(cb, 16));
    raf(() => {
      scheduled = false;
      hydrate(false);
    });
  };

  const refresh = () => {
    if (!enabled) return Promise.resolve();
    seq += 1;
    cache.clear();
    pending.clear();
    resetAutoLinks();
    setStatus('正在刷新已选人数…');
    if (refreshButton) refreshButton.disabled = true;
    return hydrate(true).finally(() => {
      if (refreshButton) refreshButton.disabled = !enabled;
    });
  };

  const syncControls = () => {
    if (checkbox) checkbox.checked = enabled;
    if (excludeCheckbox) excludeCheckbox.checked = excludeEnabled;
    if (refreshButton) refreshButton.disabled = !enabled;
  };

  const findHost = () => {
    const timetj = doc.getElementById('div-timetj');
    if (timetj) return { mode: 'append', el: timetj };
    const list = doc.getElementById('courseList_div');
    if (list && list.parentNode) return { mode: 'before', el: list };
    const table = doc.getElementById('rxk_tab') || doc.getElementById('notimetable') || doc.querySelector('table');
    if (table && table.parentNode) return { mode: 'before', el: table };
    return doc.body ? { mode: 'append', el: doc.body } : null;
  };

  const ensureToolbar = () => {
    const existing = doc.getElementById('urppp-cs-toolbar');
    if (existing) {
      checkbox = existing.querySelector('#urppp-cs-auto-seat');
      excludeCheckbox = existing.querySelector('#urppp-cs-exclude-empty');
      refreshButton = existing.querySelector('#urppp-cs-refresh');
      status = existing.querySelector('#urppp-cs-status');
      syncControls();
      return;
    }
    const host = findHost();
    if (!host || !host.el) return;
    const bar = doc.createElement('div');
    bar.id = 'urppp-cs-toolbar';
    bar.className = 'urppp-cs-toolbar';
    bar.innerHTML = `<label class="urppp-cs-switch"><input type="checkbox" id="urppp-cs-auto-seat"${enabled ? ' checked' : ''}><span>自动显示已选人数</span></label><label class="urppp-cs-switch"><input type="checkbox" id="urppp-cs-exclude-empty"${excludeEnabled ? ' checked' : ''}><span>自动排除余量/已选&lt;1</span></label><button type="button" class="urppp-cs-refresh" id="urppp-cs-refresh">刷新已选人数</button><span class="urppp-cs-status" id="urppp-cs-status" aria-live="polite"></span>`;
    if (host.mode === 'before' && host.el.parentNode) host.el.parentNode.insertBefore(bar, host.el);
    else host.el.appendChild(bar);
    checkbox = bar.querySelector('#urppp-cs-auto-seat');
    excludeCheckbox = bar.querySelector('#urppp-cs-exclude-empty');
    refreshButton = bar.querySelector('#urppp-cs-refresh');
    status = bar.querySelector('#urppp-cs-status');
    checkbox.addEventListener('change', () => {
      enabled = !!checkbox.checked;
      writeSeatEnabled(enabled);
      syncControls();
      if (enabled) {
        hydrate(true);
      } else {
        resetAutoLinks();
        setStatus('');
      }
    });
    excludeCheckbox.addEventListener('change', () => {
      excludeEnabled = !!excludeCheckbox.checked;
      writeExcludeEmpty(excludeEnabled);
      if (typeof onExcludeEmptyChange === 'function') onExcludeEmptyChange(excludeEnabled);
      syncControls();
    });
    refreshButton.addEventListener('click', () => { refresh(); });
    syncControls();
  };

  const bind = () => {
    ensureToolbar();
    if (enabled) hydrate(false);
  };

  return {
    bind,
    schedule,
    refresh,
    isEnabled: () => enabled,
    destroy() {
      const bar = doc.getElementById('urppp-cs-toolbar');
      if (bar) bar.remove();
    },
  };
}

function installSiteTimeHooks(page, controller) {
  if (!page || page.__urpppTimeHooks) return;
  if (typeof page.addSjpix !== 'function' || typeof page.guolv !== 'function') return;
  const originalGuolv = page.guolv;
  let skipNextQuery = false;
  page.addSjpix = function (id) {
    // 捕获阶段已处理过时，这里只负责挡掉站点紧随其后的单选查询。
    if (Date.now() - (Number(page.__urpppLastTimeClick) || 0) < 250) {
      skipNextQuery = true;
      return;
    }
    controller.toggleSlot(id);
    skipNextQuery = true;
    setTimeout(() => { skipNextQuery = false; }, 0);
  };
  page.guolv = function () {
    if (skipNextQuery) {
      skipNextQuery = false;
      return undefined;
    }
    return originalGuolv.apply(this, arguments);
  };
  page.__urpppTimeHooks = true;
}

export function startCourseSelectEnhance({ win, doc, ensureStyles } = {}) {
  const page = pageWindow(win);
  const d = doc || (page && page.document);
  if (!d || !d.body) return null;
  if (!d.querySelector('#div_kbt, #rxk_tab, #courseList_div, #notimetable')) return null;
  if (typeof ensureStyles === 'function') {
    try { ensureStyles(); } catch (_) { /* ignore */ }
  }
  ensureGeneralModuleOption(page, d);
  installCourseListAjaxFanout(page);
  if (page.__urpppCourseSelectEnhance) {
    page.__urpppCourseSelectEnhance.bind();
    return page.__urpppCourseSelectEnhance;
  }

  const excludeEmpty = readExcludeEmpty();
  const timeFilter = createTimeFilterController({ page, doc: d, excludeEmpty });
  installSiteTimeHooks(page, timeFilter);
  const seat = createSeatController({
    page,
    doc: d,
    excludeEmpty,
    onExcludeEmptyChange: (value) => timeFilter.setExcludeEmpty(value),
  });
  const observer = new MutationObserver(() => {
    timeFilter.bind();
    timeFilter.applyFilter();
    seat.schedule();
  });
  observer.observe(d.body, { childList: true, subtree: true });
  timeFilter.bind();
  seat.bind();

  const api = {
    bind() {
      ensureGeneralModuleOption(page, d);
      installCourseListAjaxFanout(page);
      installSiteTimeHooks(page, timeFilter);
      timeFilter.bind();
      seat.bind();
    },
    refreshSeats: () => seat.refresh(),
    destroy() {
      observer.disconnect();
      timeFilter.destroy();
      seat.destroy();
    },
  };
  page.__urpppCourseSelectEnhance = api;
  return api;
}
