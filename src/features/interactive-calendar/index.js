/**
 * @file 互动校历：读取校历事件 → 时间线 → 多形态展示（清爽模式简略块 + 详细窗口 + 顶栏入口）
 * 数据基于川大 2026-2027 学年官方校历（jwc.scu.edu.cn），农历由 zhdate 离线核验固化。
 */
import { CALENDAR_STYLE_CSS } from './style.js';

// 校历数据（远程 JSON 加载；初始为空，加载成功后填充；加载失败不显示）
let CAL_TERMS = {};
let CAL_LUNAR = {};

// 校历数据源（多源回退；可通过外部覆盖 __urpppCalendarSources 指向本地源测试）
const CALENDAR_SOURCES = [
  'https://raw.githubusercontent.com/chaolan2019/SCU-URP-plusplus/main/calendar/calendar.json',
  'https://gitee.com/chaolan2026/SCU-URP-plusplus/raw/main/calendar/calendar.json',
  'https://cdn.jsdelivr.net/gh/chaolan2019/SCU-URP-plusplus@main/calendar/calendar.json',
];

// 远程拉取（GM 优先 + fetch 兜底；带超时与 no-store）
function calFetchJson(url, timeoutMs = 6000) {
  return new Promise((resolve) => {
    try {
      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: 'GET', url, timeout: timeoutMs, cache: 'no-store',
          onload: (r) => { try { resolve(JSON.parse((r && r.responseText) || 'null')); } catch (_) { resolve(null); } },
          onerror: () => resolve(null), ontimeout: () => resolve(null),
        });
        return;
      }
      fetch(url, { cache: 'no-store' }).then((r) => (r && r.ok ? r.json() : null)).then(resolve).catch(() => resolve(null));
    } catch (_) { resolve(null); }
  });
}

// 校历加载策略：缓存先行 + 后台自动刷新
// - 进页面先同步用 GM 缓存（有则立即显示，秒开），同时后台拉远程
// - 后台拉到新数据 → 覆盖缓存 + 刷新 UI（用户无需操作即自动更新）
// - 远程失败 → 保留缓存显示；无缓存 → 空态显示加载失败
// - 会话内每 CALENDAR_REFRESH_MS 自动再刷一次（长时间停留页面也能收到更新）
const CALENDAR_REFRESH_MS = 60 * 1000; // 60 秒：每次渲染校历都会检查，超 60s 自动后台刷新
function calCacheRead() {
  try {
    const raw = GM_getValue('urppp_calendar_cache', '');
    if (!raw) return null;
    const j = JSON.parse(raw);
    if (!j || !j.terms) return null;
    return j;
  } catch (_) { return null; }
}
function calCacheWrite(terms, lunar) {
  try { GM_setValue('urppp_calendar_cache', JSON.stringify({ terms, lunar, ts: Date.now() })); } catch (_) {}
}

let __calLoaded = false;      // 数据是否已填充（缓存或远程）
let __calLastRefresh = 0;     // 上次后台刷新时间（节流）
let __calLoading = null;
async function ensureCalendarData(onLoad, force) {
  if (force) { __calLoaded = false; __calLastRefresh = 0; }
  // 数据已填充：立即回调，并确保后台刷新（节流内跳过）
  if (__calLoaded) {
    try { if (onLoad) onLoad(); } catch (_) {}
    // 每次渲染都检查后台刷新（60s 节流内跳过），保证远程更新能及时拉回
    refreshCalendarData(onLoad);
    return;
  }
  // 首次：缓存先行（同步填充，秒开）
  const cached = calCacheRead();
  if (cached && cached.terms) {
    CAL_TERMS = cached.terms;
    CAL_LUNAR = cached.lunar || {};
    __calLoaded = true;
    try { if (onLoad) onLoad(); } catch (_) {}
  }
  // 后台刷新（拉远程更新）
  refreshCalendarData(onLoad);
}

