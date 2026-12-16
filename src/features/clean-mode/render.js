import { calendarSummaryHtml, calendarSummaryCompactHtml } from '../interactive-calendar/index.js';
import { loadRoomFinderCampus, loadRoomFavorites, personalBusyMap, personalGapRanges } from './room-finder.js';
import { loadGpaTargetSettings } from '../score-analysis/gpa-target.js';

export function createCleanModeRenderer({ state, deps }) {
  let cleanRenderFrame = 0;

  // 清爽模式图表配色：跟随全局主题 token
  const SA_PALETTE = {
    gpaLine: 'var(--primary)',
    scoreLine: 'var(--text-secondary)',
    credit: 'var(--primary)',
    primary: 'var(--primary)',
  };

  function metricHtml(summary, scope) {
    const s = summary || deps.summarizeCourses([]);
    const items = [
      ['TotalCredit', '总学分', s.totalCredit],
      ['AvgScore', '平均成绩', s.avgScore],
      ['AvgGpa', '平均绩点', s.avgGpa],
      ['RequiredCredit', '必修学分', s.requiredCredit],
      ['RequiredAvg', '必修平均', s.requiredAvg],
      ['RequiredGpa', '必修绩点', s.requiredGpa],
    ];
    return `<div class="uc-metrics">${items.map(([suffix, label, value]) => {
      const field = deps.classifyPrivacyLabel(label) || 'grade';
      const editKey = scope && deps.DIRECT_EDIT_LABELS[scope + suffix] ? ` data-urppp-edit-key="${scope + suffix}"` : '';
      return `<div class="uc-metric"><em>${label}</em><b data-urppp-private="${field}"${editKey}>${value}</b></div>`;
    }).join('')}</div>`;
  }

  // 清爽模式成绩分析：仅学期趋势 + 成绩分段两张图
  function analysisHtml() {
    const scorePack = state.scores;
    if (!scorePack || scorePack.error) {
      return `<div class="uc-sa-empty">${deps.escapeHtml((scorePack && scorePack.error) || '暂无成绩数据')}</div>`;
    }
    let analysis = null;
    try { analysis = deps.analyzeScores({ scorePack, profile: state.profile }); } catch (_) { /* ignore */ }
    if (!analysis || analysis.empty) {
      return '<div class="uc-sa-empty">暂无可用成绩数据，请先查询成绩后再试。</div>';
    }
    const chartLayout = typeof deps.scoreChartLayout === 'function' ? deps.scoreChartLayout() : null;
    const targetGpa = loadGpaTargetSettings().targetGpa;
    return `<div class="uc-sa-charts">
      <div class="uc-sa-chart-card"><h5>学期趋势</h5><div class="uc-sa-chart-scroll">${deps.trendChartSvg({ trend: analysis.trend, palette: deps.scoreChartPalette || SA_PALETTE, layout: chartLayout, targetGpa })}</div></div>
      <div class="uc-sa-chart-card"><h5>成绩分段分布</h5><div class="uc-sa-chart-scroll">${deps.bandsChartSvg({ bands: analysis.bands, palette: deps.scoreChartPalette || SA_PALETTE, layout: chartLayout })}</div></div>
    </div>
    <div class="uc-sa-more-row"><a class="uc-sa-more" data-href="/student/integratedQuery/scoreQuery/allPassingScores/index?urppp=sa">点击此处跳转到详细分析界面 →</a></div>`;
  }

  function newScoresBannerHtml() {
    const diff = state.newScores;
    if (!diff || !Array.isArray(diff.all) || !diff.all.length) return '';
    if (!diff.forced && typeof deps.isScoreAlertEnabled === 'function' && !deps.isScoreAlertEnabled()) return '';
    // 只展示出分科目名，不直接暴露具体分数
    const preview = diff.all.slice(0, 3).map((item) => deps.escapeHtml(item.name)).join(' · ');
    const more = diff.all.length > 3 ? ` 等 ${diff.all.length} 门` : '';
    return `<div class="uc-new-scores-bar" role="status">
      <div class="uc-new-scores-txt"><span class="uc-new-badge">新出分</span><span>${preview}${more}</span></div>
      <div class="uc-new-scores-ops">
        <button type="button" class="uc-btn" data-score="passing">查看</button>
        <button type="button" class="uc-btn" data-action="dismiss-new-scores">知道了</button>
      </div>
    </div>`;
  }

  // 成绩总览卡：标题位 tab（参考设置界面）。tab 模式标题栏为「成绩总览 | 成绩分析」，
  // direct 模式标题为「成绩总览」且分析与总览同屏。返回整卡内容（标题 + 正文）。
  function scoreSectionHtml(scoreBody) {
    const direct = !!deps.isCleanAnalysisDirect();
    const activeAnalysis = state.scoreAnalysisTab === 'analysis';
    const banner = newScoresBannerHtml();
    if (direct) {
      return `<div class="uc-hd"><span>成绩总览</span><span class="uc-sub">点击查看明细</span></div>
  <div class="uc-bd">
    ${banner}
    <div class="uc-sa-pane">${scoreBody}</div>
    <div class="uc-sa-pane uc-sa-pane-analysis">${analysisHtml()}</div>
  </div>`;
    }
    return `<div class="uc-hd uc-hd-tabs" role="tablist">
    <button type="button" class="uc-sa-tab${activeAnalysis ? '' : ' ac'}" data-sa-tab="overview">成绩总览</button>
    <button type="button" class="uc-sa-tab${activeAnalysis ? ' ac' : ''}" data-sa-tab="analysis">成绩分析</button>
  </div>
  <div class="uc-bd">
    ${banner}
    <div class="uc-sa-pane"${activeAnalysis ? ' hidden' : ''}>${scoreBody}</div>
    <div class="uc-sa-pane uc-sa-pane-analysis"${activeAnalysis ? '' : ' hidden'}>${analysisHtml()}</div>
  </div>`;
  }

  function getScheduleRowHeight() {
    try {
      if (window.matchMedia && window.matchMedia('(max-width:900px)').matches) return 40;
    } catch (_) { /* ignore */ }
    return 52;
  }

  function renderScheduleBoard(courses, weekNoOverride) {
    const weekNo = weekNoOverride || deps.getViewWeekNumber();
    const ROW = getScheduleRowHeight();
    const list = (courses || []).map((c) => Object.assign({}, c, {
      thisWeek: deps.weekBitActive(c.classWeek, weekNo) || (!c.classWeek && String(c.week || '').indexOf(String(weekNo)) >= 0),
      span: Math.max(1, c.span || 1),
      color: c.color || deps.courseColor(c.name),
    }));
    // group by day+startSection
    const byStart = {};
    list.forEach((c) => {
      const key = c.day + '_' + c.section;
      (byStart[key] || (byStart[key] = [])).push(c);
    });
    let html = `<div class="uc-week" data-urppp-private="schedule" data-week="${weekNo}" data-row="${ROW}">`;
    html += '<div class="uc-week-head"><div class="h"></div>';
    for (let d = 0; d < 7; d++) html += `<div class="h">${deps.DAY_NAMES[d]}</div>`;
    html += '</div><div class="uc-week-body">';
    html += '<div class="uc-sec-col">';
    for (let section = 1; section <= 12; section++) html += `<div class="s">${section}</div>`;
    html += '</div>';
    for (let d = 0; d < 7; d++) {
      html += `<div class="uc-day-col" data-day="${d}">`;
      for (let section = 1; section <= 12; section++) {
        html += `<div class="uc-grid-cell" data-sec="${section}" style="--uc-sec:${section - 1}"></div>`;
      }
      html += '<div class="uc-part-line" style="--uc-part:4"></div>';
      html += '<div class="uc-part-line" style="--uc-part:9"></div>';
      for (let section = 1; section <= 12; section++) {
        const starters = (byStart[d + '_' + section] || []).slice().sort((a, b) => {
          if (a.thisWeek !== b.thisWeek) return (b.thisWeek ? 1 : 0) - (a.thisWeek ? 1 : 0);
          return (b.span || 1) - (a.span || 1);
        });
        if (!starters.length) continue;
        const weekOnes = starters.filter((c) => c.thisWeek);
        const primary = weekOnes[0] || starters[0];
        const rest = starters.filter((c) => c !== primary);
        const span = primary.span;
        const z = primary.thisWeek ? 8 : 2;
        const style = primary.thisWeek
          ? `--uc-course-color:${primary.color};--uc-sec:${section - 1};--uc-span:${span};z-index:${z};background:${primary.color}26;border-color:${primary.color}80`
          : `--uc-course-color:${primary.color};--uc-sec:${section - 1};--uc-span:${span};z-index:${z};background:color-mix(in srgb,${primary.color} 8%,var(--input-bg));border-color:var(--border);opacity:.48`;
        const badge = rest.length ? `<span class="uc-badge">+${rest.length}</span>` : '';
        const payload = deps.escapeHtml(JSON.stringify({
          name: primary.name, teacher: primary.teacher, place: primary.place, week: primary.week,
          day: primary.day, section: primary.section, span: primary.span, thisWeek: primary.thisWeek,
          code: primary.code || '', sequence: primary.sequence || '', credit: primary.credit || 0,
          attribute: primary.attribute || '', category: primary.category || '',
          examType: primary.examType || '',
          others: rest.map((r) => ({ name: r.name, teacher: r.teacher, place: r.place, week: r.week, thisWeek: r.thisWeek, section: r.section, span: r.span, code: r.code || '', credit: r.credit || 0 })),
        }));
        html += `<div class="uc-lesson${primary.thisWeek ? '' : ' is-fade'}" style="${style}" data-course='${payload}'>
          <b>${deps.escapeHtml(primary.name)}</b>
          <i>${deps.escapeHtml([primary.place, primary.week].filter(Boolean).join(' · '))}</i>
          ${badge}
        </div>`;
      }
      html += '</div>';
    }
    html += '</div></div>';
    return html;
  }

  /** 假期状态覆盖遮罩（仅第 0 周显示，切到其他周自动消失）：寒暑假→SVG+文案，春节→彩蛋 */
  function vacationMark() {
    try {
      // 课表加载中时先不盖遮罩，等加载完成再显示
      if (state.loading && state.loading.schedule) return '';
      const vac = deps.calVacation ? deps.calVacation() : 'term';
      if (vac === 'term') return '';
      if (deps.getViewWeekNumber() !== 0) return '';
      const META = {
        summer: {
          title: '放暑假啦~', sub: '课表先歇一歇，好好享受生活',
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
        },
        winter: {
          title: '放寒假啦~', sub: '课表先歇一歇，好好享受生活',
          svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h20"/><path d="M12 2v20"/><path d="M20 16l-4-4 4-4"/><path d="M4 8l4 4-4 4"/><path d="M16 4l-4 4-4-4"/><path d="M8 20l4-4 4 4"/></svg>',
        },
        springfestival: {
          title: '春节快乐！', sub: '',
          svg: '<svg viewBox="0 0 72 72"><rect x="16" y="16" width="40" height="40" rx="7" fill="#b71c1c" stroke="#f5b301" stroke-width="2.4" transform="rotate(45 36 36)"/><path d="M36 16v40M16 36h40" stroke="#f5b301" stroke-width="1" opacity=".5"/><path d="M24 24l24 24M48 24L24 48" stroke="#f5b301" stroke-width="1" opacity=".35"/><text x="36" y="47" text-anchor="middle" font-size="30" font-weight="900" fill="#ffd54f" font-family="Noto Serif SC,STKaiti,KaiTi,serif" transform="rotate(180 36 36)">福</text></svg>',
          couplet: {
            scroll: '万象纳祥',
            right: '望江听雨华西看杏海纳百川享人间烟火',
            left: '江安漫步眉山泛舟有容乃大过锦绣新年',
          },
        },
      }[vac];
      if (!META) return '';
      // 春节：保留高斯模糊 + 一点红，配套横批/左右竖联 + 倒福 + 标题
      if (vac === 'springfestival' && META.couplet) {
        const c = META.couplet;
        return `<div class="uc-schedule-mask uc-mask-springfestival">
          <span class="uc-mask-scroll">${c.scroll}</span>
          <span class="uc-mask-cl uc-mask-cl-r">${c.right}</span>
          <span class="uc-mask-cl uc-mask-cl-l">${c.left}</span>
          <span class="uc-mask-ico">${META.svg}</span>
          <span class="uc-mask-txt"><b>${META.title}</b></span>
        </div>`;
      }
      const subHtml = META.sub ? `<i>${META.sub}</i>` : '';
      return `<div class="uc-schedule-mask uc-mask-${vac}"><span class="uc-mask-ico">${META.svg}</span><span class="uc-mask-txt"><b>${META.title}</b>${subHtml}</span></div>`;
    } catch (_) { return ''; }
  }

  function servicesHtml() {
    // 固定项：这些不是「业务申请」，与站点开放情况无关
    const items = [
      { t: '空闲教室', a: 'room' },
      { t: '考表', a: 'exam-plan' },
      { t: '教学评估', h: '/student/teachingEvaluation/newEvaluation/index' },
      { t: '培养方案', h: '/student/integratedQuery/planCompletion/index' },
    ];
    // 申请类业务不写死：站点「可申请业务 → 申请中」有几项就列几张卡，已关闭的不进服务板块。
    // 清单没拿到时就不列申请项（不拿一个“总入口”充数——那不是用户要的东西）
    const apps = Array.isArray(state.applications) ? state.applications : [];
    const all = items.concat(apps.map((item) => ({ t: item.title, h: item.href })));
    return `<div class="uc-services">${all.map((item) => `
      <button type="button" class="uc-svc" data-action="${item.a || ''}" data-href="${item.h || ''}">
        ${deps.serviceIcon(item.t)}<strong>${deps.escapeHtml(item.t)}</strong>
      </button>`).join('')}</div>`;
  }

  function isViewingCurrentWeek(weekNo) {
    const sys = typeof deps.getCurrentWeekNumber === 'function' ? deps.getCurrentWeekNumber() : (state._termWeek || 0);
    return !state.weekLocked || (sys > 0 && weekNo === sys);
  }

  function skeletonHtml(kind) {
    if (kind === 'scores') {
      return '<div class="uc-skel-grid" aria-label="成绩加载中"><div class="uc-skel-box"><i class="uc-skel" style="width:42%;height:16px"></i><div class="uc-skel-metrics"><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i></div></div><div class="uc-skel-box"><i class="uc-skel" style="width:48%;height:16px"></i><div class="uc-skel-metrics"><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i></div></div></div>';
    }
    if (kind === 'room') {
      return '<div class="uc-skel-room" aria-label="教学楼加载中"><i class="uc-skel" style="width:28%;height:16px"></i><div class="uc-skel-chips"><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i></div></div>';
    }
    return '<div class="uc-skel-sched" aria-label="课表加载中"><div class="uc-skel-row"><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i></div><div class="uc-skel-row"><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i></div><div class="uc-skel-row"><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i><i class="uc-skel"></i></div></div>';
  }

  function renderDesktop() {
    const p = deps.personalizedProfile(state.profile || {});
    const courses = (state.schedule && state.schedule.courses) || [];
    const pass = (state.scores && state.scores.passing && state.scores.passing[0]) || { summary: deps.summarizeCourses([]) };
    const schemes = (state.scores && state.scores.schemes) || [];
    if (state.scores && state.scores.majorIdx != null && state._schemeInited !== true) {
      state.activeSchemeIdx = state.scores.majorIdx || 0;
      state._schemeInited = true;
    }
    const scheme = schemes[state.activeSchemeIdx] || schemes[0] || { summary: deps.summarizeCourses([]), title: '方案成绩' };
    const schemeLabel = (scheme.title || '方案成绩').split(/通过|获得|不通过/)[0].trim() || '方案成绩';
    const avatar = p.avatar ? `<img src="${deps.escapeHtml(p.avatar)}" alt="">` : `<span>${deps.escapeHtml((p.name || '同')[0])}</span>`;
    const scoreBody = state.loading.scores
      ? skeletonHtml('scores')
      : (state.scores && state.scores.error
        ? `<div class="uc-empty">${deps.escapeHtml(state.scores.error)}</div>`
        : `<div class="uc-score-grid">
            <div class="uc-score-pane" data-score="passing"><h5>全部及格成绩</h5>${metricHtml(pass.summary, 'passing')}</div>
            <div class="uc-score-pane" data-score="scheme"><h5>${deps.escapeHtml(schemeLabel)}</h5>${metricHtml(scheme.summary, 'scheme')}</div>
          </div>`);
    const scoreSection = scoreSectionHtml(scoreBody);
    const viewWeek = deps.getViewWeekNumber();
    const onCurWeek = isViewingCurrentWeek(viewWeek);

    return `<div class="uc-desktop">
      <div class="uc-col">
        <div class="uc-card uc-profile-card"><div class="uc-bd"><div class="uc-profile">
          <div class="uc-avatar" data-urppp-private="avatar">${avatar}</div>
          <div>
            <div class="uc-name" data-urppp-private="name">${deps.escapeHtml(p.name || '同学')}</div>
            <div class="uc-sub">主修方案：<span data-urppp-private="organization" data-urppp-edit-key="majorPlan">${deps.escapeHtml(p.majorPlan || '—')}</span></div>
            <div class="uc-gpa">主修必修绩点 <span data-urppp-private="gpa" data-urppp-edit-key="majorGpa">${deps.escapeHtml(String(p.majorGpa || '—'))}</span></div>
          </div>
        </div>${(() => { try { return calendarSummaryHtml(); } catch (_) { return ''; } })()}</div></div>
        <div class="uc-card grow">
          <div class="uc-hd">
            <span class="uc-hd-title">课表<span data-schedule-export-host="clean"></span></span>
            <div class="uc-week-nav">
              <button type="button" class="uc-btn" data-week-delta="-1" title="上一周">‹</button>
              <span class="uc-week-label">第${viewWeek}周</span>
              <button type="button" class="uc-btn" data-week-delta="1" title="下一周">›</button>
              <button type="button" class="uc-btn uc-week-reset${onCurWeek ? ' is-cur' : ''}" data-week-reset="1" title="回到当前周">本周</button>
              <span class="uc-week-cur">${courses.length ? (courses.length + ' 课次') : ((state.schedule && state.schedule.error) || '')}</span>
            </div>
          </div>
          <div class="uc-bd"><div class="uc-schedule-wrap">${state.loading.schedule ? skeletonHtml('schedule') : (courses.length ? renderScheduleBoard(courses) : `<div class="uc-empty">${deps.escapeHtml((state.schedule && state.schedule.error) || '暂无课表数据')}</div>`)}${vacationMark()}</div></div>
        </div>
      </div>
      <div class="uc-col">
        <div class="uc-card">
          ${scoreSection}
        </div>
        <div class="uc-card services">
          <div class="uc-hd">服务</div>
          <div class="uc-bd">${servicesHtml()}</div>
        </div>
      </div>
    </div>`;
  }

  function renderMobile() {
    const p = deps.personalizedProfile(state.profile || {});
    const courses = (state.schedule && state.schedule.courses) || [];
    const pass = (state.scores && state.scores.passing && state.scores.passing[0]) || { summary: deps.summarizeCourses([]) };
    const schemes = (state.scores && state.scores.schemes) || [];
    if (state.scores && state.scores.majorIdx != null && state._schemeInited !== true) {
      state.activeSchemeIdx = state.scores.majorIdx || 0;
      state._schemeInited = true;
    }
    const scheme = schemes[state.activeSchemeIdx] || schemes[0] || { summary: deps.summarizeCourses([]), title: '方案成绩' };
    const schemeLabel = (scheme.title || '方案成绩').split(/通过|获得|不通过/)[0].trim() || '方案成绩';
    const avatar = p.avatar ? `<img src="${deps.escapeHtml(p.avatar)}" alt="">` : `<span>${deps.escapeHtml((p.name || '同')[0])}</span>`;
    if (state.mobileTab === 'scores') {
      const scoreBody = state.loading.scores
        ? skeletonHtml('scores')
        : (state.scores && state.scores.error
          ? `<div class="uc-empty">${deps.escapeHtml(state.scores.error)}</div>`
          : `<div class="uc-score-grid uc-score-grid-mobile">
              <div class="uc-score-pane" data-score="passing" style="margin-bottom:12px"><h5>全部及格成绩</h5>${metricHtml(pass.summary, 'passing')}</div>
              <div class="uc-score-pane" data-score="scheme"><h5>${deps.escapeHtml(schemeLabel)}</h5>${metricHtml(scheme.summary, 'scheme')}</div>
            </div>`);
      return `<div class="uc-mobile"><div class="uc-card">${scoreSectionHtml(scoreBody)}</div></div>`;
    }
    if (state.mobileTab === 'room') {
      return `<div class="uc-mobile"><div class="uc-card"><div class="uc-hd">教室查询</div><div class="uc-bd" id="uc-room-panel">${roomPickerHtml()}</div></div></div>`;
    }
    if (state.mobileTab === 'more') {
      return `<div class="uc-mobile"><div class="uc-card"><div class="uc-bd">${servicesHtml()}</div></div></div>`;
    }
    const viewWeek = deps.getViewWeekNumber();
    const onCurWeek = isViewingCurrentWeek(viewWeek);
    return `<div class="uc-mobile">
      <div class="uc-card uc-profile-card" style="margin-bottom:12px"><div class="uc-bd"><div class="uc-profile">
        <div class="uc-avatar" data-urppp-private="avatar">${avatar}</div>
        <div><div class="uc-name" data-urppp-private="name">${deps.escapeHtml(p.name || '同学')}</div>
        <div class="uc-sub">主修方案：<span data-urppp-private="organization" data-urppp-edit-key="majorPlan">${deps.escapeHtml(p.majorPlan || '—')}</span></div>
        <div class="uc-gpa">主修必修绩点 <span data-urppp-private="gpa" data-urppp-edit-key="majorGpa">${deps.escapeHtml(String(p.majorGpa || '—'))}</span></div></div>
      </div>${(() => { try { return calendarSummaryCompactHtml(); } catch (_) { return ''; } })()}</div></div>
      <div class="uc-card"><div class="uc-hd"><span class="uc-hd-title">课表<span data-schedule-export-host="clean"></span></span>
        <div class="uc-week-nav">
          <button type="button" class="uc-btn" data-week-delta="-1" title="上一周">‹</button>
          <span class="uc-week-label">第${viewWeek}周</span>
          <button type="button" class="uc-btn" data-week-delta="1" title="下一周">›</button>
          <button type="button" class="uc-btn uc-week-reset${onCurWeek ? ' is-cur' : ''}" data-week-reset="1" title="回到当前周">本周</button>
        </div>
      </div><div class="uc-bd"><div class="uc-schedule-wrap">${state.loading.schedule ? skeletonHtml('schedule') : (courses.length ? renderScheduleBoard(courses) : `<div class="uc-empty">${deps.escapeHtml((state.schedule && state.schedule.error) || '暂无课表数据')}</div>`)}${vacationMark()}</div></div></div>
    </div>`;
  }

  function roomFinderResultHtml() {
    if (state.roomFinderLoading) {
      const progress = state.roomFinderProgress ? `（${state.roomFinderProgress}）` : '';
      return `<div class="uc-loading">正在扫描空教室${deps.escapeHtml(progress)}</div>`;
    }
    if (state.roomFinderError) return `<div class="uc-empty">${deps.escapeHtml(state.roomFinderError)}</div>`;
    if (state.roomFinderResults == null) {
      return '<div class="uc-sub uc-rf-hint">选择校区和时间，点击「找空教室」扫描空教室；收藏的教室会排在前面。</div>';
    }
    const target = state.roomFinderTarget || {};
    const busyNames = Array.isArray(target.busyNames) ? target.busyNames : [];
    const busyWarn = busyNames.length
      ? `<div class="uc-sub" style="margin-top:8px">此节你有课：${busyNames.map((name) => deps.escapeHtml(name)).join('、')}。仍可查看空教室，或切换到空档节次。</div>`
      : '';
    if (!state.roomFinderResults.length) {
      return `${busyWarn}<div class="uc-empty">${deps.escapeHtml(target.label || '该时段')} · ${deps.escapeHtml(target.campusLabel || '')} 暂无空闲教室</div>`;
    }
    const results = state.roomFinderResults;
    const rows = results.slice(0, 30).map((room) => {
      const payload = encodeURIComponent(JSON.stringify({
        campusNumber: room.campusNumber || '',
        buildingNumber: room.buildingNumber || '',
        name: room.buildingName || '',
        path: room.path || '',
        dateOffset: 0,
      }));
      return `<div class="uc-rf-item${room.favorite ? ' is-fav' : ''}">
        <button type="button" class="uc-rf-fav" data-room-fav="${deps.escapeHtml(room.key)}" title="${room.favorite ? '取消收藏' : '收藏常用教室'}" aria-label="${room.favorite ? '取消收藏' : '收藏常用教室'}">${room.favorite ? '★' : '☆'}</button>
        <button type="button" class="uc-rf-open" data-rf-building="${payload}" title="查看教室占用">
          <b>${deps.escapeHtml(room.buildingName)} · ${deps.escapeHtml(room.roomName)}</b>
          <span class="uc-sub">${deps.escapeHtml(room.seatsLabel || '—')} 座${room.type ? ' · ' + deps.escapeHtml(room.type) : ''}</span>
        </button>
      </div>`;
    }).join('');
    return `${busyWarn}<div class="uc-rf-summary" style="display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;margin:8px 0"><b>${deps.escapeHtml(target.label || '')}</b><span class="uc-sub">${deps.escapeHtml(target.campusLabel || '')}${target.campusLabel ? ' · ' : ''}找到 ${results.length} 间空教室</span></div>
      <div class="uc-rf-list">${rows}</div>
      ${results.length > 30 ? `<div class="uc-sub uc-rf-hint">仅显示前 30 间，更多教室可在楼栋列表中查看。</div>` : ''}`;
  }

  function roomFinderHtml(groups) {
    if (!groups.length) return '';
    const savedCampus = state.roomFinderCampus || loadRoomFinderCampus();
    const campus = groups.find((g) => g.campusNumber === savedCampus)
      || groups.find((g) => /江安/.test(g.campus))
      || groups[0];
    const mode = state.roomFinderMode === 'next' ? 'next' : (state.roomFinderMode === 'section' ? 'section' : 'now');
    const section = Math.min(12, Math.max(1, parseInt(state.roomFinderSection, 10) || 5));
    const campusOptions = groups.map((g) => `<option value="${deps.escapeHtml(g.campusNumber || '')}"${g.campusNumber === campus.campusNumber ? ' selected' : ''}>${deps.escapeHtml(g.campus)}</option>`).join('');
    const sectionOptions = Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => `<option value="${n}"${n === section ? ' selected' : ''}>第${n}节</option>`).join('');
    const courses = (state.schedule && state.schedule.courses) || [];
    const weekNo = (typeof deps.getCurrentWeekNumber === 'function' ? deps.getCurrentWeekNumber() : 0)
      || (typeof deps.getViewWeekNumber === 'function' ? deps.getViewWeekNumber() : 0);
    const busyMap = personalBusyMap(courses, { weekNo, day: new Date().getDay(), weekBitActive: deps.weekBitActive });
    const gaps = personalGapRanges(new Set(busyMap.keys()));
    const gapText = gaps.map(([a, b]) => (a === b ? `第${a}节` : `第${a}-${b}节`)).join('、');
    const scheduleHint = !courses.length
      ? '课表尚未加载，暂未合并个人空档'
      : (!busyMap.size ? '今天没有课，全天可自习' : (gaps.length ? `今日课表空档：${gapText}` : '今天满课，暂无空档'));
    return `<div class="uc-rf-head" style="display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;margin:8px 0"><strong>现在去哪自习</strong><span class="uc-sub">扫描所选校区的空教室，收藏的教室优先</span></div>
      <div class="uc-sub" style="margin-bottom:8px">${deps.escapeHtml(scheduleHint)}</div>
      <div class="uc-rf-controls">
        <label class="uc-rf-field"><span>校区</span><select id="uc-rf-campus" aria-label="校区">${campusOptions}</select></label>
        <label class="uc-rf-field"><span>时间</span><select id="uc-rf-mode" aria-label="查询时间">
          <option value="now"${mode === 'now' ? ' selected' : ''}>现在</option>
          <option value="next"${mode === 'next' ? ' selected' : ''}>下一节</option>
          <option value="section"${mode === 'section' ? ' selected' : ''}>指定节次</option>
        </select></label>
        <label class="uc-rf-field uc-rf-section-field"${mode === 'section' ? '' : ' hidden'}><span>节次</span><select id="uc-rf-section" aria-label="节次">${sectionOptions}</select></label>
        <button type="button" class="uc-btn primary" id="uc-rf-scan"${state.roomFinderLoading ? ' disabled' : ''}>${state.roomFinderLoading ? '扫描中…' : '找空教室'}</button>
      </div>
      <div id="uc-room-finder-result">${roomFinderResultHtml()}</div>`;
  }

  function roomPickerHtml() {
    if (state.loading.room) return skeletonHtml('room');
    const groups = state.catalog || [];
    if (!groups.length) {
      return `<div class="uc-empty">${deps.escapeHtml(state.roomError || '未读到教学楼列表')}<div style="margin-top:10px"><button type="button" class="uc-btn" data-room-reload="1">重新加载</button></div></div>`;
    }
    const ordered = groups.slice().sort((a, b) => (/江安/.test(a.campus) ? -1 : 0) - (/江安/.test(b.campus) ? -1 : 0));
    return `<div class="uc-room-finder">${roomFinderHtml(ordered)}</div>` + ordered.map((group) => `
      <div style="margin-bottom:14px">
        <div style="font-weight:700;margin:0 0 8px">${deps.escapeHtml(group.campus)}</div>
        <div class="uc-build-grid">
          ${group.buildings.map((b) => `<button type="button" data-build-path="${deps.escapeHtml(b.path)}" data-cn="${deps.escapeHtml(b.campusNumber || '')}" data-bn="${deps.escapeHtml(b.buildingNumber || '')}">${deps.escapeHtml(b.name)}</button>`).join('')}
        </div>
      </div>`).join('');
  }

  function occupancyHtml(pack, buildingName) {
    if (!pack || !pack.rooms || !pack.rooms.length) return '<div class="uc-empty">该楼暂无教室占用数据</div>';
    let head = '<tr><th class="sticky">教室</th><th class="sticky2">座位</th>';
    for (let i = 1; i <= 12; i++) head += `<th class="sec">${i}</th>`;
    head += '</tr>';
    const body = pack.rooms.map((room) => {
      let row = `<tr><th class="sticky">${deps.escapeHtml(room.name)}</th><th class="sticky2">${deps.escapeHtml(room.seats)}</th>`;
      for (let i = 1; i <= 12; i++) {
        const slot = (room.slots || []).find((s) => s.section === i) || { busy: false };
        if (slot.busy) {
          const reason = slot.reason || slot.typeLabel || '占用';
          const typeLabel = slot.typeLabel || deps.occupancyTypeLabel({ occupancymoduleId: slot.module });
          const ch = slot.displayChar || deps.firstContentChar(reason) || deps.firstContentChar(typeLabel) || '占';
          const detailObj = Object.assign({}, slot.detail || { room: room.name, section: i, reason }, {
            reason,
            typeLabel,
            contentName: slot.contentName || (slot.detail && slot.detail.contentName) || '',
          });
          const detail = deps.escapeHtml(JSON.stringify(detailObj));
          row += `<td><button type="button" class="uc-slot busy ${deps.occupancyKindClass(typeLabel)}" data-occ='${detail}' title="${deps.escapeHtml(room.name)} 第${i}节 · ${deps.escapeHtml(reason)}">${deps.escapeHtml(ch)}</button></td>`;
        } else {
          row += `<td><div class="uc-slot free" title="${deps.escapeHtml(room.name)} 第${i}节 · 空闲"></div></td>`;
        }
      }
      return row + '</tr>';
    }).join('');
    const off = Number(pack.dateOffset != null ? pack.dateOffset : state.roomDateOffset) || 0;
    const dayBtn = (value, label) =>
      `<button type="button" class="uc-btn${off === value ? ' primary' : ''}" data-room-day="${value}">${label}</button>`;
    return `
      <div class="uc-occ-head">
        <div>
          <div class="uc-occ-title">${deps.escapeHtml(buildingName || '')}</div>
          <div class="uc-sub">${deps.escapeHtml(pack.dateLabel || '')}${pack.jxzc ? (' · 教学第' + pack.jxzc + '周') : ''}</div>
          <div class="uc-room-days">
            ${dayBtn(0, '今天')}
            ${dayBtn(1, '明天')}
            ${dayBtn(2, '后天')}
          </div>
        </div>
        <button type="button" class="uc-btn" id="uc-room-back">返回楼栋</button>
      </div>
      <div class="uc-legend">
        <span><i class="lg-busy"></i>有课</span>
        <span><i class="lg-exam"></i>考试</span>
        <span><i class="lg-lab"></i>实验</span>
        <span><i class="lg-borrow"></i>借用</span>
        <span><i class="lg-free"></i>空闲</span>
        <span class="uc-sub">色块为首字：有课/考试显示课程或考试名首字，点击查看详情</span>
      </div>
      <div class="uc-occ"><table class="uc-occ-table">${head}${body}</table></div>`;
  }

  function render() {
    const el = deps.ensureRoot();
    const body = el.querySelector('#uc-body');
    // 渲染前同步系统教学周，防止小屏首屏误落第1周
    deps.getViewWeekNumber();
    const matchMedia = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia : null;
    const mobile = matchMedia && matchMedia('(max-width:900px)').matches;
    // 仅首次进入播放卡片入场；后续数据刷新不再重播，避免闪烁
    const firstPaint = !state.uiReady;
    const tabDir = state._animateTabSwitch || '';
    state._animateTabSwitch = '';
    body.innerHTML = mobile ? renderMobile() : renderDesktop();
    if (tabDir && mobile && typeof body.querySelector === 'function') {
      const mobileWrap = body.querySelector('.uc-mobile');
      if (mobileWrap && mobileWrap.classList) {
        mobileWrap.classList.add('uc-tab-enter');
        if (tabDir === 'next') mobileWrap.classList.add('uc-tab-enter-next');
        else if (tabDir === 'prev') mobileWrap.classList.add('uc-tab-enter-prev');
      }
    }
    const reportBootProgress = () => {
      try {
        if (typeof window === 'undefined' || !state.open) return;
        if (window.__urpppCleanDataReady || window.__urpppCleanCacheReady) window.__urpppCleanRenderReady = true;
        if (state._bootRenderSettled) window.__urpppCleanAnimationReady = true;
        if (typeof window.__urpppCleanBootReady === 'function') window.__urpppCleanBootReady();
      } catch (_) {}
    };
    if (!firstPaint) {
      // 进场动画尚未播完期间若缓存/接口二次触发 render()，绝不能抢先挂 .uc-settled 掐断 cleanExpand，
      // 仅对 #uc-body 标记 .uc-cards-settled 避免卡片重播闪烁
      if (body && body.classList) body.classList.add('uc-cards-settled');
      if (state.openingSettled) {
        el.classList.add('uc-settled');
        if (typeof document !== 'undefined' && document.documentElement) document.documentElement.classList.add('urppp-clean-settled');
      }
    } else {
      state.uiReady = true;
      el.classList.remove('uc-settled');
      if (typeof document !== 'undefined' && document.documentElement) document.documentElement.classList.remove('urppp-clean-settled');
      // 首帧已经画出来了：先上报一次，让启动遮罩在入场动画**开始**时就能让开，
      // 而不是等动画播完——那样遮罩盖住整个入场过程，用户只看到静止结果，白等一秒。
      reportBootProgress();
      // 等待 cleanExpand 与首批卡片入场动画真正结束后再打 .uc-settled，避免第 16ms 掐断打开动画
      let settled = false;
      const settle = () => {
        if (settled || !state.open) return;
        settled = true;
        clearTimeout(el.__ucSettleTimer);
        el.__ucSettleTimer = 0;
        state.openingSettled = true;
        state._bootRenderSettled = true;
        if (body && body.classList) body.classList.add('uc-cards-settled');
        el.classList.add('uc-settled');
        if (typeof document !== 'undefined' && document.documentElement) document.documentElement.classList.add('urppp-clean-settled');
        reportBootProgress();
      };
      try {
        clearTimeout(el.__ucSettleTimer);
        const animations = typeof el.getAnimations === 'function'
          ? el.getAnimations({ subtree: true }).filter((animation) => {
            try { return animation.effect?.getComputedTiming?.().iterations !== Infinity; } catch (_) { return true; }
          })
          : [];
        if (animations.length) {
          Promise.all(animations.map((animation) => animation.finished.catch(() => undefined))).then(settle);
          el.__ucSettleTimer = setTimeout(settle, 520);
        } else if (typeof setTimeout === 'function') {
          el.__ucSettleTimer = setTimeout(settle, 400);
        } else {
          settle();
        }
        if (el.__ucSettleTimer && typeof el.__ucSettleTimer.unref === 'function') el.__ucSettleTimer.unref();
      } catch (_) { settle(); }
    }
    deps.bindUI(body);
    deps.applyPersonalDisplay(body);
    // 只有最终数据已经写入清爽 DOM 后才报告 render ready，避免 loading 占位首帧抢先解除遮罩。
    reportBootProgress();
  }

  /** 仅原地替换课表网格与周次标签，绝不重建整页 DOM，避免切周重播全页卡片/服务/成绩动画 */
  function refreshScheduleSection() {
    const el = deps.ensureRoot();
    const wrap = el && typeof el.querySelector === 'function' ? el.querySelector('.uc-schedule-wrap') : null;
    if (!wrap) {
      render();
      return;
    }
    const weekNo = deps.getViewWeekNumber();
    const courses = (state.schedule && state.schedule.courses) || [];
    wrap.innerHTML = renderScheduleBoard(courses, weekNo);
    const label = el.querySelector('.uc-week-label');
    if (label) label.textContent = `第${weekNo}周`;
    const onCurWeek = isViewingCurrentWeek(weekNo);
    const resetBtns = typeof el.querySelectorAll === 'function' ? el.querySelectorAll('.uc-week-reset') : [];
    resetBtns.forEach((btn) => {
      if (btn && btn.classList) {
        if (onCurWeek) btn.classList.add('is-cur');
        else btn.classList.remove('is-cur');
      }
    });
    const cur = el.querySelector('.uc-week-cur');
    if (cur) cur.textContent = courses.length ? `${courses.length} 课次` : ((state.schedule && state.schedule.error) || '');
    deps.bindUI(wrap);
    deps.applyPersonalDisplay(wrap);
  }

  function scheduleRender() {
    if (!state.open || cleanRenderFrame) return;
    const run = () => {
      cleanRenderFrame = 0;
      if (state.open) render();
    };
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null;
    cleanRenderFrame = raf ? raf(run) : setTimeout(run, 0);
  }

  return {
    analysisHtml,
    metricHtml,
    occupancyHtml,
    refreshScheduleSection,
    render,
    renderScheduleBoard,
    roomFinderResultHtml,
    roomPickerHtml,
    scheduleRender,
    scoreSectionHtml,
    servicesHtml,
  };
}
