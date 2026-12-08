/**
 * @file 主插件与辅助插件多源更新检查、更新日志弹窗与顶部提示条
 */
import { escapeHtml } from '../../core/html.js';
import { compareVersions, parseUserscriptVersion } from '../../core/version.js';

export function createUpdateFeature({
  URPPP_VERSION,
  URPPP_UPDATE,
  httpText,
  isAutoUpdateCheck,
  pluginManager,
  toast,
}) {
  const __urpppUpdateCheckers = [];
  let __urpppUpdateBusy = false;

  // fetch 优先（CORS 机制，无需 GM 跨域授权弹窗）；失败再降级 GM_xmlhttpRequest（@connect 白名单兜底）
  function fetchWithTimeout(url, headers, timeoutMs) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    return fetch(url, { cache: 'no-store', headers, signal: ctrl ? ctrl.signal : undefined })
      .then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .finally(() => { if (timer) clearTimeout(timer); });
  }

  function gmRequestForUpdate(url, headers) {
    // 统一网络层：失败抛错语义（供 fetchTextForUpdate 降级链感知失败）
    return httpText(url, { headers, timeoutMs: 12000 });
  }

  function fetchTextForUpdate(url, opts) {
    const headers = { 'Cache-Control': 'no-cache' };
    if (opts && opts.range) headers.Range = opts.range;
    // 统一网络层：GM 优先（无 CORS/PNA/preflight），失败降级 fetchWithTimeout（保留原降级链）
    return gmRequestForUpdate(url, headers).catch(() => fetchWithTimeout(url, headers, 12000));
  }

  // 多源探测：主源（GitHub 权威）优先，primaryTimeout 内未响应则并发切换加速源；主源稍后返回也参与竞争
  async function fetchFirstAvailable(urls, opts, primaryTimeout = 1000) {
    const details = [];
    const primary = urls[0];
    const fallbacks = urls.slice(1);
    const grab = (url) => fetchTextForUpdate(url, opts)
      .then((text) => ({ url, text }))
      .catch((e) => { details.push((url.split('/')[2] || url) + ': ' + (e && e.message || e)); return null; });

    const primaryJob = grab(primary);
    const timeoutMark = new Promise((resolve) => setTimeout(() => resolve('__TIMEOUT__'), primaryTimeout));
    const first = await Promise.race([primaryJob, timeoutMark]);
    if (first !== '__TIMEOUT__') {
      if (first && first.text && first.text.length > 0) return first.text;
      // 主源返回但内容无效：直接走加速源
      const fb = await Promise.all(fallbacks.map(grab));
      const ok = fb.find((r) => r && r.text && r.text.length > 0);
      if (ok) return ok.text;
      throw new Error('所有更新源均不可用（' + details.join('; ') + '）');
    }
    // 主源超时：加速源并发；主源迟到成功才参与竞争（失败/无效不影响 fallback，避免抢先 reject）
    const fallbackJob = Promise.all(fallbacks.map(grab)).then((results) => {
      const ok = results.find((r) => r && r.text && r.text.length > 0);
      if (ok) return ok.text;
      throw new Error('所有更新源均不可用（' + details.join('; ') + '）');
    });
    const latePrimary = primaryJob
      .then((r) => {
        if (r && r.text && r.text.length > 0) return r.text;
        throw new Error('主源内容无效');
      })
      .catch(() => new Promise(() => {})); // 主源失败/无效：让位给 fallback
    return Promise.race([latePrimary, fallbackJob]);
  }

  function setUpdateStatus(html, type) {
    const el = document.getElementById('urppp-set-update-status');
    if (!el) return;
    el.dataset.locked = html ? '1' : '';
    el.innerHTML = html || '';
    el.style.color = type === 'err'
      ? '#b91c1c'
      : (type === 'ok' ? '#15803d' : 'var(--text-muted)');
  }

  async function checkMainUpdate() {
    const local = URPPP_VERSION;
    let remote = '';
    let singleStep = false; // 本地与远程相邻：version.json 内嵌日志可直接展示
    let changelogMd = '';
    try {
      const text = await fetchFirstAvailable(URPPP_UPDATE.sourceUrls(URPPP_UPDATE.versionJson));
      const j = JSON.parse(text);
      remote = String((j && j.version) || '').trim();
      if (j && String(j.prevVersion || '').trim() === local) singleStep = true;
      if (j && typeof j.changelog === 'string' && j.changelog.trim()) changelogMd = j.changelog;
    } catch (_) { /* version.json 失败，走 Range 回退 */ }
    if (!remote) {
      // 回退：Range 只拉脚本头解析 @version（约 2KB，避免全量 1.2MB），同样多源探测
      const head = await fetchFirstAvailable(URPPP_UPDATE.sourceUrls('urppp.user.js'), { range: 'bytes=0-2048' });
      remote = parseUserscriptVersion(head);
    }
    if (!remote) throw new Error('无法解析远程主插件版本');
    const cmp = compareVersions(remote, local);
    return {
      id: 'main',
      name: '主插件',
      local,
      remote,
      status: cmp > 0 ? 'update' : (cmp === 0 ? 'latest' : 'ahead'),
      updateUrl: URPPP_UPDATE.mainRaw,
      pageUrl: URPPP_UPDATE.greasySearch,
      // 单版本更新直接带内嵌日志；跨多版本留空，点击「更新日志」时拉全文
      changelogMd: singleStep ? changelogMd : '',
    };
  }

  // 从 CHANGELOG.md 截取 local(不含) → remote(含) 的更新日志
  function extractChangelogRange(md, fromVer, toVer) {
    const text = String(md || '').replace(/\r\n/g, '\n');
    if (!text.trim()) return '';
    // 支持 ## [1.0.4] 或 ## 1.0.4
    const re = /^##\s*\[?v?([0-9]+(?:\.[0-9]+){0,3}[\w\-]*)\]?[^\n]*$/gim;
    const hits = [];
    let m;
    while ((m = re.exec(text)) !== null) {
      hits.push({ ver: m[1], index: m.index, headEnd: re.lastIndex });
    }
    if (!hits.length) return '';
    // 段落结束到下一条 heading 或文末
    for (let i = 0; i < hits.length; i++) {
      const end = i + 1 < hits.length ? hits[i + 1].index : text.length;
      hits[i].body = text.slice(hits[i].index, end).trim();
    }
    const parts = [];
    for (const h of hits) {
      // 取 <= toVer 且 > fromVer 的条目
      if (compareVersions(h.ver, toVer) > 0) continue;
      if (compareVersions(h.ver, fromVer) <= 0) continue;
      parts.push(h.body);
    }
    return parts.join('\n\n').trim();
  }

  function ensureUpdateToastStyles() {
    // 允许热更新样式（开发迭代时覆盖旧 style 节点）
    const old = document.getElementById('urppp-update-toast-style');
    if (old) old.remove();
    const st = document.createElement('style');
    st.id = 'urppp-update-toast-style';
    st.textContent = /* @urppp-css */ `
      #urppp-update-toast{
        position:fixed!important;left:16px!important;bottom:16px!important;z-index:14080!important;
        width:min(360px,calc(100vw - 32px))!important;
        background:var(--surface,#fff)!important;color:var(--text,#0f172a)!important;
        border:1px solid var(--border,#e2e8f0)!important;border-radius:14px!important;
        box-shadow:0 16px 40px rgba(15,23,42,.18)!important;
        padding:14px 14px 12px!important;box-sizing:border-box!important;
        font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif!important;
        opacity:0;transform:translate3d(0,22px,0) scale(.93);
        pointer-events:none;visibility:hidden;
        transition:
          opacity .26s ease,
          transform .42s var(--urppp-spring-snappy,cubic-bezier(.34,1.42,.64,1)),
          visibility 0s linear .26s;
        will-change:opacity,transform;
      }
      #urppp-update-toast.open{
        opacity:1;transform:translateY(0) scale(1);
        pointer-events:auto;visibility:visible;
        transition:
          opacity .28s cubic-bezier(.22,1,.36,1),
          transform .34s cubic-bezier(.22,1,.36,1),
          visibility 0s linear 0s;
      }
      #urppp-update-toast.closing{
        opacity:0;transform:translateY(14px) scale(.97);
        pointer-events:none;visibility:visible;
      }
      #urppp-update-toast .uut-title{font-weight:700!important;font-size:14px!important;margin:0 0 4px!important;padding-right:28px!important;color:var(--text)!important}
      #urppp-update-toast .uut-sub{color:var(--text-muted,#64748b)!important;font-size:12px!important;margin:0 0 10px!important}
      #urppp-update-toast .uut-actions{display:flex!important;gap:8px!important;flex-wrap:wrap!important}
      #urppp-update-toast .uut-btn,
      #urppp-update-changelog .uut-btn{
        appearance:none!important;-webkit-appearance:none!important;
        border:1px solid var(--border,#e2e8f0)!important;
        background:var(--input-bg,#f8fafc)!important;
        color:var(--text,#0f172a)!important;
        border-radius:10px!important;padding:7px 12px!important;cursor:pointer!important;
        font-size:12px!important;font-weight:600!important;line-height:1.2!important;
        box-shadow:none!important;margin:0!important;min-height:0!important;
        transition:transform .15s ease,opacity .15s ease,background .15s ease,border-color .15s ease!important;
      }
      #urppp-update-toast .uut-btn:hover,
      #urppp-update-changelog .uut-btn:hover{
        transform:translateY(-1px);border-color:var(--primary,#b53434)!important;
      }
      #urppp-update-toast .uut-btn.primary,
      #urppp-update-changelog .uut-btn.primary{
        background:var(--primary,#b53434)!important;border-color:var(--primary,#b53434)!important;color:#fff!important;
      }
      #urppp-update-toast .uut-btn.ghost,
      #urppp-update-changelog .uut-btn.ghost{
        background:transparent!important;
      }
      #urppp-update-toast .uut-close{
        position:absolute!important;top:8px!important;right:8px!important;width:28px!important;height:28px!important;border:none!important;
        background:transparent!important;color:var(--text-muted,#64748b)!important;border-radius:8px!important;cursor:pointer!important;font-size:16px!important;
      }
      #urppp-update-toast .uut-close:hover{background:var(--input-bg,#f8fafc)!important;color:var(--text,#0f172a)!important}
      #urppp-update-changelog{
        position:fixed!important;inset:0!important;left:0!important;top:0!important;right:0!important;bottom:0!important;
        transform:none!important;z-index:14090!important;
        display:flex!important;align-items:center!important;justify-content:center!important;
        background:rgba(15,23,42,0)!important;padding:16px!important;box-sizing:border-box!important;
        opacity:0;pointer-events:none;visibility:hidden;
        transition:opacity .26s ease,background .26s ease,visibility 0s linear .26s;
      }
      #urppp-update-changelog.open{
        opacity:1;transform:none!important;pointer-events:auto;visibility:visible;background:rgba(15,23,42,.42)!important;
        transition:opacity .26s ease,background .26s ease,visibility 0s linear 0s;
      }
      #urppp-update-changelog.closing{
        opacity:0;transform:none!important;pointer-events:none;visibility:visible;background:rgba(15,23,42,0)!important;
      }
      #urppp-update-changelog .uuc-panel{
        width:min(520px,100%)!important;max-height:min(72vh,640px)!important;overflow:auto!important;
        background:var(--surface,#fff)!important;color:var(--text,#0f172a)!important;
        border:1px solid var(--border,#e2e8f0)!important;border-radius:14px!important;
        box-shadow:0 20px 50px rgba(15,23,42,.24)!important;padding:16px!important;box-sizing:border-box!important;
        transform:translateY(16px) scale(.96);opacity:0;
        transition:transform .32s cubic-bezier(.22,1,.36,1),opacity .26s ease;
      }
      #urppp-update-changelog.open .uuc-panel{transform:translateY(0) scale(1);opacity:1}
      #urppp-update-changelog.closing .uuc-panel{transform:translateY(12px) scale(.97);opacity:0}
      #urppp-update-changelog .uuc-head{
        display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;margin-bottom:12px!important;
        position:sticky!important;top:0!important;background:var(--surface,#fff)!important;z-index:1!important;padding-bottom:8px!important;
        border-bottom:1px solid var(--border,#e2e8f0)!important;
      }
      #urppp-update-changelog .uuc-head h3{margin:0!important;font-size:15px!important;font-weight:700!important;color:var(--text)!important}
      #urppp-update-changelog .uuc-body{
        font-size:13px!important;line-height:1.6!important;color:var(--text,#0f172a)!important;
        white-space:normal!important;
      }
      #urppp-update-changelog .uuc-body h2{
        margin:0 0 10px!important;font-size:16px!important;font-weight:700!important;color:var(--text)!important;
        border:none!important;padding:0!important;
      }
      #urppp-update-changelog .uuc-body h3{
        margin:14px 0 8px!important;font-size:13px!important;font-weight:700!important;
        color:var(--primary,#b53434)!important;letter-spacing:.02em!important;
      }
      #urppp-update-changelog .uuc-body p{
        margin:0 0 8px!important;color:var(--text)!important;
      }
      #urppp-update-changelog .uuc-body ul{
        margin:0 0 10px!important;padding:0 0 0 1.15em!important;list-style:disc!important;
      }
      #urppp-update-changelog .uuc-body li{
        margin:0 0 6px!important;color:var(--text)!important;
      }
      #urppp-update-changelog .uuc-body code{
        font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace!important;
        font-size:12px!important;background:var(--input-bg,#f1f5f9)!important;
        border:1px solid var(--border,#e2e8f0)!important;border-radius:6px!important;
        padding:1px 5px!important;color:var(--text)!important;
      }
      #urppp-update-changelog .uuc-body a{color:var(--primary,#b53434)!important;text-decoration:underline!important}
      #urppp-update-changelog .uuc-body .uuc-meta{
        color:var(--text-muted,#64748b)!important;font-size:12px!important;margin-bottom:12px!important;
      }
      @media (prefers-reduced-motion: reduce) {
        #urppp-update-toast,#urppp-update-toast.open,#urppp-update-toast.closing,
        #urppp-update-changelog,#urppp-update-changelog.open,#urppp-update-changelog.closing,
        #urppp-update-changelog .uuc-panel{transition:none!important;transform:none!important}
      }
    `;
    document.documentElement.appendChild(st);
  }

  // 轻量 Markdown → HTML（仅覆盖 CHANGELOG 常用语法）
  function renderChangelogMarkdown(md) {
    const src = String(md || '').replace(/\r\n/g, '\n').trim();
    if (!src) return '<p class="uuc-meta">暂无更新日志</p>';

    const inline = (s) => {
      let t = escapeHtml(s);
      // code
      t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
      // bold
      t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      // links [text](url)
      t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
      // bare path-ish backticks already handled; auto-link plain http
      t = t.replace(/(^|[^"'>])(https?:\/\/[^\s<]+)/g,
        '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
      return t;
    };

    const lines = src.split('\n');
    const out = [];
    let listOpen = false;
    const closeList = () => {
      if (listOpen) { out.push('</ul>'); listOpen = false; }
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) {
        closeList();
        continue;
      }
      // heading ## / ###
      let hm = line.match(/^(#{2,3})\s+(.+)$/);
      if (hm) {
        closeList();
        const level = hm[1].length; // 2 or 3
        const text = hm[2];
        out.push(level === 2 ? `<h2>${inline(text)}</h2>` : `<h3>${inline(text)}</h3>`);
        continue;
      }
      // list item
      let lm = line.match(/^[-*]\s+(.+)$/);
      if (lm) {
        if (!listOpen) { out.push('<ul>'); listOpen = true; }
        out.push(`<li>${inline(lm[1])}</li>`);
        continue;
      }
      // paragraph
      closeList();
      out.push(`<p>${inline(line)}</p>`);
    }
    closeList();
    return out.join('') || '<p class="uuc-meta">暂无更新日志</p>';
  }

  function hideUpdateToast(toast) {
    const el = toast || document.getElementById('urppp-update-toast');
    if (!el || !el.classList.contains('open')) {
      if (el) {
        el.classList.remove('open', 'closing');
      }
      return;
    }
    if (el.__closing) return;
    el.__closing = true;
    el.classList.add('closing');
    el.classList.remove('open');
    const done = () => {
      el.classList.remove('closing');
      el.__closing = false;
      el.removeEventListener('transitionend', onEnd);
    };
    const onEnd = (e) => {
      if (e && e.target !== el) return;
      if (e && e.propertyName && e.propertyName !== 'opacity' && e.propertyName !== 'transform') return;
      done();
    };
    el.addEventListener('transitionend', onEnd);
    // 兜底：无 transition / 被打断时也能收干净
    setTimeout(done, 380);
  }

  function hideChangelogModal(wrap) {
    const el = wrap || document.getElementById('urppp-update-changelog');
    if (!el) return;
    if (!el.classList.contains('open') && !el.classList.contains('closing')) return;
    if (el.__closing) return;
    el.__closing = true;
    el.classList.add('closing');
    el.classList.remove('open');
    const done = () => {
      el.classList.remove('closing');
      el.__closing = false;
      el.removeEventListener('transitionend', onEnd);
    };
    const onEnd = (e) => {
      if (e && e.target !== el) return;
      if (e && e.propertyName && e.propertyName !== 'opacity' && e.propertyName !== 'background-color' && e.propertyName !== 'background') return;
      done();
    };
    el.addEventListener('transitionend', onEnd);
    setTimeout(done, 360);
  }

  function openChangelogModal(title, bodyHtml) {
    ensureUpdateToastStyles();
    let wrap = document.getElementById('urppp-update-changelog');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'urppp-update-changelog';
      wrap.innerHTML = `
        <div class="uuc-panel" role="dialog" aria-modal="true" aria-label="更新日志">
          <div class="uuc-head">
            <h3></h3>
            <button type="button" class="uut-btn ghost" data-close="1">关闭</button>
          </div>
          <div class="uuc-body"></div>
        </div>`;
      wrap.addEventListener('click', (e) => {
        if (e.target === wrap || (e.target && e.target.getAttribute && e.target.getAttribute('data-close') === '1')) {
          hideChangelogModal(wrap);
        }
      });
      document.documentElement.appendChild(wrap);
    }
    wrap.querySelector('h3').textContent = title || '更新日志';
    wrap.querySelector('.uuc-body').innerHTML = bodyHtml || '<p class="uuc-meta">暂无更新日志</p>';
    // 重触发入场动效
    wrap.__closing = false;
    wrap.classList.remove('open', 'closing');
    void wrap.offsetWidth;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => wrap.classList.add('open'));
    });
  }

  function showUpdateToast(info) {
    ensureUpdateToastStyles();
    let toast = document.getElementById('urppp-update-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'urppp-update-toast';
      toast.innerHTML = `
        <button type="button" class="uut-close" aria-label="关闭">×</button>
        <div class="uut-title"></div>
        <div class="uut-sub"></div>
        <div class="uut-actions">
          <button type="button" class="uut-btn" data-act="log">更新日志</button>
          <button type="button" class="uut-btn primary" data-act="go">去更新</button>
          <button type="button" class="uut-btn ghost" data-act="later">稍后</button>
        </div>`;
      toast.querySelector('.uut-close').addEventListener('click', () => hideUpdateToast(toast));
      toast.addEventListener('click', async (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        const pack = toast.__pack || {};
        if (act === 'later') {
          hideUpdateToast(toast);
          return;
        }
        if (act === 'go') {
          // 优先油猴安装/更新地址（@downloadURL / raw），新窗口打开便于 Tampermonkey 接管
          const url = pack.updateUrl || URPPP_UPDATE.mainRaw;
          try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (_) { location.href = url; }
          return;
        }
        if (act === 'log') {
          btn.disabled = true;
          btn.textContent = '加载中…';
          try {
            let md = pack.changelogMd;
            if (!md) {
              md = await fetchFirstAvailable(URPPP_UPDATE.sourceUrls('CHANGELOG.md'));
              pack.changelogMd = md;
            }
            const range = extractChangelogRange(md, pack.local, pack.remote);
            const pretty = range
              ? renderChangelogMarkdown(range)
              : ('<p class="uuc-meta">未找到区间日志。</p><p><a href="' + URPPP_UPDATE.changelogPage + '" target="_blank" rel="noopener noreferrer">打开完整 CHANGELOG</a></p>');
            openChangelogModal('更新日志 ' + pack.local + ' → ' + pack.remote, pretty);
          } catch (err) {
            openChangelogModal('更新日志',
              '<p>加载失败：' + escapeHtml(err && err.message || err) + '</p>' +
              '<p><a href="' + URPPP_UPDATE.changelogPage + '" target="_blank" rel="noopener noreferrer">打开 GitHub CHANGELOG</a></p>');
          } finally {
            btn.disabled = false;
            btn.textContent = '更新日志';
          }
        }
      });
      document.documentElement.appendChild(toast);
    }
    toast.__pack = info || {};
    toast.querySelector('.uut-title').textContent = '发现新版本 ' + (info && info.remote || '');
    toast.querySelector('.uut-sub').textContent = '当前 ' + (info && info.local || '') + ' · 主插件可更新';
    // 每次显示都重播入场动效
    toast.__closing = false;
    toast.classList.remove('open', 'closing');
    void toast.offsetWidth;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => toast.classList.add('open'));
    });
  }

  async function maybeAutoCheckUpdate() {
    if (!isAutoUpdateCheck()) return;
    // 仅限制"同一次页面生命周期"不重复请求；刷新 / 重新进入会再检再弹
    if (window.__urpppAutoUpdateTried) return;
    window.__urpppAutoUpdateTried = true;
    try {
      const r = await checkMainUpdate();
      if (r && r.status === 'update') {
        showUpdateToast(r);
      }
      // 辅助插件热更新：检测到有新版自动覆盖缓存（下次进页生效），无需用户操作
      const assistR = await hotUpdateAssist();
      if (assistR) { try { console.log('[URP++] 辅助插件热更新到', assistR.version); } catch (_) {} }
    } catch (e) {
      // 静默失败，不打扰
      try { console.debug('[URP++] auto update check failed', e); } catch (_) {}
    }
  }

  function hotUpdateAssist() {
    const checker = (window.__urpppUpdateCheckers || __urpppUpdateCheckers || []).find((c) => c && c.id === 'assist');
    if (!checker || typeof checker.check !== 'function') return Promise.resolve(null);
    return Promise.resolve().then(() => checker.check()).then((r) => {
      if (r && r.status === 'update') {
        return pluginManager.update('assist');
      }
      return null;
    }).catch(() => null);
  }

  async function checkForUpdates() {
    if (__urpppUpdateBusy) return;
    __urpppUpdateBusy = true;
    const btn = document.getElementById('urppp-set-check-update');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '检查中…';
    }
    setUpdateStatus('正在从多源检查更新…');
    try {
      const jobs = [checkMainUpdate()];
      // 副插件注册的额外检查项
      (__urpppUpdateCheckers || []).forEach((c) => {
        if (c && typeof c.check === 'function') {
          jobs.push(Promise.resolve().then(() => c.check()).then((r) => r || {
            id: c.id || 'extra',
            name: c.name || '扩展',
            status: 'err',
            message: '无结果'
          }).catch((e) => ({
            id: c.id || 'extra',
            name: c.name || '扩展',
            status: 'err',
            message: String(e && e.message || e)
          })));
        }
      });
      const results = await Promise.all(jobs);
      const lines = results.map((r) => {
        if (!r) return '';
        if (r.status === 'err') {
          return `• <b>${escapeHtml(r.name || r.id)}</b>：检查失败（${escapeHtml(r.message || 'unknown')}）`;
        }
        if (r.status === 'update') {
          let action = '';
          if (r.id === 'assist' && pluginManager && pluginManager.api.loaded('assist')) {
            // 主插件装载式：提供「重新装载」按钮（重新下载注入）
            action = ' <a class="urppp-update-relaunch" href="javascript:void(0)" data-urppp-relaunch="assist" rel="nofollow">重新装载</a>';
          } else {
            const link = r.updateUrl
              ? ` <a href="${escapeHtml(r.updateUrl)}" target="_blank" rel="noopener noreferrer">打开更新源</a>`
              : '';
            const page = r.pageUrl
              ? ` <a href="${escapeHtml(r.pageUrl)}" target="_blank" rel="noopener noreferrer">Greasy Fork</a>`
              : '';
            action = link + page;
          }
          return `• <b>${escapeHtml(r.name)}</b>：发现新版本 <b>${escapeHtml(r.remote)}</b>（当前 ${escapeHtml(r.local)}）${action}`;
        }
        if (r.status === 'ahead') {
          return `• <b>${escapeHtml(r.name)}</b>：本地 ${escapeHtml(r.local)} 新于远程 ${escapeHtml(r.remote)}`;
        }
        return `• <b>${escapeHtml(r.name)}</b>：已是最新（${escapeHtml(r.local)}）`;
      }).filter(Boolean);

      const hasUpdate = results.some((r) => r && r.status === 'update');
      const hasErr = results.some((r) => r && r.status === 'err');
      const head = hasUpdate ? '检查完成：发现更新' : (hasErr ? '检查完成：部分失败' : '检查完成：全部最新');
      setUpdateStatus(
        `${head}<br>${lines.join('<br>')}<br><span style="opacity:.85">仓库：<a href="${URPPP_UPDATE.repo}" target="_blank" rel="noopener noreferrer">SCU-URP-plusplus</a></span>`,
        hasErr ? 'err' : (hasUpdate ? 'ok' : 'ok')
      );

      // 主插件装载式的辅助插件更新：绑定「重新装载」动作
      const relaunch = document.querySelector('#urppp-set-update-status .urppp-update-relaunch[data-urppp-relaunch="assist"]');
      if (relaunch) {
        relaunch.addEventListener('click', () => {
          try {
            setUpdateStatus('正在重新装载辅助插件…', '');
            pluginManager.install('assist').then(() => {
              setUpdateStatus('辅助插件已重新装载，刷新页面后生效。', 'ok');
            }).catch((e) => {
              setUpdateStatus('重新装载失败：' + (e && e.message ? e.message : e), 'err');
            });
          } catch (e) {
            setUpdateStatus('重新装载失败：' + (e && e.message ? e.message : e), 'err');
          }
        });
      }
    } catch (e) {
      setUpdateStatus('检查失败：' + escapeHtml(e && e.message || e), 'err');
    } finally {
      __urpppUpdateBusy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = '检查更新';
      }
    }
  }

  function refreshUpdateStatusHint() {
    const el = document.getElementById('urppp-set-update-status');
    if (!el || el.dataset.locked === '1') return;
    // 主插件只展示自己；辅助版本仅在副脚本主动注册后追加，不写“未检测到”
    let text = '当前主插件：' + URPPP_VERSION;
    const assistVer = el.getAttribute('data-assist-version') || '';
    if (assistVer) text += '；辅助插件：' + assistVer;
    el.textContent = text;
    el.style.color = 'var(--text-muted)';
  }

  // 给辅助插件扩展：registerChecker({ id, name, check: async () => result, localVersion? })
  function registerUpdateChecker(checker) {
    if (!checker || typeof checker.check !== 'function') return false;
    const id = String(checker.id || checker.name || '').trim();
    if (!id) return false;
    const idx = __urpppUpdateCheckers.findIndex((c) => c && c.id === id);
    const item = {
      id,
      name: checker.name || id,
      check: checker.check,
      localVersion: checker.localVersion || ''
    };
    if (idx >= 0) __urpppUpdateCheckers[idx] = item;
    else __urpppUpdateCheckers.push(item);
    try {
      const el = document.getElementById('urppp-set-update-status');
      if (el && item.localVersion && id === 'assist') {
        el.setAttribute('data-assist-version', String(item.localVersion));
      }
    } catch (_) {}
    try { refreshUpdateStatusHint(); } catch (_) {}
    return true;
  }

  function publishUpdateApi() {
    const api = {
      version: URPPP_VERSION,
      urls: URPPP_UPDATE,
      check: checkForUpdates,
      checkMain: checkMainUpdate,
      registerChecker: registerUpdateChecker,
      compareVersions,
      parseUserscriptVersion,
      extractChangelogRange,
      showUpdateToast,
      maybeAutoCheckUpdate,
      listCheckers: () => __urpppUpdateCheckers.slice()
    };
    try { window.__urpppUpdate = api; } catch (_) {}
    // @grant 沙箱：副脚本读页面 window 时需要挂到 unsafeWindow
    try {
      if (typeof unsafeWindow !== 'undefined' && unsafeWindow) unsafeWindow.__urpppUpdate = api;
    } catch (_) {}
    return api;
  }
  publishUpdateApi();


  return {
    fetchFirstAvailable,
    setUpdateStatus,
    checkMainUpdate,
    openChangelogModal,
    showUpdateToast,
    maybeAutoCheckUpdate,
    hotUpdateAssist,
    checkForUpdates,
    refreshUpdateStatusHint,
    registerUpdateChecker,
    publishUpdateApi,
  };
}