// 后台刷新：拉远程，成功则更新数据+缓存+回调；失败静默（保留现有数据）
function refreshCalendarData(onLoad) {
  if (__calLoading) { __calLoading.then(() => { try { if (onLoad) onLoad(); } catch (_) {} }); return; }
  const now = Date.now();
  if (now - __calLastRefresh < CALENDAR_REFRESH_MS) return;
  __calLastRefresh = now;
  const sources = (typeof unsafeWindow !== 'undefined' && unsafeWindow.__urpppCalendarSources && unsafeWindow.__urpppCalendarSources.length)
    ? unsafeWindow.__urpppCalendarSources
    : CALENDAR_SOURCES;
  __calLoading = (async () => {
    let data = null;
    for (const url of sources) { data = await calFetchJson(url); if (data && data.terms) break; }
    if (data && data.terms) {
      const changed = !CAL_TERMS || JSON.stringify(CAL_TERMS) !== JSON.stringify(data.terms);
      CAL_TERMS = data.terms;
      CAL_LUNAR = data.lunar || {};
      calCacheWrite(CAL_TERMS, CAL_LUNAR);
      __calLoaded = true;
      if (changed) { try { if (onLoad) onLoad(); } catch (_) {} }
    }
    __calLoading = null;
  })();
  return __calLoading;
}

// 强制重载接口（本地源测试用）：切源后调用 __urpppCalendarReload()
if (typeof unsafeWindow !== 'undefined') {
  unsafeWindow.__urpppCalendarReload = async (onLoad) => {
    __calLoaded = false;
    __calLastRefresh = 0;
    await ensureCalendarData(onLoad, true);
  };
}
const CAL_TYPE_META = {
  term: { color: '#44616f', label: '教学/开学' },
  reg: { color: '#8a74bd', label: '报到' },
  exam: { color: '#c08a3f', label: '考试周' },
  holiday: { color: '#d0716a', label: '假期' },
  sport: { color: '#778e63', label: '运动会' },
};

function calToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function calDayDiff(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}
function calWeekNo(termId, date) {
  const T = CAL_TERMS[termId];
  if (!T || !T.start) return 0;
  const p = calDayDiff(T.start, date);
  return p < 0 ? 0 : Math.floor(p / 7) + 1;
}
function calLunar(date) { return CAL_LUNAR[date] || ''; }
function calYY(s) { return String(s || '').slice(5); }

/** 当前应展示的学期：8 月中旬到次年 2 月为秋季，之后到 7 月为春季 */
function calActiveTerm(today) {
  const t = today || calToday();
  const [y, m] = t.split('-').map(Number);
  const isAutumn = (m === 8 && t >= '2026-08-15') || (m >= 9) || (m <= 2);
  return isAutumn ? 'autumn' : 'spring';
}

/** 下一个事件（今天之后或正在进行）及其倒计时、学期进度 */
function calStatus(termId, today) {
  const tid = termId && CAL_TERMS[termId] ? termId : (CAL_TERMS.autumn ? 'autumn' : '');
  const T = tid ? CAL_TERMS[tid] : null;
  const now = today || calToday();
  if (!T || !T.events || !T.start || !T.weeks) {
    return { term: null, termId: tid, next: null, daysLeft: null, weekNo: 0, progress: 0, started: false, today: now, empty: true };
  }
  const next = T.events
    .map((e) => ({ e, d: calDayDiff(now, e.start) }))
    .filter((o) => o.d >= -0) // 今天起（含今天已开始的）
    .sort((a, b) => a.d - b.d)[0];
  const daysLeft = next ? calDayDiff(now, next.e.start) : null;
  const weekNo = calWeekNo(tid, now);
  const progress = Math.max(0, Math.min(100, (weekNo / T.weeks) * 100));
  const started = now >= T.start;
  return { term: T, termId: tid, next, daysLeft, weekNo, progress, started, today: now };
}

