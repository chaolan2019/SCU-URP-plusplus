/**
 * @file 原生加载动画替换（boot/native-loaders）
 * 仅对新增业务子树做增量替换，跳过插件自身 #urppp-* UI 节点。
 */

export const URPPP_LOADER_CUBE = `
    <div class="urppp-cube-scene" aria-hidden="true">
      <div class="urppp-cube">
        <div class="urppp-cube-face front"></div>
        <div class="urppp-cube-face back"></div>
        <div class="urppp-cube-face right"></div>
        <div class="urppp-cube-face left"></div>
        <div class="urppp-cube-face top"></div>
        <div class="urppp-cube-face bottom"></div>
      </div>
    </div>
  `;

export function makeInlineLoader(text, doc = document) {
  const wrap = doc.createElement('div');
  wrap.className = 'urppp-inline-loader';
  wrap.innerHTML = URPPP_LOADER_CUBE + (text ? `<div>${text}</div>` : '');
  return wrap;
}

function isPageLoadingOverlay(el) {
  return !!(el && el.closest && el.closest('[id^="div_page_loading"], [id*="page_loading"], [id*="PageLoading"]'));
}

function cleanupPageLoadingOverlays(scope) {
  try {
    scope.querySelectorAll('[id^="div_page_loading"], [id*="page_loading"]').forEach((el) => {
      el.querySelectorAll('.urppp-inline-loader').forEach((n) => {
        try { n.remove(); } catch (_) {}
      });
      el.classList.remove('urppp-loading-active');
    });
  } catch (_) {}
}

export function replaceNativeLoaders(root = document) {
  try {
    const scope = root && root.querySelectorAll ? root : document;
    const doc = scope.ownerDocument || document;
    cleanupPageLoadingOverlays(scope);

    scope.querySelectorAll('img').forEach((img) => {
      try {
        if (!img || img.dataset.urpppReplaced === '1' || isPageLoadingOverlay(img)) return;
        const src = (img.getAttribute('src') || img.src || '').toLowerCase();
        if (!src) return;
        if (!(src.includes('pageloading') || src.includes('page-loading') || src.includes('loading.gif') || src.includes('loading-0') || src.includes('loading-1'))) return;
        if (src.includes('/loading') && !src.includes('pageloading') && !src.includes('loading.gif') && !src.includes('loading-0')) return;
        img.dataset.urpppReplaced = '1';
        const loader = makeInlineLoader('', doc);
        loader.style.minHeight = '0';
        loader.style.padding = '0';
        if (img.parentElement) img.parentElement.replaceChild(loader, img);
      } catch (_) {}
    });

    scope.querySelectorAll(
      '.layui-layer-content.layui-layer-loading0, .layui-layer-content.layui-layer-loading1, .layui-layer-content.layui-layer-loading2, .layui-layer-loading .layui-layer-content',
    ).forEach((el) => {
      try {
        if (!el || el.dataset.urpppReplaced === '1') return;
        el.dataset.urpppReplaced = '1';
        el.style.setProperty('background', 'transparent', 'important');
        el.style.setProperty('background-image', 'none', 'important');
        if (!el.querySelector('.urppp-inline-loader')) {
          const loader = makeInlineLoader('', doc);
          loader.style.minHeight = '0';
          loader.style.padding = '0';
          el.appendChild(loader);
        }
      } catch (_) {}
    });
  } catch (_) {}
}

export function startNativeLoaderWatcher(win = window, doc = document) {
  if (win.__urpppLoaderObs) return;
  win.__urpppLoaderObs = true;
  let pending = new Set();
  let timer = 0;

  const flush = () => {
    timer = 0;
    const batch = Array.from(pending);
    pending.clear();
    for (let i = 0; i < batch.length; i++) {
      const node = batch[i];
      if (!node || !node.isConnected) continue;
      replaceNativeLoaders(node);
    }
  };

  const initRun = () => { try { replaceNativeLoaders(doc); } catch (_) {} };
  const startObs = () => {
    if (!doc.body || typeof MutationObserver !== 'function') return;
    // 只观察 body（排除挂在 html 下的 #urppp-clean-root / #urppp-cal-modal 等清爽模式高频节点）
    const obs = new MutationObserver((records) => {
      let dirty = false;
      for (let i = 0; i < records.length; i++) {
        const list = records[i].addedNodes;
        if (!list || !list.length) continue;
        for (let j = 0; j < list.length; j++) {
          const n = list[j];
          if (!n || n.nodeType !== 1) continue;
          const id = n.id || '';
          if (id.startsWith('urppp-') || (n.classList && n.classList.contains('urppp-inline-loader'))) continue;
          if (n.closest && n.closest('#urppp-settings-panel, #urppp-clean-root, #urppp-cal-modal')) continue;
          pending.add(n);
          dirty = true;
        }
      }
      if (!dirty) return;
      clearTimeout(timer);
      timer = setTimeout(flush, 180);
    });
    obs.observe(doc.body, { childList: true, subtree: true });
  };

  if (doc.body) {
    setTimeout(initRun, 0);
    startObs();
  } else {
    doc.addEventListener('DOMContentLoaded', () => {
      setTimeout(initRun, 0);
      startObs();
    }, { once: true });
  }
}
