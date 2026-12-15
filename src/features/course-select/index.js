/**
 * @file 选课界面增强：时间筛选器重构 + 课余量/已选人数自动展示。
 * 时间筛选器保留站点的点击筛选能力，只把网格视觉与课程标签接管到插件主题；
 * 已选人数通过站点同一接口批量获取，默认开启，可一键刷新。
 */
import { gmGet, gmSet } from '../../core/gm.js';

const SEAT_STORAGE_KEY = 'urppp_course_select_auto_seat_v1';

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
    if (!course || !Array.isArray(course.timeAndPlaceList)) return;
    const label = courseLabel(course.courseName || course.kcm);
    if (!label) return;
    course.timeAndPlaceList.forEach((place) => {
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
    if (!course || !Array.isArray(course.sjdd)) return;
    const label = courseLabel(course.kcm || course.courseName);
    if (!label) return;
    course.sjdd.forEach((place) => {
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

function createTimeFilterController({ page, doc }) {
  let panel = null;
  let observer = null;
  let frame = 0;

  const render = () => {
    frame = 0;
    try { applyTimeFilterLabels(doc, page); } catch (_) { /* ignore */ }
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

  const bind = () => {
    const nextPanel = doc.getElementById('div_kbt');
    if (!nextPanel) return;
    if (nextPanel === panel) { render(); return; }
    if (observer) observer.disconnect();
    panel = nextPanel;
    observer = new MutationObserver(schedule);
    observer.observe(panel, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'title'],
    });
    render();
  };

  doc.addEventListener('change', onChange, true);
  return {
    bind,
    render,
    destroy() {
      if (observer) observer.disconnect();
      doc.removeEventListener('change', onChange, true);
    },
  };
}

function createSeatController({ page, doc }) {
  let enabled = readSeatEnabled();
  let checkbox = null;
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
        setStatus(failed ? '部分课程获取失败' : '已选人数已更新');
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
    bar.innerHTML = `<label class="urppp-cs-switch"><input type="checkbox" id="urppp-cs-auto-seat"${enabled ? ' checked' : ''}><span>自动显示已选人数</span></label><button type="button" class="urppp-cs-refresh" id="urppp-cs-refresh">刷新已选人数</button><span class="urppp-cs-status" id="urppp-cs-status" aria-live="polite"></span>`;
    if (host.mode === 'before' && host.el.parentNode) host.el.parentNode.insertBefore(bar, host.el);
    else host.el.appendChild(bar);
    checkbox = bar.querySelector('#urppp-cs-auto-seat');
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
        setStatus('自动显示已关闭');
      }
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

export function startCourseSelectEnhance({ win, doc, ensureStyles } = {}) {
  const page = pageWindow(win);
  const d = doc || (page && page.document);
  if (!d || !d.body) return null;
  if (!d.querySelector('#div_kbt, #rxk_tab, #courseList_div, #notimetable')) return null;
  if (typeof ensureStyles === 'function') {
    try { ensureStyles(); } catch (_) { /* ignore */ }
  }
  if (page.__urpppCourseSelectEnhance) {
    page.__urpppCourseSelectEnhance.bind();
    return page.__urpppCourseSelectEnhance;
  }

  const timeFilter = createTimeFilterController({ page, doc: d });
  const seat = createSeatController({ page, doc: d });
  const observer = new MutationObserver(() => {
    timeFilter.bind();
    seat.schedule();
  });
  observer.observe(d.body, { childList: true, subtree: true });
  timeFilter.bind();
  seat.bind();

  const api = {
    bind() {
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
