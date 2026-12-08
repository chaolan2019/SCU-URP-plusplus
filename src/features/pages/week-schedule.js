/**
 * @file 本学期周课表布局修正与站点 divBuild 拦截模块
 */
import { scheduleCardLaneGeometry } from '../schedule-export/layout.js';

export function createWeekScheduleFixer({ ensureWeekScheduleStyles, isNativePdfIsolationActive }) {
  function fixWeekScheduleLayout() {
    if (document.getElementById('mycoursetable') || document.getElementById('courseTable') || document.getElementById('soliderbox')) {
      ensureWeekScheduleStyles();
    }
    if (isNativePdfIsolationActive()) return;
    try {
      const box = document.getElementById('soliderbox');
      if (box) {
        box.style.setProperty('width', '100%', 'important');
        box.style.setProperty('max-width', '720px', 'important');
        box.style.setProperty('min-width', '0', 'important');
        box.classList.remove('container');
        const row = box.closest('.profile-info-row');
        if (row) {
          row.style.setProperty('display', 'flex', 'important');
          row.style.setProperty('align-items', 'center', 'important');
          row.style.setProperty('width', '100%', 'important');
          row.style.setProperty('max-width', '100%', 'important');
        }
        const val = box.closest('.profile-info-value');
        if (val) {
          val.style.setProperty('width', 'auto', 'important');
          val.style.setProperty('max-width', '100%', 'important');
          val.style.setProperty('flex', '1 1 auto', 'important');
          val.style.setProperty('min-width', '0', 'important');
        }
      }

      const host = document.getElementById('mycoursetable');
      if (!host) return;
      const mobileSchedule = !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
      host.classList.toggle('urppp-mobile-schedule-scroll', mobileSchedule);
      host.style.setProperty('position', 'relative', 'important');
      host.style.setProperty('width', '100%', 'important');

      // 移动端先给课表稳定列宽，避免窄列换行反向抬高整张课表。
      let unitH = 72;
      if (!mobileSchedule) {
        host.querySelectorAll('#courseTableBody tr, table tbody tr').forEach((tr) => {
          const h = tr.offsetHeight || 0;
          if (h > unitH) unitH = h;
        });
      }
      // 若行还没内容高度，保持 72
      if (unitH < 56) unitH = 72;

      // 先按 classNum 内容需要抬高 unitH（用 scrollHeight 但不改 position）
      host.querySelectorAll('div.class_div').forEach((div) => {
        const n = parseInt(div.getAttribute('classNum') || '1', 10) || 1;
        // 当前若已有宽度，scrollHeight 可用
        const h = div.scrollHeight || 0;
        if (h > 0) {
          const required = Math.ceil(h / n);
          unitH = mobileSchedule
            ? Math.max(unitH, Math.min(required, 88))
            : Math.max(unitH, required);
        }
      });
      if (mobileSchedule) {
        unitH = Math.min(Math.max(unitH, 72), 88);
      } else {
        if (unitH < 64) unitH = 72;
        if (unitH > 160) unitH = 120; // 防止异常撑爆
      }

      host.querySelectorAll('#courseTableBody tr, table tbody tr').forEach((tr) => {
        tr.style.setProperty('height', unitH + 'px', 'important');
      });

      host.querySelectorAll('td').forEach((td) => {
        const blocks = Array.from(td.querySelectorAll(':scope > div.class_div'));
        if (!blocks.length) return;
        td.style.setProperty('position', 'relative', 'important');
        td.style.setProperty('vertical-align', 'top', 'important');
        td.style.setProperty('overflow', 'visible', 'important');

        const tdWidth = td.getBoundingClientRect().width || td.offsetWidth || td.clientWidth || 0;
        const tdStyle = getComputedStyle(td);
        const table = td.closest('table');
        const tableStyle = table ? getComputedStyle(table) : null;
        const borderWidth = parseFloat(tdStyle.borderLeftWidth) || 0;
        const leftEdgeOffset = tableStyle && tableStyle.borderCollapse === 'collapse' ? borderWidth / 2 : borderWidth;
        const laneCount = Math.max(1, blocks.length);
        blocks.forEach((div, idx) => {
          const n = parseInt(div.getAttribute('classNum') || '1', 10) || 1;
          const geometry = scheduleCardLaneGeometry(tdWidth, laneCount, idx, leftEdgeOffset);
          const left = geometry.left;
          const width = geometry.width;
          // 直接写最终几何；最后一栏与单元格右边界严格重合，不预留视觉缝隙。
          div.style.setProperty('position', 'absolute', 'important');
          div.style.setProperty('top', '0px', 'important');
          div.style.setProperty('left', left + 'px', 'important');
          div.style.setProperty('right', 'auto', 'important');
          div.style.setProperty('bottom', 'auto', 'important');
          div.style.setProperty('transform', 'none', 'important');
          div.style.setProperty('width', width + 'px', 'important');
          div.style.setProperty('max-width', 'none', 'important');
          div.style.setProperty('height', (unitH * n) + 'px', 'important');
          div.style.setProperty('margin', '0', 'important');
          div.style.setProperty('box-sizing', 'border-box', 'important');
          div.style.setProperty('z-index', '2', 'important');
          div.style.setProperty('overflow', 'hidden', 'important');
        });
      });
    } catch (err) {
      console.warn('[URP++] week schedule fix failed', err);
    }
  }

  function patchSiteDivBuild() {
    try {
      const g = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
      if (!g || g.__urpppDivBuildPatched) return;
      // 只对周课表生效。#soliderbox 在选课页的时间筛选器上同样存在（同一套站点组件
      // 渲染），但那里没有 #mycoursetable，布局纠正本就什么也不做，替换 divBuild 只会
      // 让站点自己的渲染（把空闲格刷回本色）不再执行——净损失。
      if (!document.getElementById('mycoursetable')) return;
      // 可能尚未定义，稍后重试
      if (typeof g.divBuild !== 'function') return;
      g.__urpppDivBuildPatched = true;
      const orig = g.divBuild;
      g.__urpppOriginalDivBuild = orig;
      // 站点原函数内部可能又调到这个名字（已指向我们的包装），加个重入护栏
      let building = false;
      g.divBuild = function () {
        if (building) return;
        building = true;
        // 站点原逻辑用整页 offset 摆位，中坚态会被画出来（课先甩到右侧）。
        // 但不能因此把原函数整个丢掉：它还负责把空闲格刷回本色、写完卡片，
        // 丢掉之后整片网格就只剩一个颜色（选课页的时间筛选器就是这样）。
        // 做法是让它跑完，紧接着在同一次任务里纠正布局，中间不给绘制机会。
        const host = document.getElementById('mycoursetable') || document.getElementById('soliderbox');
        const previousVisibility = host ? host.style.visibility : '';
        if (host) host.style.visibility = 'hidden';
        try {
          orig.apply(this, arguments);
        } catch (_) { /* 站点逻辑失败也要继续纠正 */ }
        try {
          fixWeekScheduleLayout();
        } catch (_) { /* ignore */ } finally {
          building = false;
          if (host) host.style.visibility = previousVisibility;
        }
      };
      // jQuery resize 也会调 divBuild；保持函数名
      try { g.divBuild._urppp = true; } catch (_) { /* ignore */ }
    } catch (err) {
      console.warn('[URP++] patch divBuild failed', err);
    }
  }

  let weekScheduleObserverEntry = null;
  let weekScheduleGlobalBound = false;

  function scheduleWeekScheduleFix() {
    const host = document.getElementById('mycoursetable') || document.getElementById('page-content-template') || document.body;
    if (weekScheduleObserverEntry && weekScheduleObserverEntry.root === host && host?.isConnected) {
      fixWeekScheduleLayout();
      return;
    }
    if (weekScheduleObserverEntry) weekScheduleObserverEntry.disconnect();
    weekScheduleObserverEntry = null;
    const bindGlobals = !weekScheduleGlobalBound;
    weekScheduleGlobalBound = true;
    let busy = false;
    const run = () => {
      if (busy || isNativePdfIsolationActive()) return;
      if (!document.getElementById('soliderbox') && !document.getElementById('mycoursetable')) return;
      busy = true;
      try {
        patchSiteDivBuild();
        fixWeekScheduleLayout();
      } finally {
        setTimeout(() => { busy = false; }, 40);
      }
    };
    // 尽早 patch，减少首帧错位
    patchSiteDivBuild();
    ;[0, 50, 150, 400, 1000, 2000].forEach((ms) => setTimeout(() => {
      patchSiteDivBuild();
      run();
    }, ms));

    if (bindGlobals) window.addEventListener('resize', () => {
      clearTimeout(window.__urpppWeekSchedResize);
      window.__urpppWeekSchedResize = setTimeout(run, 120);
    });

    // 新 class_div 一插入立刻钉到 left:0，避免先显示站点大 offset
    const pinNew = (node) => {
      if (!node || isNativePdfIsolationActive()) return;
      const list = [];
      if (node.nodeType === 1) {
        if (node.matches && node.matches('div.class_div')) list.push(node);
        if (node.querySelectorAll) node.querySelectorAll('div.class_div').forEach((el) => list.push(el));
      }
      list.forEach((div) => {
        const td = div.parentElement;
        if (td && td.tagName === 'TD') {
          td.style.setProperty('position', 'relative', 'important');
        }
        // 先钉在格内左上，稍后 run 再算半宽/高度
        div.style.setProperty('position', 'absolute', 'important');
        div.style.setProperty('top', '0px', 'important');
        div.style.setProperty('left', '0px', 'important');
        div.style.setProperty('right', 'auto', 'important');
        div.style.setProperty('transform', 'none', 'important');
        div.style.setProperty('width', '100%', 'important');
        div.style.setProperty('margin', '0', 'important');
        div.style.setProperty('box-sizing', 'border-box', 'important');
      });
    };

    const obs = new MutationObserver((muts) => {
      if (isNativePdfIsolationActive()) return;
      let need = false;
      muts.forEach((m) => {
        if (m.type === 'childList') {
          m.addedNodes.forEach((n) => {
            pinNew(n);
            need = true;
          });
        }
        // 站点 divBuild 会改 style left/top —— 立刻打回相对定位
        if (m.type === 'attributes' && m.attributeName === 'style' && m.target && m.target.classList && m.target.classList.contains('class_div')) {
          const div = m.target;
          const left = div.style.left || '';
          // 若 left 是很大的页坐标（如 800px+）或含异常值，立即钉回
          const px = parseFloat(left);
          if (!left || left === 'auto' || (Number.isFinite(px) && px > 200)) {
            div.style.setProperty('left', '0px', 'important');
            div.style.setProperty('top', '0px', 'important');
            div.style.setProperty('position', 'absolute', 'important');
          }
          need = true;
        }
      });
      if (!need) return;
      clearTimeout(window.__urpppWeekSchedMut);
      // 用 rAF 尽快布局，减少可见闪烁
      window.__urpppWeekSchedMut = setTimeout(() => {
        requestAnimationFrame(run);
      }, 16);
    });
    if (host) {
      obs.observe(host, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class']
      });

      let resizeObserver = null;
      let resizeFrame = 0;
      let resizeSettleTimer = 0;
      if (host.id === 'mycoursetable' && typeof window.ResizeObserver === 'function') {
        let observedWidth = host.getBoundingClientRect().width || 0;
        resizeObserver = new window.ResizeObserver((entries) => {
          const width = entries[0]?.contentRect?.width || host.getBoundingClientRect().width || 0;
          if (!width || Math.abs(width - observedWidth) < 0.5) return;
          observedWidth = width;
          if (!resizeFrame) {
            resizeFrame = requestAnimationFrame(() => {
              resizeFrame = 0;
              run();
            });
          }
          clearTimeout(resizeSettleTimer);
          resizeSettleTimer = setTimeout(run, 80);
        });
        resizeObserver.observe(host);
      }

      weekScheduleObserverEntry = {
        root: host,
        observer: obs,
        disconnect() {
          obs.disconnect();
          if (resizeObserver) resizeObserver.disconnect();
          if (resizeFrame) cancelAnimationFrame(resizeFrame);
          clearTimeout(resizeSettleTimer);
        },
      };
    }
    if (bindGlobals) document.addEventListener('mouseup', () => {
      if (!document.getElementById('soliderbox')) return;
      setTimeout(run, 200);
      setTimeout(run, 500);
    }, true);
  }


  return { fixWeekScheduleLayout, patchSiteDivBuild, scheduleWeekScheduleFix };
}
