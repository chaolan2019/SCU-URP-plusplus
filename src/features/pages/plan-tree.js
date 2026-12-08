/**
 * @file 培养方案 zTree 美化模块（防闪、分片美化与全部展开/收起适配）
 */
export function createPlanTreeBeautifier({ ensurePlanTreeStyles }) {
  function beautifyPlanTree(opts) {
    if (document.getElementById('treeDemo') || document.getElementById('tree_div')) {
      ensurePlanTreeStyles();
    }
    const tree = document.getElementById('treeDemo');
    if (!tree) return;
    const force = !!(opts && opts.force);
    if (tree.dataset.urpppBusy === '1' && !(opts && opts.ignoreBusy)) return;

    const shell = tree.closest('div[style*="border"]') || tree.closest('#tree_div')?.parentElement || tree.parentElement;
    if (shell) shell.classList.add('urppp-plan-tree-shell');
    tree.classList.add('urppp-ztree');

    const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const getZTree = () => {
      try {
        const $ = pageWin.jQuery || pageWin.$ || window.jQuery || window.$;
        return $?.fn?.zTree?.getZTreeObj?.('treeDemo') || null;
      } catch (_) {
        return null;
      }
    };
    const collapseAllDom = () => {
      // 自底向上点 open switch，避免父先收导致子 switch 找不到
      const opens = Array.from(tree.querySelectorAll('span.button.switch[class*="_open"]'))
        .filter((sw) => !/_docu\b/.test(sw.className));
      opens.reverse().forEach((sw) => {
        try { sw.click(); } catch (_) {}
      });
      return opens.length > 0;
    };
    const collapseAll = () => {
      const zTree = getZTree();
      if (zTree) {
        try { zTree.expandAll(false); } catch (_) {}
      }
      // API 失败或未完全收起时，DOM 兜底
      if (tree.querySelector('span.button.switch[class*="_open"]:not([class*="_docu"])')) {
        collapseAllDom();
      }
      return true;
    };

    if (!window.__urpppExpandKzPatched) {
      window.__urpppExpandKzPatched = true;
      const patch = () => {
        const g = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        try { g.expandKzByRule = function () { if (!tree.dataset.urpppUserExpanded) collapseAll(); }; } catch (_) {}
      };
      patch();
      setTimeout(patch, 0);
      setTimeout(patch, 200);
    }
    if (!tree.dataset.urpppCollapsedOnce) {
      tree.dataset.urpppCollapsedOnce = '1';
      [0, 80, 200, 500, 1000].forEach((ms) => setTimeout(() => {
        if (!tree.dataset.urpppUserExpanded) collapseAll();
      }, ms));
    }

    // 标题图例只做一次
    const header = document.querySelector('#two h4.header, #two .header');
    if (header && !header.dataset.urpppLegendDone) {
      const font = header.querySelector('font');
      if (font) {
        const legend = document.createElement('div');
        legend.className = 'urppp-plan-legend';
        legend.innerHTML = [
          '<span class="urppp-lg done"><i class="ace-icon fa fa-check-square-o"></i>已完成课组</span>',
          '<span class="urppp-lg todo"><i class="ace-icon fa fa-folder-o"></i>尚未完成课组</span>',
          '<span class="urppp-lg pass"><i class="ace-icon fa fa-smile-o"></i>已修读及格</span>',
          '<span class="urppp-lg fail"><i class="ace-icon fa fa-frown-o"></i>已修读未及格</span>',
          '<span class="urppp-lg pending"><i class="ace-icon fa fa-meh-o"></i>尚未修读</span>',
        ].join('');
        font.replaceWith(legend);
      }
      header.classList.add('urppp-plan-header');
      header.dataset.urpppLegendDone = '1';
    }

    const pauseObs = () => {
      tree.dataset.urpppBusy = '1';
      if (window.__urpppPlanTreeObs) {
        try { window.__urpppPlanTreeObs.disconnect(); } catch (_) {}
      }
    };
    const resumeObs = () => {
      tree.dataset.urpppBusy = '0';
      const host = document.getElementById('tree_div') || tree;
      if (window.__urpppPlanTreeObs && host) {
        try { window.__urpppPlanTreeObs.observe(host, { childList: true, subtree: true }); } catch (_) {}
      }
    };

    const formatNodeHtml = (raw) => {
      let html = raw;
      html = html.replace(/\((最低修读学分:[^)]+)\)/g, (_, body) => {
        const parts = body.split(',').map((p) => p.trim()).filter(Boolean);
        const keep = [];
        parts.forEach((p) => {
          if (/最低修读学分|通过学分|必修课未修读|已及格课程门数/.test(p)) keep.push(p);
        });
        const list = (keep.length ? keep : parts).map((p) => {
          const m = p.match(/^([^:：]+)[:：]\s*(.+)$/);
          if (!m) return p;
          const key = m[1].trim();
          const val = m[2].trim();
          let cls = 'neutral';
          if (/通过|已及格/.test(key)) cls = 'ok';
          else if (/未修读|未及格/.test(key)) cls = Number(val) > 0 ? 'warn' : 'muted';
          else if (/最低/.test(key)) cls = 'req';
          return `<span class="urppp-kv ${cls}"><em>${key}</em><b>${val}</b></span>`;
        }).join('');
        return `<span class="urppp-sub">${list}</span>`;
      });
      html = html.replace(/\[(\d{6,})\]/g, '<span class="urppp-code">$1</span>');
      html = html.replace(/\[(\d+(?:\.\d+)?学分(?:,[^\]\[]*)?)\]/g, '<span class="urppp-meta">$1</span>');
      html = html.replace(/\((必修|任选|限选),((?:[^()]|\([^()]*\))*)\)/g, (_, type, body) => {
        const sc = String(body).trim();
        const m = sc.match(/^(.+?)(?:\((\d{6,8})\))?$/);
        const grade = (m ? m[1] : sc).trim();
        const date = m && m[2] ? m[2] : '';
        const num = parseFloat(grade);
        let pass = false;
        if (!Number.isNaN(num)) pass = num >= 60;
        else if (/不及格|未通过|不通过/.test(grade)) pass = false;
        else if (/^(?:[A-D][+]?|优秀|良好|中等|及格|通过)/.test(grade)) pass = true;
        else pass = true;
        const dateHtml = date ? `<i>${date}</i>` : '';
        return `<span class="urppp-score ${pass ? 'pass' : 'fail'}"><b>${type}</b><em>${grade}</em>${dateHtml}</span>`;
      });
      html = html.replace(
        /(<span class="urppp-code">[^<]*<\/span>)\s*([^<]+?)(?=\s*(?:<span class="urppp-meta"|<span class="urppp-score"|$))/g,
        '$1<span class="urppp-title">$2</span>'
      );
      // 课组名：图标后到 sub 前；去掉 &nbsp; 残留，避免双行撑高
      html = html.replace(
        /(<\/i>)(?:&nbsp;|\s)*([^<]+?)(?=<span class="urppp-sub")/g,
        '$1 <span class="urppp-gname">$2</span>'
      );
      // 若 gname 已存在仍残留纯文本，清掉
      html = html.replace(
        /(<\/i>)(?:&nbsp;|\s)+(?=<span class="urppp-gname")/g,
        '$1 '
      );
      return html;
    };

    const markStatus = (a) => {
      const icon = a.querySelector('i.fa, i.ace-icon');
      const li = a.closest('li');
      if (!li) return;
      li.classList.remove('urppp-node-done', 'urppp-node-todo', 'urppp-node-pass', 'urppp-node-fail', 'urppp-node-pending');
      if (!icon) return;
      if (icon.classList.contains('fa-check-square-o')) li.classList.add('urppp-node-done');
      else if (icon.classList.contains('fa-smile-o')) li.classList.add('urppp-node-pass');
      else if (icon.classList.contains('fa-frown-o')) li.classList.add('urppp-node-fail');
      else if (icon.classList.contains('fa-meh-o')) li.classList.add('urppp-node-pending');
      else if (icon.classList.contains('fa-kz')) li.classList.add('urppp-node-todo');
    };

    const paintOne = (a) => {
      if (!a || (!force && a.dataset.urpppNodeDone === '1')) return false;
      markStatus(a);
      const span = a.querySelector('span.node_name') || a;
      if (!span) return false;
      if (!force && span.querySelector('.urppp-score, .urppp-code, .urppp-sub, .urppp-title, .urppp-gname')) {
        a.dataset.urpppNodeDone = '1';
      } else {
        let raw = span.dataset.urpppRaw;
        if (!raw) {
          // 已格式化过就别再当 raw
          if (span.querySelector('.urppp-score, .urppp-code, .urppp-sub')) {
            a.dataset.urpppNodeDone = '1';
            raw = null;
          } else {
            raw = span.innerHTML;
            if (raw) span.dataset.urpppRaw = raw;
          }
        }
        if (raw) {
          span.innerHTML = formatNodeHtml(raw);
          a.dataset.urpppNodeDone = '1';
        }
      }
      const sw = a.parentElement && a.parentElement.querySelector(':scope > span.button.switch');
      if (sw) {
        if (!sw.dataset.urpppSw) {
          sw.dataset.urpppSw = '1';
          if (/_docu\b/.test(sw.className)) {
            sw.classList.add('urppp-switch-leaf');
            sw.style.setProperty('display', 'none', 'important');
          }
        }
        if (/_docu\b/.test(sw.className) || sw.classList.contains('urppp-switch-leaf')) {
          a.classList.remove('urppp-expandable');
        } else {
          a.classList.add('urppp-expandable');
        }
      }
      return true;
    };

    const paintList = (list, done) => {
      const arr = Array.from(list || []);
      let i = 0;
      const step = () => {
        const end = Math.min(i + 48, arr.length);
        for (; i < end; i++) paintOne(arr[i]);
        if (i < arr.length) {
          if (window.requestIdleCallback) requestIdleCallback(step, { timeout: 120 });
          else setTimeout(step, 0);
        } else if (done) {
          done();
        }
      };
      step();
    };

    const paintScopeSync = (rootEl) => {
      const scope = rootEl || tree;
      scope.querySelectorAll('span.button.switch:not([data-urppp-sw])').forEach((sw) => {
        sw.dataset.urpppSw = '1';
        if (/_docu\b/.test(sw.className)) {
          sw.classList.add('urppp-switch-leaf');
          sw.style.setProperty('display', 'none', 'important');
        }
      });
      scope.querySelectorAll('li > a').forEach((a) => paintOne(a));
    };

    pauseObs();
    try {
      // 首次/增量：只处理未完成节点
      paintScopeSync(tree);

      // 整行点击：同步美化子节点，避免首帧闪未美化样式
      if (!tree.dataset.urpppExpandClick) {
        tree.dataset.urpppExpandClick = '1';
        tree.addEventListener('click', (e) => {
          if (e.target.closest && e.target.closest('span.button.switch')) {
            // 点小三角：同样同步美化，防闪
            const sw0 = e.target.closest('span.button.switch');
            const li0 = sw0 && sw0.parentElement;
            if (!li0 || /_docu\b/.test(sw0.className)) return;
            tree.dataset.urpppUserExpanded = '1';
            tree.dataset.urpppBusy = '1';
            if (window.__urpppPlanTreeObs) {
              try { window.__urpppPlanTreeObs.disconnect(); } catch (_) {}
            }
            // 让原生先展开，再在同一事件循环末尾同步上色
            setTimeout(() => {
              paintScopeSync(li0);
              tree.dataset.urpppBusy = '0';
              const host = document.getElementById('tree_div') || tree;
              if (window.__urpppPlanTreeObs && host) {
                try { window.__urpppPlanTreeObs.observe(host, { childList: true, subtree: true }); } catch (_) {}
              }
            }, 0);
            return;
          }
          const a = e.target && e.target.closest ? e.target.closest('li > a') : null;
          if (!a || !tree.contains(a)) return;
          const li = a.parentElement;
          if (!li) return;
          const sw = li.querySelector(':scope > span.button.switch');
          if (!sw || /_docu\b/.test(sw.className) || sw.classList.contains('urppp-switch-leaf')) return;
          if (!a.classList.contains('urppp-expandable') && !/_open|_close/.test(sw.className)) return;

          e.preventDefault();
          e.stopImmediatePropagation();
          tree.dataset.urpppUserExpanded = '1';
          tree.dataset.urpppBusy = '1';
          if (window.__urpppPlanTreeObs) {
            try { window.__urpppPlanTreeObs.disconnect(); } catch (_) {}
          }
          sw.click();
          // 同步美化刚展开子节点（单课组量小，不卡；且无首帧闪烁）
          paintScopeSync(li);
          tree.dataset.urpppBusy = '0';
          const host = document.getElementById('tree_div') || tree;
          if (window.__urpppPlanTreeObs && host) {
            try { window.__urpppPlanTreeObs.observe(host, { childList: true, subtree: true }); } catch (_) {}
          }
        }, true);
      }

      // 打开/关闭全部：接管按钮；关闭必须可靠（API + DOM 兜底）
      const bindAll = (id, expand) => {
        const btn = document.getElementById(id);
        if (!btn || btn.dataset.urpppBound === '1') return false;
        btn.dataset.urpppBound = '1';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          tree.dataset.urpppUserExpanded = '1';
          pauseObs();
          try {
            const zTree = getZTree();
            if (expand) {
              if (zTree) zTree.expandAll(true);
              else {
                tree.querySelectorAll('span.button.switch[class*="_close"]').forEach((sw) => {
                  if (!/_docu\b/.test(sw.className)) sw.click();
                });
              }
              const pending = tree.querySelectorAll('li > a:not([data-urppp-node-done="1"])');
              paintList(pending, resumeObs);
            } else {
              // 关闭：优先 API，再 DOM 兜底，确保一定收起
              if (zTree) {
                try { zTree.expandAll(false); } catch (_) {}
              }
              collapseAllDom();
              // 再保险一次，部分 zTree 版本 expandAll(false) 不完全
              setTimeout(() => {
                if (tree.querySelector('span.button.switch[class*="_open"]:not([class*="docu"])')) {
                  collapseAllDom();
                }
                resumeObs();
              }, 0);
            }
          } catch (_) {
            if (!expand) collapseAllDom();
            resumeObs();
          }
        }, true);
        return true;
      };
      // 按钮可能在 tab 切换后才出现，允许重复尝试绑定
      bindAll('expandAllBtn', true);
      bindAll('collapseAllBtn', false);
      if (!tree.dataset.urpppAllBtnsRetry) {
        tree.dataset.urpppAllBtnsRetry = '1';
        setTimeout(() => { bindAll('expandAllBtn', true); bindAll('collapseAllBtn', false); }, 300);
        setTimeout(() => { bindAll('expandAllBtn', true); bindAll('collapseAllBtn', false); }, 1000);
      }
    } finally {
      requestAnimationFrame(() => {
        requestAnimationFrame(resumeObs);
      });
    }
  }

  return { beautifyPlanTree };
}