/** 入口①：清爽模式个人资料卡右侧的简略信息块 */
function calendarSummaryHtml(termId, today) {
  const st = calStatus(termId, today);
  if (st.empty) {
    return '<button type="button" class="uc-cal-summary uc-cal-empty" data-urppp-cal-open aria-label="校历数据加载失败"><span class="cal-s-right"><span class="cal-s-wk">校历数据加载失败</span></span></button>';
  }
  const dot = st.next ? CAL_TYPE_META[st.next.e.t].color : '#c9cdd4';
  const tl = st.term;
  return `<button type="button" class="uc-cal-summary" data-urppp-cal-open aria-label="打开校历时间线">
    <span class="cal-s-left">
      <span class="cal-s-count">${st.daysLeft == null ? '—' : st.daysLeft}</span>
      <span class="cal-s-unit">天后</span>
    </span>
    <span class="cal-s-right">
      <span class="cal-s-wk">${st.started ? `第 ${st.weekNo} 周` : '尚未开学'} · ${st.term.name}</span>
      <span class="cal-s-ev"><i style="background:${dot}"></i>${st.next ? st.next.e.name : '学期已结束'}</span>
      <span class="cal-s-date">${st.next ? st.next.e.start + (st.next.e.end && st.next.e.end !== st.next.e.start ? '~' + st.next.e.end.slice(5) : '') : ''}</span>
      <span class="cal-s-prog"><span>本学期进度</span><span>${Math.min(st.weekNo, tl.weeks)}/${tl.weeks} 周</span></span>
      <span class="cal-s-bar"><i style="width:${st.progress}%"></i></span>
    </span>
  </button>`;
}

/** 入口①移动端紧凑版：单行有层次（倒计时数字 + 事件名/学期 + 进度条/周次），不换行 */
function calendarSummaryCompactHtml(termId, today) {
  const st = calStatus(termId, today);
  const dot = st.next ? CAL_TYPE_META[st.next.e.t].color : '#c9cdd4';
  return `<button type="button" class="uc-cal-summary uc-cal-summary-compact" data-urppp-cal-open aria-label="打开校历时间线">
    <span class="cal-c-dot" style="background:${dot}"></span>
    <span class="cal-c-count"><b>${st.daysLeft == null ? '—' : st.daysLeft}</b><em>天后</em></span>
    <span class="cal-c-info">
      <span class="cal-c-name">${st.next ? st.next.e.name : '学期已结束'}</span>
      <span class="cal-c-sub">${st.started ? `第 ${st.weekNo} 周` : '尚未开学'} · ${st.term.name}</span>
    </span>
    <span class="cal-c-prog"><span class="cal-c-bar"><i style="width:${st.progress}%"></i></span><span class="cal-c-week">本学期进度 ${Math.min(st.weekNo, st.term.weeks)}/${st.term.weeks} 周</span></span>
  </button>`;
}

/** 详细窗口内容：横置倒计时小组件（上）+ 完整时间线（下） */
function calendarModalHtml(termId, today) {
  const st = calStatus(termId, today);
  if (st.empty) {
    return '<div class="uc-cal-empty-modal"><p>校历数据加载失败</p><p class="uc-cal-empty-sub">请检查网络后刷新重试</p></div>';
  }
  const dot = st.next ? CAL_TYPE_META[st.next.e.t].color : '#c9cdd4';
  const T = st.term;
  const termPills = Object.keys(CAL_TERMS).map((id) =>
    `<button type="button" class="cal-term${id === st.termId ? ' ac' : ''}" data-cal-term="${id}">${CAL_TERMS[id].name}</button>`).join('');
  // 上：横置小组件
  const widget = `<div class="cal-widget">
    <div class="cal-w-left">
      <div class="cal-w-label">下一个事件</div>
      <div class="cal-w-ev"><i style="background:${dot}"></i><b>${st.next ? st.next.e.name : '学期已结束'}</b></div>
      <div class="cal-w-sub">${st.next ? st.next.e.start + (st.next.e.end && st.next.e.end !== st.next.e.start ? ' ~ ' + st.next.e.end : '') : ''}${st.next && calLunar(st.next.e.start) ? ' · ' + calLunar(st.next.e.start) : ''}</div>
    </div>
    <div class="cal-w-mid">
      <span class="cal-w-num">${st.daysLeft == null ? '—' : st.daysLeft}</span><span class="cal-w-unit">天</span>
    </div>
    <div class="cal-w-right">
      <div class="cal-w-wk">${st.started ? `第 ${st.weekNo} 周` : '尚未开学'}</div>
      <div class="cal-w-prog">
        <div class="cal-w-prog-lbl"><span>本学期进度</span><span>${Math.min(st.weekNo, T.weeks)} / ${T.weeks} 周</span></div>
        <div class="cal-w-prog-bar"><i style="width:${st.progress}%"></i></div>
      </div>
    </div>
  </div>`;
  // 下：完整时间线（月度分段 + 事件）
  const sorted = T.events.slice().sort((a, b) => (a.start < b.start ? -1 : 1));
  const groups = {};
  sorted.forEach((e) => { (groups[e.start.slice(0, 7)] = groups[e.start.slice(0, 7)] || []).push(e); });
  const todayFlag = (d) => (d === st.today ? ' cal-today' : '');
  const months = Object.keys(groups).map((mo) => {
    const [, mm] = mo.split('-');
    return `<div class="cal-mon">
      <div class="cal-mon-label">${Number(mm)} 月</div>
      <div class="cal-mon-items">${groups[mo].map((e) => {
        const c = CAL_TYPE_META[e.t].color;
        const end = e.end && e.end !== e.start ? '~' + calYY(e.end) : '';
        const wk = calWeekNo(st.termId, e.start) > 0 ? `第 ${calWeekNo(st.termId, e.start)} 周` : '开学前';
        return `<div class="cal-ev${todayFlag(e.start)}">
          <span class="cal-ev-dot" style="background:${c}"></span>
          <span class="cal-ev-date">${calYY(e.start)}${end || ''}<em>${calLunar(e.start)||'&nbsp;'}</em></span>
          <span class="cal-ev-name">${e.name}</span>
          <span class="cal-ev-tag" style="color:${c};background:${c}1a">${CAL_TYPE_META[e.t].label}</span>
          <span class="cal-ev-wk">${wk}</span>
        </div>`;
      }).join('')}</div>
    </div>`;
  }).join('');
  return `<div class="cal-modal-wrap">
    <div class="cal-modal-top">
      <span class="cal-modal-title">校历时间线</span>
      <span class="cal-right"><span class="cal-term-pills">${termPills}</span><button type="button" class="cal-close" aria-label="关闭">✕</button></span>
    </div>
    ${widget}
    <div class="cal-timeline">${months}</div>
  </div>`;
}

