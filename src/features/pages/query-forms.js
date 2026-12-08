/**
 * @file 教务传统子页表单、Chosen 下拉、学籍信息、空闲教室列表与标签栏美化模块
 */
import { createPagebarBeautifier } from '../table-beautify/pagebar.js';
import { createPagebarLifecycle } from '../table-beautify/pagebar-lifecycle.js';
import { menuIconSvg } from '../navigation/menu-icons.js';
import { beautifyWorkRestSchedule as runBeautifyWorkRestSchedule } from './work-rest-schedule.js';

export function createQueryFormsBeautifier({
  urpppCardBorderValue,
  ensureWorkRestScheduleStyles,
  ensureRoomSelectorStyles,
}) {
  function fixSinglePairProfileForms() {
    try {
      document.querySelectorAll('.profile-user-info, .profile-user-info-striped').forEach((root) => {
        if (root.classList.contains('setLabelWidth')) return;
        if (root.classList.contains('urppp-query-form')) return;
        if (root.querySelector('.urppp-query-pair')) return;
        const rows = Array.from(root.querySelectorAll(':scope > .profile-info-row, .profile-info-row'));
        if (!rows.length) return;
        const multi = rows.some((row) =>
          Array.from(row.children).filter((el) => el.classList && el.classList.contains('profile-info-name')).length >= 2
        );
        if (multi) return;
        // 单对信息表
        root.classList.remove('urppp-query-form');
        root.style.setProperty('width', '100%', 'important');
        root.style.setProperty('max-width', '100%', 'important');
        root.style.setProperty('display', 'block', 'important');
        ensureProfileCardShell(root);
        rows.forEach((row) => {
          row.classList.remove('urppp-query-row', 'urppp-dual-pair');
          delete row.dataset.urpppQueryDone;
          delete row.dataset.urpppQueryCols;
          // 拆 pair
          const pairs = Array.from(row.querySelectorAll(':scope > .urppp-query-pair'));
          if (pairs.length) {
            const items = [];
            pairs.forEach((p) => Array.from(p.children).forEach((c) => items.push(c)));
            while (row.firstChild) row.removeChild(row.firstChild);
            items.forEach((el) => row.appendChild(el));
          }
          row.style.setProperty('display', 'grid', 'important');
          row.style.setProperty('grid-template-columns', '140px minmax(0,1fr)', 'important');
          row.style.setProperty('align-items', 'stretch', 'important');
          row.style.setProperty('width', '100%', 'important');
          Array.from(row.children).forEach((el) => {
            if (!el.classList) return;
            el.style.setProperty('float', 'none', 'important');
            el.style.setProperty('margin-left', '0', 'important');
            el.style.setProperty('width', 'auto', 'important');
            el.style.setProperty('max-width', 'none', 'important');
            el.style.setProperty('display', 'flex', 'important');
            el.style.setProperty('align-items', 'center', 'important');
            el.style.setProperty('box-sizing', 'border-box', 'important');
          });
        });
      });
    } catch (err) {
      console.warn('[URP++] single pair profile fix failed', err);
    }
  }
  function alignRollInfoLayout() {
    const page = document.querySelector('.page-content') || document.getElementById('page-content-template');
    if (!page) return;

    // 学籍双栏：标题只做文字条（与个人信息页标题层级一致，但不做第二张卡）
    page.querySelectorAll('.col-xs-4, .col-xs-8, .col-sm-4, .col-sm-8, .col-md-4, .col-md-8').forEach((col) => {
      if (!col.querySelector('.setLabelWidth')) return;
      const card = col.querySelector('.setLabelWidth');
      if (!card) return;
      col.querySelectorAll('h4.header, h3.header, .header.smaller, .header').forEach((h) => {
        if (card.contains(h)) return;
        // 只要标题在信息卡前面（文档顺序）
        if (!(h.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
        h.classList.add('urppp-section-label');
        ['background','background-color','background-image','border','box-shadow','border-radius','padding','margin','min-height'].forEach((p) => {
          h.style.removeProperty(p);
        });
        h.style.setProperty('background', 'transparent', 'important');
        h.style.setProperty('background-color', 'transparent', 'important');
        h.style.setProperty('background-image', 'none', 'important');
        h.style.setProperty('border', '0 none transparent', 'important');
        h.style.setProperty('box-shadow', 'none', 'important');
        h.style.setProperty('border-radius', '0', 'important');
        h.style.setProperty('padding', '4px 2px 10px', 'important');
        h.style.setProperty('margin', '0 0 8px 0', 'important');
        h.style.setProperty('min-height', '0', 'important');
      });
      // 信息卡本身：与个人信息内容卡一样，无内边距
      card.classList.remove('urppp-query-form');
      card.style.setProperty('padding', '0', 'important');
      card.style.setProperty('overflow', 'hidden', 'important');
      card.style.setProperty('background', 'var(--surface)', 'important');
      card.style.setProperty('border', urpppCardBorderValue(), 'important');
      card.style.setProperty('border-radius', '12px', 'important');
      card.style.setProperty('box-shadow', 'none', 'important');
    });

    // 学籍卡若被误标成查询表单，清掉，恢复 ACE 横排
    page.querySelectorAll('.profile-user-info.setLabelWidth, .profile-user-info-striped.setLabelWidth').forEach((root) => {
      root.classList.remove('urppp-query-form');
      root.querySelectorAll('.profile-info-row').forEach((row) => {
        row.classList.remove('urppp-query-row');
        delete row.dataset.urpppQueryDone;
        delete row.dataset.urpppQueryCols;
        // 若曾被包成 pair，拆回 name/value 平铺
        const pairs = Array.from(row.querySelectorAll(':scope > .urppp-query-pair'));
        if (pairs.length) {
          const items = [];
          pairs.forEach((pair) => {
            Array.from(pair.children).forEach((c) => items.push(c));
          });
          while (row.firstChild) row.removeChild(row.firstChild);
          items.forEach((el) => row.appendChild(el));
        }
      });
    });

    // 学籍一行两对：标记 + 强制 4 列 grid，清掉站点 width:34% / float 内联
    page.querySelectorAll('.setLabelWidth .profile-info-row, .profile-user-info.setLabelWidth .profile-info-row, .profile-user-info-striped.setLabelWidth .profile-info-row').forEach((row) => {
      // 先拆 pair 残留
      const pairs = Array.from(row.querySelectorAll(':scope > .urppp-query-pair'));
      if (pairs.length) {
        const items = [];
        pairs.forEach((pair) => {
          Array.from(pair.children).forEach((c) => items.push(c));
        });
        while (row.firstChild) row.removeChild(row.firstChild);
        items.forEach((el) => row.appendChild(el));
      }
      row.classList.remove('urppp-query-row');
      delete row.dataset.urpppQueryDone;
      delete row.dataset.urpppQueryCols;

      const kids = Array.from(row.children).filter((el) =>
        el.classList && (el.classList.contains('profile-info-name') || el.classList.contains('profile-info-value'))
      );
      const names = kids.filter((el) => el.classList.contains('profile-info-name'));
      if (names.length >= 2) {
        row.classList.add('urppp-dual-pair');
        row.style.setProperty('display', 'grid', 'important');
        row.style.setProperty('grid-template-columns', '112px minmax(140px,1fr) 112px minmax(140px,1fr)', 'important');
        row.style.setProperty('align-items', 'stretch', 'important');
        row.style.setProperty('width', '100%', 'important');
        row.style.setProperty('max-width', '100%', 'important');
        row.style.setProperty('float', 'none', 'important');
        kids.forEach((el) => {
          el.style.setProperty('float', 'none', 'important');
          el.style.setProperty('clear', 'none', 'important');
          el.style.setProperty('margin', '0', 'important');
          el.style.setProperty('margin-left', '0', 'important');
          el.style.setProperty('width', 'auto', 'important');
          el.style.setProperty('max-width', 'none', 'important');
          el.style.setProperty('min-width', '0', 'important');
          el.style.setProperty('box-sizing', 'border-box', 'important');
          el.style.setProperty('display', 'flex', 'important');
          el.style.setProperty('align-items', 'center', 'important');
          // 去掉站点 style="width:34%" 等
          if (el.classList.contains('profile-info-value')) {
            el.style.removeProperty('width');
            el.style.setProperty('width', 'auto', 'important');
            el.style.setProperty('justify-content', 'flex-start', 'important');
            el.style.setProperty('white-space', 'normal', 'important');
            el.style.setProperty('word-break', 'normal', 'important');
          } else {
            el.style.setProperty('justify-content', 'flex-end', 'important');
            el.style.setProperty('white-space', 'nowrap', 'important');
          }
        });
      } else {
        row.classList.remove('urppp-dual-pair');
      }
    });
    // 学籍信息卡：对齐左侧基本信息——标题无壳，表 padding:0
    page.querySelectorAll('.profile-user-info.setLabelWidth, .profile-user-info-striped.setLabelWidth').forEach((card) => {
      card.classList.remove('urppp-query-form');
      card.style.cssText = (card.getAttribute('style') || '').replace(/padding\s*:[^;]+;?/gi, '');
      card.style.setProperty('background', 'var(--surface)', 'important');
      card.style.setProperty('border-radius', '12px', 'important');
      card.style.setProperty('overflow', 'hidden', 'important');
      card.style.setProperty('border', urpppCardBorderValue(), 'important');
      card.style.setProperty('box-shadow', 'none', 'important');
      card.style.setProperty('width', '100%', 'important');
      card.style.setProperty('max-width', '100%', 'important');
      card.style.setProperty('box-sizing', 'border-box', 'important');
      card.style.setProperty('margin', '0 0 16px 0', 'important');
      card.style.setProperty('padding', '0', 'important');
      const col = card.closest('.col-xs-4, .col-xs-8, .col-sm-4, .col-sm-8, .col-md-4, .col-md-8') || card.parentElement;
      if (!col) return;
      // 标题：同列内、在 card 之前的 h4/header
      Array.from(col.querySelectorAll('h4.header, h3.header, .header.smaller')).forEach((h) => {
        if (card.contains(h)) return;
        if (!(h.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
        h.classList.add('urppp-section-label');
        h.style.setProperty('background', 'transparent', 'important');
        h.style.setProperty('background-color', 'transparent', 'important');
        h.style.setProperty('background-image', 'none', 'important');
        h.style.setProperty('border', '0 none transparent', 'important');
        h.style.setProperty('box-shadow', 'none', 'important');
        h.style.setProperty('border-radius', '0', 'important');
        h.style.setProperty('padding', '4px 2px 10px', 'important');
        h.style.setProperty('margin', '0 0 8px 0', 'important');
        h.style.setProperty('min-height', '0', 'important');
      });
    });
    // 还原此前可能写过的 flex/宽度内联，避免破坏 col-xs-4 / col-xs-8
    page.querySelectorAll('.urppp-col-row').forEach((el) => {
      el.classList.remove('urppp-col-row');
      ['display','flex-wrap','gap','align-items','width','box-sizing'].forEach((p) => el.style.removeProperty(p));
    });
    page.querySelectorAll('[class*="col-xs-"], [class*="col-sm-"], [class*="col-md-"], [class*="col-lg-"]').forEach((col) => {
      ['float','flex','width','max-width','padding-left','padding-right','box-sizing'].forEach((p) => {
        // 只清我们可能写过的强制布局，保留页面原有 inline 尺寸需求
        if (col.style.getPropertyPriority(p) === 'important') col.style.removeProperty(p);
      });
      col.style.setProperty('padding-left', '0', 'important');
      col.style.setProperty('box-sizing', 'border-box', 'important');
    });
    // 左列右侧留缝，右列不再额外左缩进
    page.querySelectorAll('.col-xs-4, .col-sm-4, .col-md-4').forEach((col) => {
      col.style.setProperty('padding-right', '16px', 'important');
    });
    page.querySelectorAll('.col-xs-8, .col-sm-8, .col-md-8').forEach((col) => {
      col.style.setProperty('padding-left', '0', 'important');
      col.style.setProperty('padding-right', '0', 'important');
    });
    // 学籍双栏：凡列内有 setLabelWidth，标题一律去卡壳
    page.querySelectorAll('.col-xs-4, .col-xs-8, .col-sm-4, .col-sm-8, .col-md-4, .col-md-8').forEach((col) => {
      if (!col.querySelector('.setLabelWidth')) return;
      col.querySelectorAll(':scope > h4.header, :scope > .header, :scope > .header.smaller').forEach((h) => {
        h.style.cssText += ';background:transparent!important;background-color:transparent!important;border:none!important;box-shadow:none!important;border-radius:0!important;padding:4px 2px 10px!important;margin:0 0 8px 0!important;min-height:0!important;';
      });
    });
    // 若之前 hoist 过标题，刷新后会恢复；运行时若还挂在 wrap 里则放回原列顶部
    page.querySelectorAll('.urppp-section-title-wrap').forEach((wrap) => {
      const header = wrap.querySelector('h4.header, h3.header, h5.header, .header.smaller');
      if (!header) { wrap.remove(); return; }
      // 找后面的多列容器里的第一个 col，把标题塞回去
      let sib = wrap.nextElementSibling;
      while (sib && !sib.querySelector?.('.col-xs-4, .col-sm-4, .col-md-4, [class*="col-xs-"], [class*="col-sm-"]')) {
        sib = sib.nextElementSibling;
      }
      const leftCol = sib && (sib.querySelector('.col-xs-4, .col-sm-4, .col-md-4') || Array.from(sib.children).find((c) => /col-(?:xs|sm|md|lg)-([1-9]|1[01])\b/.test(c.className || '')));
      if (leftCol) {
        leftCol.insertBefore(header, leftCol.firstChild);
        delete header.dataset.urpppHoisted;
        header.style.removeProperty('width');
        header.style.removeProperty('max-width');
        header.style.removeProperty('margin-left');
        header.style.removeProperty('margin-right');
        header.style.removeProperty('box-sizing');
        header.style.removeProperty('position');
        header.style.removeProperty('left');
      }
      wrap.remove();
    });
  }
  // 查询条件：把 ACE 同行多对 name/value 包成 pair；按本行列数动态布局
  // 查询区原生 select 统一升级为 Chosen（与「学年学期」一致）
  // 注意：脚本有 @grant，页面 jQuery/Chosen 在 unsafeWindow 上
  function pageJQuery() {
    const g = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    return g.jQuery || g.$ || window.jQuery || window.$ || null;
  }

  function isPagebarSelect(sel) {
    if (!sel) return false;
    if (sel.id && String(sel.id).indexOf('pagination_pageSize_') === 0) return true;
    return !!(sel.closest && sel.closest('#urppagebar, .urppagebreak, .dataTables_paginate, [id^="sample-table-2_paginate_"]'));
  }

  function destroyPagebarChosen(sel) {
    if (!sel) return;
    try {
      const $ = pageJQuery();
      if ($ && $.fn && $(sel).data('chosen')) $(sel).chosen('destroy');
    } catch (_) { /* ignore */ }
    try {
      if (sel.parentElement) {
        sel.parentElement.querySelectorAll(':scope > .chosen-container').forEach((c) => {
          try { c.remove(); } catch (_) { /* ignore */ }
        });
      }
      if (sel.nextElementSibling && sel.nextElementSibling.classList.contains('chosen-container')) {
        try { sel.nextElementSibling.remove(); } catch (_) { /* ignore */ }
      }
    } catch (_) { /* ignore */ }
    sel.classList.remove('urppp-chosen-hidden', 'chzn-done', 'chosen');
    try { delete sel.dataset.urpppChosen; } catch (_) { /* ignore */ }
    sel.style.setProperty('display', 'inline-block', 'important');
  }

  // 防穿透：下拉选项的 mousedown/click 冒泡到容器即停，
  // 不影响 Chosen 内部选项处理器，但不会继续冒泡触发下层控件。
  // click 额外 preventDefault：Chosen 在 mousedown 选择并关闭下拉后，
  // 浏览器会重新命中测试派发 click；若位置落到下层控件上会误触发它，
  // 因此把容器内派生的 click 一并拦截。
  let chosenPickGuardUntil = 0;
  let chosenPickGuardBound = false;

  // 穿透根因（Chosen 1.1.0）：选项选择由 mouseup/touchend 触发，选择后
  // 立即 results_hide() 关闭下拉；浏览器随后合成的 mousedown/mouseup/click
  // 会重新命中测试到关闭后露出的下层控件（如另一个选择框），触发它打开。
  // 修复：选择事件后设保护窗口，document 捕获阶段拦截窗口内的 mousedown/mouseup/click。
  // 捕获阶段先于任意目标执行，无论事件重定向到哪个下层元素都能拦住；
  // Chosen 自身的选择已完成，不受影响。
  function bindChosenPickGuard() {
    if (chosenPickGuardBound) return;
    chosenPickGuardBound = true;
    const guard = (event) => {
      if (Date.now() < chosenPickGuardUntil) {
        try { event.preventDefault(); } catch (_) { /* ignore */ }
        try { event.stopPropagation(); } catch (_) { /* ignore */ }
      }
    };
    document.addEventListener('mousedown', guard, true);
    document.addEventListener('mouseup', guard, true);
    document.addEventListener('click', guard, true);
  }

  function bindChosenNoPierce(cont) {
    if (!cont || cont.__urpppChosenNoPierce) return;
    cont.__urpppChosenNoPierce = true;
    bindChosenPickGuard();
    const drop = cont.querySelector('.chosen-drop');
    // Chosen 用 mouseup/touchend 选择选项（search_results_mouseup / touchend）。
    // 选项被点选后立即设保护窗口，覆盖浏览器随后合成的鼠标事件。
    const onPick = (event) => {
      const t = event.target;
      if (!t || !t.closest || !t.closest('.chosen-results li')) return;
      chosenPickGuardUntil = Date.now() + 350;
    };
    cont.addEventListener('mouseup', onPick, false);
    cont.addEventListener('touchend', onPick, false);
    if (drop) {
      drop.addEventListener('mouseup', onPick, false);
      drop.addEventListener('touchend', onPick, false);
    }
  }

  // 扫描页面所有 Chosen 容器绑定防穿透（覆盖站点自带/插件初始化的所有情况）
  function bindAllChosenNoPierce(root = document) {
    try {
      root.querySelectorAll('.chosen-container').forEach(bindChosenNoPierce);
    } catch (_) { /* ignore */ }
  }

  function ensureQueryChosen() {
    try {
      const $ = pageJQuery();
      if (!$ || !$.fn || typeof $.fn.chosen !== 'function') return false;

      const roots = document.querySelectorAll(
        '.profile-user-info, .urppp-query-form, .profile-info-row, form'
      );
      const seen = new Set();
      const sels = [];
      roots.forEach((root) => {
        root.querySelectorAll('select').forEach((sel) => {
          if (seen.has(sel)) return;
          seen.add(sel);
          sels.push(sel);
        });
      });
      // 兜底：独立 value_element
      document.querySelectorAll('select.value_element, .profile-info-value > select').forEach((sel) => {
        if (seen.has(sel)) return;
        seen.add(sel);
        sels.push(sel);
      });

      sels.forEach((sel) => {
        if (!sel || sel.multiple || sel.disabled) return;
        if (sel.size && sel.size > 1) return; // 列表多选框跳过
        // 分页条「每页显示」绝不能 Chosen
        if (isPagebarSelect(sel)) {
          destroyPagebarChosen(sel);
          return;
        }
        const $sel = $(sel);
        const already =
          !!$sel.data('chosen') ||
          sel.classList.contains('chzn-done') ||
          !!(sel.nextElementSibling && sel.nextElementSibling.classList.contains('chosen-container')) ||
          !!(sel.parentElement && sel.parentElement.querySelector(':scope > .chosen-container'));
        if (already) {
          sel.dataset.urpppChosen = '1';
          sel.classList.add('urppp-chosen-hidden');
          sel.style.setProperty('display', 'none', 'important');
          const existingCont =
            sel.nextElementSibling && sel.nextElementSibling.classList.contains('chosen-container')
              ? sel.nextElementSibling
              : (sel.parentElement && sel.parentElement.querySelector(':scope > .chosen-container'));
          if (existingCont) bindChosenNoPierce(existingCont);
          return;
        }
        try {
          if (!sel.classList.contains('select')) sel.classList.add('select');
          // destroy 半残状态再 init
          try { if ($sel.data('chosen')) $sel.chosen('destroy'); } catch (_) { /* ignore */ }
          $sel.chosen({
            allow_single_deselect: true,
            search_contains: true,
            width: '100%',
            no_results_text: '无匹配项',
            disable_search_threshold: 0
          });
          sel.dataset.urpppChosen = '1';
          sel.classList.add('urppp-chosen-hidden');
          sel.style.setProperty('display', 'none', 'important');
          const cont =
            sel.nextElementSibling && sel.nextElementSibling.classList.contains('chosen-container')
              ? sel.nextElementSibling
              : (sel.parentElement && sel.parentElement.querySelector('.chosen-container'));
          if (cont) {
            cont.style.setProperty('width', '100%', 'important');
            cont.style.setProperty('min-width', '0', 'important');
            cont.style.setProperty('display', 'block', 'important');
          }
          if (cont) bindChosenNoPierce(cont);
        } catch (e) {
          console.warn('[URP++] chosen init failed', sel, e);
        }
      });

      // 校区→教学楼→教室 会用 .html() 重写 option，需同步 Chosen
      if (!window.__urpppChosenHtmlPatch) {
        window.__urpppChosenHtmlPatch = true;
        const oldHtml = $.fn.html;
        $.fn.html = function () {
          const ret = oldHtml.apply(this, arguments);
          if (arguments.length) {
            try {
              this.filter('select').add(this.find('select')).each(function () {
                const $el = $(this);
                if ($el.data('chosen') || $el.next('.chosen-container').length) {
                  try { $el.trigger('chosen:updated'); } catch (_) { /* ignore */ }
                }
              });
            } catch (_) { /* ignore */ }
          }
          return ret;
        };
      }
      return true;
    } catch (err) {
      console.warn('[URP++] ensureQueryChosen failed', err);
      return false;
    }
  }

  function scheduleEnsureQueryChosen() {
    if (window.__urpppChosenScheduleBound) return;
    window.__urpppChosenScheduleBound = true;
    const delays = [0, 200, 600, 1500, 3000];
    delays.forEach((ms) => setTimeout(() => {
      ensureQueryChosen();
      bindAllChosenNoPierce();
    }, ms));
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      const ok = ensureQueryChosen();
      bindAllChosenNoPierce();
      // jQuery/chosen 就绪后多试几次，不必无限跑
      if ((ok && tries > 3) || tries > 15) clearInterval(timer);
    }, 500);
  }

  // 空闲教室：楼栋列表轻量标记（校区标题 / 楼栋项 / 当前高亮）

  const { beautifyPagebar } = createPagebarBeautifier({ destroyPagebarChosen });
  const { scheduleBeautifyPagebar } = createPagebarLifecycle({ beautifyPagebar });
  function beautifyFreeClassroomList() {
    try {
      if (document.querySelector('#drag-ul, #drag-ol, #test-drag, #xq-section, #queryFreeClassRoom')) {
        ensureRoomSelectorStyles();
      }
      document.querySelectorAll('#drag-ul, ul#drag-ul').forEach((ul) => {
        if (!ul) return;
        const items = Array.from(ul.children).filter((n) => n.tagName === 'LI');
        if (!items.length) {
          ul.classList.add('urppp-empty');
          ul.style.setProperty('display', 'none', 'important');
          const host = ul.closest('#xq-section, .widget-main, .widget-body');
          // 仅当容器里没有任何 li 时隐藏外框，避免误伤
          if (host && !host.querySelector('li')) {
            host.classList.add('urppp-empty');
            host.style.setProperty('display', 'none', 'important');
          }
          return;
        }
        ul.classList.remove('urppp-empty');
        ul.classList.add('urppp-drag-ul');
        ul.style.removeProperty('display');
        ul.style.setProperty('height', 'auto', 'important');
        ul.style.setProperty('min-height', '0', 'important');

        items.forEach((li) => {
          const txt = (li.textContent || '').replace(/\s+/g, ' ').trim();
          const hasClick =
            (li.getAttribute('onclick') || '').includes('goDetail') ||
            li.classList.contains('ui-selectee') ||
            li.classList.contains('jc-future') ||
            !!li.querySelector('a');
          if (!hasClick && /校区/.test(txt) && txt.length <= 12) {
            li.classList.add('xq-section');
            li.classList.remove('ui-selectee', 'jc-future', 'urppp-building-active');
          } else if (hasClick && !li.classList.contains('jc-future')) {
            li.classList.add('ui-selectee');
          }
        });
      });

      if (!window.__urpppBuildingActiveBound) {
        window.__urpppBuildingActiveBound = true;
        document.addEventListener('click', (e) => {
          const li = e.target && e.target.closest ? e.target.closest('#drag-ul > li') : null;
          if (!li || li.classList.contains('xq-section') || li.classList.contains('jc-future')) return;
          const ul = li.parentElement;
          if (!ul) return;
          ul.querySelectorAll('li.urppp-building-active, li.ui-selected').forEach((x) => {
            x.classList.remove('urppp-building-active', 'ui-selected');
          });
          li.classList.add('urppp-building-active', 'ui-selected');
        }, true);
      }
    } catch (err) {
      console.warn('[URP++] free classroom list beautify failed', err);
    }
  }
  function ensureProfileCardShell(root) {
    if (!root || !root.style) return;
    // 学籍信息卡：固定信息表形态，与个人信息页内容卡一致
    if (root.classList.contains('setLabelWidth')) {
      root.classList.remove('urppp-query-form');
      root.style.setProperty('width', '100%', 'important');
      root.style.setProperty('max-width', '100%', 'important');
      root.style.setProperty('box-sizing', 'border-box', 'important');
      root.style.setProperty('float', 'none', 'important');
      root.style.setProperty('display', 'block', 'important');
      root.style.setProperty('background', 'var(--surface)', 'important');
      root.style.setProperty('border', urpppCardBorderValue(), 'important');
      root.style.setProperty('border-radius', '12px', 'important');
      root.style.setProperty('box-shadow', 'none', 'important');
      root.style.setProperty('margin', '0 0 16px 0', 'important');
      root.style.setProperty('padding', '0', 'important');
      root.style.setProperty('overflow', 'hidden', 'important');
      return;
    }
    const inWidget = !!(root.closest && root.closest('.widget-box, .widget-main, .widget-body, .panel'));
    root.style.setProperty('width', '100%', 'important');
    root.style.setProperty('max-width', '100%', 'important');
    root.style.setProperty('min-width', '0', 'important');
    root.style.setProperty('box-sizing', 'border-box', 'important');
    root.style.setProperty('float', 'none', 'important');
    root.style.setProperty('display', 'block', 'important');
    root.style.setProperty('clear', 'both', 'important');
    // 父级 form / tab-pane 拉满（空闲教室 tab 内独立卡）
    const form = root.parentElement && root.parentElement.tagName === 'FORM' ? root.parentElement : null;
    if (form) {
      form.style.setProperty('width', '100%', 'important');
      form.style.setProperty('max-width', '100%', 'important');
      form.style.setProperty('display', 'block', 'important');
      form.style.setProperty('float', 'none', 'important');
      form.style.setProperty('box-sizing', 'border-box', 'important');
      form.style.setProperty('margin', '0', 'important');
    }
    const pane = root.closest && root.closest('.tab-pane, .tab-content');
    if (pane) {
      pane.style.setProperty('width', '100%', 'important');
      pane.style.setProperty('max-width', '100%', 'important');
      pane.style.setProperty('box-sizing', 'border-box', 'important');
    }
    if (inWidget) {
      root.style.setProperty('background', 'transparent', 'important');
      root.style.setProperty('border', 'none', 'important');
      root.style.setProperty('border-radius', '0', 'important');
      root.style.setProperty('padding', '0', 'important');
      root.style.setProperty('margin', '0', 'important');
      root.style.setProperty('box-shadow', 'none', 'important');
      return;
    }
    // 与 h4.header 同一套卡片语言：surface + 1px border + 12px 圆角
    root.style.setProperty('background', 'var(--surface)', 'important');
    root.style.setProperty('border', urpppCardBorderValue(), 'important');
    root.style.setProperty('border-radius', '12px', 'important');
    root.style.setProperty('box-shadow', 'none', 'important');
    root.style.setProperty('margin', '0 0 18px 0', 'important');
    // 学籍 setLabelWidth：信息表，绝不当查询卡（否则 14px 内边距会像套娃）
    // 查询卡：urppp-query-form / query-pair / chosen
    const isRollInfo = root.classList.contains('setLabelWidth');
    const isQuery =
      !isRollInfo && (
        root.classList.contains('urppp-query-form') ||
        !!root.querySelector('.urppp-query-pair, .chosen-container')
      );
    if (isQuery) {
      root.style.setProperty('padding', '14px 16px', 'important');
      root.style.setProperty('overflow', 'visible', 'important');
    } else {
      // 学籍/个人信息等：内容贴边，由行自己 padding
      root.style.setProperty('padding', '0', 'important');
      root.style.setProperty('overflow', 'hidden', 'important');
    }
  }
  function beautifyQueryForms() {
    try {
      ensureQueryChosen();
      // 所有 profile 卡统一外壳（含个人信息单列表单）
      document.querySelectorAll('.page-content .profile-user-info, #page-content-template .profile-user-info').forEach((el) => {
        ensureProfileCardShell(el);
      });
      // 同一查询卡内，所有行共用「最密一行」的列数，避免第二行只有 1 项时被拉满整行
      const getFormQueryCols = (row) => {
        const form = row.closest('.profile-user-info, .urppp-query-form') || row.parentElement;
        if (!form) return Math.min(Math.max(row.querySelectorAll(':scope > .urppp-query-pair').length, 1), 4);
        let maxPairs = 0;
        form.querySelectorAll(':scope > .profile-info-row, .profile-info-row').forEach((r) => {
          const c = r.querySelectorAll(':scope > .urppp-query-pair').length;
          if (c > maxPairs) maxPairs = c;
        });
        // 至少 1；查询卡常见 4 列，单字段行也占第一格宽度
        return Math.min(Math.max(maxPairs, 1), 4);
      };
      const applyRowLayout = (row) => {
        const pairs = Array.from(row.querySelectorAll(':scope > .urppp-query-pair'));
        const cols = getFormQueryCols(row);
        row.classList.add('urppp-query-row');
        row.style.setProperty('display', 'grid', 'important');
        row.style.removeProperty('grid-template-columns');
        row.style.setProperty('column-gap', '14px', 'important');
        row.style.setProperty('row-gap', '10px', 'important');
        row.style.setProperty('align-items', 'center', 'important');
        row.style.setProperty('width', '100%', 'important');
        row.style.setProperty('max-width', '100%', 'important');
        row.style.setProperty('box-sizing', 'border-box', 'important');
        row.dataset.urpppQueryCols = String(cols);
        // 由 CSS Grid 自动放置，媒体查询可在移动端安全换列。
        pairs.forEach((pair) => {
          pair.style.removeProperty('grid-column');
        });

        pairs.forEach((pair) => {
          pair.style.setProperty('display', 'flex', 'important');
          pair.style.setProperty('align-items', 'center', 'important');
          pair.style.setProperty('width', '100%', 'important');
          pair.style.setProperty('min-width', '0', 'important');
          pair.style.setProperty('max-width', '100%', 'important');
          pair.style.setProperty('box-sizing', 'border-box', 'important');
          pair.style.removeProperty('flex');

          const name = pair.querySelector('.profile-info-name');
          const value = pair.querySelector('.profile-info-value');
          if (name) {
            name.style.setProperty('float', 'none', 'important');
            name.style.setProperty('display', 'flex', 'important');
            name.style.setProperty('align-items', 'center', 'important');
            name.style.setProperty('justify-content', 'flex-end', 'important');
            // 标签宽度走 CSS 变量，媒体查询可在窄视口收窄，控件拿到更多空间
            name.style.setProperty('flex', '0 0 var(--urppp-qlabel, 84px)', 'important');
            name.style.setProperty('width', 'var(--urppp-qlabel, 84px)', 'important');
            name.style.setProperty('min-width', 'var(--urppp-qlabel, 84px)', 'important');
            name.style.setProperty('max-width', 'var(--urppp-qlabel-max, 96px)', 'important');
            name.style.setProperty('margin', '0', 'important');
            name.style.setProperty('margin-left', '0', 'important');
            name.style.setProperty('padding', '0 8px 0 0', 'important');
            name.style.setProperty('background', 'transparent', 'important');
            name.style.setProperty('border', 'none', 'important');
            name.style.setProperty('border-right', 'none', 'important');
          }
          if (value) {
            value.style.setProperty('float', 'none', 'important');
            value.style.setProperty('display', 'flex', 'important');
            value.style.setProperty('align-items', 'center', 'important');
            value.style.setProperty('flex', '1 1 auto', 'important');
            value.style.setProperty('width', 'auto', 'important');
            value.style.setProperty('min-width', '0', 'important');
            value.style.setProperty('max-width', 'none', 'important');
            value.style.setProperty('margin', '0', 'important');
            value.style.setProperty('margin-left', '0', 'important');
            value.style.setProperty('padding', '0', 'important');
            value.style.setProperty('background', 'transparent', 'important');
            value.style.setProperty('border', 'none', 'important');
            value.querySelectorAll('input, select, .chosen-container, .form-control').forEach((el) => {
              el.style.setProperty('width', '100%', 'important');
              el.style.setProperty('min-width', '0', 'important');
              el.style.setProperty('max-width', 'none', 'important');
            });
          }
          // Chosen 隐藏原生 select，并拉满宽度
          pair.querySelectorAll('.chosen-container').forEach((c) => {
            const prev = c.previousElementSibling;
            if (prev && prev.tagName === 'SELECT') {
              prev.style.setProperty('display', 'none', 'important');
              prev.classList.add('urppp-chosen-hidden');
            }
            const sel = c.parentElement && c.parentElement.querySelector('select');
            if (sel) {
              sel.style.setProperty('display', 'none', 'important');
              sel.classList.add('urppp-chosen-hidden');
            }
            c.style.setProperty('width', '100%', 'important');
            c.style.setProperty('min-width', '0', 'important');
            c.style.setProperty('max-width', 'none', 'important');
            const single = c.querySelector('.chosen-single');
            if (single) {
              single.style.setProperty('width', '100%', 'important');
              single.style.setProperty('max-width', 'none', 'important');
              single.style.setProperty('display', 'flex', 'important');
              single.style.setProperty('align-items', 'center', 'important');
              single.style.setProperty('height', '34px', 'important');
              single.style.setProperty('line-height', 'normal', 'important');
              const sp = single.querySelector(':scope > span, span');
              if (sp) {
                sp.style.setProperty('line-height', 'normal', 'important');
                sp.style.setProperty('height', 'auto', 'important');
                sp.style.setProperty('margin-top', '0', 'important');
                sp.style.setProperty('padding-top', '0', 'important');
              }
              const ab = single.querySelector('div');
              if (ab) {
                ab.style.setProperty('display', 'flex', 'important');
                ab.style.setProperty('align-items', 'center', 'important');
                ab.style.setProperty('justify-content', 'center', 'important');
                ab.style.setProperty('top', '0', 'important');
                ab.style.setProperty('bottom', '0', 'important');
                ab.style.setProperty('height', 'auto', 'important');
                const bb = ab.querySelector('b');
                if (bb) {
                  bb.style.setProperty('margin', '0', 'important');
                  bb.style.setProperty('background-position', 'center center', 'important');
                  bb.style.setProperty('background-size', '12px 12px', 'important');
                  bb.style.setProperty('width', '14px', 'important');
                  bb.style.setProperty('height', '14px', 'important');
                }
              }
            }
          });
        });
      };

      const roots = document.querySelectorAll(
        '.profile-user-info.self, .profile-user-info-striped.self, .profile-user-info:has(.value_element)'
      );
      roots.forEach((root) => {
        // 学籍 setLabelWidth 不当查询表单
        if (root.classList.contains('setLabelWidth')) return;
        // 培养方案抽屉详情（学年学期/课组）不当查询表单
        if (root.closest && root.closest('#curriculumInfo-divcon, #curriculumInfo-divcon1, #curriculumInfo-divcon2, #fajh, #xnxq, #kz, #kc, #kcfa')) return;
        // 个人信息修改等：每行只有一对 name/value，不当查询表单
        const multiPair = Array.from(root.querySelectorAll('.profile-info-row')).some((row) => {
          return Array.from(row.children).filter((el) => el.classList && el.classList.contains('profile-info-name')).length >= 2;
        });
        const hasChosenQuery = !!root.querySelector('select.chosen, select.select, .chosen-container');
        if (!multiPair && !hasChosenQuery) {
          root.classList.remove('urppp-query-form');
          return;
        }
        // 没有可编辑控件也不当查询表单
        if (!root.querySelector('select, input:not([type="hidden"]), .chosen-container, .value_element, textarea')) {
          return;
        }
        root.classList.add('urppp-query-form');
        ensureProfileCardShell(root);

        root.querySelectorAll('.profile-info-row').forEach((row) => {
          if (row.dataset.urpppQueryDone === '1') {
            // 已打包：只校正列数，不要拆重建（防闪烁）
            if (row.querySelector(':scope > .urppp-query-pair')) applyRowLayout(row);
            return;
          }
          const kids = Array.from(row.children).filter((el) =>
            el.classList && (el.classList.contains('profile-info-name') || el.classList.contains('profile-info-value'))
          );
          // 查询卡内：1 对或多对都要包成 pair，否则单字段行会吃到 140px 灰底信息表样式
          const nameValuePairs = [];
          for (let i = 0; i < kids.length; ) {
            const a = kids[i];
            const b = kids[i + 1];
            if (
              a && b &&
              a.classList.contains('profile-info-name') &&
              b.classList.contains('profile-info-value')
            ) {
              nameValuePairs.push([a, b]);
              i += 2;
            } else {
              i += 1;
            }
          }
          if (!nameValuePairs.length) {
            row.dataset.urpppQueryDone = '1';
            return;
          }

          const frag = document.createDocumentFragment();
          // 先放已识别的 pair
          const used = new Set();
          nameValuePairs.forEach(([a, b]) => {
            const pair = document.createElement('div');
            pair.className = 'urppp-query-pair';
            pair.appendChild(a);
            pair.appendChild(b);
            used.add(a);
            used.add(b);
            frag.appendChild(pair);
          });
          // 其余节点（空 name 等）保持顺序追加
          kids.forEach((el) => {
            if (!used.has(el)) frag.appendChild(el);
          });
          while (row.firstChild) row.removeChild(row.firstChild);
          row.appendChild(frag);
          row.dataset.urpppQueryDone = '1';
          applyRowLayout(row);
        });
      });
      ensureQueryChosen();
    } catch (err) {
      console.warn('[URP++] query form beautify failed', err);
    }
  }

  // Chosen 下拉对齐：禁止全量 MutationObserver（会 style 回写死循环卡死页面）
  function patchChosenDropdownAlign() {
    if (window.__urpppChosenAlignBound) return;
    window.__urpppChosenAlignBound = true;
    let busy = false;

    const apply = (root) => {
      if (busy) return;
      busy = true;
      try {
        const scope = root && root.querySelectorAll ? root : document;
        // 选项垂直居中：flex + 内联，并注入最高优先级样式
        let st = document.getElementById('urppp-chosen-li-style');
        if (!st) {
          st = document.createElement('style');
          st.id = 'urppp-chosen-li-style';
          document.documentElement.appendChild(st);
        }
        st.textContent = [
          '.self div.profile-info-value a.chosen-single > span,',
          'body .self div.profile-info-value a.chosen-single > span {',
          '  line-height: normal !important;',
          '  height: auto !important;',
          '  margin-top: 0 !important;',
          '  padding-top: 0 !important;',
          '}',
          '.self div.profile-info-value a.chosen-single,',
          'body .self div.profile-info-value a.chosen-single {',
          '  display: flex !important;',
          '  align-items: center !important;',
          '  height: 34px !important;',
          '  line-height: normal !important;',
          '}',
          'body .chosen-container .chosen-results li,',
          'body .chosen-with-drop .chosen-results li,',
          'html body .chosen-container .chosen-results li.active-result {',
          '  display:flex !important;',
          '  align-items:center !important;',
          '  justify-content:flex-start !important;',
          '  height:36px !important;',
          '  min-height:36px !important;',
          '  max-height:36px !important;',
          '  line-height:1 !important;',
          '  padding:0 12px !important;',
          '  margin:0 !important;',
          '  box-sizing:border-box !important;',
          '}',
          'body .chosen-container .chosen-results li.highlighted,',
          'body .chosen-container .chosen-results li.result-selected {',
          '  display:flex !important;',
          '  align-items:center !important;',
          '  height:36px !important;',
          '  line-height:1 !important;',
          '  padding:0 12px !important;',
          '}'
        ].join('');
        scope.querySelectorAll('.chosen-results li').forEach((li) => {
          li.style.cssText = [
            'display:flex !important',
            'align-items:center !important',
            'justify-content:flex-start !important',
            'height:36px !important',
            'min-height:36px !important',
            'max-height:36px !important',
            'line-height:1 !important',
            'padding:0 12px !important',
            'margin:0 !important',
            'box-sizing:border-box !important'
          ].join(';');
        });
        // 搜索框：只设一次必要样式；图标交给 CSS（相对 input 同高盒子）
        // 关闭态/打开态：强制 chosen-single > span 的 line-height 为 normal
        scope.querySelectorAll('a.chosen-single').forEach((a) => {
          a.style.setProperty('display', 'flex', 'important');
          a.style.setProperty('align-items', 'center', 'important');
          a.style.setProperty('height', '34px', 'important');
          a.style.setProperty('min-height', '34px', 'important');
          a.style.setProperty('line-height', 'normal', 'important');
          a.style.setProperty('padding-top', '0', 'important');
          a.style.setProperty('padding-bottom', '0', 'important');
          const sp = a.querySelector(':scope > span');
          if (sp) {
            sp.style.setProperty('line-height', 'normal', 'important');
            sp.style.setProperty('height', 'auto', 'important');
            sp.style.setProperty('margin-top', '0', 'important');
            sp.style.setProperty('margin-bottom', '0', 'important');
            sp.style.setProperty('padding-top', '0', 'important');
            sp.style.setProperty('padding-bottom', '0', 'important');
          }
        });
        scope.querySelectorAll('.chosen-search').forEach((search) => {
          // 不在打开时改 input padding，避免光标前闪
          // 图标与尺寸交给 CSS 固定规则
          if (!search.querySelector('.urppp-chosen-search-icon')) {
            const icon = document.createElement('i');
            icon.className = 'fa fa-search urppp-chosen-search-icon';
            icon.setAttribute('aria-hidden', 'true');
            search.appendChild(icon);
          }
        });
      } finally {
        // 下一帧再放行，避免同步重入
        setTimeout(() => { busy = false; }, 0);
      }
    };

    // 只在用户打开下拉时跑，不做 body 级 style 观察
    document.addEventListener('mousedown', (e) => {
      const c = e.target && e.target.closest ? e.target.closest('.chosen-container') : null;
      if (!c) return;
      setTimeout(() => apply(c), 0);
      setTimeout(() => apply(c), 30);
      setTimeout(() => apply(c), 100);
      setTimeout(() => apply(c), 200);
    }, true);

    try {
      const $ = window.jQuery || window.$;
      if ($ && $.fn) {
        $(document)
          .off('chosen:showing_dropdown.urppp chosen:updated.urppp')
          .on('chosen:showing_dropdown.urppp chosen:updated.urppp', (e) => {
            const host = e.target && e.target.parentElement ? e.target.parentElement : document;
            setTimeout(() => apply(host), 0);
            setTimeout(() => apply(host), 60);
          });
      }
    } catch (_) {}
  }

  // 作息时间表：轻量美化（不改数据；标题提出为整行居中横幅）
  // 可申请业务按钮：站点用 .btn-app 方块（首页 dashboard 里也有一套），自带图标与整套美化风格不搭，按文案换成自绘 SVG
  function beautifyApplicationTiles(scope) {
    try {
      const root = scope && scope.querySelectorAll ? scope : document;
      root.querySelectorAll('.btn-app').forEach((tile) => {
        if (!tile || tile.dataset.urpppIcon === '1') return;
        const label = String(tile.textContent || '').replace(/\s+/g, ' ').trim();
        if (!label) return;
        // 图标可能是内联元素，也可能是背景图；两种都清掉，避免新旧叠在一起
        const existing = tile.querySelector('i, img, svg');
        const holder = document.createElement('i');
        holder.className = 'urppp-app-tile-icon';
        holder.setAttribute('aria-hidden', 'true');
        holder.innerHTML = menuIconSvg({ text: label, size: 26, strokeWidth: 1.7 });
        if (existing) {
          existing.replaceWith(holder);
        } else {
          try {
            const style = window.getComputedStyle(tile);
            if (style && style.backgroundImage && style.backgroundImage !== 'none') {
              tile.style.setProperty('background-image', 'none', 'important');
            }
          } catch (_) { /* ignore */ }
          tile.insertBefore(holder, tile.firstChild);
        }
        tile.dataset.urpppIcon = '1';
      });
    } catch (_) { /* ignore */ }
  }

  function beautifyWorkRestSchedule() {
    runBeautifyWorkRestSchedule({ ensureStyles: ensureWorkRestScheduleStyles, doc: document });
  }

  // 学校校历：重定向到教务处新页面
  const SCHOOL_CALENDAR_URL = 'https://jwc.scu.edu.cn/cdxl.htm';
  function patchSchoolCalendarLink() {
    const selectors = [
      'a[onclick*="jwc.scu.edu.cn/article/206"]',
      'a[href*="jwc.scu.edu.cn/article/206"]',
      '.cdsj a',
      '.ace-nav a'
    ];
    const seen = new Set();
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((a) => {
        if (seen.has(a)) return;
        seen.add(a);
        const text = (a.textContent || '').replace(/\s+/g, '');
        const onclick = a.getAttribute('onclick') || '';
        const href = a.getAttribute('href') || '';
        const isCalendar =
          text.includes('学校校历') ||
          onclick.includes('article/206') ||
          href.includes('article/206') ||
          (onclick.includes('jwc.scu.edu.cn') && text.includes('校历'));
        if (!isCalendar) return;
        a.setAttribute('href', SCHOOL_CALENDAR_URL);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        a.setAttribute('onclick', `window.open('${SCHOOL_CALENDAR_URL}');return false;`);
      });
    });
  }
  // 方案成绩等页：ACE 用 navbar-static 包 nav-tabs，清内联背景/负 margin
  function patchAceTabNavbars() {
    document.querySelectorAll('#navbar-example, .page-content .navbar.navbar-static, #page-content-template .navbar.navbar-static').forEach((nav) => {
      if (!nav.querySelector('.nav-tabs')) return;
      // 外壳透明，避免与 nav-tabs 叠出第二条
      ['background', 'background-color', 'background-image', 'border', 'border-radius', 'box-shadow'].forEach((p) => {
        nav.style.setProperty(p, p.startsWith('background') || p === 'box-shadow' ? (p === 'box-shadow' ? 'none' : 'transparent') : (p === 'border' ? 'none' : '0'), 'important');
      });
      nav.style.setProperty('background', 'transparent', 'important');
      nav.style.setProperty('background-color', 'transparent', 'important');
      nav.style.setProperty('border', 'none', 'important');
      nav.style.setProperty('border-radius', '0', 'important');
      nav.style.setProperty('box-shadow', 'none', 'important');
      nav.style.setProperty('width', '100%', 'important');
      nav.style.setProperty('margin', '0 0 14px 0', 'important');
      nav.style.setProperty('padding', '0', 'important');
      nav.style.setProperty('min-height', '0', 'important');
      nav.style.setProperty('box-sizing', 'border-box', 'important');
      const inner = nav.querySelector('.navbar-inner');
      if (inner) {
        inner.style.setProperty('background', 'transparent', 'important');
        inner.style.setProperty('border', 'none', 'important');
        inner.style.setProperty('box-shadow', 'none', 'important');
        inner.style.setProperty('padding', '0', 'important');
        inner.style.setProperty('min-height', '0', 'important');
        inner.style.setProperty('filter', 'none', 'important');
        inner.style.setProperty('width', '100%', 'important');
      }
      nav.querySelectorAll('.container, .container-fluid').forEach((c) => {
        c.style.setProperty('width', '100%', 'important');
        c.style.setProperty('max-width', '100%', 'important');
        c.style.setProperty('margin', '0', 'important');
        c.style.setProperty('margin-left', '0', 'important');
        c.style.setProperty('padding', '0', 'important');
        c.style.setProperty('background', 'transparent', 'important');
        c.style.setProperty('box-sizing', 'border-box', 'important');
      });
      const tabs = nav.querySelector('.nav-tabs');
      if (tabs) {
        tabs.style.setProperty('width', '100%', 'important');
        tabs.style.setProperty('margin', '0', 'important');
        tabs.style.setProperty('padding', '8px 10px', 'important');
        tabs.style.setProperty('background', 'var(--surface)', 'important');
        tabs.style.setProperty('background-color', 'var(--surface)', 'important');
        tabs.style.setProperty('border', urpppCardBorderValue(), 'important');
        tabs.style.setProperty('border-radius', '12px', 'important');
        tabs.style.setProperty('box-sizing', 'border-box', 'important');
      }
    });
  }
  // 培养方案等页：百分比放在主文字下方；粗细适中；0% 仅空轨道
  function restyleInfoboxPercentages() {
    const readPct = (box) => {
      let pct = NaN;
      const list = [
        box.getAttribute('data-percent'),
        box.querySelector('[data-percent]')?.getAttribute('data-percent'),
        box.querySelector('.percent')?.textContent,
        box.querySelector('.urppp-pct-text')?.textContent,
      ];
      for (const c of list) {
        if (c == null || c === '') continue;
        const n = parseFloat(String(c).replace(/[^\d.]/g, ''));
        if (!Number.isNaN(n)) { pct = n; break; }
      }
      if (Number.isNaN(pct)) {
        const m = (box.textContent || '').match(/(\d+(?:\.\d+)?)\s*%/);
        if (m) pct = parseFloat(m[1]);
      }
      if (Number.isNaN(pct)) {
        const wEl = box.querySelector('.progress-bar, .infobox-progress [style*="width"], .urppp-pct-fill');
        if (wEl) {
          const m = String(wEl.style.width || '').match(/([\d.]+)%/);
          if (m) pct = parseFloat(m[1]);
        }
      }
      if (Number.isNaN(pct)) return null;
      return Math.max(0, Math.min(100, pct));
    };

    document.querySelectorAll('.infobox').forEach((box) => {
      const pct = readPct(box);
      if (pct == null) return;

      // 清 ACE 原生进度结构
      box.querySelectorAll('canvas').forEach((c) => c.remove());
      box.querySelectorAll('.easy-pie-chart, .percentage, .infobox-progress').forEach((el) => {
        if (el.classList.contains('urppp-pct-bar')) return;
        el.remove();
      });
      // 清旧注入，避免重复
      box.querySelectorAll('.urppp-pct-text, .urppp-pct-bar').forEach((el) => el.remove());

      // 主文字容器：进度放在主文字上面
      const data = box.querySelector('.infobox-data') || box;

      const textEl = document.createElement('div');
      textEl.className = 'urppp-pct-text';
      textEl.textContent = Math.round(pct) + '%';

      const bar = document.createElement('div');
      bar.className = 'urppp-pct-bar' + (pct <= 0 ? ' is-empty' : '');
      if (pct > 0) {
        const fill = document.createElement('span');
        fill.className = 'urppp-pct-fill';
        fill.style.width = pct + '%';
        bar.appendChild(fill);
      }

      // 插到最前：百分比 -> 进度条 -> 原主文字
      data.insertBefore(bar, data.firstChild);
      data.insertBefore(textEl, data.firstChild);
      box.dataset.urpppPctDone = '1';
    });
  }

  return {
    fixSinglePairProfileForms,
    alignRollInfoLayout,
    pageJQuery,
    bindAllChosenNoPierce,
    ensureQueryChosen,
    scheduleEnsureQueryChosen,
    beautifyPagebar,
    scheduleBeautifyPagebar,
    beautifyFreeClassroomList,
    beautifyQueryForms,
    patchChosenDropdownAlign,
    beautifyApplicationTiles,
    beautifyWorkRestSchedule,
    patchSchoolCalendarLink,
    patchAceTabNavbars,
    restyleInfoboxPercentages,
  };
}
