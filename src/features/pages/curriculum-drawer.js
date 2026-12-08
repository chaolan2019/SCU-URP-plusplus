/**
 * @file 学籍页培养方案抽屉（#curriculumInfo-divcon2）左右分栏美化模块
 */
export function createCurriculumDrawerBeautifier({ ensureCurriculumDrawerStyles, urpppCardBorderValue }) {
  function beautifyCurriculumDrawer() {
    try {
      // 仅学籍页 #curriculumInfo-divcon2 做左右栏重组。
      // 培养方案查询页是 #curriculumInfo-divcon（无 2），结构不同，重组会毁掉主列表页。
      const panel = document.getElementById('curriculumInfo-divcon2');
      if (!panel) return;
      const w = parseFloat(panel.style.width || getComputedStyle(panel).width || '0');
      if (!w || w < 40) return;
      panel.classList.add('urppp-curriculum-drawer');

      const body = panel.querySelector('.modal-body');
      if (!body) return;
      // 真实结构：.modal-body > .col-xs-12 > .row
      const host =
        body.querySelector(':scope > .col-xs-12 > .row') ||
        body.querySelector('.col-xs-12 > .row') ||
        body.querySelector('.row');
      if (!host) return;
      host.classList.add('urppp-drawer-layout');

      // 工具条
      let toolbar = host.querySelector(':scope > .urppp-drawer-toolbar, :scope > p');
      if (toolbar && toolbar.tagName === 'P') toolbar.classList.add('urppp-drawer-toolbar');

      // 确保外壳
      let bodyWrap = host.querySelector(':scope > .urppp-drawer-body');
      let left = host.querySelector('.urppp-drawer-left');
      let right = host.querySelector('.urppp-drawer-right');
      if (!bodyWrap) {
        bodyWrap = document.createElement('div');
        bodyWrap.className = 'urppp-drawer-body';
      }
      if (!left) {
        left = document.createElement('div');
        left.className = 'urppp-drawer-left';
      }
      if (!right) {
        right = document.createElement('div');
        right.className = 'urppp-drawer-right';
      }
      if (!bodyWrap.contains(left)) bodyWrap.appendChild(left);
      if (!bodyWrap.contains(right)) bodyWrap.appendChild(right);
      if (bodyWrap.parentElement !== host) {
        // 插到 toolbar 后
        if (toolbar && toolbar.parentElement === host) host.insertBefore(bodyWrap, toolbar.nextSibling);
        else host.appendChild(bodyWrap);
      }
      // toolbar 置顶
      if (toolbar && host.firstElementChild !== toolbar) host.insertBefore(toolbar, host.firstElementChild);

      // 找树列：含 #treeDemo / .ztree 的最近 col
      const treeEl = host.querySelector('#treeDemo, .ztree') || panel.querySelector('#treeDemo, .ztree');
      let treeCol = null;
      if (treeEl) {
        treeCol = treeEl.closest('.col-xs-6, .col-sm-6, .widget-box') || treeEl.parentElement;
        // 若点到 widget-box，用外层 col
        const col = treeEl.closest('.col-xs-6, .col-sm-6');
        if (col) treeCol = col;
      }

      // 详情块按 id 强制收集（最稳）
      const detailIds = ['fajh', 'xnxq', 'kz', 'kc', 'kcfa'];
      const details = detailIds
        .map((id) => document.getElementById(id))
        .filter((el) => el && panel.contains(el));

      // 左栏只保留树
      if (treeCol && treeCol.parentElement !== left) left.appendChild(treeCol);
      // 清掉左栏里误入的详情
      Array.from(left.children).forEach((child) => {
        if (detailIds.includes(child.id) || (child.id && detailIds.includes(child.id))) {
          right.appendChild(child);
        } else if (child !== treeCol && child.querySelector && !child.querySelector('#treeDemo, .ztree')) {
          // 非树节点挪到右栏（避免脏节点）
          if (child.classList && child.classList.contains('col-xs-6')) right.appendChild(child);
        }
      });

      // 右栏按固定顺序放详情，全部 100% 宽一列
      detailIds.forEach((id) => {
        const el = document.getElementById(id);
        if (!el || !panel.contains(el)) return;
        if (el.parentElement !== right) right.appendChild(el);
        el.style.setProperty('width', '100%', 'important');
        el.style.setProperty('max-width', '100%', 'important');
        el.style.setProperty('float', 'none', 'important');
        el.style.setProperty('margin', '0', 'important');
        el.style.setProperty('padding', '0', 'important');
        el.style.setProperty('box-sizing', 'border-box', 'important');
        if (el.style.display !== 'none') {
          const cs = getComputedStyle(el);
          if (cs.display !== 'none') el.style.setProperty('display', 'block', 'important');
        }
      });

      // 首次打开：#fajh 常异步填充，先预留右栏占位，避免“只有树再闪出详情”
      const fajh = document.getElementById('fajh');
      if (fajh && panel.contains(fajh)) {
        if (fajh.parentElement !== right) right.appendChild(fajh);
        // 若还是空壳，放一个轻量骨架，等 fillFajh 覆盖
        const empty = !fajh.innerHTML || !fajh.innerHTML.trim();
        if (empty && !fajh.querySelector('.urppp-drawer-skeleton, .profile-user-info, .widget-box')) {
          fajh.innerHTML = [
            "<div class='widget-box transparent urppp-drawer-skeleton'>",
            "  <div class='widget-header widget-header-small'>",
            "    <h4 class='widget-title smaller grey'>方案计划信息</h4>",
            "  </div>",
            "</div>",
            "<div class='self profile-user-info profile-user-info-striped urppp-drawer-skeleton-card'>",
            "  <div class='profile-info-row'><div class='profile-info-name'>加载中</div><div class='profile-info-value'>正在获取方案信息…</div></div>",
            "</div>"
          ].join('');
          fajh.style.setProperty('display', 'block', 'important');
          fajh.dataset.urpppSkeleton = '1';
        }
        // 站点 fillFajh 写入后清 skeleton 标记
        if (fajh.dataset.urpppSkeleton === '1' && fajh.querySelector('.profile-info-value') && /方案名称|计划名称|年级|院系/.test(fajh.textContent || '')) {
          delete fajh.dataset.urpppSkeleton;
          fajh.querySelectorAll('.urppp-drawer-skeleton, .urppp-drawer-skeleton-card').forEach((n) => n.remove());
        }
        if (fajh.innerHTML && fajh.innerHTML.trim() && fajh.style.display === 'none') {
          // 有内容却被 none：首开闪烁场景，直接显示
          if (fajh.dataset.urpppSkeleton === '1' || fajh.querySelector('.profile-user-info')) {
            fajh.style.setProperty('display', 'block', 'important');
          }
        }
      }
      // 右栏始终占位，避免左树先独大再缩回去
      right.style.setProperty('min-height', '240px', 'important');
      left.style.setProperty('min-height', '240px', 'important');

      // 树列样式
      if (treeCol) {
        treeCol.style.setProperty('width', '100%', 'important');
        treeCol.style.setProperty('max-width', '100%', 'important');
        treeCol.style.setProperty('float', 'none', 'important');
        treeCol.style.setProperty('margin', '0', 'important');
        treeCol.style.setProperty('padding', '0', 'important');
        treeCol.style.setProperty('border', 'none', 'important');
        treeCol.style.setProperty('box-sizing', 'border-box', 'important');
      }
      const treeBox = left.querySelector('.widget-box');
      if (treeBox) {
        treeBox.style.setProperty('width', '100%', 'important');
        treeBox.style.setProperty('margin', '0', 'important');
        treeBox.style.setProperty('border', urpppCardBorderValue(), 'important');
        treeBox.style.setProperty('border-radius', '12px', 'important');
        treeBox.style.setProperty('overflow', 'hidden', 'important');
        treeBox.style.setProperty('background', 'var(--surface)', 'important');
      }

      // 信息卡
      panel.querySelectorAll('.profile-info-row').forEach((r) => {
        r.classList.remove('urppp-query-row', 'urppp-dual-pair');
        r.style.setProperty('display', 'grid', 'important');
        r.style.setProperty('grid-template-columns', '112px minmax(0,1fr)', 'important');
        r.style.setProperty('width', '100%', 'important');
        Array.from(r.children).forEach((el) => {
          if (!el.classList) return;
          el.style.setProperty('float', 'none', 'important');
          el.style.setProperty('margin-left', '0', 'important');
          el.style.setProperty('width', 'auto', 'important');
          el.style.setProperty('max-width', 'none', 'important');
        });
      });
      panel.querySelectorAll('.profile-user-info, .profile-user-info-striped').forEach((card) => {
        card.classList.remove('urppp-query-form');
        try { ensureProfileCardShell(card); } catch (_) {}
        card.querySelectorAll('.profile-info-value, .profile-info-value span, span.editable').forEach((el) => {
          el.style.setProperty('color', 'var(--text)', 'important');
          el.style.setProperty('opacity', '1', 'important');
          el.style.setProperty('visibility', 'visible', 'important');
        });
        card.style.setProperty('border-radius', '12px', 'important');
        card.style.setProperty('overflow', 'hidden', 'important');
        card.style.setProperty('width', '100%', 'important');
        card.style.setProperty('max-width', '100%', 'important');
        card.style.setProperty('display', 'block', 'important');
        card.style.setProperty('box-sizing', 'border-box', 'important');
      });
    } catch (err) {
      console.warn('[URP++] curriculum drawer beautify failed', err);
    }
  }
  function scheduleCurriculumDrawerBeautify() {
    const el2 = document.getElementById('curriculumInfo-divcon2');
    if (el2 || document.getElementById('curriculumInfo-divcon') || document.getElementById('curriculumInfo-divcon1') || document.getElementById('calssInfo-divcon') || document.getElementById('classroomInfo-divcon') || document.getElementById('billContainer')) {
      ensureCurriculumDrawerStyles();
    }
    if (!el2) return;
    if (window.__urpppCurriculumDrawerBound) {
      beautifyCurriculumDrawer();
      return;
    }
    window.__urpppCurriculumDrawerBound = true;
    const run = () => beautifyCurriculumDrawer();
    ;[0, 150, 600].forEach((ms) => setTimeout(run, ms));
    const obs = new MutationObserver((muts) => {
      // 面板宽度变化或 fajh 内容写入时立刻归位
      const hot = muts.some((m) => {
        if (m.type === 'childList') return true;
        if (m.type === 'attributes' && m.target && (m.target.id === 'curriculumInfo-divcon2' || m.target.id === 'fajh')) return true;
        return false;
      });
      if (!hot) return;
      clearTimeout(window.__urpppCurriculumDrawerTimer);
      window.__urpppCurriculumDrawerTimer = setTimeout(() => requestAnimationFrame(run), 16);
    });
    obs.observe(el2, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    // 点击“培养方案/与我相关”后尽快布局，减少首开只见树
    document.addEventListener('click', (e) => {
      // 只在 divcon2 存在（学籍培养方案抽屉）时重组
      if (!document.getElementById('curriculumInfo-divcon2')) return;
      const t = e.target && e.target.closest ? e.target.closest('a,button,span,div') : null;
      const txt = ((t && t.textContent) || '').replace(/\s+/g, '');
      if (/培养方案|与我相关|方案计划|自动化培养/.test(txt) || (t && t.closest && t.closest('#curriculumInfo-divcon2'))) {
        setTimeout(run, 0);
        setTimeout(run, 50);
        setTimeout(run, 150);
        setTimeout(run, 400);
      }
    }, true);
  }

  return { beautifyCurriculumDrawer, scheduleCurriculumDrawerBeautify };
}