/** 详细窗口浮层（自包含，独立于清爽 root） */
function openCalendarModal(termId, today) {
  const doc = (typeof document !== 'undefined') ? document : null;
  if (!doc) return;
  ensureCalendarStyle();
  const existing = doc.getElementById('urppp-cal-modal');
  if (existing) {
    clearTimeout(existing.__calCloseTimer);
    existing.remove();
  }
  const id = (termId && CAL_TERMS[termId]) ? termId : calActiveTerm(today);
  const el = doc.createElement('div');
  el.id = 'urppp-cal-modal';
  el.innerHTML = `<div class="cal-overlay"></div>
    <div class="cal-dialog"><div class="cal-body">${calendarModalHtml(id, today)}</div></div>`;
  doc.documentElement.appendChild(el);
  // 首帧进入动画：rAF + 兜底 timer 确保前台即刻起动、后台/headless 也必然加 open
  const activate = () => {
    if (!el.isConnected || el.classList.contains('closing')) return;
    el.classList.add('open');
    if (doc.documentElement && doc.documentElement.classList) doc.documentElement.classList.add('urppp-modal-open');
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(activate);
  setTimeout(activate, 16);
  el.querySelector('.cal-overlay').addEventListener('click', () => closeCalendarModal());
  // 关闭 + 学期切换：事件委托到浮层容器，re-render 后新按钮仍有效
  el.addEventListener('click', (ev) => {
    const t = ev.target;
    if (t && t.closest && t.closest('.cal-close')) { closeCalendarModal(); return; }
    const tb = t && t.closest ? t.closest('[data-cal-term]') : null;
    if (tb) {
      const body = el.querySelector('.cal-body');
      if (body) body.innerHTML = calendarModalHtml(tb.dataset.calTerm, today);
      // 重渲染已按新学期标注 ac；这里再按 dataset 同步选中态，确保高亮正确
      el.querySelectorAll('[data-cal-term]').forEach((x) => x.classList.toggle('ac', x.dataset.calTerm === tb.dataset.calTerm));
    }
  });
}

function closeCalendarModal() {
  const doc = (typeof document !== 'undefined') ? document : null;
  if (!doc) return;
  const el = doc.getElementById('urppp-cal-modal');
  if (!el || el.classList.contains('closing')) return;
  // 退出动画：反向淡出缩放（与进入对称），播完再移除
  el.classList.remove('open');
  el.classList.add('closing');
  if (doc.documentElement && doc.documentElement.classList) doc.documentElement.classList.remove('urppp-modal-open');
  clearTimeout(el.__calCloseTimer);
  el.__calCloseTimer = setTimeout(() => { el.remove(); }, 200);
}

/** 全局点击委托：入口打开时调用（挂载在校历 root / 文档）；带守卫防重复叠加 */
function bindCalendarOpen(scopeEl, termId) {
  const node = scopeEl || (typeof document !== 'undefined' ? document : null);
  if (!node) return;
  if (node.__urpppCalOpenBound) return;
  node.__urpppCalOpenBound = true;
  node.addEventListener('click', (ev) => {
    const t = ev.target;
    const hit = t && t.closest ? t.closest('[data-urppp-cal-open]') : null;
    if (hit) {
      ev.preventDefault();
      ev.stopPropagation();
      openCalendarModal();
    }
  });
}

let calStyleInjected = false;
function ensureCalendarStyle() {
  const doc = (typeof document !== 'undefined') ? document : null;
  if (!doc || calStyleInjected) return calStyleInjected;
  try {
    const st = doc.createElement('style');
    if (st && st.id !== undefined) {
      st.id = 'urppp-cal-style';
      st.textContent = CALENDAR_STYLE_CSS;
      const head = doc.head || doc.documentElement;
      if (head) head.appendChild(st);
      calStyleInjected = true;
    }
  } catch (_) { /* ignore */ }
  return calStyleInjected;
}

/** 模块初始化：入口②（顶栏清爽按钮右侧校历按钮）；样式按需在打开校历或清爽模式时注入 */
function initCalendar({ doc, isHomePage = () => true, onLoad } = {}) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d) return;
  if (typeof isHomePage === 'function' && !isHomePage()) removeCalendarButton();
  else mountCalendarButton();
  // 异步加载校历数据，完成后触发 onLoad（调用方刷新 UI）
  try { ensureCalendarData(onLoad); } catch (_) {}
}

