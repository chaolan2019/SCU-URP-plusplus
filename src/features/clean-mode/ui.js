import { markBound as markCleanUiBound } from '../../core/bind.js';
import { courseMetaRows } from './course-meta.js';
import { examPlanFooter, mountExamPlan } from './exam-plan.js';
import {
  SANDBOX_LEVEL_PRESETS,
  extractPendingCourses,
  scoreItemKey,
  simulateGpa,
} from '../score-analysis/sandbox.js';
import { attachTravelingTabs } from '../ui-motion/index.js';
import {
  findFreeRooms,
  loadRoomFavorites,
  personalBusyMap,
  resolveRoomTarget,
  saveRoomFinderCampus,
  toggleRoomFavorite,
} from './room-finder.js';

export function createCleanModeUI({ state, deps }) {

  function roomFinderResultHost() {
    return document.querySelector('#uc-room-finder-result');
  }

  function refreshRoomFinderResult() {
    const host = roomFinderResultHost();
    if (!host || typeof deps.roomFinderResultHtml !== 'function') return;
    host.innerHTML = deps.roomFinderResultHtml();
    bindUI(host);
  }

  function syncRoomFinderModeField() {
    const mode = document.querySelector('#uc-rf-mode');
    const field = document.querySelector('.uc-rf-section-field');
    if (!mode || !field) return;
    field.hidden = mode.value !== 'section';
    state.roomFinderMode = mode.value === 'next' ? 'next' : (mode.value === 'section' ? 'section' : 'now');
    const section = document.querySelector('#uc-rf-section');
    if (section) state.roomFinderSection = parseInt(section.value, 10) || 5;
  }

  async function scanRooms() {
    if (state.roomFinderLoading) return;
    const campusSel = document.querySelector('#uc-rf-campus');
    const modeSel = document.querySelector('#uc-rf-mode');
    const sectionSel = document.querySelector('#uc-rf-section');
    const groups = Array.isArray(state.catalog) ? state.catalog : [];
    const campusNumber = (campusSel && campusSel.value) || state.roomFinderCampus || '';
    const group = groups.find((item) => String(item.campusNumber) === String(campusNumber))
      || groups.find((item) => /江安/.test(item.campus))
      || groups[0];
    if (!group) {
      state.roomFinderError = '未读到教学楼列表，请刷新后重试';
      refreshRoomFinderResult();
      return;
    }
    const mode = (modeSel && modeSel.value) || state.roomFinderMode || 'now';
    const section = parseInt((sectionSel && sectionSel.value) || state.roomFinderSection, 10) || 5;
    state.roomFinderCampus = String(group.campusNumber || '');
    state.roomFinderMode = mode === 'next' ? 'next' : (mode === 'section' ? 'section' : 'now');
    state.roomFinderSection = section;
    saveRoomFinderCampus(state.roomFinderCampus);

    const todayBusy = personalBusyMap((state.schedule && state.schedule.courses) || [], {
      weekNo: typeof deps.getCurrentWeekNumber === 'function' ? deps.getCurrentWeekNumber() : 0,
      day: new Date().getDay(),
      weekBitActive: deps.weekBitActive,
    });
    const target = resolveRoomTarget({
      campus: group.campus,
      mode: state.roomFinderMode,
      section,
      busySections: new Set(todayBusy.keys()),
    });
    state.roomFinderTarget = {
      ...target,
      campusLabel: group.campus,
      busyNames: todayBusy.get(target.section) || [],
    };
    state.roomFinderError = '';
    state.roomFinderResults = null;
    if (target.mode === 'closed') {
      state.roomFinderLoading = false;
      state.roomFinderResults = [];
      refreshRoomFinderResult();
      return;
    }

    const buildings = (group.buildings || []).map((building) => ({
      ...building,
      campusNumber: String(building.campusNumber || group.campusNumber || ''),
      buildingNumber: String(building.buildingNumber || ''),
      dateOffset: 0,
    }));
    const total = buildings.length;
    const sources = [];
    let loaded = 0;
    let cursor = 0;
    state.roomFinderLoading = true;
    state.roomFinderProgress = `0/${total}`;
    const scanBtn = document.querySelector('#uc-rf-scan');
    if (scanBtn) {
      scanBtn.disabled = true;
      scanBtn.textContent = '扫描中…';
    }
    refreshRoomFinderResult();
    try {
      const worker = async () => {
        while (cursor < total) {
          const building = buildings[cursor++];
          try {
            const pack = await deps.loadBuildingOccupancy(building);
            sources.push({ building, pack });
          } catch (_) { /* 单栋失败不影响其他楼 */ }
          loaded += 1;
          state.roomFinderProgress = `${loaded}/${total}`;
          const host = roomFinderResultHost();
          if (host && typeof deps.roomFinderResultHtml === 'function') {
            host.innerHTML = deps.roomFinderResultHtml();
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, Math.max(1, total)) }, worker));
      state.roomFinderResults = findFreeRooms(sources, {
        section: target.section,
        favorites: loadRoomFavorites(),
      });
    } catch (error) {
      state.roomFinderError = String(error && error.message || error);
      state.roomFinderResults = [];
    } finally {
      state.roomFinderLoading = false;
      state.roomFinderProgress = '';
      const btn = document.querySelector('#uc-rf-scan');
      if (btn) {
        btn.disabled = false;
        btn.textContent = '找空教室';
      }
      refreshRoomFinderResult();
    }
  }

  function bindUI(scope) {
    if (!scope) return;
    try { deps.bindScheduleExportHosts(scope); } catch (error) { console.warn('[URP++] schedule export menu', error); }
    scope.querySelectorAll('[data-score]').forEach((node) => {
      if (!markCleanUiBound(node, 'score')) return;
      node.addEventListener('click', () => openScoreModal(node.getAttribute('data-score')));
    });
    // 成绩分析子页切换（选项卡模式：原地切换不重建整页，配合全皮肤滑行指示器）
    scope.querySelectorAll('.uc-hd-tabs').forEach((tabsHost) => {
      attachTravelingTabs(tabsHost, {
        itemSelector: '.uc-sa-tab',
        activeClass: 'ac',
        variant: 'underline',
      });
    });
    scope.querySelectorAll('[data-sa-tab]').forEach((node) => {
      if (!markCleanUiBound(node, 'saTab')) return;
      node.addEventListener('click', () => {
        const nextTab = node.getAttribute('data-sa-tab') === 'analysis' ? 'analysis' : 'overview';
        if (state.scoreAnalysisTab === nextTab) return;
        state.scoreAnalysisTab = nextTab;
        const card = node.closest ? node.closest('.uc-card') : null;
        const tabsHost = node.closest ? node.closest('.uc-hd-tabs') : null;
        const panes = card ? Array.from(card.querySelectorAll('.uc-sa-pane')) : [];
        if (card && tabsHost && panes.length >= 2) {
          const isAnalysis = nextTab === 'analysis';
          tabsHost.querySelectorAll('.uc-sa-tab').forEach((btn) => {
            btn.classList.toggle('ac', (btn.getAttribute('data-sa-tab') === 'analysis') === isAnalysis);
          });
          if (tabsHost.__urpppTravelTabs) tabsHost.__urpppTravelTabs.sync(false);
          panes[0].hidden = isAnalysis;
          panes[1].hidden = !isAnalysis;
          const activePane = isAnalysis ? panes[1] : panes[0];
          activePane.classList.remove('uc-pane-anim');
          void activePane.offsetWidth;
          activePane.classList.add('uc-pane-anim');
          return;
        }
        deps.render();
      });
    });
    scope.querySelectorAll('[data-href]').forEach((node) => {
      if (!markCleanUiBound(node, 'href')) return;
      node.addEventListener('click', (event) => {
        const href = node.getAttribute('data-href');
        if (!href) return;
        event.preventDefault();
        deps.closeCleanMode();
        location.href = href;
      });
    });
    scope.querySelectorAll('[data-eval-url]').forEach((node) => {
      if (!markCleanUiBound(node, 'eval')) return;
      node.addEventListener('click', (event) => {
        const href = node.getAttribute('data-eval-url');
        if (!href) return;
        event.preventDefault();
        event.stopPropagation();
        deps.closeCleanMode();
        location.href = href;
      });
    });
    scope.querySelectorAll('[data-action="exam-plan"]').forEach((node) => {
      if (!markCleanUiBound(node, 'examPlan')) return;
      node.addEventListener('click', () => {
        openModal('考试安排', '<div class="uc-empty" role="status"></div>', examPlanFooter, { mode: 'exam' });
        disposeExamPlan = mountExamPlan(deps.rootEl().querySelector('#uc-modal'), node, deps);
      });
    });
    scope.querySelectorAll('[data-action="room"]').forEach((node) => {
      if (!markCleanUiBound(node, 'room')) return;
      node.addEventListener('click', () => openRoomModal());
    });
    scope.querySelectorAll('[data-action="gpa-sim"]').forEach((node) => {
      if (!markCleanUiBound(node, 'gpaSim')) return;
      node.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        openGpaSandboxModal();
      });
    });
    scope.querySelectorAll('[data-action="dismiss-new-scores"]').forEach((node) => {
      if (!markCleanUiBound(node, 'dismissNewScores')) return;
      node.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const passCourses = (state.scores && state.scores.passing && state.scores.passing[0] && state.scores.passing[0].courses) || [];
        if (typeof deps.commitScoreSnapshot === 'function') deps.commitScoreSnapshot(passCourses);
        state.newScores = null;
        deps.render();
      });
    });
    scope.querySelectorAll('[data-room-reload]').forEach((node) => {
      if (!markCleanUiBound(node, 'roomReload')) return;
      node.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        deps.ensureRoomCatalogLoaded(true);
      });
    });
    scope.querySelectorAll('[data-build-path]').forEach((node) => {
      if (!markCleanUiBound(node, 'building')) return;
      node.addEventListener('click', async () => {
        const path = node.getAttribute('data-build-path');
        const name = (node.textContent || '').trim();
        const campusNumber = node.getAttribute('data-cn') || '';
        const buildingNumber = node.getAttribute('data-bn') || '';
        const host = node.closest('#uc-room-panel') || node.closest('#uc-modal-body') || null;
        state.roomDateOffset = 0;
        await showBuilding({ path, name, campusNumber, buildingNumber, dateOffset: 0 }, name, host);
      });
    });
    scope.querySelectorAll('[data-room-day]').forEach((node) => {
      if (!markCleanUiBound(node, 'roomDay')) return;
      node.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const offset = parseInt(node.getAttribute('data-room-day') || '0', 10) || 0;
        if (!state.currentBuilding) return;
        state.roomDateOffset = offset;
        const building = Object.assign({}, state.currentBuilding, { dateOffset: offset });
        const host = node.closest('#uc-room-panel') || node.closest('#uc-modal-body') || null;
        await showBuilding(building, building.name || '', host);
      });
    });
    // 空教室推荐：校区 / 时间 / 指定节次 / 扫描
    const rfCampus = scope.querySelector('#uc-rf-campus');
    if (rfCampus) {
      rfCampus.addEventListener('change', () => {
        state.roomFinderCampus = rfCampus.value || '';
        saveRoomFinderCampus(state.roomFinderCampus);
      });
    }
    const rfMode = scope.querySelector('#uc-rf-mode');
    if (rfMode) {
      rfMode.addEventListener('change', syncRoomFinderModeField);
      syncRoomFinderModeField();
    }
    const rfSection = scope.querySelector('#uc-rf-section');
    if (rfSection) {
      rfSection.addEventListener('change', () => {
        state.roomFinderSection = parseInt(rfSection.value, 10) || 5;
      });
    }
    const rfScan = scope.querySelector('#uc-rf-scan');
    if (rfScan) {
      if (markCleanUiBound(rfScan, 'roomFind')) {
        rfScan.addEventListener('click', () => { scanRooms(); });
      }
    }
    const rfFavorites = scope.querySelectorAll ? scope.querySelectorAll('[data-room-fav]') : [];
    rfFavorites.forEach((node) => {
      if (!markCleanUiBound(node, 'roomFav')) return;
      node.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const key = node.getAttribute('data-room-fav');
        const favorites = toggleRoomFavorite(key);
        if (Array.isArray(state.roomFinderResults)) {
          state.roomFinderResults.forEach((room) => {
            if (room.key === key) room.favorite = favorites.includes(key);
          });
        }
        refreshRoomFinderResult();
      });
    });
    const rfOpen = scope.querySelectorAll ? scope.querySelectorAll('[data-rf-building]') : [];
    rfOpen.forEach((node) => {
      if (!markCleanUiBound(node, 'roomOpen')) return;
      node.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        let building;
        try {
          building = JSON.parse(decodeURIComponent(node.getAttribute('data-rf-building') || ''));
        } catch (_) { return; }
        if (!building || !building.campusNumber || !building.buildingNumber) return;
        const host = (node.closest && node.closest('#uc-modal-body'))
          || (node.closest && node.closest('#uc-room-panel'))
          || (node.closest && node.closest('#uc-room-finder-result'));
        state.roomDateOffset = 0;
        await showBuilding(building, building.name || '', host);
      });
    });
    const back = scope.querySelector('#uc-room-back');
    if (back) back.onclick = () => {
      state.occupancy = null;
      state.currentBuilding = null;
      const panel = back.closest('#uc-room-panel') || document.querySelector('#uc-room-panel') || document.querySelector('#uc-modal-body');
      if (panel && panel.id === 'uc-modal-body') {
        panel.innerHTML = deps.roomPickerHtml();
        bindUI(panel);
      } else if (panel && panel.id === 'uc-room-panel') {
        panel.innerHTML = deps.roomPickerHtml();
        bindUI(panel);
      } else {
        deps.render();
      }
    };
    // 教室占用详情
    scope.querySelectorAll('.uc-slot.busy[data-occ]').forEach((element) => {
      if (!markCleanUiBound(element, 'occupancy')) return;
      element.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        try {
          const detail = JSON.parse(element.getAttribute('data-occ') || '{}');
          openModal('占用详情', `
            <div class="uc-occ-detail">
              <div class="uc-name">${deps.escapeHtml(detail.room || '')}</div>
              <div class="uc-sub" style="margin-top:8px">节次：第${deps.escapeHtml(String(detail.section || detail.start || ''))}${(detail.span > 1) ? ('-' + (Number(detail.start || detail.section) + Number(detail.span) - 1)) : ''}节</div>
              <div class="uc-sub">占用类型：${deps.escapeHtml(detail.typeLabel || detail.reason || '占用')}</div>
              <div class="uc-sub">具体内容：${deps.escapeHtml(detail.contentName || detail.reason || '—')}</div>
              ${detail.teacher ? `<div class="uc-sub">教师：${deps.escapeHtml(detail.teacher)}</div>` : ''}
              ${detail.weeks ? `<div class="uc-sub">周次：${deps.escapeHtml(detail.weeks)}</div>` : ''}
              ${detail.courseNo ? `<div class="uc-sub">课程号：${deps.escapeHtml(detail.courseNo)}</div>` : ''}
            </div>
          `, '', { stack: true, mode: 'compact' });
        } catch (_) { /* ignore */ }
      });
    });
    // 课表：点击看详情
    scope.querySelectorAll('.uc-lesson[data-course]').forEach((element) => {
      if (!markCleanUiBound(element, 'course')) return;
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        try {
          const data = JSON.parse(element.getAttribute('data-course') || '{}');
          const secText = `第${data.section || '?'}${data.span > 1 ? '-' + (Number(data.section) + Number(data.span) - 1) : ''}节`;
          const metaRows = courseMetaRows(data);
          const others = (data.others || []).map((o) =>
            `<div class="uc-course-sub ${o.thisWeek ? '' : 'is-fade'}">
              <div class="uc-cd-name">${deps.escapeHtml(o.name || '')}</div>
              <div class="uc-cd-meta">${deps.escapeHtml([o.place, o.week, o.teacher, o.code ? '课程号 ' + o.code : ''].filter(Boolean).join(' · ')) || '—'}</div>
              <div class="uc-cd-chip">${o.thisWeek ? '当前周有课' : '当前周无课'}</div>
            </div>`
          ).join('');
          openModal('课程详情', `
            <div class="uc-course-detail">
              <div class="uc-cd-name">${deps.escapeHtml(data.name || '')}</div>
              <div class="uc-cd-meta">${deps.escapeHtml([data.place, data.teacher, data.week].filter(Boolean).join(' · ')) || '—'}</div>
              <div class="uc-cd-chip">${data.thisWeek ? '当前周有课' : '当前周无课'} · ${deps.escapeHtml(secText)} · ${deps.escapeHtml(deps.DAY_NAMES[data.day] || '')}</div>
              ${metaRows.length ? `<div class="uc-cd-fields">${metaRows.map((row) => `<div class="uc-cd-field"><span>${deps.escapeHtml(row[0])}</span><b>${deps.escapeHtml(row[1])}</b></div>`).join('')}</div>` : ''}
            </div>
            ${others ? '<div class="uc-hd" style="border:0;padding:14px 0 6px">同时段其他课程</div>' + others : ''}
          `, '', { mode: 'compact' });
        } catch (_) { /* ignore */ }
      });
    });
    // 课表周次切换（幽灵层仅服务移动端手势；桌面按钮直接换屏无动画）
    // ghost(wrap, delta): 在 wrap 内挂目标周幽灵层，返回 {ghost, target, cur}；失败/边界返回 null
    const makeGhost = (wrap, delta) => {
      try {
        const courses = (state.schedule && state.schedule.courses) || [];
        const maxWeek = deps.inferMaxWeek(courses);
        const current = deps.getViewWeekNumber();
        const target = Math.min(maxWeek, Math.max(1, current + delta));
        if (target === current) return null; // 到边界周，无邻周
        const cur = wrap.querySelector('.uc-week');
        if (!cur || typeof deps.renderScheduleBoard !== 'function') return null;
        const ghost = document.createElement('div');
        ghost.className = 'uc-week uc-ghost-week';
        ghost.innerHTML = deps.renderScheduleBoard(courses, target);
        ghost.style.cssText = 'position:absolute;top:0;left:0;width:100%;pointer-events:none;margin:0;transform:translateX(' + (delta > 0 ? '100%' : '-100%') + ')';
        wrap.appendChild(ghost);
        return { ghost, target, cur };
      } catch (_) { return null; }
    };
    // 无动画直接切周（仅局部替换课表，不重建整页，零全页动画重播）
    const updateWeekView = () => {
      if (typeof deps.refreshScheduleSection === 'function') deps.refreshScheduleSection();
      else deps.render();
    };
    const applyWeekDelta = (delta) => {
      const courses = (state.schedule && state.schedule.courses) || [];
      const maxWeek = deps.inferMaxWeek(courses);
      const current = deps.getViewWeekNumber();
      const next = Math.min(maxWeek, Math.max(1, current + delta));
      if (next === current) return;
      state.weekLocked = true;
      state.viewWeek = next;
      updateWeekView();
      const label = document.querySelector('#urppp-clean-root .uc-week-label');
      if (label) {
        label.classList.remove('uc-pop');
        void label.offsetWidth;
        label.classList.add('uc-pop');
      }
    };
    // 按钮切周（直接换屏，无动画）
    scope.querySelectorAll('[data-week-delta]').forEach((button) => {
      if (!markCleanUiBound(button, 'weekDelta')) return;
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const delta = parseInt(button.getAttribute('data-week-delta') || '0', 10) || 0;
        applyWeekDelta(delta);
      });
    });
    // 移动端滑动手势：跟手平移当前周+幽灵层，松手判定
    scope.querySelectorAll('.uc-schedule-wrap').forEach((wrap) => {
      if (!wrap || !markCleanUiBound(wrap, 'weekSwipe')) return;
      let sx = 0, sy = 0, st = 0, tracking = false, ghost = null, target = null, cur = null, dir = 0;
      const clearGhost = () => {
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        ghost = null; target = null; cur = null; dir = 0;
      };
      wrap.addEventListener('touchstart', (e) => {
        const t = e.touches && e.touches[0];
        if (!t) return;
        if (wrap.querySelector('.uc-ghost-week')) return; // 动画中忽略
        sx = t.clientX; sy = t.clientY; st = Date.now();
        tracking = true; clearGhost();
      }, { passive: true });
      wrap.addEventListener('touchmove', (e) => {
        if (!tracking) return;
        const t = e.touches && e.touches[0];
        if (!t) return;
        const dx = t.clientX - sx;
        const dy = t.clientY - sy;
        if (!dir && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { tracking = false; return; }
        if (!dir && Math.abs(dx) > 18) {
          dir = dx < 0 ? 1 : -1;
          const pack = makeGhost(wrap, dir);
          if (pack) {
            ghost = pack.ghost; target = pack.target; cur = pack.cur;
            ghost.style.transition = 'none';
            ghost.style.willChange = 'transform';
            cur.style.willChange = 'transform';
          }
        } else if (dir && ghost && cur) {
          // 滑动中反向：反向位移超过迟滞阈值（28px）则销毁旧层换新方向邻周，避免手抖来回闪烁
          const reversed = (dir > 0 && dx > 28) || (dir < 0 && dx < -28);
          if (reversed) {
            // 重挂新方向：以当前触摸点为新基准（dx 归零重算），cur 恢复原位不残留 transform
            clearGhost();
            cur = wrap.querySelector('.uc-week');
            if (cur) cur.style.transform = '';
            sx = t.clientX; sy = t.clientY; st = Date.now();
            const newDir = dx < 0 ? 1 : -1;
            const pack = makeGhost(wrap, newDir);
            if (pack) {
              dir = newDir;
              ghost = pack.ghost; target = pack.target; cur = pack.cur;
              ghost.style.transition = 'none';
              ghost.style.willChange = 'transform';
              cur.style.willChange = 'transform';
            } else {
              // 新方向是边界周（无邻周）：不挂层，回到无层跟随状态
              dir = newDir;
            }
          }
        }
        if (ghost && cur) {
          const w = wrap.clientWidth || 320;
          const pct = dx / w * 100;
          cur.style.transform = 'translateX(' + pct + '%)';
          ghost.style.transform = 'translateX(' + (dir > 0 ? 100 + pct : -100 + pct) + '%)';
        }
      }, { passive: true });
      wrap.addEventListener('touchend', (e) => {
        if (!tracking) return;
        tracking = false;
        const t = e.changedTouches && e.changedTouches[0];
        const dx = t ? t.clientX - sx : 0;
        const dy = t ? Math.abs(t.clientY - sy) : 0;
        const dt = Date.now() - st;
        const w = wrap.clientWidth || 320;
        const threshold = Math.max(60, w * 0.22);
        const swiped = Math.abs(dx) > threshold && Math.abs(dx) > dy * 1.5 && dt < 700;
        if (!ghost || !cur || !target) { clearGhost(); return; }
        if (swiped) {
          const endDir = dx < 0 ? 1 : -1;
          cur.style.transition = 'transform .25s cubic-bezier(.22,1,.36,1)';
          cur.style.transform = 'translateX(' + (-endDir * 100) + '%)';
          ghost.style.transition = 'transform .25s cubic-bezier(.22,1,.36,1)';
          ghost.style.transform = 'translateX(0)';
          setTimeout(() => {
            const courses = (state.schedule && state.schedule.courses) || [];
            const maxWeek = deps.inferMaxWeek(courses);
            state.weekLocked = true;
            state.viewWeek = Math.min(maxWeek, Math.max(1, target));
            updateWeekView();
          }, 260);
          setTimeout(clearGhost, 320);
        } else {
          cur.style.transition = 'transform .28s cubic-bezier(.22,1,.36,1)';
          cur.style.transform = 'translateX(0)';
          ghost.style.transition = 'transform .28s cubic-bezier(.22,1,.36,1)';
          ghost.style.transform = 'translateX(' + (dir > 0 ? '100%' : '-100%') + ')';
          setTimeout(clearGhost, 300);
        }
      }, { passive: true });
    });
    scope.querySelectorAll('[data-week-reset]').forEach((button) => {
      if (!markCleanUiBound(button, 'weekReset')) return;
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        state.weekLocked = false;
        const system = deps.getCurrentWeekNumber() || state._termWeek || 1;
        state.viewWeek = system;
        updateWeekView();
        const label = document.querySelector('#urppp-clean-root .uc-week-label');
        if (label) {
          label.classList.remove('uc-pop');
          void label.offsetWidth;
          label.classList.add('uc-pop');
        }
      });
    });
  }

  const modalStack = [];
  let disposeExamPlan = null;

  function releaseExamPlan() {
    if (!disposeExamPlan) return;
    disposeExamPlan();
    disposeExamPlan = null;
  }

  function openModal(title, body, footer, options) {
    options = options || {};
    const el = deps.ensureRoot();
    const mask = el.querySelector('#uc-mask');
    const modal = el.querySelector('#uc-modal');
    // 不能用 innerHTML 恢复考试表单，替换时释放原页。
    if (disposeExamPlan) {
      releaseExamPlan();
      options = { ...options, stack: false };
    }
    // 栈式弹窗：保留下层（如教室列表），上层详情关闭后回到下层
    if (options.stack && modal.classList.contains('open')) {
      modalStack.push({
        title: el.querySelector('#uc-modal-title').textContent,
        body: el.querySelector('#uc-modal-body').innerHTML,
        ft: el.querySelector('#uc-modal-ft').innerHTML,
        mode: (modal.dataset && modal.dataset.mode) || '',
      });
    } else if (!options.stack) {
      modalStack.length = 0;
    }
    const mode = options.mode || '';
    if (modal.dataset) {
      if (mode) modal.dataset.mode = mode;
      else delete modal.dataset.mode;
    }
    const hasFooter = !!(footer && String(footer).trim());
    if (modal.classList) {
      if (hasFooter) modal.classList.remove('uc-modal-no-ft');
      else modal.classList.add('uc-modal-no-ft');
    }
    mask.classList.add('open');
    modal.classList.add('open');
    if (typeof document !== 'undefined' && document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.add('urppp-modal-open');
    }
    el.querySelector('#uc-modal-title').textContent = title;
    const bodyEl = el.querySelector('#uc-modal-body');
    bodyEl.innerHTML = body;
    if (bodyEl && typeof bodyEl.scrollTop === 'number') bodyEl.scrollTop = 0;
    el.querySelector('#uc-modal-ft').innerHTML = footer || '';
    bindUI(bodyEl);
    bindUI(el.querySelector('#uc-modal-ft'));
    deps.applyPersonalDisplay(el.querySelector('#uc-modal'));
  }

  function closeModal() {
    releaseExamPlan();
    const el = deps.rootEl();
    if (!el) return;
    const modal = el.querySelector('#uc-modal');
    if (modalStack.length) {
      const prev = modalStack.pop();
      if (modal && modal.dataset) {
        if (prev.mode) modal.dataset.mode = prev.mode;
        else delete modal.dataset.mode;
      }
      if (modal && modal.classList) {
        if (prev.ft && String(prev.ft).trim()) modal.classList.remove('uc-modal-no-ft');
        else modal.classList.add('uc-modal-no-ft');
      }
      el.querySelector('#uc-modal-title').textContent = prev.title;
      el.querySelector('#uc-modal-body').innerHTML = prev.body;
      el.querySelector('#uc-modal-ft').innerHTML = prev.ft || '';
      bindUI(el.querySelector('#uc-modal-body'));
      bindUI(el.querySelector('#uc-modal-ft'));
      return;
    }
    el.querySelector('#uc-mask').classList.remove('open');
    if (modal) modal.classList.remove('open');
    if (typeof document !== 'undefined' && document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.remove('urppp-modal-open');
    }
  }

  function openScoreModal(kind) {
    const pass = (state.scores && state.scores.passing && state.scores.passing[0]) || { courses: [], summary: deps.summarizeCourses([]) };
    const schemes = (state.scores && state.scores.schemes) || [];
    if (kind === 'scheme' && state.scores && state.scores.majorIdx != null && state._schemeInited !== true) {
      state.activeSchemeIdx = state.scores.majorIdx || 0;
      state._schemeInited = true;
    }
    const scheme = schemes[state.activeSchemeIdx] || schemes[0] || { courses: [], summary: deps.summarizeCourses([]), title: '方案成绩' };
    const pack = kind === 'scheme' ? scheme : pass;
    const key = kind === 'scheme' ? 'scheme' : 'passing';
    if (!state.selected[key]) state.selected[key] = new Set();
    const switcher = kind === 'scheme' && schemes.length > 1
      ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">${schemes.map((s, i) =>
        `<button type="button" class="uc-btn ${i === state.activeSchemeIdx ? 'primary' : ''}" data-scheme-idx="${i}"><span data-urppp-private="organization">${deps.escapeHtml((s.title || '方案').slice(0, 28))}</span></button>`).join('')}</div>`
      : '';
    const scoreCellHtml = (c) => {
      const uneval = !!(c && (c.unevaluated || deps.isUnevaluatedScore(c.score)));
      const sc = deps.scoreToNumber(c && c.score);
      let cls = '';
      if (uneval) {
        cls = (sc != null && sc < 60) ? 'uneval-fail' : 'uneval';
      } else if (sc != null) {
        cls = sc >= 60 ? 'pass' : 'fail';
      } else if (/不及格|不合格|不通过/.test(String(c && c.score || ''))) {
        cls = 'fail';
      } else if (c && c.score) {
        cls = 'pass';
      }
      const label = deps.escapeHtml((c && c.score) || '—');
      const jump = uneval ? (c.evalUrl || '/student/teachingEvaluation/newEvaluation/index') : '';
      if (jump) {
        return `<span class="uc-score-cell ${cls}" data-eval-url="${deps.escapeHtml(jump)}" title="未评教，点击前往评教">${label}</span>`;
      }
      return `<span class="uc-score-cell ${cls}">${label}</span>`;
    };
    const allowNewBadge = !!(state.newScores && (state.newScores.forced || typeof deps.isScoreAlertEnabled !== 'function' || deps.isScoreAlertEnabled()));
    const newKeys = (allowNewBadge && state.newScores && state.newScores.keys instanceof Set) ? state.newScores.keys : null;
    const rows = (pack.courses || []).map((c, idx) => {
      const on = state.selected[key].has(idx);
      const gpa = (deps.isValidOfficialGpa(c.officialGpa) ? c.officialGpa : deps.scoreToGpa(c.score));
      const uneval = !!(c.unevaluated || deps.isUnevaluatedScore(c.score));
      const isNew = !!(newKeys && newKeys.has(scoreItemKey(c)));
      const newBadge = isNew ? '<span class="uc-new-badge">新</span>' : '';
      return `<tr class="${on ? 'is-on' : ''}${uneval ? ' is-uneval' : ''}${isNew ? ' is-new' : ''}" data-idx="${idx}">
        <td class="uc-namecell"><span class="uc-selmark" aria-hidden="true">${on ? '✓' : ''}</span><span class="uc-cname">${deps.escapeHtml(c.name)}</span>${newBadge}</td>
        <td><span class="uc-attr-pill">${deps.escapeHtml(c.attr || '—')}</span></td>
        <td data-urppp-private="credit">${c.credit}</td>
        <td data-urppp-private="grade">${scoreCellHtml(c)}</td>
        <td data-urppp-private="gpa">${uneval || gpa == null ? '—' : gpa}</td>
      </tr>`;
    }).join('');
    openModal(kind === 'scheme' ? ('方案成绩 · ' + (scheme.title || '')) : '全部及格成绩', `
      ${switcher}${deps.metricHtml(pack.summary, kind === 'scheme' ? 'scheme' : 'passing')}
      <div id="uc-score-wrap">
        <table class="uc-table" id="uc-score-table"><thead><tr><th>课程</th><th>属性</th><th>学分</th><th>成绩</th><th>绩点</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">暂无数据</td></tr>'}</tbody></table>
        <div class="uc-select-box" id="uc-select-box"></div>
      </div>`, `<div id="uc-calc">已选 0 门</div><button type="button" class="uc-btn" id="uc-open-sim" data-action="gpa-sim">GPA 试算</button><button type="button" class="uc-btn" id="uc-credible" data-href="/student/integratedQuery/scoreQuery/credibleReportCard/index">可信证明</button><button type="button" class="uc-btn" id="uc-clear">清空</button>`, { mode: 'score' });
    const modalTitle = document.querySelector('#uc-modal-title');
    if (modalTitle) {
      if (kind === 'scheme') modalTitle.setAttribute('data-urppp-private', 'organization');
      else modalTitle.removeAttribute('data-urppp-private');
      deps.applyPersonalDisplay(modalTitle.parentElement || modalTitle);
    }
    const body = document.querySelector('#uc-modal-body');
    const calc = document.getElementById('uc-calc');
    const table = document.getElementById('uc-score-table');
    const wrap = document.getElementById('uc-score-wrap');
    const box = document.getElementById('uc-select-box');

    const paint = () => {
      table.querySelectorAll('tbody tr[data-idx]').forEach((tr) => {
        const index = parseInt(tr.getAttribute('data-idx'), 10);
        const on = state.selected[key].has(index);
        tr.classList.toggle('is-on', on);
        const mark = tr.querySelector('.uc-selmark');
        if (mark) mark.textContent = on ? '✓' : '';
      });
      const selected = [];
      state.selected[key].forEach((index) => { if (pack.courses[index]) selected.push(pack.courses[index]); });
      const sum = deps.summarizeCoursesPreferOfficial(selected);
      if (calc) {
        calc.className = 'uc-calc';
        calc.innerHTML = selected.length
          ? `已选 <b>${selected.length}</b> 门 · 学分 <b data-urppp-private="credit">${sum.totalCredit}</b> · 均分 <b data-urppp-private="grade">${sum.avgScore}</b> · 绩点 <b data-urppp-private="gpa">${sum.avgGpa}</b>`
          : '已选 0 门';
      }
    };

    const toggleIdx = (index, force) => {
      if (force === true) state.selected[key].add(index);
      else if (force === false) state.selected[key].delete(index);
      else if (state.selected[key].has(index)) state.selected[key].delete(index);
      else state.selected[key].add(index);
    };

    // 点击行选择
    let suppressClick = false;
    table.querySelectorAll('tbody tr[data-idx]').forEach((tr) => {
      tr.addEventListener('click', (event) => {
        if (suppressClick) { suppressClick = false; return; }
        const index = parseInt(tr.getAttribute('data-idx'), 10);
        toggleIdx(index);
        paint();
      });
    });

    // 拖拽框选：选择框相对 wrap 绝对定位，避免被 modal transform 造成漂移
    let dragging = false;
    let x0 = 0;
    let y0 = 0;
    let baseSet = null;
    const rowsEls = () => Array.from(table.querySelectorAll('tbody tr[data-idx]'));
    const placeBox = (x1, y1) => {
      if (!box || !wrap) return { left: 0, top: 0, right: 0, bottom: 0, w: 0, h: 0 };
      const rect = wrap.getBoundingClientRect();
      const leftValue = Math.min(x0, x1);
      const topValue = Math.min(y0, y1);
      const rightValue = Math.max(x0, x1);
      const bottomValue = Math.max(y0, y1);
      const width = rightValue - leftValue;
      const height = bottomValue - topValue;
      const left = leftValue - rect.left + wrap.scrollLeft;
      const top = topValue - rect.top + wrap.scrollTop;
      box.style.display = (width > 3 || height > 3) ? 'block' : 'none';
      box.style.left = left + 'px';
      box.style.top = top + 'px';
      box.style.width = width + 'px';
      box.style.height = height + 'px';
      return { left: leftValue, top: topValue, right: rightValue, bottom: bottomValue, w: width, h: height };
    };
    const onMoveSel = (event) => {
      if (!dragging) return;
      event.preventDefault();
      const sel = placeBox(event.clientX, event.clientY);
      if (sel.w <= 3 && sel.h <= 3) return;
      state.selected[key] = new Set(baseSet);
      rowsEls().forEach((tr) => {
        const r = tr.getBoundingClientRect();
        const hit = !(r.right < sel.left || r.left > sel.right || r.bottom < sel.top || r.top > sel.bottom);
        if (!hit) return;
        const index = parseInt(tr.getAttribute('data-idx'), 10);
        if (baseSet.has(index)) state.selected[key].delete(index);
        else state.selected[key].add(index);
      });
      paint();
    };
    const onUpSel = (event) => {
      const moved = Math.abs(event.clientX - x0) > 3 || Math.abs(event.clientY - y0) > 3;
      dragging = false;
      if (box) box.style.display = 'none';
      document.removeEventListener('mousemove', onMoveSel, true);
      document.removeEventListener('mouseup', onUpSel, true);
      if (moved) suppressClick = true;
      paint();
    };
    wrap.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      dragging = true;
      x0 = event.clientX;
      y0 = event.clientY;
      baseSet = new Set(state.selected[key]);
      placeBox(x0, y0);
      document.addEventListener('mousemove', onMoveSel, true);
      document.addEventListener('mouseup', onUpSel, true);
    });

    body.querySelectorAll('[data-scheme-idx]').forEach((button) => button.addEventListener('click', () => {
      state.activeSchemeIdx = parseInt(button.getAttribute('data-scheme-idx'), 10) || 0;
      state._schemeUserSelected = true;
      openScoreModal('scheme');
    }));
    const clear = document.getElementById('uc-clear');
    if (clear) clear.onclick = () => { state.selected[key] = new Set(); paint(); };
    paint();
  }

  function openGpaSandboxModal() {
    const passCourses = (state.scores && state.scores.passing && state.scores.passing[0] && state.scores.passing[0].courses) || [];
    const scheduleCourses = (state.schedule && state.schedule.courses) || [];
    if (!Array.isArray(state.gpaSandboxRows) || !state.gpaSandboxRows.length) {
      const pending = extractPendingCourses(scheduleCourses, passCourses);
      state.gpaSandboxRows = pending.length
        ? pending
        : [{ id: 'custom_0', name: '示例课程', credit: 3, required: true, score: '' }];
    }

    const levelOptionsHtml = (selectedScore) => {
      const matched = SANDBOX_LEVEL_PRESETS.find((p) => String(p.score) === String(selectedScore) || p.level === String(selectedScore).toUpperCase());
      return '<option value="">等级</option>' + SANDBOX_LEVEL_PRESETS.map((p) => (
        `<option value="${p.score}"${matched && matched.level === p.level ? ' selected' : ''}>${p.level} ${p.gpa.toFixed(1)}</option>`
      )).join('');
    };

    const rowHtml = (row, idx) => {
      const g = row.score !== '' ? deps.scoreToGpa(row.score) : null;
      return `<div class="uc-sim-row" data-sim-idx="${idx}">
        <input type="text" class="uc-sim-name" data-sim-field="name" value="${deps.escapeHtml(row.name || '')}" placeholder="课程名" aria-label="课程名">
        <div class="uc-sim-credit-box"><input type="number" inputmode="decimal" class="uc-sim-num" data-sim-field="credit" value="${row.credit}" min="0.5" max="20" step="0.5" aria-label="学分"><span>分</span></div>
        <button type="button" class="uc-btn uc-sim-req${row.required ? ' primary' : ''}" data-sim-toggle-req="${idx}">${row.required ? '必修' : '选修'}</button>
        <div class="uc-sim-score-wrap">
          <input type="text" inputmode="decimal" class="uc-sim-score" data-sim-field="score" value="${deps.escapeHtml(String(row.score ?? ''))}" placeholder="分数" aria-label="预估分数">
          <select class="uc-sim-level" data-sim-level="${idx}" aria-label="快捷选择等级">${levelOptionsHtml(row.score)}</select>
        </div>
        <span class="uc-sim-gpa${g != null ? ' is-set' : ''}" data-sim-gpa="${idx}">${g == null ? '—' : Number(g).toFixed(1)}</span>
        <button type="button" class="uc-btn uc-sim-del" data-sim-del="${idx}" title="移除" aria-label="移除">×</button>
      </div>`;
    };

    const formatDelta = (delta, digits = 3) => {
      if (!(Math.abs(delta) > 1e-6)) return '<span class="uc-sim-delta flat">±0</span>';
      const cls = delta > 0 ? 'up' : 'down';
      const sign = delta > 0 ? '+' : '';
      return `<span class="uc-sim-delta ${cls}">${sign}${delta.toFixed(digits)}</span>`;
    };

    openModal('GPA 试算', `
      <div class="uc-sim-summary" id="uc-sim-summary"></div>
      <div class="uc-sim-scroll">
        <div class="uc-sim-toolbar">
          <div class="uc-sim-fills">
            <button type="button" class="uc-btn" data-sim-fill="90" title="全部填入 90 分 (A / 4.0)">全 A</button>
            <button type="button" class="uc-btn" data-sim-fill="85" title="全部填入 85 分 (A- / 3.7)">全 A-</button>
            <button type="button" class="uc-btn" data-sim-fill="80" title="全部填入 80 分 (B+ / 3.3)">全 B+</button>
            <button type="button" class="uc-btn" data-sim-fill="76" title="全部填入 76 分 (B / 3.0)">全 B</button>
            <button type="button" class="uc-btn" data-sim-fill="">清空</button>
          </div>
          <button type="button" class="uc-btn primary" id="uc-sim-add">+ 添加</button>
        </div>
        <div class="uc-sim-board">
          <div class="uc-sim-head" aria-hidden="true">
            <span>课程</span><span class="uc-sim-c">学分</span><span class="uc-sim-c">性质</span><span>预估成绩</span><span class="uc-sim-c">绩点</span><span></span>
          </div>
          <div class="uc-sim-list" id="uc-sim-list"></div>
        </div>
      </div>
    `, '<div id="uc-sim-foot-note" class="uc-sim-foot-note"></div><button type="button" class="uc-btn" id="uc-sim-reset" title="重置为本学期未出分课">重置</button>', { mode: 'sandbox' });

    const summaryEl = document.getElementById('uc-sim-summary');
    const listEl = document.getElementById('uc-sim-list');
    const footNote = document.getElementById('uc-sim-foot-note');

    const updateSummary = () => {
      const res = simulateGpa({
        baseCourses: passCourses,
        hypotheticalCourses: state.gpaSandboxRows,
        scoreToNumber: deps.scoreToNumber,
        scoreToGpa: deps.scoreToGpa,
        isValidOfficialGpa: deps.isValidOfficialGpa,
      });
      if (summaryEl) {
        summaryEl.innerHTML = `
          <div class="uc-sim-card">
            <em>总绩点</em>
            <div class="uc-sim-val"><span class="uc-sim-base">${res.base.avgGpa.toFixed(3)} →</span><b>${res.sim.avgGpa.toFixed(3)}</b>${formatDelta(res.deltaGpa, 3)}</div>
          </div>
          <div class="uc-sim-card">
            <em>必修绩点</em>
            <div class="uc-sim-val"><span class="uc-sim-base">${res.base.requiredGpa.toFixed(3)} →</span><b>${res.sim.requiredGpa.toFixed(3)}</b>${formatDelta(res.deltaRequiredGpa, 3)}</div>
          </div>
          <div class="uc-sim-card">
            <em>加权均分</em>
            <div class="uc-sim-val"><span class="uc-sim-base">${res.base.avgScore.toFixed(2)} →</span><b>${res.sim.avgScore.toFixed(2)}</b>${formatDelta(res.deltaAvgScore, 2)}</div>
          </div>`;
      }
      if (footNote) {
        footNote.innerHTML = `基线 <b>${passCourses.length}</b> 门 · 试算 <b>${res.activeCount}</b> 门 · 总 <b>${res.sim.totalCredit}</b> 学分`;
      }
    };

    const renderRows = () => {
      if (!listEl) return;
      listEl.innerHTML = state.gpaSandboxRows.length
        ? state.gpaSandboxRows.map((row, idx) => rowHtml(row, idx)).join('')
        : '<div class="uc-empty">暂无试算课程，点击「+ 添加」开始推演</div>';
      updateSummary();
    };

    if (listEl) {
      listEl.addEventListener('input', (event) => {
        const target = event.target;
        const rowEl = target && target.closest && target.closest('.uc-sim-row[data-sim-idx]');
        if (!rowEl) return;
        const idx = parseInt(rowEl.getAttribute('data-sim-idx'), 10);
        const row = state.gpaSandboxRows[idx];
        if (!row) return;
        const field = target.getAttribute('data-sim-field');
        if (field === 'name') row.name = target.value;
        else if (field === 'credit') row.credit = Math.max(0, Number(target.value) || 0);
        else if (field === 'score') {
          row.score = target.value.trim();
          const gpaCell = rowEl.querySelector(`[data-sim-gpa="${idx}"]`);
          const g = row.score !== '' ? deps.scoreToGpa(row.score) : null;
          if (gpaCell) {
            gpaCell.textContent = g == null ? '—' : Number(g).toFixed(1);
            gpaCell.classList.toggle('is-set', g != null);
          }
          const sel = rowEl.querySelector(`[data-sim-level="${idx}"]`);
          if (sel) {
            const matched = SANDBOX_LEVEL_PRESETS.find((p) => String(p.score) === row.score || p.level === row.score.toUpperCase());
            sel.value = matched ? String(matched.score) : '';
          }
        }
        updateSummary();
      });

      listEl.addEventListener('change', (event) => {
        const target = event.target;
        if (!target || !target.hasAttribute('data-sim-level')) return;
        const idx = parseInt(target.getAttribute('data-sim-level'), 10);
        const row = state.gpaSandboxRows[idx];
        if (!row) return;
        row.score = target.value;
        const rowEl = target.closest('.uc-sim-row[data-sim-idx]');
        const scoreInput = rowEl && rowEl.querySelector('[data-sim-field="score"]');
        if (scoreInput) scoreInput.value = row.score;
        const gpaCell = rowEl && rowEl.querySelector(`[data-sim-gpa="${idx}"]`);
        const g = row.score !== '' ? deps.scoreToGpa(row.score) : null;
        if (gpaCell) {
          gpaCell.textContent = g == null ? '—' : Number(g).toFixed(1);
          gpaCell.classList.toggle('is-set', g != null);
        }
        updateSummary();
      });

      listEl.addEventListener('click', (event) => {
        const reqBtn = event.target && event.target.closest && event.target.closest('[data-sim-toggle-req]');
        if (reqBtn) {
          const idx = parseInt(reqBtn.getAttribute('data-sim-toggle-req'), 10);
          const row = state.gpaSandboxRows[idx];
          if (row) {
            row.required = !row.required;
            reqBtn.textContent = row.required ? '必修' : '选修';
            reqBtn.classList.toggle('primary', row.required);
            updateSummary();
          }
          return;
        }
        const delBtn = event.target && event.target.closest && event.target.closest('[data-sim-del]');
        if (delBtn) {
          const idx = parseInt(delBtn.getAttribute('data-sim-del'), 10);
          state.gpaSandboxRows.splice(idx, 1);
          renderRows();
        }
      });
    }

    const body = document.getElementById('uc-modal-body');
    if (body) {
      body.querySelectorAll('[data-sim-fill]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.getAttribute('data-sim-fill') || '';
          state.gpaSandboxRows.forEach((row) => { row.score = val; });
          renderRows();
        });
      });
    }
    const addBtn = document.getElementById('uc-sim-add');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        state.gpaSandboxRows.push({
          id: 'custom_' + Date.now(),
          name: '假设课程 ' + (state.gpaSandboxRows.length + 1),
          credit: 2,
          required: true,
          score: '',
        });
        renderRows();
      });
    }
    const resetBtn = document.getElementById('uc-sim-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        const pending = extractPendingCourses(scheduleCourses, passCourses);
        state.gpaSandboxRows = pending.length
          ? pending
          : [{ id: 'custom_0', name: '示例课程', credit: 3, required: true, score: '' }];
        renderRows();
      });
    }

    renderRows();
  }

  async function openRoomModal() {
    openModal('空闲教室', '<div class="uc-loading">加载教学楼</div>', '', { mode: 'compact' });
    // 教室目录返回时可能已换成考表，只能更新发起请求的那一屏。
    const pending = deps.rootEl()?.querySelector('#uc-modal-body .uc-loading');
    const stillOpen = () => pending?.isConnected && pending.closest('#uc-modal.open');
    try {
      await deps.ensureRoomCatalogLoaded(false);
      if (!stillOpen()) return;
      openModal('空闲教室', deps.roomPickerHtml(), `<span class="uc-sub">选择楼栋查看教室×节次占用（对齐教室使用状况）</span>`, { mode: 'room' });
    } catch (error) {
      if (!stillOpen()) return;
      openModal('空闲教室', `<div class="uc-empty">${deps.escapeHtml(error && error.message || error)}</div>`, '', { mode: 'compact' });
    }
  }

  function getRoomHost(preferred) {
    if (preferred && preferred.isConnected) return preferred;
    const panel = document.querySelector('#uc-room-panel');
    if (panel && panel.offsetParent !== null) return panel;
    if (panel && state.mobileTab === 'room') return panel;
    const modalBody = document.querySelector('#uc-modal-body');
    const modal = document.querySelector('#uc-modal');
    if (modal && modal.classList.contains('open') && modalBody) return modalBody;
    return panel || modalBody || null;
  }

  async function showBuilding(building, name, preferredHost) {
    const body = getRoomHost(preferredHost);
    if (!body) {
      console.warn('[URP++] no room host');
      return;
    }
    body.innerHTML = '<div class="uc-loading">加载占用网格</div>';
    try {
      let pack = await deps.loadBuildingOccupancy(building);
      body.innerHTML = '<div class="uc-loading">匹配课程名称</div>';
      let plan = pack.planNumber || '';
      if (!plan) {
        try {
          const raw = await deps.fetchText('/student/courseSelect/thisSemesterCurriculum/ajaxStudentSchedule/callback');
          const json = JSON.parse(raw);
          plan = (json && (json.zxjxjhh || json.xnxq || (json.dateList && json.dateList[0] && json.dateList[0].zxjxjhh))) || '';
          if (!plan && json && json.xkxx && json.xkxx[0]) {
            const keys = Object.keys(json.xkxx[0] || {});
            const one = keys.length ? json.xkxx[0][keys[0]] : null;
            plan = (one && (one.zxjxjhh || one.executiveEducationPlanNumber)) || '';
          }
        } catch (_) { /* ignore */ }
      }
      if (!plan) plan = '2025-2026-2-1';
      pack.planNumber = plan;
      try {
        pack = await deps.enrichOccupancyWithCurriculum(pack, typeof building === 'object' ? building : {}, plan);
      } catch (error) {
        console.warn('[URP++] enrich occupancy', error);
      }
      state.occupancy = pack;
      state.roomDateOffset = Number(pack.dateOffset != null ? pack.dateOffset : state.roomDateOffset) || 0;
      const baseBuilding = typeof building === 'object' ? building : { path: building, name };
      state.currentBuilding = Object.assign({}, baseBuilding, {
        name: name || baseBuilding.name || '',
        dateOffset: state.roomDateOffset,
      });
      name = name || (building && building.name) || '';
      // 加载过程中 host 可能被 render 重建，重新取一次
      const host = getRoomHost(body) || body;
      host.innerHTML = deps.occupancyHtml(pack, name);
      bindUI(host);
    } catch (error) {
      const host = getRoomHost(body) || body;
      if (host) host.innerHTML = `<div class="uc-empty">${deps.escapeHtml(error && error.message || error)}</div>`;
    }
  }

  return {
    bindUI,
    closeModal,
    getRoomHost,
    openGpaSandboxModal,
    openModal,
    openRoomModal,
    openScoreModal,
    scanRooms,
    showBuilding,
  };
}
