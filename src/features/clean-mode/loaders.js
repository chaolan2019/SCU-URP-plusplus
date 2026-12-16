/**
 * @file 清爽模式数据加载、解析、缓存、周次推算、成绩/评教融合与教室占用查询
 */
import { advanceWeek, weekFromTermStart } from '../../core/term-week.js';
import { CLEAN_CACHE_SCHEMA } from './cache-schema.js';
import { courseMetaFromRaw } from './course-meta.js';
import { schedulePlanCodeFromData } from '../schedule-export/data-normalize.js';
import { parseApplicationJson } from './applications.js';
import { CAL_TERMS, calActiveTerm, ensureCalendarData } from '../interactive-calendar/index.js';

export function createCleanModeLoaders({
  URPPP_VERSION,
  gmGetJson,
  gmSetJson,
  isUnevaluatedScore,
  isValidOfficialGpa,
  firstContentChar,
  weekBitmapActive,
  scoreToGpa,
  scoreToNumber,
  round2,
  isRequiredAttr,
  summarizeCourses,
  absUrl,
  fetchText,
  parseHtml,
  normalizeScheduleDataForPage,
  getCleanState,
  scheduleCleanRender,
}) {
  function normalizeProfileValue(value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s:：]+|[\s:：]+$/g, '')
      .trim();
  }

  function readLabeledProfileValue(root, labels) {
    if (!root || !root.querySelectorAll) return '';
    const keys = (labels || []).map((label) => normalizeProfileValue(label).replace(/[：:]/g, ''));
    const rows = root.querySelectorAll('.profile-info-row, tr');
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const labelEl = row.querySelector('.profile-info-name, th, label');
      const valueEl = row.querySelector('.profile-info-value, td:last-child');
      if (!labelEl || !valueEl || labelEl === valueEl) continue;
      const label = normalizeProfileValue(labelEl.textContent).replace(/[：:]/g, '');
      if (!keys.some((key) => label === key || label.endsWith(key))) continue;
      const value = normalizeProfileValue(valueEl.textContent);
      if (value && value !== '—' && value !== '-') return value;
    }
    return '';
  }

  function cleanMajorPlanName(value) {
    return normalizeProfileValue(value)
      .replace(/^主修为\s*/, '')
      .replace(/培养方案概况.*$/, '')
      .replace(/…+/g, '')
      .split(/主修必修GPA|GPA算法|已修读|尚不及格|本学期/)[0]
      .trim();
  }

  function extractAcademicOverview(root) {
    const result = { majorPlan: '', majorGpa: '' };
    if (!root || !root.querySelectorAll) return result;
    root.querySelectorAll('.infobox, .widget-box, .urppp-stat-card').forEach((box) => {
      const raw = (box.innerText || box.textContent || '').trim();
      const text = normalizeProfileValue(raw);
      if (/主修必修GPA/.test(text)) {
        const match = text.match(/(-?\d+(?:\.\d+)?)\s*主修必修GPA/)
          || text.match(/主修必修GPA[^\d-]{0,20}(-?\d+(?:\.\d+)?)/);
        if (match) {
          const gpa = Number(match[1]);
          const current = Number(result.majorGpa);
          if (Number.isFinite(gpa) && gpa >= 0 && gpa <= 5
            && (!result.majorGpa || current === 0 || gpa > 0)) {
            result.majorGpa = match[1];
          }
        }
      }
      if (/主修为|培养方案/.test(text)) {
        const match = text.match(/([\u4e00-\u9fa5A-Za-z0-9（）()·+\-]{2,60}(?:培养方案|教学计划))/)
          || text.match(/^(.{2,60}?)\s*主修为/)
          || text.match(/主修为\s*(.{2,60})$/);
        const plan = cleanMajorPlanName(match && match[1]);
        if (plan && !/GPA|已修读|尚不及格|本学期/.test(plan)) {
          const detailed = /培养方案|教学计划/.test(plan);
          if (!result.majorPlan || detailed) result.majorPlan = plan;
        }
      }
    });
    return result;
  }

  async function loadProfile() {
    const profile = { name: '', avatar: '', majorPlan: '', majorGpa: '', studentId: '' };
    try {
      const user = document.querySelector('#navbar .user-info, .ace-nav .user-info, .user-info');
      if (user) {
        // 真实 DOM: <small>欢迎您，</small>\n姓名 —— 只读 clone，不改 live DOM
        const customTarget = user.querySelector('.urppp-user-name-value');
        const originalName = customTarget && customTarget.__urpppOriginalText;
        if (originalName) profile.name = String(originalName).trim();
        const raw = (user.innerText || user.textContent || '').replace(/\s+/g, ' ').trim();
        let m = profile.name ? null : raw.match(/欢迎您[，,]\s*([\u4e00-\u9fa5·]{2,12})/);
        if (!profile.name && !m) {
          const clone = user.cloneNode(true);
          clone.querySelectorAll('small, i, img, b, .badge').forEach((n) => n.remove());
          let text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
          text = text.replace(/^欢迎您[，,]\s*/g, '').replace(/\d{8,}/g, '').trim();
          m = text.match(/([\u4e00-\u9fa5·]{2,12})/);
        }
        if (m && m[1] && !/欢迎|同学|首页|反馈|密码|注销/.test(m[1])) profile.name = m[1];
      }
      const img = document.querySelector('#navbar img.nav-user-photo, .ace-nav img.nav-user-photo');
      if (img) profile.avatar = img.__urpppOriginalSrc || img.src || img.getAttribute('src') || '';
      const overview = extractAcademicOverview(document);
      profile.majorPlan = overview.majorPlan;
      profile.majorGpa = overview.majorGpa;
    } catch (_) {}

    try {
      const html = await fetchText('/student/rollManagement/rollInfo/index');
      const doc = parseHtml(html);
      const text = (doc.body && (doc.body.innerText || doc.body.textContent)) || '';
      if (!profile.name) {
        profile.name = readLabeledProfileValue(doc, ['姓名']);
        if (!profile.name) {
          const match = text.match(/姓名\s*[：:]?\s*([\u4e00-\u9fa5·]{2,20})/);
          if (match) profile.name = match[1].trim();
        }
      }
      const plan = readLabeledProfileValue(doc, ['主修方案名称']);
      const major = readLabeledProfileValue(doc, ['专业']);
      profile.studentId = readLabeledProfileValue(doc, ['学号']);
      if (plan) profile.majorPlan = cleanMajorPlanName(plan);
      else if (!profile.majorPlan && major) profile.majorPlan = cleanMajorPlanName(major);
      const photo = doc.querySelector('.profile-picture img, img#avatar, img[src*="photo" i], img[src*="Photo"]');
      if (photo && photo.getAttribute('src') && !profile.avatar) {
        const src = photo.getAttribute('src');
        profile.avatar = /^https?:/i.test(src) ? src : absUrl(src);
      }
    } catch (_) {}

    const gpa = Number(profile.majorGpa);
    if (!profile.name) profile.name = '同学';
    if (!profile.majorPlan) profile.majorPlan = '主修方案';
    // 首页学业信息异步加载期间会短暂出现 0.0，交给方案成绩完成后确认。
    if (!Number.isFinite(gpa) || gpa <= 0 || gpa > 5) profile.majorGpa = '—';
    return profile;
  }

  // ---- schedule: #courseTable td#d_s .class_div ----
  const DAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function parseScheduleFromDoc(doc) {
    const courses = [];
    const body = doc.querySelector('#courseTableBody') || doc.querySelector('#courseTable tbody');
    if (!body) return courses;
    body.querySelectorAll('td[id]').forEach((td) => {
      const idm = String(td.id || '').match(/^(\d+)_(\d+)$/);
      if (!idm) return;
      const d = parseInt(idm[1], 10);
      const section = parseInt(idm[2], 10);
      // 站点 1=周一..6=周六,7=周日 → JS getDay 0=周日
      const day = d === 7 ? 0 : d;
      const blocks = td.querySelectorAll('.class_div, .div_style, div[class*="div-kcb"]');
      const list = blocks.length ? blocks : [];
      if (!list.length && (td.textContent || '').trim()) {
        // text-only fallback
        const raw = (td.textContent || '').replace(/\s+/g, ' ').trim();
        if (raw) courses.push({ name: raw.slice(0, 40), teacher: '', place: '', week: '', day, section });
        return;
      }
      list.forEach((b) => {
        const ps = Array.from(b.querySelectorAll('p')).map((p) => (p.textContent || '').trim()).filter(Boolean);
        const title = (b.querySelector('.p-kcm-1, .p-kcm') || {}).textContent || ps[0] || '';
        const place = (b.querySelector('.p-jxl-1, [class*="jxl"]') || {}).textContent || '';
        const teacher = ps.find((x, i) => i > 0 && !/周|节/.test(x) && x !== place) || '';
        const week = ps.find((x) => /周/.test(x)) || '';
        const name = String(title).replace(/_\d+\s*$/, '').trim();
        if (!name || name.length < 2) return;
        courses.push({
          name,
          teacher: String(teacher).trim(),
          place: String(place || '').trim(),
          week: String(week).trim(),
          day,
          section
        });
      });
    });
    // dedupe
    const seen = new Set();
    return courses.filter((c) => {
      const k = [c.day, c.section, c.name, c.place].join('|');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  // 课表真实数据在 JSON callback，index 页只是壳
  const TERM_WEEK_KEY = 'urppp_term_week_v1';

  /** 校历推算的教学周与学期起点（与校历时间线同源；校历数据未加载时 week 为 0） */
  function calendarTermInfo() {
    try {
      const termId = calActiveTerm();
      const term = termId ? CAL_TERMS[termId] : null;
      if (!term || !term.start) return { termId: '', start: '', weeks: 0, week: 0 };
      const weeks = Number(term.weeks) || 0;
      const raw = weekFromTermStart(term.start, calTodayStr());
      const week = raw >= 1 ? (weeks >= 1 ? Math.min(raw, weeks) : raw) : 0;
      return { termId, start: term.start, weeks, week };
    } catch (_) {
      return { termId: '', start: '', weeks: 0, week: 0 };
    }
  }

  function rememberTermWeek(n, source) {
    const w = Number(n) || 0;
    if (w < 1 || w > 30) return 0;
    getCleanState()._termWeek = w;
    getCleanState()._termWeekResolved = true;
    getCleanState()._termWeekSource = source || 'site';
    try {
      // 一并记录观测日期与学期起点：下次读缓存时按经过的周数自推进，学期换了直接作废
      GM_setValue(TERM_WEEK_KEY, JSON.stringify({ w, d: calTodayStr(), s: calendarTermInfo().start || '' }));
    } catch (_) {}
    return w;
  }

  /** 站点读数（接口字段可信，DOM 文案可能来自周次选择器）与校历冲突时的取舍 */
  function observeTermWeek(n, authoritative) {
    const w = Number(n) || 0;
    if (!(w >= 1 && w <= 30)) return getCleanState()._termWeek || 0;
    const calInfo = calendarTermInfo();
    if (calInfo.week >= 1 && calInfo.week !== w) {
      try {
        console.info('[URP++] 教学周不一致：校历第' + calInfo.week + '周，站点第' + w + '周，采用' + (authoritative ? '站点' : '校历'));
      } catch (_) {}
      return authoritative ? rememberTermWeek(w, 'site-api') : rememberTermWeek(calInfo.week, 'calendar');
    }
    return rememberTermWeek(w, authoritative ? 'site-api' : 'site');
  }

  function readRememberedTermWeek() {
    if (getCleanState() && getCleanState()._termWeek >= 1) {
      if (getCleanState()._termWeekSource !== 'cache-legacy') getCleanState()._termWeekResolved = true;
      return getCleanState()._termWeek;
    }
    try {
      const raw = GM_getValue(TERM_WEEK_KEY, '');
      const info = calendarTermInfo();
      if (typeof raw === 'number') {
        // 旧版只存数字、没有观测日期，无法自推进：只当兜底，不锁定为已解析
        const legacy = Number(raw) || 0;
        if (legacy >= 1 && legacy <= 30) {
          getCleanState()._termWeek = legacy;
          getCleanState()._termWeekSource = 'cache-legacy';
          return legacy;
        }
        return 0;
      }
      const doc = raw ? JSON.parse(String(raw)) : null;
      let cached = Number(doc && doc.w) || 0;
      const observed = String((doc && doc.d) || '');
      const termStart = String((doc && doc.s) || '');
      // 学期换了（校历起点不同）：旧周次作废，避免上学期末的周次带到新学期
      if (cached >= 1 && termStart && info.start && termStart !== info.start) cached = 0;
      const w = cached >= 1 ? Math.min(30, advanceWeek(cached, observed, calTodayStr())) : 0;
      if (w >= 1) return rememberTermWeek(w, 'cache');
    } catch (_) {}
    return 0;
  }
  function extractTermWeekFromText(text) {
    const s = String(text || '').replace(/\s+/g, ' ');
    if (!s) return 0;
    // 只认「学年/季节 + 第N周」，绝不单独吃课程描述里的「第1周」
    const patterns = [
      /(?:\d{4}\s*[-–]\s*\d{4}).{0,40}?第\s*(\d{1,2})\s*周/,
      /20\d{2}.{0,40}?第\s*(\d{1,2})\s*周/,
      /(?:春|秋|夏|冬)\s*第\s*(\d{1,2})\s*周/,
      // 顶栏常见：2025-2026 春 第19周 星期三
      /第\s*(\d{1,2})\s*周\s*(?:星期|周[一二三四五六日天])/
    ];
    for (let i = 0; i < patterns.length; i++) {
      const m = s.match(patterns[i]);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n >= 1 && n <= 30) return n;
      }
    }
    return 0;
  }

  /** 站点顶栏/页头/主内容区的教学周文本（绝不序列化整页 documentElement.innerHTML，同路由仅扫一次） */
  function scanSiteTermWeek() {
    try {
      const st = getCleanState();
      if (st && st._siteWeekScanned) return st._siteWeekCached || 0;
      let found = 0;
      // 1) 顶栏/页头：只读轻量 textContent，不触发布局重排也不序列化整页 DOM
      const headNodes = [
        document.querySelector('#navbar'),
        document.querySelector('.navbar-fixed-top'),
        document.querySelector('.navbar'),
        document.querySelector('#breadcrumbs'),
        document.querySelector('#page-content-header'),
        document.querySelector('.page-header'),
        document.querySelector('header')
      ].filter(Boolean);
      const visited = new Set();
      for (let i = 0; i < headNodes.length; i++) {
        const node = headNodes[i];
        if (visited.has(node)) continue;
        visited.add(node);
        const n = extractTermWeekFromText(node.textContent || '');
        if (n) { found = n; break; }
      }
      // 2) 兜底只取主内容区前 4000 字符的纯文本，避开 <head> 几百 KB CSS 与插件自身浮层
      if (!found) {
        const main = document.querySelector('#page-content-template, .page-content, .main-content');
        if (main) {
          const snippet = String(main.textContent || '').slice(0, 4000);
          found = extractTermWeekFromText(snippet) || 0;
        }
      }
      if (st) {
        st._siteWeekScanned = true;
        st._siteWeekCached = found;
      }
      return found;
    } catch (_) { return 0; }
  }

  function getCurrentWeekNumber() {
    if (getCleanState()._termWeekResolved && getCleanState()._termWeek >= 1 && getCleanState()._termWeek <= 30) {
      return getCleanState()._termWeek;
    }
    // 1) 校历推算：与校历时间线同源，不依赖顶栏文案是否可见
    const calInfo = calendarTermInfo();
    if (calInfo.week >= 1) return rememberTermWeek(calInfo.week, 'calendar');
    // 2) 站点文本（可能读到周次选择器里的旧值，仅作次选）
    const site = scanSiteTermWeek();
    if (site) return observeTermWeek(site, false);
    // 3) 持久化缓存（按观测日期自推进，学期变化作废）
    return readRememberedTermWeek();
  }

  /* 课表时间状态（季节相位）：term 学期中 / summer 暑假 / winter 寒假 / springfestival 春节（正月初一 +7天） */
  let _calPhaseOverride = null;
  function calTodayStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function calAddDays(dateStr, days) {
    const d = new Date(`${dateStr}T00:00:00`);
    d.setDate(d.getDate() + days);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  /* 当前课表相位：默认按日期判断；debug 覆盖优先级最高 */
  function calVacation(today) {
    if (_calPhaseOverride) return _calPhaseOverride;
    const t = today || calTodayStr();
    // 春节：农历正月初一（2027-02-06）起 7 天，覆盖在寒假第 0 周遮罩上
    if (t >= '2027-02-06' && t <= calAddDays('2027-02-06', 6)) return 'springfestival';
    // 寒假：放寒假（1/18）到春季开学前（3/1）
    if (t >= '2027-01-18' && t < '2027-03-01') return 'winter';
    // 暑假：春季结束（7/4）到秋季开学前（8/31）；含 2026 暑假末
    if (t >= '2027-07-04' && t < '2027-08-31') return 'summer';
    if (t >= '2026-07-04' && t < '2026-08-31') return 'summer';
    return 'term';
  }
  /* 控制台调试：调整当前课表时间相位（只影响清爽课表遮罩/第0周视图），传入 null 恢复按日期 */
  /* 全局春节挂饰：顶部两侧垂挂小灯笼（pointer-events 穿透，不影响阅读与操作） */
  function festiveDecorHtml() {
    const lantern = '<svg viewBox="0 0 52 190"><path d="M26 0v16" stroke="#c8102e" stroke-width="3"/><rect x="16" y="16" width="20" height="8" rx="4" fill="#c8102e"/><ellipse cx="26" cy="62" rx="22" ry="30" fill="#e63946"/><path d="M26 26v72M14 34q12 12 0 24M38 34q-12 12 0 24" stroke="#ffd75e" stroke-width="1.4" fill="none"/><path d="M14 92h24M17 98h18M20 104h12" stroke="#ffd75e" stroke-width="2.4" stroke-linecap="round"/></svg>';
    return `<div id="urppp-festive-decor" aria-hidden="true"><div class="ufd ufd-left">${lantern}</div><div class="ufd ufd-right">${lantern}</div></div>`;
  }
  function syncFestiveDecor() {
    const doc = (typeof document !== 'undefined') ? document : null;
    if (!doc) return;
    const show = calVacation() === 'springfestival';
    const el = doc.getElementById('urppp-festive-decor');
    if (show && !el) {
      const host = doc.documentElement;
      host.insertAdjacentHTML('beforeend', festiveDecorHtml());
    } else if (!show && el) {
      el.remove();
    }
  }

  function setCalendarPhase(phase) {
    _calPhaseOverride = (phase === 'summer' || phase === 'winter' || phase === 'springfestival' || phase === 'term')
      ? phase
      : null;
    // 切到假期相位时回到第 0 周（显示遮罩）；学期中/复位则跟随系统周
    if (_calPhaseOverride && _calPhaseOverride !== 'term') {
      getCleanState().weekLocked = false;
      getCleanState().viewWeek = 0;
    }
    // 同步全局春节挂饰
    try { syncFestiveDecor(); } catch (_) { /* ignore */ }
    // 重新渲染清爽课表，让遮罩/第0周立即生效
    try { if (typeof render === 'function') render(); } catch (_) { /* ignore */ }
    return _calPhaseOverride;
  }
  function getCalendarPhase() { return calVacation(); }

  function getViewWeekNumber() {
    // 寒暑假：默认第 0 周；用户手动切周后锁定跟随
    if (calVacation() !== 'term') {
      if (!getCleanState().weekLocked) getCleanState().viewWeek = 0;
      else if (!getCleanState().viewWeek || getCleanState().viewWeek < 0) getCleanState().viewWeek = 0;
      return getCleanState().viewWeek;
    }
    const sys = getCurrentWeekNumber() || readRememberedTermWeek() || 0;
    // 用户手动切周后锁定；未锁定时始终跟随系统教学周
    if (!getCleanState().weekLocked) {
      if (sys >= 1) getCleanState().viewWeek = sys;
      else if (!getCleanState().viewWeek || getCleanState().viewWeek < 1) getCleanState().viewWeek = 1;
    } else if (!getCleanState().viewWeek || getCleanState().viewWeek < 1) {
      getCleanState().viewWeek = sys >= 1 ? sys : 1;
    }
    // 保险：未锁定时若仍是 1 且系统周更大，强制纠正（修小屏误判）
    if (!getCleanState().weekLocked && sys > 1 && getCleanState().viewWeek === 1) getCleanState().viewWeek = sys;
    return getCleanState().viewWeek;
  }

  async function ensureTermWeekResolved() {
    // 0) 先让校历数据就位：命中 GM 缓存时同步填充，不阻塞；无缓存时后台拉
    try { ensureCalendarData(); } catch (_) {}
    const calInfo = calendarTermInfo();
    if (calInfo.week >= 1) {
      // 诊断扫描只在显式开启调试时做：整页 HTML 的正则扫描在大页面上很贵，不应进每次启动
      if (window.__urpppWeekDebug) {
        const site = scanSiteTermWeek();
        if (site && site !== calInfo.week) {
          try { console.info('[URP++] 教学周不一致：校历第' + calInfo.week + '周，站点第' + site + '周，采用校历'); } catch (_) {}
        }
      }
      return rememberTermWeek(calInfo.week, 'calendar');
    }
    let w = getCurrentWeekNumber();
    if (w >= 1) return w;
    // 主动拉首页 HTML 解析顶栏周次（小屏/清爽遮罩下 DOM 可能读不全）
    try {
      const html = await fetchText('/index');
      w = extractTermWeekFromText(html);
      if (w) return observeTermWeek(w, false);
    } catch (_) {}
    // 再试教室占用接口的教学周 jxzc
    try {
      const today = new Date();
      const date = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      const body = 'xqh=03&jxlh=302&jslx=&jasm=&zwFrom=&zwTo=&searchDate=' + encodeURIComponent(date);
      const raw = await fetchText('/student/teachingResources/classroomUseStatus/jasInfo', {
        method: 'POST',
        data: body,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest'
        }
      });
      const data = JSON.parse(raw);
      const tw = Number(data && data.jxzc);
      if (tw >= 1 && tw <= 30) return observeTermWeek(tw, true);
    } catch (_) {}
    return readRememberedTermWeek() || 0;
  }

  function inferMaxWeek(courses) {
    let maxW = getCurrentWeekNumber() || 20;
    (courses || []).forEach((c) => {
      const s = String(c.classWeek || '');
      if (s.length > maxW) maxW = s.length;
      const m = String(c.week || '').match(/(\d{1,2})\s*[-~至到]\s*(\d{1,2})/);
      if (m) maxW = Math.max(maxW, parseInt(m[2], 10) || 0);
      const ms = String(c.week || '').match(/\d{1,2}/g);
      if (ms) ms.forEach((n) => { maxW = Math.max(maxW, parseInt(n, 10) || 0); });
    });
    return Math.min(Math.max(maxW, 1), 30);
  }

  function weekBitActive(classWeek, weekNo) {
    if (!weekNo || !classWeek) return false;
    const s = String(classWeek);
    // 常见 24 位：第 n 周对应 index n-1，'1' 表示有课
    if (s.length >= weekNo) return s.charAt(weekNo - 1) === '1';
    return false;
  }

  const COURSE_PALETTE = ['#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6','#06B6D4','#EC4899','#84CC16','#F97316','#6366F1'];
  let _courseMetaKeyWarned = false;

  function courseColor(name) {
    let h = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return COURSE_PALETTE[h % COURSE_PALETTE.length];
  }

  function parseScheduleFromJson(data) {
    const courses = [];
    const weekNo = getCurrentWeekNumber();
    const packs = (data && data.xkxx) || [];
    let sawMeta = false;
    let sawExamType = false;
    let firstRawKeys = '';
    packs.forEach((pack) => {
      Object.keys(pack || {}).forEach((key) => {
        const c = pack[key];
        if (!c) return;
        const name = c.courseName || c.englishCourseName || key;
        const teacher = c.attendClassTeacher || '';
        const meta = courseMetaFromRaw(c);
        if (!firstRawKeys) firstRawKeys = Object.keys(c).join(',');
        if (meta.examType) sawExamType = true;
        if (meta.code || meta.credit || meta.attribute || meta.category || meta.examType || meta.studyMode || meta.status) sawMeta = true;
        const list = c.timeAndPlaceList || [];
        list.forEach((tp) => {
          const d = Number(tp.classDay) || 0;
          const day = d === 7 ? 0 : d; // 1=周一..7=周日
          const start = Number(tp.classSessions) || 1;
          const span = Math.max(1, Number(tp.continuingSession) || 1);
          const place = [tp.campusName, tp.teachingBuildingName, tp.classroomName].filter(Boolean).join('');
          const week = tp.weekDescription || c.skzcs || '';
          const thisWeek = weekBitActive(tp.classWeek, weekNo) || (weekNo && week.indexOf(String(weekNo)) >= 0);
          courses.push({
            name: String(name).trim(),
            teacher: String(teacher).trim(),
            place: String(place).trim(),
            week: String(week).trim(),
            classWeek: String(tp.classWeek || ''),
            day,
            section: start,
            span,
            thisWeek: !!thisWeek,
            color: courseColor(name),
            code: meta.code,
            sequence: meta.sequence,
            credit: meta.credit,
            attribute: meta.attribute,
            category: meta.category,
            examType: meta.examType,
            studyMode: meta.studyMode,
            status: meta.status,
            restriction: meta.restriction,
            college: meta.college,
          });
        });
      });
    });
    // 合并同一 day/start/name/place 的重复
    const seen = new Set();
    if (courses.length && !sawMeta && !_courseMetaKeyWarned) {
      // 字段名漂移时靠这条定位（只打一次），不影响界面
      _courseMetaKeyWarned = true;
      try { console.info('[URP++] 课程详情未解析到任何字段，原始字段：' + firstRawKeys); } catch (_) {}
    } else if (courses.length && sawMeta && !sawExamType && !_courseMetaKeyWarned) {
      _courseMetaKeyWarned = true;
      try { console.info('[URP++] 课程详情未解析到考试类型，原始字段：' + firstRawKeys); } catch (_) {}
    }
    return courses.filter((c) => {
      const k = [c.day, c.section, c.span, c.name, c.place, c.week].join('|');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  // ---- 清爽模式持久缓存（GM 存储，跨会话）：先读缓存立即渲染，后台拉新覆盖 ----
  const CLEAN_CACHE_KEY_PREFIX = 'urppp_clean_cache_';
  function cleanCacheRead(kind) {
    try {
      const raw = gmGetJson(CLEAN_CACHE_KEY_PREFIX + kind, null);
      if (!raw || typeof raw !== 'object' || !('data' in raw)) return null;
      if (raw.v !== URPPP_VERSION) return null; // 版本变更时废弃旧缓存（数据结构可能变）
      if (raw.s !== CLEAN_CACHE_SCHEMA) return null; // 数据结构变更时废弃旧缓存
      return raw;
    } catch (_) { return null; }
  }
  function cleanCacheWrite(kind, data) {
    try { gmSetJson(CLEAN_CACHE_KEY_PREFIX + kind, { v: URPPP_VERSION, s: CLEAN_CACHE_SCHEMA, ts: Date.now(), data }); } catch (_) {}
  }
  function cleanCacheLog(...args) {
    try { console.log('[URP++ cache]', ...args); } catch (_) {}
  }
  // 判定拉取结果是否有效（有真实数据）；无效（错误/空态）不写缓存，避免错误态污染
  // 按数据类型分派：profile 看 name，roomcat 看数组非空，课表看 courses，成绩看 passing/schemes
  function cleanCacheHasData(kind, d) {
    if (!d || typeof d !== 'object' || d.__empty || d.__error) return false;
    if (kind === 'profile') return !!(d.name && d.name !== '同学'); // 姓名解析失败时俽1载入兜底名，视为无效
    if (kind === 'roomcat') return Array.isArray(d) && d.length > 0;
    if (kind === 'applications') return Array.isArray(d) && d.length > 0;
    if (Array.isArray(d.courses) && d.courses.length) return true; // 课表
    const pc = d.passing &&
   d.passing[0] && Array.isArray(d.passing[0].courses) ? d.passing[0].courses.length : 0; // 成绩壳内真实课程数
    if (pc > 0) return true;
    if (Array.isArray(d.schemes) && d.schemes.some((s) => Array.isArray(s.courses) && s.courses.length)) return true;
    return false;
  }
  // 带缓存的加载器：缓存命中立即返回旧数据并触发一次渲染，随后拉新；拉新结果与缓存不同则覆盖写回并重渲染
  // onFresh(fresh)：后台拉新成功后的同步回调（把新数据写回 state 并触发重渲染）
  function withCleanCache(kind, loader, onFresh) {
    return async function loadWithCache(force) {
      const cached = force ? null : cleanCacheRead(kind);
      if (cached) {
        cleanCacheLog(kind, '命中缓存，先渲染旧数据（' + new Date(cached.ts).toLocaleString() + ' 保存）');
        // 缓存已经能撑起首屏：清爽启动的「渲染就绪」应该认它，而不是等后台拉新
        //（线上实测那条路径让遮罩等到 11.5 秒）。冷启动没有缓存时这个标记不会置，仍按原逻辑等数据。
        try { window.__urpppCleanCacheReady = true; } catch (_) {}
        // 后台静默拉新：完成后若数据变化则覆盖缓存并重渲染（SWR 单次加载内闭环，无时间窗口）
        Promise.resolve().then(async () => {
          try {
            const fresh = await loader();
            if (!cleanCacheHasData(kind, fresh)) { cleanCacheLog(kind, '后台拉取无有效数据，保留旧缓存:', fresh && fresh.error); return; }
            const changed = JSON.stringify(fresh) !== JSON.stringify(cached.data);
            cleanCacheLog(kind, changed ? '后台拉取完成，数据有更新，覆盖缓存' : '后台拉取完成，与缓存一致');
            if (changed) {
              cleanCacheWrite(kind, fresh);
              if (typeof onFresh === 'function') { try { onFresh(fresh); } catch (_) {} }
            }
          } catch (e) { cleanCacheLog(kind, '后台拉取异常，保留旧缓存:', e && e.message || e); }
        });
        return cached.data;
      }
      const fresh = await loader();
      if (cleanCacheHasData(kind, fresh)) { cleanCacheWrite(kind, fresh); cleanCacheLog(kind, '首次拉取成功，写入缓存'); }
      else cleanCacheLog(kind, '首次拉取无有效数据，不缓存:', fresh && fresh.error);
      return fresh;
    };
  }
  const loadScheduleCached = withCleanCache('schedule', loadSchedule, (fresh) => {
    // 后台拉到新课表：同步 state 并重渲染（保持用户锁定周次）
    try {
      if (getCleanState().schedule && !getCleanState().schedule.error) return; // state 已有可用数据（如用户已手动刷新），不覆盖
      getCleanState().schedule = fresh;
      scheduleCleanRender();
    } catch (_) {}
  });
  const loadScoresCached = withCleanCache('scores', (force) => force ? loadScores(true) : loadScores(false), (fresh) => {
    try {
      if (getCleanState().scores && !getCleanState().scores.error) return;
      getCleanState().scores = fresh;
      reconcileProfileAndScores();
      scheduleCleanRender();
    } catch (_) {}
  });
  // 个人资料（姓名/方案/绩点，变化极少）与教室目录（学期内稳定）同样持久缓存
  const loadProfileCached = withCleanCache('profile', async () => {
    const p = await loadProfile();
    // profile 无 error 字段：以姓名非空为有效判定
    return p && p.name ? p : { ...p, error: 'profile-empty' };
  }, (fresh) => {
    try {
      if (getCleanState().profile && getCleanState().profile.name) return;
      getCleanState().profile = fresh;
      reconcileProfileAndScores();
      scheduleCleanRender();
    } catch (_) {}
  });
  const loadRoomCatCached = withCleanCache('roomcat', async () => {
    try {
      const cat = await loadClassroomCatalog();
      if (Array.isArray(cat) && cat.length) return cat;
      return { __empty: true, error: 'empty-catalog' };
    } catch (e) { const msg = String(e && e.message || e); return { __error: msg, error: msg }; }
  }, (fresh) => {
    try {
      if (getCleanState().catalog && getCleanState().catalog.length) return;
      if (Array.isArray(fresh)) { getCleanState().catalog = fresh; scheduleCleanRender(); }
    } catch (_) {}
  });

  // 服务板块的申请类业务：数据在 POST /student/application/index/showApplication 里。
  // 页面自己的 #apply_body 是空的（内容全靠这个接口渲染），所以只能走接口。
  // 返回的是全部业务，parseApplicationJson 照站点自己的规则分「申请中」。
  const loadApplicationsCached = withCleanCache('applications', async () => {
    try {
      const raw = await fetchText('/student/application/index/showApplication', { method: 'POST' });
      const list = parseApplicationJson(raw);
      if (list.length) return list;
      return { __empty: true, error: 'apply-list-empty' };
    } catch (e) { const msg = String(e && e.message || e); return { __error: msg, error: msg }; }
  }, (fresh) => {
    try {
      if (!Array.isArray(fresh) || !fresh.length) return;
      getCleanState().applications = fresh;
      scheduleCleanRender();
    } catch (_) {}
  });

  function scheduleCultivationPlanCode(data) {
    const packs = (data && Array.isArray(data.xkxx)) ? data.xkxx : [];
    for (const pack of packs) {
      for (const course of Object.values(pack || {})) {
        if (!course || typeof course !== 'object') continue;
        const candidates = [
          course.programPlanNumber,
          course.executiveEducationPlanNumber,
          course.zxjxjhh,
          course.planNumber,
          course.id && (course.id.programPlanNumber || course.id.executiveEducationPlanNumber || course.id.zxjxjhh),
        ];
        for (const value of candidates) {
          const code = String(value || '').trim();
          if (/^\d{6,}$/.test(code)) return code;
        }
      }
    }
    return '';
  }

  async function loadSchedule() {
    try {
      // 优先 JSON（与页面 $.get 一致）
      const raw = await fetchText('/student/courseSelect/thisSemesterCurriculum/ajaxStudentSchedule/callback');
      let courses = [];
      let data = null;
      try {
        data = JSON.parse(raw);
        // 部分学期接口会带当前教学周
        const tw = Number(data && (data.jxzc || data.zc || data.currentWeek));
        // 注意：data.week 在教室接口里常是星期，不能当教学周
        if (tw >= 1 && tw <= 30) {
          const week = observeTermWeek(tw, true);
          if (!getCleanState().weekLocked) getCleanState().viewWeek = week;
        }
        courses = parseScheduleFromJson(data);
      } catch (_) {
        courses = parseScheduleFromDoc(parseHtml(raw));
      }
      if (!courses.length) {
        // 兜底：已渲染页的 DOM（用户若已打开过课表页）
        courses = parseScheduleFromDoc(document);
      }
      const exportData = data ? normalizeScheduleDataForPage(data, schedulePlanCodeFromData(data), 'clean') : null;
      const planCode = data ? scheduleCultivationPlanCode(data) : '';
      return { courses, exportData, planCode, rawOk: courses.length > 0, error: courses.length ? '' : '课表 JSON 无 timeAndPlaceList' };
    } catch (e) {
      try {
        const courses = parseScheduleFromDoc(document);
        if (courses.length) return { courses, rawOk: true, error: '' };
      } catch (_) {}
      return { courses: [], rawOk: false, error: String(e && e.message || e) };
    }
  }

  // ---- scores: index 壳 + $.get(callback) JSON ----
  function extractScoreCallback(html, hint) {
    const h = String(html || '');
    // var url = "/student/integratedQuery/scoreQuery/xxx/allPassingScores/callback";
    const re = new RegExp('url\\s*=\\s*["\']([^"\']*' + hint + '[^"\']*)["\']', 'i');
    const m = h.match(re);
    if (m && m[1]) return m[1];
    const re2 = new RegExp('(\\/student\\/integratedQuery\\/scoreQuery\\/[^"\'\\s]+' + hint + ')', 'i');
    const m2 = h.match(re2);
    return m2 ? m2[1] : '';
  }

  function parseScoreJson(data) {
    const groups = [];
    const lnList = (data && data.lnList) || [];
    lnList.forEach((ln) => {
      const title = ln.cjlx || ln.cjbh || ln.famc || ln.zxjxjhh || '成绩';
      const courses = [];
      (ln.cjList || []).forEach((cj) => {
        const name = cj.courseName || cj.englishCourseName || '';
        if (!name) return;
        // 展示分：优先百分制 cj / courseScore；等级 gradeName
        let score = cj.cj != null && cj.cj !== '' ? String(cj.cj) : '';
        if (!score && cj.courseScore != null) score = String(cj.courseScore);
        if (!score && cj.gradeName) score = String(cj.gradeName);
        if (!score && cj.zscj != null) score = String(cj.zscj);
        const attr = cj.courseAttributeName || cj.xkcsxmc || '';
        const credit = parseFloat(cj.credit) || 0;
        const code = (cj.id && (cj.id.courseNumber || cj.id.kch_zj)) || '';
        const seq = (cj.id && (cj.id.coureSequenceNumber || cj.id.courseSequenceNumber || cj.id.kxh)) || cj.classNo || '';
        const rawGpa = cj.gradePointScore != null ? Number(cj.gradePointScore) : null;
        const unevaluated = isUnevaluatedScore(score) || isUnevaluatedScore(cj.gradeName) || (rawGpa != null && rawGpa < 0);
        const displayScore = unevaluated ? '未评估' : score;
        courses.push({
          code,
          seq: String(seq || ''),
          name,
          attr,
          credit,
          score: displayScore,
          unevaluated,
          required: isRequiredAttr(attr),
          // 官方绩点：负值（-999）视为无效
          officialGpa: isValidOfficialGpa(rawGpa) ? rawGpa : null,
          evalUrl: ''
        });
      });
      if (courses.length) {
        groups.push({
          title: String(title).slice(0, 100),
          courses,
          summary: summarizeCourses(courses),
          meta: {
            zxf: ln.zxf, tgms: ln.tgms, zms: ln.zms, famc: ln.famc
          }
        });
      }
    });
    return groups;
  }

  async function loadScoreByIndex(indexPath, callbackHint) {
    const indexHtml = await fetchText(indexPath);
    // 先试壳内表（少数情况）
    let groups = parseScoreTables(parseHtml(indexHtml));
    if (groups.length) return groups;
    const cb = extractScoreCallback(indexHtml, callbackHint);
    if (!cb) return [];
    // 页面使用 $.get(url) —— 必须 GET JSON
    const raw = await fetchText(cb);
    try {
      const data = JSON.parse(raw);
      groups = parseScoreJson(data).map((g) => {
        g.summary = summarizeCourses(g.courses);
        return g;
      });
    } catch (_) {
      groups = parseScoreTables(parseHtml(raw));
    }
    return groups;
  }

  // 保留 HTML 表解析作兜底
  function parseScoreTables(doc) {
    const groups = [];
    doc.querySelectorAll('table').forEach((table) => {
      const headCells = Array.from((table.tHead && table.tHead.rows[0] ? table.tHead.rows[0].cells : (table.rows[0] && table.rows[0].cells) || []))
        .map((c) => (c.textContent || '').replace(/\s+/g, ''));
      if (!headCells.length) return;
      const headJoined = headCells.join('|');
      if (!/课程名/.test(headJoined) || !/成绩/.test(headJoined)) return;
      const idx = {
        code: headCells.findIndex((h) => h === '课程号'),
        name: headCells.findIndex((h) => h === '课程名'),
        attr: headCells.findIndex((h) => /课程属性|属性/.test(h)),
        credit: headCells.findIndex((h) => h === '学分'),
        score: headCells.findIndex((h) => h === '成绩')
      };
      if (idx.name < 0 || idx.score < 0) return;
      let title = '成绩';
      let el = table.previousElementSibling;
      for (let i = 0; i < 8 && el; i++, el = el.previousElementSibling) {
        if (/^H[1-4]$/.test(el.tagName) || (el.classList && el.classList.contains('header'))) {
          title = (el.textContent || '').replace(/\s+/g, ' ').trim();
          break;
        }
      }
      const courses = [];
      const rows = table.tBodies.length ? table.tBodies[0].rows : Array.from(table.rows).slice(1);
      Array.from(rows).forEach((tr) => {
        const tds = Array.from(tr.cells || tr.querySelectorAll('td'));
        if (tds.length < 4) return;
        const get = (i) => (i >= 0 && tds[i] ? (tds[i].textContent || '').replace(/\s+/g, ' ').trim() : '');
        const name = get(idx.name);
        const score = get(idx.score);
        if (!name || !score || /课程名|序号/.test(name)) return;
        const attr = get(idx.attr);
        const unevaluated = isUnevaluatedScore(score);
        courses.push({ code: get(idx.code), name, attr, credit: parseFloat(get(idx.credit)) || 0, score: unevaluated ? '未评估' : score, unevaluated, required: isRequiredAttr(attr), officialGpa: null, evalUrl: '' });
      });
      if (courses.length) groups.push({ title: title.slice(0, 100), courses, summary: summarizeCourses(courses) });
    });
    return groups;
  }

  function schemePlanName(group) {
    return cleanMajorPlanName((group && group.meta && group.meta.famc) || (group && group.title) || '');
  }

  function pickMajorSchemeIndex(schemes, majorPlan) {
    if (!schemes || !schemes.length) return 0;
    const plan = cleanMajorPlanName(majorPlan);
    // 1) 标题或接口 famc 含「培养方案」，且不是微专业/辅修。
    let idx = schemes.findIndex((group) => {
      const name = schemePlanName(group);
      return /培养方案/.test(name) && !/微专业|辅修|双学位/.test(name);
    });
    if (idx >= 0 && (!plan || schemePlanName(schemes[idx]).includes(plan.slice(0, 4)))) return idx;
    // 2) 与资料卡主修方案名匹配。
    if (plan) {
      idx = schemes.findIndex((group) => {
        const name = schemePlanName(group);
        return name.includes(plan.replace(/培养方案.*/, '培养方案'))
          || plan.includes(name.slice(0, 4))
          || name.includes(plan.slice(0, 4));
      });
      if (idx >= 0) return idx;
    }
    // 3) 课程数最多的非微专业。
    let best = 0, bestN = -1;
    schemes.forEach((group, i) => {
      if (/微专业|辅修/.test(schemePlanName(group))) return;
      const count = (group.courses || []).length;
      if (count > bestN) { bestN = count; best = i; }
    });
    return best;
  }

  async function loadEvaluationMap() {
    // 成绩「未评估」只认期末评教（flag=kt）。
    // 课堂及时评教（flag=ktjs）不影响成绩是否显示，不能用来打未评估标签。
    const map = {}; // courseNumber -> { ktid, kxh, kcm, done, url }
    try {
      const raw = await fetchText('/student/teachingAssessment/evaluation/queryAll', {
        method: 'POST',
        data: 'pageNum=1&pageSize=200&flag=kt',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest'
        }
      });
      let data;
      try { data = JSON.parse(raw); } catch (_) { data = null; }
      const recs = (data && data.data && data.data.records) || [];
      recs.forEach((r) => {
        const kch = String(r.KCH || '').trim();
        if (!kch) return;
        const done = String(r.SFPG) === '1';
        const ktid = String(r.KTID || '').trim();
        // 同一课程多条问卷：全部完成才算 done
        if (!map[kch]) {
          map[kch] = {
            ktid,
            kxh: String(r.KXH || ''),
            kcm: r.KCM || '',
            done,
            pending: done ? 0 : 1,
            total: 1,
            url: (!done && ktid)
              ? ('/student/teachingEvaluation/newEvaluation/evaluation/' + ktid)
              : '/student/teachingEvaluation/newEvaluation/index'
          };
          return;
        }
        map[kch].total += 1;
        if (!done) {
          map[kch].pending += 1;
          map[kch].done = false;
          if (ktid) {
            map[kch].ktid = ktid;
            map[kch].url = '/student/teachingEvaluation/newEvaluation/evaluation/' + ktid;
          }
        }
      });
      Object.keys(map).forEach((k) => {
        const it = map[k];
        it.done = !(it.pending > 0);
      });
    } catch (e) {
      console.warn('[URP++] evaluation map', e);
    }
    return map;
  }

  function hasDisplayableScore(c) {
    if (!c) return false;
    if (c.officialGpa != null && isValidOfficialGpa(c.officialGpa)) return true;
    const raw = c.score;
    if (raw == null || raw === '') return false;
    if (isUnevaluatedScore(raw)) return false;
    // 有可解析分数/等级，即视为成绩已出
    if (scoreToNumber(raw) != null) return true;
    if (scoreToGpa(raw) != null) return true;
    // 非空且不是“未评估”类文案，也当作已有展示成绩
    return !/未评估|未评教|待评估|待评教/.test(String(raw));
  }

  function attachEvaluationLinks(scorePack, evalMap) {
    if (!scorePack || !evalMap) return scorePack;
    const apply = (courses) => (courses || []).forEach((c) => {
      if (!c || !c.code) return;
      const hit = evalMap[c.code];
      if (!hit) return;

      // 成绩接口已给出有效成绩时：不再标未评估（期末评教完成后成绩会放出）
      if (hasDisplayableScore(c)) {
        c.unevaluated = false;
        // 若期末评教仍未完成，仅保留跳转入口，不改分数展示
        if (!hit.done) c.evalUrl = hit.url || '/student/teachingEvaluation/newEvaluation/index';
        else c.evalUrl = c.evalUrl || '';
        return;
      }

      // 无有效成绩 + 期末评教未完成：标未评估并可跳转
      if (!hit.done) {
        c.unevaluated = true;
        c.evalUrl = hit.url || '/student/teachingEvaluation/newEvaluation/index';
        if (!c.score || c.score === '' || isUnevaluatedScore(c.score)) c.score = '未评估';
      }
    });
    (scorePack.passing || []).forEach((g) => apply(g.courses));
    (scorePack.schemes || []).forEach((g) => apply(g.courses));
    return scorePack;
  }

  function refreshScoreSummaries(scorePack) {
    if (!scorePack) return scorePack;
    if (scorePack.passing && scorePack.passing[0]) {
      scorePack.passing[0].summary = summarizeCourses(scorePack.passing[0].courses);
    }
    scorePack.schemes = (scorePack.schemes || []).map((group) => {
      group.summary = summarizeCourses(group.courses);
      return group;
    });
    return scorePack;
  }

  async function enrichScoresWithEvaluation(scorePack) {
    if (!scorePack || scorePack.evaluationLoading) return scorePack;
    scorePack.evaluationLoading = true;
    try {
      const evalMap = await loadEvaluationMap();
      attachEvaluationLinks(scorePack, evalMap);
      scorePack.evalMap = evalMap;
      scorePack.evaluationReady = true;
      return refreshScoreSummaries(scorePack);
    } finally {
      scorePack.evaluationLoading = false;
    }
  }

  function reconcileProfileAndScores() {
    if (!getCleanState().scores || !getCleanState().scores.schemes) return;
    const schemes = getCleanState().scores.schemes;
    const majorPlan = getCleanState().profile && getCleanState().profile.majorPlan;
    const majorIdx = pickMajorSchemeIndex(schemes, majorPlan);
    getCleanState().scores.majorIdx = majorIdx;
    if (!getCleanState()._schemeUserSelected) {
      getCleanState().activeSchemeIdx = majorIdx;
      getCleanState()._schemeInited = true;
    }

    const scheme = schemes[majorIdx];
    if (!scheme || !getCleanState().profile) return;
    const plan = schemePlanName(scheme);
    const currentPlan = cleanMajorPlanName(getCleanState().profile.majorPlan);
    if (/培养方案|教学计划/.test(plan)
      && (!/培养方案|教学计划/.test(currentPlan) || currentPlan === '主修方案')) {
      getCleanState().profile.majorPlan = plan;
    }

    const summary = scheme.summary || {};
    const requiredCredit = Number(summary.requiredCredit);
    const requiredGpa = Number(summary.requiredGpa);
    const currentGpa = Number(getCleanState().profile.majorGpa);
    if (requiredCredit > 0 && Number.isFinite(requiredGpa) && requiredGpa >= 0 && requiredGpa <= 5
      && (!Number.isFinite(currentGpa) || currentGpa <= 0)) {
      getCleanState().profile.majorGpa = String(round2(requiredGpa));
    }
  }

  // 成绩数据内存缓存：同一页面生命周期内复用，避免清爽模式/成绩分析重复拉 4 次接口；force 强制重拉
  let cachedScorePack = null;
  async function loadScores(force) {
    if (force) cachedScorePack = null;
    if (cachedScorePack && !cachedScorePack.error) return cachedScorePack;
    cachedScorePack = await loadScoresImpl();
    return cachedScorePack;
  }

  async function loadScoresImpl() {
    const out = {
      passing: [], schemes: [], error: '', majorIdx: 0,
      evaluationReady: false, evaluationLoading: false
    };
    try {
      const [passGroups, schemeGroups] = await Promise.all([
        loadScoreByIndex('/student/integratedQuery/scoreQuery/allPassingScores/index', 'allPassingScores/callback'),
        loadScoreByIndex('/student/integratedQuery/scoreQuery/schemeScores/index', 'schemeScores/callback')
      ]);
      const allPass = [];
      passGroups.forEach((group) => group.courses.forEach((course) => {
        allPass.push(Object.assign({ term: group.title }, course));
      }));
      out.passing = [{
        title: '全部及格成绩',
        courses: allPass,
        summary: summarizeCourses(allPass),
        groups: passGroups
      }];
      out.schemes = schemeGroups;
      if (!out.schemes.length && allPass.length) {
        out.schemes = [{ title: '方案成绩', courses: allPass, summary: summarizeCourses(allPass) }];
      }
      refreshScoreSummaries(out);
      out.majorIdx = pickMajorSchemeIndex(out.schemes, getCleanState().profile && getCleanState().profile.majorPlan);
      if (!allPass.length && !out.schemes.length) out.error = '成绩 callback 无数据';
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  }

  // ---- classroom: 页面内嵌 xqList/jxlList JSON，再拼路径 ----
  function parseJsonArrayLoose(raw) {
    if (!raw) return [];
    let s = String(raw).trim();
    if (!s) return [];
    // 处理 HTML entity / 多余引号
    s = s.replace(/^['"]|['"]$/g, '');
    try { return JSON.parse(s); } catch (_) {}
    try { return JSON.parse(s.replace(/&quot;/g, '"').replace(/&#34;/g, '"')); } catch (_) {}
    return [];
  }

  function extractBalancedArray(html, needle) {
    const i = html.indexOf(needle);
    if (i < 0) return '';
    const start = html.indexOf('[', i);
    if (start < 0) return '';
    let depth = 0;
    for (let k = start; k < html.length && k < start + 300000; k++) {
      const ch = html[k];
      if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) return html.slice(start, k + 1);
      }
    }
    return '';
  }

  async function loadClassroomCatalog() {
    const html = await fetchText('/student/teachingResources/classroomUseStatus/index');
    // 会话失效时会回到登录页
    if (/欢迎登录|name=["']j_username["']|loginEn/i.test(html) && !/jxlList|teachingBuildingName|classroomUseStatus/i.test(html)) {
      throw new Error('登录已失效，请刷新页面后重试');
    }
    let xqList = [];
    let jxlList = [];
    try {
      // 1) hidden input value
      const xqVal = (html.match(/id=["']xqList["'][^>]*value=["']([^"']*)["']/i) || html.match(/name=["']xqList["'][^>]*value=["']([^"']*)["']/i) || [])[1];
      const jxlVal = (html.match(/id=["']jxlList["'][^>]*value=["']([^"']*)["']/i) || html.match(/name=["']jxlList["'][^>]*value=["']([^"']*)["']/i) || [])[1];
      if (xqVal) xqList = parseJsonArrayLoose(xqVal);
      if (jxlVal) jxlList = parseJsonArrayLoose(jxlVal);

      // 2) JS 赋值：xqList = [...] / jxlList = [...]
      if (!xqList.length) {
        const xqM = html.match(/(?:var\s+)?xqList\s*=\s*(\[[\s\S]*?\])\s*;/);
        if (xqM) xqList = parseJsonArrayLoose(xqM[1]);
      }
      if (!jxlList.length) {
        const jxlM = html.match(/(?:var\s+)?jxlList\s*=\s*(\[[\s\S]*?\])\s*;/);
        if (jxlM) jxlList = parseJsonArrayLoose(jxlM[1]);
      }

      // 3) JSON.parse($("#jxlList").val()) 场景：值在 input
      if (!jxlList.length) {
        const bal = extractBalancedArray(html, 'teachingBuildingName');
        if (bal) jxlList = parseJsonArrayLoose(bal);
      }
      if (!xqList.length) {
        const bal = extractBalancedArray(html, 'campusName');
        if (bal) xqList = parseJsonArrayLoose(bal);
      }
    } catch (e) {
      console.warn('[URP++] classroom json parse', e);
    }

    // 4) 兜底：教室课表接口 teachingBuildingJson
    if (!jxlList.length) {
      const campuses = [
        { campusNumber: '01', campusName: '望江' },
        { campusNumber: '02', campusName: '华西' },
        { campusNumber: '03', campusName: '江安' }
      ];
      xqList = campuses;
      const all = [];
      for (const c of campuses) {
        try {
          const raw = await fetchText('/student/teachingResources/classroomCurriculum/' + c.campusNumber + '/teachingBuildingJson');
          const arr = parseJsonArrayLoose(raw);
          arr.forEach((b) => {
            all.push({
              id: {
                campusNumber: c.campusNumber,
                teachingBuildingNumber: String((b.id && b.id.teachingBuildingNumber) || b.teachingBuildingNumber || '')
              },
              teachingBuildingName: b.teachingBuildingName || b.name || ''
            });
          });
        } catch (e) {
          console.warn('[URP++] building json', c.campusNumber, e);
        }
      }
      jxlList = all;
    }

    // campus map
    if (!xqList.length) {
      xqList = [
        { campusNumber: '01', campusName: '望江' },
        { campusNumber: '02', campusName: '华西' },
        { campusNumber: '03', campusName: '江安' }
      ];
    }
    const groups = xqList.map((xq) => ({
      campus: xq.campusName || xq.campusNumber,
      campusNumber: String(xq.campusNumber || (xq.id && xq.id.campusNumber) || ''),
      buildings: []
    }));
    jxlList.forEach((j) => {
      const cn = String((j.id && j.id.campusNumber) || j.campusNumber || '');
      const bn = String((j.id && j.id.teachingBuildingNumber) || j.teachingBuildingNumber || '');
      const name = j.teachingBuildingName || j.name || bn;
      if (!cn || !bn || !name) return;
      let g = groups.find((x) => x.campusNumber === cn);
      if (!g) {
        g = { campus: cn, campusNumber: cn, buildings: [] };
        groups.push(g);
      }
      const path = '/student/teachingResources/classroomUseStatus/' +
        cn + '/' + bn + '/' +
        encodeURI(encodeURI(g.campus || cn)) + '/' +
        encodeURI(encodeURI(name));
      g.buildings.push({ name, path, campusNumber: cn, buildingNumber: bn });
    });
    const out = groups.filter((g) => g.buildings.length);
    if (!out.length) throw new Error('未解析到教学楼，请刷新后重试');
    return out;
  }

  function occupancyTypeLabel(ct) {
    // 站点 classroomStatusLayout 着色：
    // 06 有课(#7be0f6) 07 考试(#fbb9e1) 14 实验(#f5f67b) room 借用(#90feaa)
    const mod = String((ct && ct.occupancymoduleId) || '');
    const map = { '06': '有课', '07': '考试', '14': '实验', 'room': '借用' };
    if (map[mod]) return map[mod];
    if (ct && ct.remark) {
      const r = String(ct.remark).trim();
      if (r) return r;
    }
    return '占用';
  }
  function occupancyReason(ct) {
    if (ct && ct.contentName) return String(ct.contentName).trim();
    if (ct && ct.remark) {
      const r = String(ct.remark).trim();
      if (r) return r;
    }
    return occupancyTypeLabel(ct);
  }

  // 教室课表会话缓存：同教室同方案学期内稳定，切换日期/重进楼栋不重复拉取
  const roomCurriculumCache = new Map();
  async function fetchClassroomCurriculum(planNumber, campusNumber, buildingNumber, classroomNumber) {
    const ck = planNumber + '/' + campusNumber + '/' + buildingNumber + '/' + classroomNumber;
    if (roomCurriculumCache.has(ck)) return roomCurriculumCache.get(ck);
    const q = new URLSearchParams({
      planNumber: String(planNumber || ''),
      campusNumber: String(campusNumber || ''),
      teachingBuildingNumber: String(buildingNumber || ''),
      classroomNumber: String(classroomNumber || '')
    });
    const raw = await fetchText('/student/teachingResources/classroomCurriculum/searchCurriculum/callback?' + q.toString());
    try {
      const data = JSON.parse(raw);
      let out;
      if (Array.isArray(data)) {
        out = (data.length && Array.isArray(data[0])) ? data[0] : data.filter((x) => x && typeof x === 'object' && (x.kcm || (x.id && x.id.kch)));
      } else if (data && Array.isArray(data.list)) {
        out = data.list;
      } else {
        out = [];
      }
      roomCurriculumCache.set(ck, out);
      return out;
    } catch (_) {
      return [];
    }
  }

  function matchCurriculumCourse(courses, slotMeta, jxzc) {
    const list = courses || [];
    const xq = Number(slotMeta.xq) || 0;
    const start = Number(slotMeta.start) || 0;
    const week = Number(jxzc) || 0;
    const hits = [];
    list.forEach((c) => {
      const id = c.id || {};
      const cxq = Number(id.skxq != null ? id.skxq : c.skxq) || 0;
      const skjc = Number(id.skjc != null ? id.skjc : c.skjc) || 0;
      const cxjc = Math.max(1, Number(c.cxjc) || 1);
      const skzc = id.skzc || c.skzc || '';
      if (xq && cxq && xq !== cxq) return;
      if (start && (start < skjc || start >= skjc + cxjc)) return;
      if (week && skzc && !weekBitmapActive(skzc, week)) return;
      hits.push(c);
    });
    if (!hits.length) return null;
    hits.sort((a, b) => {
      const aw = weekBitmapActive((a.id && a.id.skzc) || a.skzc, week) ? 0 : 1;
      const bw = weekBitmapActive((b.id && b.id.skzc) || b.skzc, week) ? 0 : 1;
      return aw - bw;
    });
    return hits[0];
  }

  async function enrichOccupancyWithCurriculum(pack, building, planNumber) {
    if (!pack || !pack.rooms || !pack.rooms.length) return pack;
    const xqh = String(building.campusNumber || '');
    const jxlh = String(building.buildingNumber || '');
    const plan = planNumber || pack.planNumber || '';
    if (!xqh || !jxlh || !plan) return pack;
    const busyRooms = pack.rooms.filter((r) => (r.slots || []).some((s) => s.busy));
    const cache = {};
    const queue = async (roomName) => {
      if (cache[roomName]) return cache[roomName];
      try {
        cache[roomName] = await fetchClassroomCurriculum(plan, xqh, jxlh, roomName);
      } catch (_) {
        cache[roomName] = [];
      }
      return cache[roomName];
    };
    const concurrency = 6;
    let idx = 0;
    const workers = new Array(Math.min(concurrency, Math.max(busyRooms.length, 1))).fill(0).map(async () => {
      while (idx < busyRooms.length) {
        const i = idx++;
        const room = busyRooms[i];
        const courses = await queue(room.name);
        (room.slots || []).forEach((slot) => {
          if (!slot.busy) return;
          const meta = {
            xq: (slot.detail && slot.detail.xq) || slot.xq || 0,
            start: slot.section,
            week: pack.jxzc
          };
          if (slot.detail && slot.detail.xq != null) meta.xq = slot.detail.xq;
          const hit = matchCurriculumCourse(courses, meta, pack.jxzc);
          if (hit && hit.kcm) {
            const content = String(hit.kcm).trim();
            slot.contentName = content;
            slot.reason = content;
            slot.displayChar = firstContentChar(content);
            if (slot.detail) {
              slot.detail.contentName = content;
              slot.detail.reason = content;
              slot.detail.teacher = hit.jsm || '';
              slot.detail.weeks = hit.zcsm || '';
              slot.detail.courseNo = (hit.id && hit.id.kch) || '';
              slot.detail.typeLabel = occupancyTypeLabel({ occupancymoduleId: slot.module });
            }
          } else {
            slot.displayChar = firstContentChar(slot.reason || '占用');
            if (slot.detail) slot.detail.typeLabel = occupancyTypeLabel({ occupancymoduleId: slot.module });
          }
        });
      }
    });
    await Promise.all(workers);
    return pack;
  }

  function occupancyKindClass(reason) {
    if (reason === '有课') return 'kind-course';
    if (reason === '考试') return 'kind-exam';
    if (reason === '实验') return 'kind-lab';
    if (reason === '借用') return 'kind-borrow';
    return 'kind-busy';
  }

  const occupancyCache = new Map(); // 楼栋占用会话缓存 key: xqh/jxlh/date

  async function loadBuildingOccupancy(building) {
    // building: {path, campusNumber, buildingNumber, name} or legacy path string
    let xqh = '', jxlh = '', name = '', pagePath = '';
    if (building && typeof building === 'object') {
      xqh = String(building.campusNumber || '');
      jxlh = String(building.buildingNumber || '');
      name = building.name || '';
      pagePath = building.path || '';
    } else {
      pagePath = String(building || '');
      const m = pagePath.match(/classroomUseStatus\/(\d+)\/(\d+)\//);
      if (m) { xqh = m[1]; jxlh = m[2]; }
    }
    if (!xqh || !jxlh) throw new Error('缺少校区/楼栋编号');
    const offset = Number(building && building.dateOffset != null ? building.dateOffset : getCleanState().roomDateOffset) || 0;
    const date = formatLocalDate(addDays(new Date(), offset));
    // 会话内缓存：同楼同日期复用（切换日期/返回列表再进来不重复拉取）
    const occCacheKey = xqh + '/' + jxlh + '/' + date;
    if (occupancyCache.has(occCacheKey)) return occupancyCache.get(occCacheKey);
    // 与页面 $("#searchCondition").serialize() 对齐
    const body = 'xqh=' + encodeURIComponent(xqh)
      + '&jxlh=' + encodeURIComponent(jxlh)
      + '&jslx=&jasm=&zwFrom=&zwTo=&searchDate=' + encodeURIComponent(date);
    const raw = await new Promise((resolve, reject) => {
      const full = absUrl('/student/teachingResources/classroomUseStatus/jasInfo');
      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: 'POST', url: full, data: body, withCredentials: true,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'X-Requested-With': 'XMLHttpRequest'
          },
          onload: (r) => r.status >= 200 && r.status < 400 ? resolve(r.responseText || '') : reject(new Error('HTTP ' + r.status)),
          onerror: () => reject(new Error('network'))
        });
      } else {
        fetch(full, { method: 'POST', credentials: 'include', headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest'
        }, body }).then(r => r.text()).then(resolve).catch(reject);
      }
    });
    let data;
    try { data = JSON.parse(raw); } catch (_) { throw new Error('jasInfo 非 JSON'); }
    const rooms = (data.classrooms || []).map((c) => {
      const rname = c.classroomName || (c.id && c.id.classroomNumber) || '';
      const seats = c.placeNum || '';
      const type = c.remark || '';
      const slots = [];
      for (let s = 1; s <= 12; s++) slots.push({ section: s, busy: false });
      return { name: rname, seats, type, slots, map: {} };
    });
    const byName = {};
    rooms.forEach((r) => { byName[r.name] = r; });
    (data.classroomTime || []).forEach((ct) => {
      const id = ct.id || {};
      const rname = id.classroomNumber || '';
      const start = Number(id.sessionstart) || 1;
      const cont = Math.max(1, Number(ct.continuingsession) || 1);
      const room = byName[rname];
      if (!room) return;
      const typeLabel = occupancyTypeLabel(ct);
      const reason = occupancyReason(ct);
      for (let s = start; s < start + cont && s <= 12; s++) {
        const slot = room.slots.find((x) => x.section === s);
        if (slot) {
          slot.busy = true;
          slot.kind = ct.timestatenumber || ct.occupancymoduleId || '';
          slot.module = ct.occupancymoduleId || '';
          slot.reason = reason;
          slot.typeLabel = typeLabel;
          slot.displayChar = firstContentChar(reason);
          slot.xq = id.xq;
          slot.weekBitmap = id.week || '';
          slot.detail = {
            room: rname,
            section: s,
            start,
            span: cont,
            reason,
            typeLabel,
            week: id.week || '',
            xq: id.xq || '',
            state: ct.timestatenumber || '',
            module: ct.occupancymoduleId || ''
          };
        }
      }
    });
    let plan = '';
    try {
      const rawPlan = data.jhZxjxjhb;
      if (typeof rawPlan === 'string' && /\d{4}-\d{4}-\d-\d/.test(rawPlan)) plan = rawPlan;
      else if (rawPlan && typeof rawPlan === 'object') {
        plan = String(rawPlan.zxjxjhh || rawPlan.jhxnxq || rawPlan.executiveEducationPlanNumber || rawPlan.planNumber || '');
      }
    } catch (_) {}
    if (!plan && data.classrooms && data.classrooms[0] && data.classrooms[0].id) {
      plan = data.classrooms[0].id.executiveEducationPlanNumber || '';
    }
    if (data.jxzc != null && Number(data.jxzc) >= 1) {
      const week = observeTermWeek(Number(data.jxzc), true);
      if (!getCleanState().weekLocked) getCleanState().viewWeek = week;
    }
    const weekNames = ['日', '一', '二', '三', '四', '五', '六'];
    const dObj = parseLocalDate(data.date || date) || addDays(new Date(), offset);
    const weekday = data.week != null ? Number(data.week) : dObj.getDay();
    const dayTag = offset === 1 ? '明天' : (offset === 2 ? '后天' : '今天');
    const result = {
      rooms,
      dateLabel: (data.date || date) + '（周' + (weekNames[weekday] || weekday) + ' · ' + dayTag + '）',
      jxzc: data.jxzc,
      planNumber: plan,
      week: data.week != null ? data.week : weekday,
      searchDate: data.date || date,
      dateOffset: offset
    };
    occupancyCache.set(occCacheKey, result);
    return result;
  }

  function addDays(base, days) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    d.setDate(d.getDate() + (Number(days) || 0));
    return d;
  }
  function formatLocalDate(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function parseLocalDate(str) {
    const m = String(str || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }


  return {
    loadProfile,
    DAY_NAMES,
    calendarTermInfo,
    rememberTermWeek,
    readRememberedTermWeek,
    getCurrentWeekNumber,
    calVacation,
    syncFestiveDecor,
    setCalendarPhase,
    getCalendarPhase,
    getViewWeekNumber,
    ensureTermWeekResolved,
    inferMaxWeek,
    weekBitActive,
    courseColor,
    loadScheduleCached,
    loadScoresCached,
    loadProfileCached,
    loadRoomCatCached,
    loadApplicationsCached,
    loadSchedule,
    enrichScoresWithEvaluation,
    reconcileProfileAndScores,
    loadScores,
    loadClassroomCatalog,
    occupancyTypeLabel,
    enrichOccupancyWithCurriculum,
    occupancyKindClass,
    loadBuildingOccupancy,
  };
}