function mountCalendarButton() {
  const d = (typeof document !== 'undefined') ? document : null;
  if (!d) return;
  const host = d.getElementById('urppp-nav-theme')
    || (() => { const nh = d.querySelector('#navbar .navbar-header'); return nh; })()
    || d.getElementById('navbar');
  const ref = d.getElementById('urppp-nav-clean');
  let btn = d.getElementById('urppp-nav-cal');
  if (!host && !ref) return;
  const parent = (ref && ref.parentElement) || host;
  if (btn && btn.parentElement === parent) return;
  if (btn) btn.remove();
  btn = d.createElement('button');
  btn.type = 'button';
  btn.id = 'urppp-nav-cal';
  btn.title = '校历时间线';
  btn.setAttribute('aria-label', '校历时间线');
  btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17"/><path d="M8 3v3M16 3v3"/><circle cx="12" cy="15" r="1.2" fill="currentColor" stroke="none"/></svg><span>校历</span>`;
  Object.entries({
    display: 'inline-flex', 'align-items': 'center', height: '28px', 'min-height': '28px', padding: '0 12px',
    'font-size': '12px', gap: '6px', width: 'auto', float: 'none', margin: '0 0 0 8px', 'vertical-align': 'middle',
  }).forEach(([k, v]) => btn.style.setProperty(k, v, 'important'));
  btn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    openCalendarModal();
  });
  if (ref && ref.parentElement) ref.after(btn);
  else if (parent) parent.appendChild(btn);
}

function removeCalendarButton() {
  const d = (typeof document !== 'undefined') ? document : null;
  if (!d) return;
  const btn = d.getElementById('urppp-nav-cal');
  if (btn) btn.remove();
}

export {
  CAL_TERMS, CAL_LUNAR, CALENDAR_SOURCES, ensureCalendarData, calActiveTerm, calStatus, calendarSummaryHtml, calendarSummaryCompactHtml, calendarModalHtml,
  openCalendarModal, closeCalendarModal, bindCalendarOpen, ensureCalendarStyle, initCalendar,
  mountCalendarButton, removeCalendarButton,
};
