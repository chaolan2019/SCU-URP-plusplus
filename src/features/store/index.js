/**
 * @file 主题商店、插件商店、多仓库源管理、Ed25519 签名校验、本地导入与主题卡片渲染
 */
import { escapeHtml } from '../../core/html.js';
import { sha256Bytes, ed25519Verify } from '../../userscripts/pure-crypto.js';
import {
  findMissingCompanionPlugins,
  formatCompanionPrompt,
} from '../settings/store-companion.js';
import {
  SKIN_ORDER_KEY,
  hasCustomSkinOrder,
  moveSkinInOrder,
  normalizeSkinOrder,
  reorderSkinIds,
  sortSkinsByOrder,
} from '../settings/skin-order.js';
import { runThemeRefreshTransition } from '../settings/theme-transition.js';
import { swapButtonText } from '../ui-motion/index.js';

export function createStoreFeature({
  normalizeEntry,
  gmGet,
  gmSet,
  gmGetJson,
  gmSetJson,
  httpTextSoft,
  SKIN_KEY,
  SKIN_CATALOG,
  isThemeFollowSystem,
  resolveFollowThemeName,
  applyTheme,
  getCurrent,
  themeDownloaded,
  localThemes,
  saveLocalTheme,
  removeLocalTheme,
  storeThemeStyleEl,
  removeStoreThemeStyle,
  syncActiveStoreThemeStyle,
  getSkin,
  themeCapabilitiesFromCss,
  applySkinAttr,
  setSkin,
  isSkinTransitionEnabled = () => true,
  showToast = null,
  syncSettingsPanelUI,
  pluginManager,
}) {
  function openStoreSubPanel(kind) {
    const main = document.getElementById('urppp-settings-panel');
    if (!main) return;
    // 每次打开重建 subpanel：彻底清除上次的残留状态（监听/定时器/DOM）
    const oldSub = document.getElementById('urppp-store-subpanel');
    if (oldSub) {
      clearTimeout(oldSub.__closeTimer);
      try { oldSub.remove(); } catch (_) {}
    }
    try { if (window.__urpppSrcAutoRefreshTimer) { clearTimeout(window.__urpppSrcAutoRefreshTimer); window.__urpppSrcAutoRefreshTimer = null; } } catch (_) {}
    const sub = document.createElement('div');
    sub.id = 'urppp-store-subpanel';
    sub.className = 'urppp-store-subpanel';
    sub.innerHTML = `
        <div class="urppp-store-sub-head">
          <button type="button" class="urppp-store-sub-back" id="urppp-store-sub-back" aria-label="返回">←</button>
          <div class="urppp-store-sub-title" id="urppp-store-sub-title"></div>
          <button type="button" class="urppp-store-sub-refresh" id="urppp-store-sub-refresh" aria-label="刷新">↻</button>
        </div>
        <div class="urppp-store-sub-body" id="urppp-store-sub-body"></div>`;
    main.appendChild(sub);
    sub.querySelector('#urppp-store-sub-back').onclick = closeStoreSubPanel;
    const title = sub.querySelector('#urppp-store-sub-title');
    const body = sub.querySelector('#urppp-store-sub-body');
    title.textContent = kind === 'theme' ? '主题商店' : '插件商店';
    body.innerHTML = '';
    const refreshBtn = sub.querySelector('#urppp-store-sub-refresh');
    if (refreshBtn) {
      refreshBtn.onclick = async () => {
        if (refreshBtn.disabled) return;
        refreshBtn.disabled = true; refreshBtn.textContent = '…';
        try {
          const before = JSON.stringify(__catalogCache || []);
          const fresh = await fetchCatalogList(true); // 强制重拉全部源并写缓存（失败保留旧缓存）
          const after = JSON.stringify(fresh || []);
          const downloadPane = body.querySelector('[data-pane="download"]');
          if (kind === 'theme') { try { fetchCatalogThemes(body); } catch (_) {} }
          else if (downloadPane) { try { fetchCatalogPlugins(downloadPane); } catch (_) {} }
          if (after !== before) {
            toast('商店目录已更新');
          } else {
            toast('已是最新目录');
          }
        } catch (_) {}
        refreshBtn.disabled = false; refreshBtn.textContent = '↻';
      };
    }
    if (kind === 'theme') renderThemeStoreBody(body);
    else renderPluginStoreBody(body);
    // 驱动 Push 空间景深与右滑弹簧入场（不用 opacity:1!important 拦截动画）
    sub.style.cssText = 'display:flex !important;visibility:visible !important;position:absolute;top:0;left:0;width:100%;height:100%;z-index:6;background:var(--surface,#fff);flex-direction:column;';
    main.classList.add('has-subpanel');
    sub.classList.add('open');
  }

  function closeStoreSubPanel() {
    try { if (window.__urpppSrcAutoRefreshTimer) { clearTimeout(window.__urpppSrcAutoRefreshTimer); window.__urpppSrcAutoRefreshTimer = null; } } catch (_) {}
    const main = document.getElementById('urppp-settings-panel');
    if (main) main.classList.remove('has-subpanel');
    const sub = document.getElementById('urppp-store-subpanel');
    if (!sub || sub.classList.contains('closing')) return;
    sub.classList.remove('open');
    sub.classList.add('closing');
    clearTimeout(sub.__closeTimer);
    sub.__closeTimer = setTimeout(() => {
      try { sub.remove(); } catch (_) {}
    }, 230);
  }

  function bindStoreTabs(root) {
    root.querySelectorAll('.urppp-store-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        root.querySelectorAll('.urppp-store-tab').forEach((t) => t.className = 'urppp-store-tab');
        tab.className = 'urppp-store-tab ac';
        root.querySelectorAll('.urppp-store-pane').forEach((p) => p.style.display = 'none');
        const pane = root.querySelector('.urppp-store-pane[data-pane="' + tab.dataset.tab + '"]');
        if (pane) pane.style.display = '';
      });
    });
  }

  // 主题下载列表（未安装主题，4 个）
  // 主题商店：下载 tab 从 catalog 拉主题列表（卡片式）+ 下载注入 css
  // 注入第三方主题卡片样式：每个主题可在 catalog 提供 cardCss，卡片展示时按 data-skin 生效
  function ensureStoreCardStyles(items) {
    if (!Array.isArray(items)) return;
    items.forEach((it) => {
      if (!it || !it.id) return;
      // 本地已存 cardCss（下载主题时缓存）优先，避免依赖线上拉取导致皮肤卡残缺/闪烁
      let local = '';
      try { local = GM_getValue('urppp_card_css_' + it.id, '') || ''; } catch (_) {}
      const css = local || it.cardCss || '';
      if (!css) return;
      let el = document.getElementById('urppp-store-card-css-' + it.id);
      if (!el) { el = document.createElement('style'); el.id = 'urppp-store-card-css-' + it.id; (document.head || document.documentElement).appendChild(el); }
      if (el.textContent !== css) el.textContent = css;
    });
  }

  function themeStoreCard(item, downloaded) {
    const srep = (SKIN_CATALOG.find((s) => s.id === item.id) || {}).repo;
    const repo = item.repo || srep;
    const repoBtn = repo ? `<button type="button" class="urppp-skin-apply urppp-store-repo" data-repo="${escapeHtml(repo)}">仓库</button>` : '';
    const ccIn = item.cardCss || '';
    const cardCssInline = ccIn ? `<style>${ccIn}</style>` : '';
    return `<div class="urppp-skin-card" data-skin="${escapeHtml(item.id)}">
      ${cardCssInline}
      <div class="urppp-skin-name">${escapeHtml(item.name || item.id)}</div>
      <div class="urppp-skin-meta">${escapeHtml(item.author || '')}${item.author && item.version ? ' · ' : ''}v${escapeHtml(item.version || '')}<span class="urppp-dows" data-dows-id="${escapeHtml(item.id)}"></span></div>
      <p class="urppp-skin-desc">${escapeHtml(item.description || '')}</p>
      <button type="button" class="urppp-skin-apply" data-store-theme="${escapeHtml(item.id)}"${downloaded ? ' disabled' : ''}>${downloaded ? '已安装' : '下载'}</button>
      ${repoBtn}
    </div>`;
  }

  async function fetchCatalogThemes(body) {
    const downloadPane = body.querySelector('[data-pane="download"]');
    if (!downloadPane) return;
    const render = (themes) => {
      if (!themes.length) { downloadPane.innerHTML = '<div class="urppp-store-empty"><p class="urppp-store-empty-title">暂无待下载主题</p><p class="urppp-store-sub">已安装的主题不会再显示在这里。</p></div>'; return; }
      ensureStoreCardStyles(themes);
      downloadPane.innerHTML = `<div class="urppp-store-theme-grid">${themes.map((it) => themeStoreCard(it, false)).join('')}</div>`;
      downloadPane.querySelectorAll('[data-store-theme]').forEach((b) => { b.addEventListener('click', () => downloadStoreTheme(b.dataset.storeTheme, b)); });
      downloadPane.querySelectorAll('[data-repo]').forEach((b) => b.addEventListener('click', () => { try { window.open(b.dataset.repo, '_blank', 'noopener'); } catch (_) {} }));
    };
    // 先用缓存立即渲染（GM urppp_catalog_cache），网络只在后台刷新，避免等 catalog 才出现主题
    render((__catalogCache || []).filter((it) => it.type === 'theme' && !themeDownloaded(it.id)));
    try {
      const catalog = await fetchCatalogList(true);
      __catalogCache = catalog; catalogCacheWrite(catalog);
      if (downloadPane.isConnected) render(catalog.filter((it) => it.type === 'theme' && !themeDownloaded(it.id))); // 面板挂 documentElement 下，不能用 body.contains
    } catch (_) {}
  }

  async function downloadStoreTheme(id, btn) {
    if (!btn || btn.disabled) return;
    // 先立即反馈，避免等待 catalog 期间无响应
    btn.disabled = true; btn.textContent = '下载中…';
    const catalog = await fetchCatalogList();
    const item = catalog.find((it) => it.id === id);
    if (!item || !Array.isArray(item.entry) || !item.entry.length) { btn.disabled = false; btn.textContent = '下载'; return; }
    // 签名校验（自建源安全）：官方源信任；失败拦截；无法校验(未签名源)提示自担风险
    const g = await guardEntrySignature(item);
    if (g === 'fail') { const go = await confirmBottom('签名校验失败：该条目可能被篡改。是否仍要安装？'); if (!go) { btn.disabled = false; btn.textContent = '下载'; return; } }
    if (g === 'unknown' && item._srcPub) { const go = await confirmBottom('该源无有效签名校验，可能被篡改。是否自担风险继续下载？'); if (!go) { btn.disabled = false; btn.textContent = '下载'; return; } }
    const dl = showDownloadProgress('正在下载「' + (item.name || id) + '」');
    let css = '';
    const total = item.entry.length;
    for (let i = 0; i < total; i += 1) {
      const url = item.entry[i];
      const basePct = Math.round((i / total) * 100);
      dl.set(basePct, '正在从镜像 ' + (i + 1) + '/' + total + ' 下载…');
      const t = await fetchRemoteCatalog(url, 6000); // GM 优先：绕开页面 fetch 的 PNA/CORS 限制（catalog 已走此通道）
      if (t) { css = t; dl.set(100, '下载完成，正在处理…'); break; }
      if (i < total - 1) dl.set(basePct + 5, '镜像 ' + (i + 1) + ' 不可用，切换下一镜像…');
    }
    if (!css) { dl.fail('下载失败：所有源均不可达'); toast('下载失败：所有源均不可达（本地测试源已关/网络不通）', 'error'); btn.textContent = '下载失败'; setTimeout(() => { btn.textContent = '下载'; btn.disabled = false; }, 1400); return; }
    try { GM_setValue('urppp_theme_css_' + id, css); } catch (_) {}
    if (item.version) { try { GM_setValue('urppp_theme_ver_' + id, item.version); } catch (_) {} }
    // 下载的自定义主题（不在内置 SKIN_CATALOG）需登记为本地主题，否则主题管理/皮肤列表不显示、也无法应用
    if (!SKIN_CATALOG.some((s) => s.id === id)) {
      const caps = themeCapabilitiesFromCss(css);
      saveLocalTheme(id, {
        name: item.name || id,
        desc: item.desc || item.description || '下载主题',
        author: item.author || '',
        version: item.version || '1.0.0',
        // catalog 里显式声明了就按它，没有就按 CSS 推断
        dark: typeof item.dark === 'boolean' ? item.dark : caps.dark,
        dynamic: typeof item.dynamic === 'boolean' ? item.dynamic : caps.dynamic,
        palettes: typeof item.palettes === 'boolean' ? item.palettes : caps.palettes,
      });
    }
    // 下载时也缓存 cardCss 到本地，皮肤卡/商店直接用本地卡样式（不再依赖线上拉取，避免残缺闪烁）
    // catalog 无 cardCss 时自动从主题 CSS 变量生成，保证卡不裸奔
    if (item.cardCss) { try { GM_setValue('urppp_card_css_' + id, item.cardCss); } catch (_) {} }
    else { const cc = autoCardCssFromVars(css, id); if (cc) { try { GM_setValue('urppp_card_css_' + id, cc); } catch (_) {} } }
    if (getSkin() === id) { try { syncActiveStoreThemeStyle(id); } catch (_) {} }
    try { ensureStoreCardStyles([{ id, cardCss: item.cardCss || '' }]); } catch (_) {}
    const missingCompanions = findMissingCompanionPlugins(item, catalog, isStorePluginInstalled);
    if (missingCompanions.length) {
      try { dl.close(); } catch (_) {}
    } else {
      try { dl.done('下载完成，已安装'); } catch (_) {}
    }
    btn.textContent = '已安装'; btn.disabled = true;
    // 即时刷新：主题管理能看到刚下的主题 + 下载列表排除它
    const inline = (btn.closest && btn.closest('.urppp-store-inline'));
    if (inline) {
      try { const manage = inline.querySelector('#urppp-theme-manage'); if (manage) await fetchThemeManage(manage); } catch (_) {}
      try { fetchCatalogThemes(inline); } catch (_) {}
    }
    try { syncSettingsPanelUI(); } catch (_) {}
    if (missingCompanions.length) {
      await promptInstallCompanionPlugins(item, missingCompanions);
    }
  }

  // 主题管理卡片（已装主题，卡片式，含仓库/删除管理按钮）
  function themeManageCardHtml(s, item) {
    const built = s.installed !== false;
    // 次要按钮复用 .urppp-skin-apply（跟下载/使用同款 per-skin 样式，且 brutal.css 的 button:not 会排除含 apply 类的按钮，天然防污染）
    const delBtn = built ? '' : `<button type="button" class="urppp-skin-apply urppp-store-del" data-theme-del="${escapeHtml(s.id)}">删除</button>`;
    const repo = (item && item.repo) || s.repo;
    const repoBtn = repo ? `<button type="button" class="urppp-skin-apply urppp-store-repo" data-repo="${escapeHtml(repo)}">仓库</button>` : '';
    const cur = (getSkin() === s.id);
    // 卡样式直接内嵌随卡渲染（优先已下载缓存），避免依赖独立 style 注入时序造成延迟/闪烁
    let ccIn = (item && item.cardCss) || '';
    if (!ccIn) { try { ccIn = GM_getValue('urppp_card_css_' + s.id, '') || ''; } catch (_) {} }
    const cardCssInline = ccIn ? `<style>${ccIn}</style>` : '';
    // 版本号：优先 catalog 条目（随商店更新走），fallback 内置 SKIN_CATALOG 硬编码
    const ver = (item && item.version) || s.version || '';
    return `<div class="urppp-skin-card${cur ? ' is-active' : ''}" data-skin="${escapeHtml(s.id)}">
      ${cardCssInline}
      <div class="urppp-skin-name">${escapeHtml(s.name)}</div>
      <div class="urppp-skin-meta">${escapeHtml((item && item.author) || '')}${(item && item.author && ver) ? ' · ' : ''}v${escapeHtml(ver)}<span class="urppp-dows" data-dows-id="${escapeHtml(s.id)}"></span></div>
      <p class="urppp-skin-desc">${escapeHtml(s.desc || '')}</p>
      <button type="button" class="urppp-skin-apply${cur ? ' is-current' : ''}" data-theme-use="${escapeHtml(s.id)}"${cur ? ' disabled' : ''}>${cur ? '使用中' : '使用'}</button>
      ${delBtn}${repoBtn}
    </div>`;
  }

  async function fetchThemeManage(host) {
    if (!host) return;
    let catalog = __catalogCache || []; // 先本地已加载 cache（不等线上，避免已下载主题延迟展示）
    const locals = localThemes();
    const localItems = Object.keys(locals).map((id) => ({
      id, name: locals[id].name || id, desc: locals[id].desc || '本地主题',
      version: locals[id].version || '1.0.0', author: locals[id].author || '本地', installed: false,
    }));
    const items = SKIN_CATALOG.filter((s) => s.installed !== false || themeDownloaded(s.id))
      .concat(localItems.filter((l) => !SKIN_CATALOG.some((s) => s.id === l.id)));
    if (!items.length) { host.innerHTML = '<div class="urppp-store-empty"><p class="urppp-store-empty-title">暂无已装主题</p></div>'; return; }
    // 卡样式优先从已下载缓存（GM cardCss）注入，不等 catalog
    ensureStoreCardStyles(items.map((s) => { let cc = ''; try { cc = GM_getValue('urppp_card_css_' + s.id, '') || ''; } catch (_) {} return { id: s.id, cardCss: cc || ((catalog.find((c) => c.id === s.id) || {}).cardCss || '') }; }));
    host.innerHTML = `<div class="urppp-store-theme-grid">${items.map((s) => themeManageCardHtml(s, catalog.find((c) => c.id === s.id))).join('')}</div>`;
    host.querySelectorAll('[data-theme-use]').forEach((b) => b.addEventListener('click', (e) => {
      const targetId = b.dataset.themeUse;
      if (!targetId || getSkin() === targetId) return;
      runThemeRefreshTransition({
        enabled: typeof isSkinTransitionEnabled === 'function' ? isSkinTransitionEnabled() : true,
        skinId: targetId,
        event: e,
        element: b,
        apply: () => {
          if (!setSkin(targetId)) return false;
          try { syncSettingsPanelUI(); } catch (_) {}
          // 同步就地更新状态（不重拉 catalog，避免延迟），让「使用中」即时切换
          host.querySelectorAll('.urppp-skin-card').forEach((card) => {
            const cid = card.dataset.skin;
            const ap = card.querySelector('.urppp-skin-apply');
            const isCur = (getSkin() === cid);
            card.classList.toggle('is-active', isCur);
            if (ap) {
              ap.classList.toggle('is-current', isCur);
              ap.disabled = isCur;
              swapButtonText(ap, isCur ? '使用中' : '使用');
            }
          });
          return true;
        },
      });
    }));
    host.querySelectorAll('[data-theme-del]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.themeDel;
      // 先判断是否为当前皮肤（必须在清理前，否则清理后 getSkin 已回退到默认，永远不等）
      const wasCurrent = (getSkin() === id);
      // 2.0.0：删除改为真正清键（旧版只清空值，键无限残留，已由迁移清理存量）
      try { GM_deleteValue('urppp_theme_css_' + id); } catch (_) {}
      try { GM_deleteValue('urppp_theme_ver_' + id); } catch (_) {}
      try { GM_deleteValue('urppp_card_css_' + id); } catch (_) {}
      removeLocalTheme(id);
      removeStoreThemeStyle(id);
      // 若删除的是当前正在应用的主题→重置为默认（内置），完全清掉被删主题的皮肤/配色残留
      try {
        if (wasCurrent) {
          gmSet(SKIN_KEY, 'apple');
          try { document.documentElement.removeAttribute('data-urppp-skin'); } catch (_) {}
          try { if (document.body) document.body.removeAttribute('data-urppp-skin'); } catch (_) {}
          applySkinAttr();
          // 保留原有主题模式：跟随系统 → 仍跟随系统；手动暗色/主题色 → 保持 getCurrent()
          const following = isThemeFollowSystem();
          const requested = following ? resolveFollowThemeName() : getCurrent();
          applyTheme(requested, { system: following });
        }
      } catch (_) {}
      try { syncSettingsPanelUI(); } catch (_) {}
      const inline = host.closest('.urppp-store-inline');
      if (inline) {
        try { fetchThemeManage(host); } catch (_) {}
        try { fetchCatalogThemes(inline); } catch (_) {}
      }
    }));
    host.querySelectorAll('[data-repo]').forEach((b) => b.addEventListener('click', () => { try { window.open(b.dataset.repo, '_blank', 'noopener'); } catch (_) {} }));
    // 不再后台拉 catalog 去补下载量/仓库——主题管理纯用本地缓存（避免抢网络/造成等待感）
  }

  // 管理界面设置：自动检测更新（全宽开关按钮）+ 检查更新
  function storeManageSettingsHtml() {
    return `<div class="urppp-store-settings">
      <button type="button" class="urppp-set-follow" data-store-auto-update>自动检测更新：关</button>
      <button type="button" class="urppp-set-btn" data-store-check-update>检查更新</button>
    </div>`;
  }

  // 商店清单（新仓库）多源：GitHub 权威 → Gitee 国内直连 → jsDelivr 兑底
  const OFFICIAL_CATALOG_URLS = [
    'https://raw.githubusercontent.com/chaolan2019/URP-plusplus-Repository/main/catalog.json',
    'https://gitee.com/chaolan2026/URP-plusplus-Repository/raw/main/catalog.json',
    'https://cdn.jsdelivr.net/gh/chaolan2019/URP-plusplus-Repository@main/catalog.json',
  ];
  // 官方收录的第三方源目录（仓库源界面一键添加）：GitHub → Gitee → jsDelivr
  const OFFICIAL_SOURCES_URLS = [
    'https://raw.githubusercontent.com/chaolan2019/URP-plusplus-Repository/main/sources.json',
    'https://gitee.com/chaolan2026/URP-plusplus-Repository/raw/main/sources.json',
    'https://cdn.jsdelivr.net/gh/chaolan2019/URP-plusplus-Repository@main/sources.json',
  ];
  // 远程文本拉取：GM 优先（免 CORS/PNA），页面 fetch 兑底
  function fetchRemoteCatalog(url, timeoutMs = 5000) {
    // 统一网络层：失败返回空串（多源降级语义）
    return httpTextSoft(url, timeoutMs);
  }
  function parseCatalogDoc(text) {
    try { const j = JSON.parse(text); return (j && Array.isArray(j.items)) ? j : null; } catch (_) { return null; }
  }
  let __officialSourcesCache = null;
  async function fetchOfficialSources(force) { // 官方收录的第三方源列表（会话内缓存）
    if (__officialSourcesCache && !force) return __officialSourcesCache;
    const results = await Promise.allSettled(OFFICIAL_SOURCES_URLS.map((url) => fetchRemoteCatalog(url)));
    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      try {
        const j = JSON.parse(r.value);
        if (j && Array.isArray(j.sources)) { __officialSourcesCache = j; return j; }
      } catch (_) {}
    }
    return null;
  }

  // 自定义仓库源（多 catalog，含官方条目）：{name,url,mirrors?,enabled,pubkey}
  const OFFICIAL_SOURCE_URL = OFFICIAL_CATALOG_URLS[0];
  function getCustomSources() {
    try {
      const r = JSON.parse(GM_getValue('urppp_store_sources', '[]'));
      const arr = Array.isArray(r) ? r : [];
      let dirty = false;
      for (const s of arr) { if (s && 'hidden' in s) { delete s.hidden; dirty = true; } } // hidden 已废弃，归一为 enabled
      // 清理已废弃的 gh-proxy 镜像（旧缓存自愈，避免连接被拒报错）
      for (const s of arr) {
        if (!s) continue;
        if (/gh-proxy\.(com|net)/.test(String(s.url || ''))) { s.url = ''; dirty = true; }
        if (Array.isArray(s.mirrors)) {
          const m2 = s.mirrors.filter((u) => !/gh-proxy\.(com|net)/.test(String(u)));
          if (m2.length !== s.mirrors.length) { s.mirrors = m2; dirty = true; }
        }
      }
      // 首次迁移：官方条目自动置首（三镜像冗余）；只迁一次，删除后不回注，可从收录列表重新添加
      if (!GM_getValue('urppp_sources_migrated', false)) {
        if (!arr.some((s) => s && s.url === OFFICIAL_SOURCE_URL)) {
          arr.unshift({ name: 'SCU URP++ 官方商店仓库', url: OFFICIAL_SOURCE_URL, mirrors: OFFICIAL_CATALOG_URLS.slice(), enabled: true });
        }
        GM_setValue('urppp_sources_migrated', true);
        dirty = true;
      }
      if (dirty) { try { GM_setValue('urppp_store_sources', JSON.stringify(arr)); } catch (_) {} }
      return arr;
    } catch (_) { return []; }
  }
  function saveCustomSources(arr) {
    try { GM_setValue('urppp_store_sources', JSON.stringify(arr)); } catch (_) {}
  }

  // catalog 持久缓存到 GM：启动时先读缓存立即渲染（不抢网络），网络只在后台刷新
  // 读缓存时过滤已废弃的 gh-proxy 镜像 URL（旧缓存自愈，避免控制台连接被拒报错）
  function catalogCacheRead() {
    try {
      const raw = GM_getValue('urppp_catalog_cache', '');
      if (!raw) return null;
      const items = JSON.parse(raw) || null;
      if (Array.isArray(items)) {
        items.forEach((it) => {
          if (it && Array.isArray(it.entry)) it.entry = it.entry.filter((u) => !/gh-proxy\.(com|net)/.test(String(u)));
          if (it && Array.isArray(it.sources)) it.sources = it.sources.filter((u) => !/gh-proxy\.(com|net)/.test(String(u)));
        });
      }
      return items;
    } catch (_) { return null; }
  }
  function catalogCacheWrite(items) {
    try { if (Array.isArray(items) && items.length) GM_setValue('urppp_catalog_cache', JSON.stringify(items)); } catch (_) {}
  }
  let __catalogCache = catalogCacheRead();
  async function fetchCatalogList(force) {
    if (__catalogCache && !force) return __catalogCache;
    const fetchCatalogDoc = async (url) => parseCatalogDoc(await fetchRemoteCatalog(url));

    // 全部源平级拉取（官方条目已置首，同 id 顺序优先）：仅 enabled，逐源 mirrors 依次回退
    const customs = getCustomSources().filter((s) => s && s.url && s.enabled !== false);
    const customsRes = await Promise.allSettled(customs.map(async (s) => {
      const mirrors = Array.isArray(s.mirrors) && s.mirrors.length ? s.mirrors : [s.url];
      if (!mirrors.includes(s.url)) mirrors.unshift(s.url);
      let j = null;
      for (const u of mirrors) { j = await fetchCatalogDoc(u); if (j) break; }
      return { doc: j, pubkey: (j && j.pubkey) || '', srcUrl: s.url };
    }));

    // 合并：先到先得（列表顺序即优先级，官方条目在首位）
    const merged = [];
    const seen = new Set();
    for (const r of customsRes) {
      if (!(r.status === 'fulfilled' && r.value && r.value.doc)) continue;
      const srcPub = r.value.pubkey || '';
      const srcUrl = r.value.srcUrl || '';
      for (const it of r.value.doc.items) {
        if (!it || !it.id || seen.has(it.id)) continue;
        seen.add(it.id);
        if (srcPub) it._srcPub = srcPub; // 记住来源公钥，安装前签名校验用
        if (srcUrl) it._srcUrl = srcUrl; // 记住来源源 URL（计数只算官方收录源）
        merged.push(it);
      }
    }

    // 拉取结果非空才替换缓存（失败/空则保留旧缓存，避免界面闪空）
    if (merged.length) {
      __catalogCache = merged;
      catalogCacheWrite(merged);
    }
    return merged.length ? merged : (__catalogCache || []);
  }

  // ---- 签名校验（Ed25519，自建源安全） ----
  // @grant 沙箱下 globalThis.crypto.subtle 可能不可用，回退到页面上下文（unsafeWindow/window）。
  // 每次动态取，避免脚本加载早于页面 crypto 就绪时恒为 null。
  function getWebCrypto() {
    try {
      if (typeof crypto !== 'undefined' && crypto && crypto.subtle) return crypto.subtle;
      const g = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : (typeof window !== 'undefined' ? window : null);
      if (g && g.crypto && g.crypto.subtle) return g.crypto.subtle;
    } catch (_) {}
    return null;
  }
  function b64ToU8(s) {
    try {
      const bin = atob(s);
      const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i);
      return u;
    } catch (_) { return null; }
  }
  // 返回：true=校验通过；false=校验失败(应拦截)；null=无法校验(未签名源/无webcrypto，交给调用方提示)
  async function verifyEntrySignature(entry, pubkeyB64) {
    const _wc = getWebCrypto();
    if (!_wc) {
      // http 页面（无 crypto.subtle）：纯 JS Ed25519 verify（不依赖 WebCrypto）
      try {
        if (!pubkeyB64 || !entry || !entry.signature) return false;
        const pub = b64ToU8(pubkeyB64); const sig = b64ToU8(entry.signature);
        if (!pub || !sig) return false;
        const json = JSON.stringify(normalizeEntry(entry));
        return ed25519Verify(sig, pub, sha256Bytes(json));
      } catch (_) { return null; }
    }
    if (!pubkeyB64 || !entry || !entry.signature) return false;
    try {
      const raw = b64ToU8(pubkeyB64);
      if (!raw) return null;
      const key = await _wc.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']);
      const sig = b64ToU8(entry.signature);
      if (!sig) return false;
      const json = JSON.stringify(normalizeEntry(entry));
      const hash = await _wc.digest('SHA-256', new TextEncoder().encode(json));
      const data = new Uint8Array(hash); // 签名输入 = SHA256(规范化 JSON) 字节（与签名工具一致）
      return await _wc.verify({ name: 'Ed25519' }, key, sig, data);
    } catch (_) { return null; }
  }

  // 下载进度浮窗（主题/插件下载时展示）：返回 { set(pct, text), done(text), fail(text), close() } 控制器
  function showDownloadProgress(title) {
    let el = document.getElementById('urppp-dl-progress');
    if (!el) {
      el = document.createElement('div');
      el.id = 'urppp-dl-progress';
      el.className = 'urppp-dl-progress';
      el.innerHTML = '<div class="urppp-dl-title"></div><div class="urppp-dl-track"><div class="urppp-dl-bar"></div></div><div class="urppp-dl-text"></div>';
      (document.body || document.documentElement).appendChild(el);
    }
    clearTimeout(el._hideDelay);
    clearTimeout(el._hideNone);
    const titleEl = el.querySelector('.urppp-dl-title');
    const bar = el.querySelector('.urppp-dl-bar');
    const text = el.querySelector('.urppp-dl-text');
    titleEl.textContent = title;
    bar.style.width = '0%';
    text.textContent = '';
    el.classList.remove('urppp-dl-error');
    el.style.display = '';
    el.style.pointerEvents = 'auto';
    el.style.opacity = '0'; el.style.transform = 'translateY(14px)';
    requestAnimationFrame(() => { el.style.opacity = '1'; el.style.transform = 'none'; });
    const hide = (immediate) => {
      try {
        clearTimeout(el._hideDelay);
        clearTimeout(el._hideNone);
        el.style.pointerEvents = 'none';
        el.style.opacity = '0';
        el.style.transform = 'translateY(20px)';
        if (immediate) { el.style.display = 'none'; return; }
        el._hideNone = setTimeout(() => { el.style.display = 'none'; }, 260);
      } catch (_) {}
    };
    return {
      set(pct, msg) {
        try {
          const p = Math.max(0, Math.min(100, pct || 0));
          bar.style.width = p + '%';
          if (msg) text.textContent = msg;
        } catch (_) {}
      },
      done(msg) {
        try { if (msg) text.textContent = msg; } catch (_) {}
        el._hideDelay = setTimeout(() => hide(false), 650);
      },
      fail(msg) {
        try {
          el.classList.add('urppp-dl-error');
          if (msg) text.textContent = msg;
        } catch (_) {}
        el._hideDelay = setTimeout(() => hide(false), 2200);
      },
      close() {
        hide(true);
      },
    };
  }

  // 底部浮动提示（统一走全站堆叠 Toast 栈）、底部确认条（Apple HIG 柔和危险态 + Esc / Cmd+. 快捷关闭）
  function toast(msg, type) {
    if (typeof showToast === 'function') {
      try {
        showToast(msg, type === 'error');
        return;
      } catch (_) { /* fall back */ }
    }
    try {
      let c = document.getElementById('urppp-toast');
      if (!c) { c = document.createElement('div'); c.id = 'urppp-toast'; c.className = 'urppp-toast'; (document.body || document.documentElement).appendChild(c); }
      c.textContent = msg;
      c.className = 'urppp-toast' + (type === 'error' ? ' error' : '');
      c.style.display = '';
      c.style.pointerEvents = 'auto';
      c.style.transition = 'opacity .24s ease, transform .38s var(--urppp-spring-snappy, cubic-bezier(0.34, 1.42, 0.64, 1))';
      c.style.opacity = '0'; c.style.transform = 'translate3d(0, 24px, 0) scale(.92)';
      requestAnimationFrame(() => { c.style.opacity = '1'; c.style.transform = 'translate3d(0, 0, 0) scale(1)'; });
      clearTimeout(c._t);
      c._t = setTimeout(() => { c.style.transition = 'opacity .15s cubic-bezier(0.16, 1, 0.3, 1), transform .16s cubic-bezier(0.16, 1, 0.3, 1)'; c.style.pointerEvents = 'none'; c.style.opacity = '0'; c.style.transform = 'translate3d(0, 14px, 0) scale(.95)'; setTimeout(() => { c.style.display = 'none'; }, 180); }, 3200);
    } catch (_) { try { window.alert(msg); } catch (__) {} }
  }
  function confirmBottom(msg, opts) {
    return new Promise((resolve) => {
      try {
        const dlEl = document.getElementById('urppp-dl-progress');
        if (dlEl) {
          clearTimeout(dlEl._hideDelay);
          clearTimeout(dlEl._hideNone);
          dlEl.style.pointerEvents = 'none';
          dlEl.style.opacity = '0';
          dlEl.style.display = 'none';
        }
        let c = document.getElementById('urppp-confirm');
        if (!c) {
          c = document.createElement('div'); c.id = 'urppp-confirm'; c.className = 'urppp-confirm';
          c.setAttribute('role', 'alertdialog');
          c.setAttribute('aria-modal', 'true');
          c.innerHTML = '<div class="urppp-confirm-card"><div class="urppp-confirm-txt"></div><div class="urppp-confirm-ops"><button type="button" class="urppp-set-btn ghost" data-cac>取消</button><button type="button" class="urppp-set-btn" data-ok>继续</button></div></div>';
          const h = document.body || document.documentElement;
          h.appendChild(c);
        }
        clearTimeout(c._hideNone);
        const okBtn = c.querySelector('[data-ok]');
        const cacBtn = c.querySelector('[data-cac]');
        okBtn.textContent = (opts && opts.okText) || '继续';
        cacBtn.textContent = (opts && opts.cancelText) || '取消';
        c.classList.toggle('is-destructive', !!(opts && opts.destructive));
        c.style.display = ''; // 复用实例时重新显示
        c.querySelector('.urppp-confirm-txt').textContent = msg;
        c.style.pointerEvents = 'auto';
        c.style.transition = 'opacity .22s ease, transform .34s var(--urppp-spring-snappy, cubic-bezier(0.22, 1.18, 0.36, 1))';
        c.style.opacity = '0'; c.style.transform = 'translate3d(0, 20px, 0) scale(.94)';
        requestAnimationFrame(() => { c.style.opacity = '1'; c.style.transform = 'translate3d(0, 0, 0) scale(1)'; });
        const onKey = (ev) => {
          if (ev.key === 'Escape' || (ev.metaKey && ev.key === '.')) {
            ev.preventDefault();
            done(false);
          }
        };
        const done = (ok) => {
          okBtn.onclick = cacBtn.onclick = null;
          document.removeEventListener('keydown', onKey, true);
          c.style.transition = 'opacity 145ms cubic-bezier(0.16, 1, 0.3, 1), transform 155ms cubic-bezier(0.16, 1, 0.3, 1)';
          c.style.pointerEvents = 'none';
          c.style.opacity = '0';
          c.style.transform = 'translate3d(0, 14px, 0) scale(.95)';
          c._hideNone = setTimeout(() => { c.style.display = 'none'; }, 170);
          resolve(ok);
        };
        document.addEventListener('keydown', onKey, true);
        okBtn.onclick = () => done(true);
        cacBtn.onclick = () => done(false);
      } catch (_) { try { resolve(window.confirm(msg)); } catch (__) { resolve(false); } }
    });
  }

  function isStorePluginInstalled(id) {
    if (!id) return false;
    try {
      if (pluginManager && pluginManager.api && pluginManager.api.isEnabled && pluginManager.api.isEnabled(id)) return true;
      if (pluginManager && pluginManager.api && pluginManager.api.loaded && pluginManager.api.loaded(id)) return true;
      if (typeof GM_getValue === 'function' && GM_getValue('urppp_plugin_' + id + '_code', '')) return true;
    } catch (_) {}
    return false;
  }

  async function installStorePlugin(cat, idFallback) {
    const id = (cat && cat.id) || idFallback;
    if (!id || !pluginManager || !pluginManager.api || !pluginManager.api.install) return false;
    const g = cat ? await guardEntrySignature(cat) : 'trust';
    if (g === 'fail') {
      const go = await confirmBottom('签名校验失败：该插件可能被篡改。是否仍要装载？', { destructive: true, okText: '仍要装载' });
      if (!go) return false;
    }
    if (g === 'unknown' && cat && cat._srcPub) {
      const go = await confirmBottom('该源无有效签名校验，可能被篡改。是否自担风险继续装载？');
      if (!go) return false;
    }
    const urls = (cat && Array.isArray(cat.entry) && cat.entry.length) ? cat.entry : null;
    const dlp = showDownloadProgress('正在下载「' + ((cat && cat.name) || id) + '」');
    try {
      await pluginManager.api.install(id, urls, (p) => {
        try {
          if (p.stage === 'downloading') dlp.set(Math.round((p.index / p.total) * 100), '正在从镜像 ' + p.index + '/' + p.total + ' 下载…');
          else if (p.stage === 'source_failed') dlp.set(Math.round((p.index / p.total) * 100), '镜像 ' + p.index + ' 不可用，切换下一镜像…');
          else if (p.stage === 'downloaded') dlp.set(100, '下载完成，正在注入…');
          else if (p.stage === 'injecting') dlp.set(100, '正在注入…');
        } catch (_) {}
      });
      dlp.done('已安装');
      return true;
    } catch (_) {
      dlp.fail('安装失败');
      return false;
    }
  }

  async function promptInstallCompanionPlugins(themeItem, missingPlugins) {
    if (!Array.isArray(missingPlugins) || !missingPlugins.length) return;
    const msg = formatCompanionPrompt(themeItem, missingPlugins);
    if (!msg) return;
    const go = await confirmBottom(msg, { okText: '安装配套插件', cancelText: '暂不安装' });
    if (!go) return;
    const okNames = [];
    for (const pluginItem of missingPlugins) {
      const ok = await installStorePlugin(pluginItem, pluginItem.id);
      if (ok) okNames.push(pluginItem.name || pluginItem.id);
    }
    if (okNames.length) {
      toast('已安装配套插件：' + okNames.join('、'));
      try { syncSettingsPanelUI(); } catch (_) {}
    } else {
      toast('配套插件安装失败，可稍后在插件商店中安装', 'error');
    }
  }
  // 安装前验签：source=源的pubkey(或''=官方/未签名源)。返回 {ok, fail} 请调用方决定拦截
  async function guardEntrySignature(entry) {
    const pub = entry && entry._srcPub;
    // 官方源（无 _srcPub）信任；无法校验(null)交给调用方提示
    if (!pub) return 'trust';
    const r = await verifyEntrySignature(entry, pub);
    if (r === true) return 'ok';
    if (r === false) return 'fail';
    return 'unknown';
  }

  function versionGt(va, vb) {
    const a = String(va || '0').split('.').map(Number);
    const b = String(vb || '0').split('.').map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
      const x = a[i] || 0, y = b[i] || 0;
      if (x !== y) return x > y;
    }
    return false;
  }

  // 检查后：在已装卡片右侧加上「有新更新」徽标按钮
  function bindStoreManageSettings(root) {
    const auto = root.querySelector('[data-store-auto-update]');
    const check = root.querySelector('[data-store-check-update]');
    if (!auto || !check) return;
    let on = gmGet('urppp_store_auto_update', false);
    const sync = () => { auto.textContent = '自动检测更新：' + (on ? '开' : '关'); };
    const runCheck = async (forceCatalog = false) => {
      const updatedNames = [];
      try {
        const catalog = await fetchCatalogList(forceCatalog);
        for (const item of catalog) {
          if (!item || !item.id || !item.entry || !item.entry.length) continue;
          if (item.type === 'theme') {
            // 已装且版本落后（兼容内置清单与商店下载登记的主题）
            const cur = SKIN_CATALOG.find((s) => s.id === item.id);
            const loc = localThemes()[item.id];
            // 已下载（GM 有 CSS）或内置已装（apple/editorial）才算已安装；官方未下载主题不参与更新
            const installed = themeDownloaded(item.id) || !!(cur && cur.installed !== false);
            if (!installed) continue;
            let localVer = '';
            try { localVer = GM_getValue('urppp_theme_ver_' + item.id, '') || ''; } catch (_) {}
            if (!localVer) localVer = (loc && loc.version) || (cur && cur.version) || '0.0.0';
            if (!versionGt(item.version, localVer)) continue;
            // 热更新：下载新版 CSS 覆盖缓存（自动场景跳过签名确认，签名失败则跳过该主题）
            try {
              const g = await guardEntrySignature(item);
              if (g === 'fail') continue;
              if (g === 'unknown' && item._srcPub) continue; // 无法验证签名：不自动更新，避免风险
              let css = '';
              for (const url of item.entry) {
                const t = await fetchRemoteCatalog(url, 6000);
                if (t) { css = t; break; }
              }
              if (!css) continue;
              try { GM_setValue('urppp_theme_css_' + item.id, css); } catch (_) {}
              if (item.version) { try { GM_setValue('urppp_theme_ver_' + item.id, item.version); } catch (_) {} }
              if (item.cardCss) { try { GM_setValue('urppp_card_css_' + item.id, item.cardCss); } catch (_) {} }
              if (loc) {
                saveLocalTheme(item.id, Object.assign({}, loc, {
                  name: item.name || loc.name || item.id,
                  desc: item.desc || item.description || loc.desc || '',
                  author: item.author || loc.author || '',
                  version: item.version || loc.version || '1.0.0',
                }));
              }
              try { storeThemeStyleEl(item.id).textContent = css; } catch (_) {} // 正在使用则即时换新
              try { ensureStoreCardStyles([{ id: item.id, cardCss: item.cardCss || '' }]); } catch (_) {}
              updatedNames.push((item.name || item.id) + ' v' + item.version);
            } catch (_) {}
          } else if (item.type === 'plugin') {
            // 已注册且版本落后
            const cur = (pluginManager && pluginManager.api && pluginManager.api.get && pluginManager.api.get(item.id));
            if (!cur || !versionGt(item.version, cur.version)) continue;
            try {
              await pluginManager.api.update(item.id, item.entry);
              updatedNames.push((item.name || item.id) + ' v' + item.version);
            } catch (_) {}
          }
        }
      } catch (_) {}
      // 有更新则刷新主题管理列表（版本号/卡样式即时更新），无更新保持现状
      if (updatedNames.length > 0) {
        try {
          const inline = document.querySelector('.urppp-store-inline');
          const manage = inline && inline.querySelector('#urppp-theme-manage');
          if (manage) fetchThemeManage(manage);
          try { syncSettingsPanelUI(); } catch (_) {}
        } catch (_) {}
      }
      return { count: updatedNames.length, names: updatedNames };
    };
    // 加载（打开商店）时若已开启自动检测，检查一次（不设定时器，减少后台占用）
    sync();
    if (on) { try { runCheck(); } catch (_) {} }
    auto.addEventListener('click', () => { on = !on; GM_setValue('urppp_store_auto_update', on); sync(); if (on) { try { runCheck(); } catch (_) {} } });
    check.addEventListener('click', async () => {
      check.disabled = true; const old = check.textContent; check.textContent = '检查中…';
      try {
        const r = await runCheck(true);
        if (r && r.count > 0) {
          check.textContent = '已更新 ' + r.count + ' 项：' + r.names.join('、');
          toast('已更新：' + r.names.join('、'));
        } else {
          check.textContent = '已是最新';
        }
      } catch (_) { check.textContent = '检查失败'; }
      setTimeout(() => { check.textContent = old; check.disabled = false; }, 1600);
    });
  }

  function renderThemeStoreBody(body) {
    body.innerHTML = `
      <div class="urppp-store-inline">
        <div class="urppp-store-tabs">
          <button type="button" class="urppp-store-tab ac" data-tab="download">主题下载</button>
          <button type="button" class="urppp-store-tab" data-tab="manage">主题管理</button>
          <button type="button" class="urppp-store-tab" data-tab="sources">仓库源</button>
        </div>
        <div class="urppp-store-body">
          <div class="urppp-store-pane" data-pane="download"><div class="urppp-store-empty"><p class="urppp-store-empty-title">加载中…</p></div></div>
          <div class="urppp-store-pane" data-pane="manage" style="display:none">${storeManageSettingsHtml()}<button type="button" class="urppp-set-btn ghost" data-add-local-theme style="width:100%;margin:0 0 10px">＋ 添加本地主题</button><input type="file" accept=".css,.txt" data-local-theme-file style="display:none"><div class="urppp-store-bd"><div id="urppp-theme-manage"><div class="urppp-store-empty"><p>加载中…</p></div></div></div></div>
          <div class="urppp-store-pane" data-pane="sources" style="display:none">${storeSourcesHtml()}</div>
        </div>
      </div>`;
    bindStoreTabs(body);
    bindStoreManageSettings(body);
    bindLocalThemeImport(body);
    bindStoreSources(body);
    fetchCatalogThemes(body);
    fetchThemeManage(body.querySelector('#urppp-theme-manage'));
  }

  function storeSourcesHtml() {
    const customs = getCustomSources();
    const rows = customs.length ? customs.map((s, i) => `
      <div class="urppp-src-item">
        <div class="urppp-src-meta"><strong>${escapeHtml(s.name || '未命名')}</strong><span class="urppp-src-url">${escapeHtml(s.url)}</span></div>
        <div class="urppp-src-ops">
          <button type="button" class="urppp-set-btn ghost" data-src-toggle="${i}">${s.enabled !== false ? '禁用' : '启用'}</button>
          <button type="button" class="urppp-set-btn ghost" data-src-del="${i}">删除</button>
        </div>
      </div>`).join('') : '<div class="urppp-store-empty"><p>暂无仓库源</p></div>';
    return `<div class="urppp-src-manage">
      <div class="urppp-src-official">
        <p class="urppp-src-hint"><strong>官方收录源</strong>（点击添加；收录申请见 <a class="urppp-src-link" href="https://github.com/chaolan2019/URP-plusplus-Repository/tree/main/contribute" target="_blank" rel="noopener noreferrer">商店仓库投稿指南</a>）</p>
        <div data-src-official-list><div class="urppp-store-empty"><p>正在加载收录列表…</p></div></div>
      </div>
      <div class="urppp-src-mine">
        <p class="urppp-src-hint"><strong>我的仓库源</strong></p>
        ${rows}
        <div class="urppp-src-add">
          <input type="text" class="urppp-input" data-src-url placeholder="catalog.json 地址">
          <input type="text" class="urppp-input" data-src-name placeholder="源名称（可选）">
          <button type="button" class="urppp-set-btn" data-src-add>添加仓库源</button>
        </div>
      </div>
    </div>`;
  }

  function bindStoreAutoRefresh(body) { // 仓库源 pane 内任何按钮操作后，自动重拉 catalog 并刷新下载列表
    if (body.dataset.srcAutoRefresh) return;
    body.dataset.srcAutoRefresh = '1';
    body.addEventListener('click', (e) => {
      const t = e.target;
      const btn = t && t.closest ? t.closest('button') : null;
      if (!btn || !btn.closest('[data-pane="sources"]')) return;
      clearTimeout(window.__urpppSrcAutoRefreshTimer);
      window.__urpppSrcAutoRefreshTimer = setTimeout(() => {
        try { fetchCatalogThemes(body); } catch (_) {}
      }, 400);
    });
  }

  async function renderOfficialSources(body) {
    const box = body.querySelector('[data-src-official-list]');
    if (!box) return;
    const doc = await fetchOfficialSources();
    if (!doc || !box.isConnected) return;
    const customs = getCustomSources();
    const sources = (doc.sources || []).filter((s) => s && s.url && !customs.some((c) => c.url === s.url)); // 只显示未添加的收录源
    if (!sources.length) { box.innerHTML = '<div class="urppp-store-empty"><p>已收录全部可用源</p></div>'; return; }
    box.innerHTML = sources.map((s, i) => `
      <div class="urppp-src-item">
        <div class="urppp-src-meta"><strong>${escapeHtml(s.name || s.id || '未命名')}</strong><span class="urppp-src-url">${escapeHtml(s.author ? s.author + ' · ' : '')}${escapeHtml(s.url)}</span>${s.description ? `<span class="urppp-src-url">${escapeHtml(s.description)}</span>` : ''}</div>
        <div class="urppp-src-ops"><button type="button" class="urppp-set-btn ghost" data-src-official="${i}">添加</button></div>
      </div>`).join('');
    box.querySelectorAll('[data-src-official]').forEach((b) => b.addEventListener('click', async () => {
      const src = sources[Number(b.dataset.srcOfficial)];
      if (!src || !src.url) return;
      b.disabled = true;
      const arr = getCustomSources();
      if (arr.some((c) => c.url === src.url)) { toast('该源已存在'); return; }
      const entry = Object.assign({ name: src.name || src.id || src.url, url: src.url, enabled: true }, Array.isArray(src.mirrors) && src.mirrors.length ? { mirrors: src.mirrors.slice() } : {});
      if (src.url === OFFICIAL_SOURCE_URL) arr.unshift(entry); else arr.push(entry);
      saveCustomSources(arr);
      __catalogCache = null;
      toast('已添加仓库源：' + (src.name || src.url));
      refreshStoreSources(body);
    }));
  }

  function bindStoreSources(body) {
    const add = body.querySelector('[data-src-add]');
    if (add) {
      const urlInput = body.querySelector('[data-src-url]');
      const nameInput = body.querySelector('[data-src-name]');
      add.addEventListener('click', async () => {
        const url = (urlInput.value || '').trim();
        if (!url) return;
        add.disabled = true; const old = add.textContent; add.textContent = '验证中…';
        try {
          // GM 通道验证：页面 fetch 会被 Chrome PNA 拦截（公网页面 → loopback/私网）
          const j = parseCatalogDoc(await fetchRemoteCatalog(url, 8000));
          if (!j) throw new Error('无法访问或不是合法 catalog（无 items）');
          const arr = getCustomSources();
          if (arr.some((s) => s.url === url)) { toast('该源已存在'); return; }
          arr.push({ name: (nameInput.value || '').trim() || url, url, enabled: true });
          saveCustomSources(arr);
          __catalogCache = null;
          refreshStoreSources(body);
        } catch (e) { toast('添加失败：' + (e && e.message ? e.message : e), 'error'); }
        finally { add.disabled = false; add.textContent = old; }
      });
    }
    body.querySelectorAll('[data-src-toggle]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.srcToggle);
      const arr = getCustomSources();
      if (arr[i]) { arr[i].enabled = arr[i].enabled !== false ? false : true; saveCustomSources(arr); __catalogCache = null; refreshStoreSources(body); }
    }));
    body.querySelectorAll('[data-src-del]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.srcDel);
      const arr = getCustomSources();
      if (arr[i]) { arr.splice(i, 1); saveCustomSources(arr); __catalogCache = null; refreshStoreSources(body); }
    }));
    try { renderOfficialSources(body); } catch (_) {} // 官方收录源异步填充
    bindStoreAutoRefresh(body);
  }

  function refreshStoreSources(body) {
    const pane = body.querySelector('[data-pane="sources"]');
    if (pane) { const b = body; pane.innerHTML = storeSourcesHtml(); bindStoreSources(b); renderOfficialSources(b); }
  }

  function bindLocalThemeImport(body) {
    const btn = body.querySelector('[data-add-local-theme]');
    const file = body.querySelector('[data-local-theme-file]');
    if (!btn || !file) return;
    btn.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const text = await f.text();
      const m = text.match(/html\[data-urppp-skin="([\w-]+)"\]/);
      if (!m) { toast('未能从 CSS 中识别主题 id（需要 html[data-urppp-skin="…"]）', 'error'); file.value = ''; return; }
      const id = m[1];
      try { GM_setValue('urppp_theme_css_' + id, text); } catch (_) {}
      saveLocalTheme(id, Object.assign(
        { name: id, desc: '本地主题', author: '本地', version: '1.0.0' },
        themeCapabilitiesFromCss(text),
      ));
      if (getSkin() === id) { try { syncActiveStoreThemeStyle(id); } catch (_) {} }
      // 卡片样式：优先提取 CSS 内自带的 cardCss 段（.urppp-skin-card[data-skin="<id>"]）
      // 没有则从主题变量自动生成默认卡样式，保证皮肤卡/商店不裸奔
      let cc = extractLocalCardCss(text, id);
      if (!cc) cc = autoCardCssFromVars(text, id);
      if (cc) { try { GM_setValue('urppp_card_css_' + id, cc); } catch (_) {} try { ensureStoreCardStyles([{ id, cardCss: cc }]); } catch (_) {} }
      file.value = '';
      try { fetchThemeManage(body.querySelector('#urppp-theme-manage')); } catch (_) {}
      try { syncSettingsPanelUI(); } catch (_) {}
      try {
        const catalog = await fetchCatalogList();
        const themeItem = catalog.find((it) => it && it.type === 'theme' && it.id === id) || { id, name: id };
        const missingCompanions = findMissingCompanionPlugins(themeItem, catalog, isStorePluginInstalled);
        if (missingCompanions.length) {
          await promptInstallCompanionPlugins(themeItem, missingCompanions);
        }
      } catch (_) {}
    });
  }

  // 从本地主题 CSS 中提取 cardCss 段（.urppp-skin-card[data-skin="<id>"]）
  function extractLocalCardCss(css, id) {
    try {
      const parts = [];
      const re = /([^{}]+)\{([^{}]*)\}/g;
      const needle = '.urppp-skin-card[data-skin="' + id + '"]';
      let m;
      while ((m = re.exec(css)) !== null) {
        const sel = m[1];
        const body = m[2];
        if (sel.indexOf(needle) !== -1) {
          parts.push(sel.trim() + '{' + body.trim() + '}');
        }
      }
      // 去掉混入的 CSS 注释（/* */ 或 // 或缩进空白行）
      return parts.join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').trim();
    } catch (_) { return ''; }
  }

  // 从主题 CSS 变量自动生成默认 cardCss（保证皮肤卡/商店不裸奔，用户可后续覆盖）
  function autoCardCssFromVars(css, id) {
    try {
      const pick = (block, name) => {
        const mm = block.match(new RegExp('--' + name + '\\s*:\\s*([^!;]+)'));
        return mm ? String(mm[1]).trim() : '';
      };
      // 亮色变量块：优先 html[data-urppp-skin="<id>"]，否则任意 :root/顶层块
      let lightBlock = '';
      const lm = css.match(new RegExp('html\\[data-urppp-skin="' + id + '\\"\\][^{]*\\{([^}]*)\\}'));
      if (lm) lightBlock = lm[1]; else { const r = css.match(/:root[^{]*\\{([^}]*)\\}/); if (r) lightBlock = r[1]; }
      // 暗色变量块
      let darkBlock = '';
      const dm = css.match(new RegExp('html\\[data-urppp-skin="' + id + '\\"\\]\.urppp-theme-dark[^{]*\\{([^}]*)\\}'));
      if (!dm) { const d2 = css.match(new RegExp('html\\.urppp-theme-dark\\[data-urppp-skin="' + id + '\\"\\][^{]*\\{([^}]*)\\}')); if (d2) darkBlock = d2[1]; }
      const L = (n) => pick(lightBlock, n) || (n === 'surface' ? '#fff' : n === 'bg' ? '#f5f5f5' : n === 'primary' ? '#2563eb' : n === 'text' ? '#111' : n === 'border' ? '#e5e5e5' : '');
      const D = (n) => pick(darkBlock, n) || (n === 'surface' ? '#1f2937' : n === 'bg' ? '#111827' : n === 'primary' ? '#60a5fa' : n === 'text' ? '#f3f4f6' : n === 'border' ? '#374151' : '');
      const hasDark = darkBlock !== '' || css.includes('urppp-theme-dark');
      const cc = ''
        + '.urppp-skin-card[data-skin="' + id + '"]{background:' + L('surface') + ';color:' + L('text') + ';border:1px solid ' + L('border') + ';border-radius:12px;box-shadow:0 1px 4px rgba(0,0,0,.06);padding-bottom:52px}'
        + '.urppp-skin-card[data-skin="' + id + '"] .urppp-skin-name,.urppp-skin-card[data-skin="' + id + '"] .urppp-skin-desc{color:inherit}'
        + '.urppp-skin-card[data-skin="' + id + '"] .urppp-skin-apply,.urppp-skin-card[data-skin="' + id + '"] .urppp-store-repo,.urppp-skin-card[data-skin="' + id + '"] .urppp-store-del{background:' + L('surface') + ';color:' + L('primary') + ';border:1px solid ' + L('primary') + ';border-radius:8px;box-shadow:none;transition:background 150ms,color 150ms}'
        + '.urppp-skin-card[data-skin="' + id + '"] .urppp-skin-apply:hover,.urppp-skin-card[data-skin="' + id + '"] .urppp-store-repo:hover,.urppp-skin-card[data-skin="' + id + '"] .urppp-store-del:hover{background:' + L('primary') + ';color:#fff}'
        + '.urppp-skin-card[data-skin="' + id + '"] .urppp-skin-apply.is-current{background:' + L('primary') + ';color:#fff}'
        + (hasDark
          ? 'html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"]{background:' + D('surface') + ';color:' + D('text') + ';border-color:' + D('border') + '}'
            + 'html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"] .urppp-skin-name,html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"] .urppp-skin-desc{color:inherit}'
            + 'html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"] .urppp-skin-apply,html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"] .urppp-store-repo,html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"] .urppp-store-del{background:' + D('surface') + ';color:' + D('primary') + ';border-color:' + D('primary') + '}'
            + 'html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"] .urppp-skin-apply:hover,html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"] .urppp-store-repo:hover,html.urppp-theme-dark .urppp-skin-card[data-skin="' + id + '"] .urppp-store-del:hover{background:' + D('primary') + ';color:#fff}'
          : '');
      return cc;
    } catch (_) { return ''; }
  }

  function pluginStoreCard(item) {
    const repoBtn = item.repo ? `<button type="button" class="urppp-store-repo" data-repo="${escapeHtml(item.repo)}">仓库</button>` : '';
    return `<div class="urppp-store-item" data-plugin-card="${escapeHtml(item.id)}">
      <div class="urppp-store-info">
        <div><strong>${escapeHtml(item.name || item.id)}</strong><span class="urppp-store-meta">${escapeHtml(item.author || '')}${item.author && item.version ? ' · ' : ''}v${escapeHtml(item.version || '')}<span class="urppp-dows" data-dows-id="${escapeHtml(item.id)}"></span></span></div>
        <div class="urppp-store-item-desc">${escapeHtml(item.description || '')}</div>
      </div>
      <div class="urppp-store-ops"><button type="button" class="urppp-set-btn" data-plugin-apply="${escapeHtml(item.id)}">安装</button>${repoBtn}</div>
    </div>`;
  }

  // 插件下载：从 catalog 拉插件列表（排除已装）
  async function fetchCatalogPlugins(host) {
    if (!host) return;
    const render = (plugins) => {
      if (!plugins.length) { host.innerHTML = '<div class="urppp-store-empty"><p class="urppp-store-empty-title">暂无待下载插件</p><p class="urppp-store-sub">已安装的插件不会再显示在这里。</p></div>'; return; }
      host.innerHTML = `${plugins.map((it) => pluginStoreCard(it)).join('')}`;
      host.querySelectorAll('[data-plugin-apply]').forEach((b) => b.addEventListener('click', async () => {
        b.disabled = true; const old = b.textContent; b.textContent = '下载中…';
        try {
          const cat = (await fetchCatalogList()).find((it) => it.id === b.dataset.pluginApply);
          const ok = await installStorePlugin(cat, b.dataset.pluginApply);
          if (!ok) { b.textContent = old; b.disabled = false; return; }
          b.textContent = '已安装';
          try { syncSettingsPanelUI(); } catch (_) {}
          const inline = host.closest && host.closest('.urppp-store-inline');
          if (inline) {
            try { const manage = inline.querySelector('#urppp-plugin-manage'); if (manage) fetchPluginManage(manage); } catch (_) {}
            try { fetchCatalogPlugins(host); } catch (_) {}
          }
          return;
        }
        catch (_) { b.textContent = '失败'; }
        setTimeout(() => { b.textContent = old; b.disabled = false; }, 1200);
      }));
      host.querySelectorAll('[data-repo]').forEach((b) => b.addEventListener('click', () => { try { window.open(b.dataset.repo, '_blank', 'noopener'); } catch (_) {} }));
    };
    const filter = (c) => (c || []).filter((it) => it.type === 'plugin' && !isStorePluginInstalled(it.id));
    // 先用缓存立即渲染，网络只在后台刷新
    render(filter(__catalogCache));
    try {
      const catalog = await fetchCatalogList(true);
      __catalogCache = catalog; catalogCacheWrite(catalog);
      if (host.isConnected) render(filter(catalog));
    } catch (_) {}
  }

  // 插件管理：已装插件，行内右侧按钮（作者/版本/下载量/仓库）
  async function fetchPluginManage(host) {
    if (!host) return;
    let catalog = [];
    try { catalog = await fetchCatalogList(); } catch (_) {}
    const items = (pluginManager && pluginManager.api && pluginManager.api.list && pluginManager.api.list()) || [];
    if (!items.length) { host.innerHTML = '<div class="urppp-store-empty"><p class="urppp-store-empty-title">暂无插件</p><p class="urppp-store-sub">已装载的插件会显示在这里。</p></div>'; return; }
    host.innerHTML = items.map((p) => {
      const cat = catalog.find((c) => c.id === p.id);
      const dl = (cat && cat.downloads != null) ? `<span class="urppp-store-dl">↓ ${escapeHtml(String(cat.downloads))}</span>` : '';
      const repoBtn = (p.repo || (cat && cat.repo)) ? `<button type="button" class="urppp-set-btn ghost" data-repo="${escapeHtml(p.repo || cat.repo)}">仓库</button>` : '';
      return `<div class="urppp-store-item">
        <div class="urppp-store-row">
          <div class="urppp-store-info"><strong>${escapeHtml(p.name || p.id)}</strong>${p.author ? `<span class="urppp-store-author">${escapeHtml(p.author)}</span>` : ''}<span class="urppp-store-ver">${p.version ? 'v' + escapeHtml(p.version) : ''}</span><span class="urppp-store-state ok">已装</span>${dl}</div>
          <div class="urppp-store-ops"><button type="button" class="urppp-set-btn" data-plugin-op="reload" data-plugin-id="${escapeHtml(p.id)}">重新装载</button><button type="button" class="urppp-set-btn ghost" data-plugin-op="unload" data-plugin-id="${escapeHtml(p.id)}">卸载</button>${repoBtn}</div>
        </div>
        ${p.description ? `<p class="urppp-store-item-desc">${escapeHtml(p.description)}</p>` : ''}
      </div>`;
    }).join('');
    host.querySelectorAll('[data-plugin-op="reload"]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true; const old = b.textContent; b.textContent = '装载中…';
      try {
        const pid = b.dataset.pluginId;
        const cat = catalog.find((c) => c.id === pid) || (await fetchCatalogList()).find((c) => c.id === pid);
        const ok = await installStorePlugin(cat, pid);
        b.textContent = ok ? '已装载' : '失败';
        if (ok) { try { syncSettingsPanelUI(); } catch (_) {} }
      }
      catch (_) { b.textContent = '失败'; }
      setTimeout(() => { b.textContent = old; b.disabled = false; }, 1200);
    }));
    host.querySelectorAll('[data-plugin-op="unload"]').forEach((b) => b.addEventListener('click', () => {
      try { if (pluginManager && pluginManager.api && pluginManager.api.unregister) pluginManager.api.unregister(b.dataset.pluginId); } catch (_) {}
      // 与插件管理页卸载行为一致：真删缓存代码（否则已卸载插件的 code 无限残留）
      try { if (typeof GM_setValue === 'function') GM_setValue('urppp_plugin_' + b.dataset.pluginId + '_code', ''); } catch (_) {}
      try { syncSettingsPanelUI(); } catch (_) {}
      const wrap = host.closest('.urppp-store-inline');
      try { renderPluginStoreBody(wrap); } catch (_) {}
    }));
    host.querySelectorAll('[data-repo]').forEach((b) => b.addEventListener('click', () => { try { window.open(b.dataset.repo, '_blank', 'noopener'); } catch (_) {} }));
  }

  // 插件商店：下载 + 管理
  function renderPluginStoreBody(body) {
    body.innerHTML = `
      <div class="urppp-store-inline">
        <div class="urppp-store-tabs">
          <button type="button" class="urppp-store-tab ac" data-tab="download">插件下载</button>
          <button type="button" class="urppp-store-tab" data-tab="manage">插件管理</button>
          <button type="button" class="urppp-store-tab" data-tab="sources">仓库源</button>
        </div>
        <div class="urppp-store-body">
          <div class="urppp-store-pane" data-pane="download"><div class="urppp-store-empty"><p class="urppp-store-empty-title">加载中…</p></div></div>
          <div class="urppp-store-pane" data-pane="manage" style="display:none">${storeManageSettingsHtml()}<button type="button" class="urppp-set-btn ghost" data-add-local-plugin style="width:100%;margin:0 0 10px">＋ 添加本地插件</button><input type="file" accept=".js,.txt" data-local-plugin-file style="display:none"><div class="urppp-store-bd" id="urppp-plugin-manage"><div class="urppp-store-empty"><p>加载中…</p></div></div></div>
          <div class="urppp-store-pane" data-pane="sources" style="display:none">${storeSourcesHtml()}</div>
        </div>
      </div>`;
    bindStoreTabs(body);
    bindStoreManageSettings(body);
    bindLocalPluginImport(body);
    bindStoreSources(body);
    fetchCatalogPlugins(body.querySelector('[data-pane="download"]'));
    fetchPluginManage(body.querySelector('#urppp-plugin-manage'));
  }

  function bindLocalPluginImport(body) {
    const btn = body.querySelector('[data-add-local-plugin]');
    const file = body.querySelector('[data-local-plugin-file]');
    if (!btn || !file) return;
    btn.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const text = await f.text();
      file.value = '';
      try {
        // 与插件管理器共用同一条注入路径：GM_* 作为形参传入；
        // 且注入后把代码落缓存，否则刷新页面插件就消失（此前就是这样）。
        const result = pluginManager.installLocal(text);
        if (!result || !result.ok) throw new Error('插件注入失败，详见控制台');
        if (!result.ids.length) {
          // 常见原因：插件在调 register 之前就 return 了（例如自带启动防重标志），
          // 或者根本不是插件（没调 register）。
          toast('插件代码已执行，但没调到 register：可能它在 register 之前就 return 了，框架内无法缓存', 'error');
        } else if (result.updated) {
          // 已装过：新代码已落缓存，但当前页面跑的还是旧版本
          toast('插件已更新并缓存，刷新页面后生效', 'info');
        } else {
          toast('插件已导入并缓存，下次进页会自动装载', 'info');
        }
      } catch (e) { toast('本地插件加载失败：' + (e && e.message ? e.message : e), 'error'); }
      try { fetchPluginManage(body.querySelector('#urppp-plugin-manage')); } catch (_) {}
    });
  }

  let skinSortMode = false;
  let draggingSkinId = '';

  function readSkinOrder() {
    return normalizeSkinOrder(gmGetJson(SKIN_ORDER_KEY, []));
  }

  function writeSkinOrder(ids) {
    gmSetJson(SKIN_ORDER_KEY, normalizeSkinOrder(ids));
  }

  function renderSkinCards(panel) {
    if (!panel) return;
    const storeBarBtn = panel.querySelector('#urppp-theme-store');
    if (storeBarBtn && !storeBarBtn.dataset.bound) {
      storeBarBtn.dataset.bound = '1';
      storeBarBtn.addEventListener('click', () => openStoreSubPanel('theme'));
    }
    const list = panel.querySelector('#urppp-skin-list');
    if (!list) return;
    const setBody = panel.querySelector('.urppp-set-body');
    const savedScrollTop = setBody ? setBody.scrollTop : 0;
    const cur = getSkin();
    list.innerHTML = '';
    if (!SKIN_CATALOG || !SKIN_CATALOG.length) {
      list.innerHTML = '<p class="urppp-set-tip">暂无可用风格</p>';
      return;
    }
    const locals = localThemes();
    const defaultSkinList = SKIN_CATALOG.filter((s) => s.installed !== false || themeDownloaded(s.id))
      .concat(Object.keys(locals).filter((id) => !SKIN_CATALOG.some((s) => s.id === id)).map((id) => ({
        id, name: locals[id].name || id, desc: locals[id].desc || '本地主题', version: locals[id].version || '1.0.0', installed: false,
      })));
    const savedOrder = readSkinOrder();
    const skinList = sortSkinsByOrder(defaultSkinList, savedOrder);
    const canSort = skinList.length > 1;
    if (!canSort) skinSortMode = false;
    const orderedIds = skinList.map((s) => s.id);
    const customOrdered = hasCustomSkinOrder(defaultSkinList, savedOrder);

    const sortToggleBtn = panel.querySelector('#urppp-skin-sort-toggle');
    if (sortToggleBtn) {
      sortToggleBtn.hidden = !canSort;
      sortToggleBtn.classList.toggle('ac', skinSortMode);
      sortToggleBtn.setAttribute('aria-pressed', skinSortMode ? 'true' : 'false');
      sortToggleBtn.textContent = skinSortMode ? '完成排序' : '卡片排序';
      if (!sortToggleBtn.dataset.bound) {
        sortToggleBtn.dataset.bound = '1';
        sortToggleBtn.addEventListener('click', () => {
          skinSortMode = !skinSortMode;
          renderSkinCards(panel);
        });
      }
    }
    const sortResetBtn = panel.querySelector('#urppp-skin-sort-reset');
    if (sortResetBtn) {
      sortResetBtn.hidden = !skinSortMode;
      sortResetBtn.disabled = !customOrdered;
      if (!sortResetBtn.dataset.bound) {
        sortResetBtn.dataset.bound = '1';
        sortResetBtn.addEventListener('click', () => {
          writeSkinOrder([]);
          renderSkinCards(panel);
        });
      }
    }
    const sortHint = panel.querySelector('#urppp-skin-sort-hint');
    if (sortHint) sortHint.hidden = !skinSortMode;

    list.classList.toggle('is-sorting', skinSortMode);
    if (canSort) list.dataset.canDrag = '1';
    else delete list.dataset.canDrag;

    const clearDropMarkers = () => {
      list.querySelectorAll('.urppp-skin-card').forEach((el) => {
        el.classList.remove('is-drop-before', 'is-drop-after', 'is-dragging');
      });
    };

    skinList.forEach((skin, index) => {
      const isLoc = !!locals[skin.id];
      const card = document.createElement('div');
      card.className = 'urppp-skin-card' + (skin.id === cur ? ' is-active' : '');
      card.dataset.skin = skin.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'urppp-skin-apply';
      const skinInstalled = skin.installed !== false || themeDownloaded(skin.id) || isLoc;
      if (!skinInstalled) {
        btn.classList.add('is-disabled');
        btn.textContent = '去下载';
      } else if (skin.id === cur && (skin.ready || isLoc)) {
        btn.classList.add('is-current');
        btn.textContent = '使用中';
        btn.disabled = true;
      } else {
        btn.textContent = '应用主题';
      }
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!skinInstalled) {
          // 未安装：打开主题商店
          openStoreSubPanel('theme');
          return;
        }
        if (skin.id === cur && skin.ready) return;
        runThemeRefreshTransition({
          enabled: typeof isSkinTransitionEnabled === 'function' ? isSkinTransitionEnabled() : true,
          skinId: skin.id,
          event: e,
          element: btn,
          apply: () => {
            if (!setSkin(skin.id)) return false;
            syncSettingsPanelUI();
            try { if (window.__urpppCleanMode && window.__urpppCleanMode.inject) window.__urpppCleanMode.inject(); } catch (_) {}
            return true;
          },
        });
      });
      card.innerHTML = [
        '<div class="urppp-skin-name"></div>',
        '<p class="urppp-skin-desc"></p>'
      ].join('');
      card.querySelector('.urppp-skin-name').textContent = skin.name;
      card.querySelector('.urppp-skin-desc').textContent = skin.desc;

      if (canSort) {
        const sortCtrl = document.createElement('div');
        sortCtrl.className = 'urppp-skin-sort-ctrl';
        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'urppp-skin-sort-act urppp-skin-move-up';
        upBtn.textContent = '↑';
        upBtn.title = '上移';
        upBtn.setAttribute('aria-label', '上移 ' + skin.name);
        upBtn.disabled = index === 0;
        upBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          writeSkinOrder(moveSkinInOrder(orderedIds, skin.id, -1));
          renderSkinCards(panel);
        });
        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'urppp-skin-sort-act urppp-skin-move-down';
        downBtn.textContent = '↓';
        downBtn.title = '下移';
        downBtn.setAttribute('aria-label', '下移 ' + skin.name);
        downBtn.disabled = index === skinList.length - 1;
        downBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          writeSkinOrder(moveSkinInOrder(orderedIds, skin.id, 1));
          renderSkinCards(panel);
        });
        const grip = document.createElement('span');
        grip.className = 'urppp-skin-grip';
        grip.textContent = '⋮⋮';
        grip.title = '拖动调整顺序';
        grip.setAttribute('aria-hidden', 'true');
        sortCtrl.appendChild(upBtn);
        sortCtrl.appendChild(downBtn);
        sortCtrl.appendChild(grip);
        card.appendChild(sortCtrl);

        card.draggable = true;
        card.addEventListener('dragstart', (e) => {
          if (e.target && e.target.closest && e.target.closest('button')) {
            e.preventDefault();
            return;
          }
          draggingSkinId = skin.id;
          card.classList.add('is-dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            try { e.dataTransfer.setData('text/plain', skin.id); } catch (_) { /* ignore */ }
          }
        });
        card.addEventListener('dragover', (e) => {
          if (!draggingSkinId || draggingSkinId === skin.id) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          const rect = card.getBoundingClientRect();
          const after = e.clientY > rect.top + rect.height / 2;
          list.querySelectorAll('.urppp-skin-card').forEach((el) => {
            if (el !== card) el.classList.remove('is-drop-before', 'is-drop-after');
          });
          card.classList.toggle('is-drop-before', !after);
          card.classList.toggle('is-drop-after', after);
        });
        card.addEventListener('dragleave', (e) => {
          if (e.relatedTarget && card.contains(e.relatedTarget)) return;
          card.classList.remove('is-drop-before', 'is-drop-after');
        });
        card.addEventListener('drop', (e) => {
          e.preventDefault();
          const fromId = draggingSkinId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
          if (!fromId || fromId === skin.id) {
            clearDropMarkers();
            draggingSkinId = '';
            return;
          }
          const rect = card.getBoundingClientRect();
          const after = e.clientY > rect.top + rect.height / 2;
          const nextOrder = reorderSkinIds(orderedIds, fromId, skin.id, after);
          draggingSkinId = '';
          clearDropMarkers();
          writeSkinOrder(nextOrder);
          renderSkinCards(panel);
        });
        card.addEventListener('dragend', () => {
          draggingSkinId = '';
          clearDropMarkers();
        });
      }

      card.appendChild(btn);
      list.appendChild(card);
    });
    if (setBody) setBody.scrollTop = savedScrollTop;
    // 主题选择卡样式：统一由 head 内单份 #urppp-store-card-css-<id> 维护（避免卡内重复插 <style>）
    try {
      const ccItems = skinList.map((s) => {
        let cc = ''; try { cc = GM_getValue('urppp_card_css_' + s.id, '') || ''; } catch (_) {}
        return { id: s.id, cardCss: cc };
      });
      ensureStoreCardStyles(ccItems);
    } catch (_) {}
  }


  return {
    openStoreSubPanel,
    closeStoreSubPanel,
    ensureStoreCardStyles,
    fetchCatalogThemes,
    fetchCatalogList,
    clearCatalogCache() { __catalogCache = null; },
    toast,
    confirmBottom,
    showDownloadProgress,
    fetchCatalogPlugins,
    renderSkinCards,
  };
}
