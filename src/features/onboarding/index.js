/**
 * @file 首次安装并登录后的新手引导。
 * 只展示一次；通过 GM 存储记录已读状态，控制台入口可随时重新打开。
 */

export const ONBOARDING_SEEN_KEY = 'urppp_onboarding_seen_v1';

const STYLE_ID = 'urppp-guide-style';
const ROOT_ID = 'urppp-guide';

const ICONS = {
  theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H13a1.5 1.5 0 0 1 0-3h3a5 5 0 0 0 5-5c0-3.3-4-6-9-6Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/></svg>',
  clean: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Z"/><path d="M19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14Z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
  plugin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v4M15 3v4M7 7h10v4a5 5 0 0 1-10 0V7ZM12 16v4"/></svg>',
};

export const ONBOARDING_STEPS = [
  {
    key: 'theme',
    icon: 'theme',
    kicker: '主题与外观',
    title: '主题配置与切换',
    desc: '顶部三个圆点可快速切换简约白、深邃暗与动态配色；旁边的齿轮打开完整设置。',
    points: [
      '在「主题设置」里调整主题模式、跟随系统、自定义背景与种子色，以及清爽模式偏好。',
      '在「主题选择」里切换整套界面风格（含液态玻璃）、拖动卡片排序、开关主题切换水波动画，也能进入主题商店。',
    ],
    action: '打开主题设置',
    tab: 'theme',
  },
  {
    key: 'clean',
    icon: 'clean',
    kicker: '清爽模式',
    title: '一键进入清爽工作台',
    desc: '首页顶栏右侧的「清爽」按钮，会打开一个更干净的双栏工作台。',
    points: [
      '想每次打开首页都自动进入：设置 → 主题设置 → 清爽模式 → 开启「默认进入清爽模式」。',
      '清爽模式内顶栏左侧可快速切换配色，右侧可刷新或退出；更多尺寸与显示偏好可在设置里调整。',
    ],
    action: '去开启默认清爽模式',
    tab: 'theme',
  },
  {
    key: 'settings',
    icon: 'settings',
    kicker: '更多设置',
    title: '其他功能都在设置里',
    desc: '点击顶栏齿轮打开设置；四个选项卡把常用开关和功能入口集中在一起。',
    points: [
      '「系统设置」管理出分提醒、全局预加载、清爽模式尺寸、隐私遮罩、JSON 导出与配置备份恢复。',
      '「关于」查看版本与反馈；主题商店与插件商店可从「主题选择」或辅助插件区域进入。',
    ],
    action: '打开系统设置',
    tab: 'system',
  },
  {
    key: 'assist',
    icon: 'plugin',
    kicker: '辅助插件',
    title: '按需安装辅助插件',
    desc: '辅助插件提供登录助手、二次验证与评教等增强能力，需要时再安装即可。',
    points: [
      '入口：设置 → 系统设置 → 辅助插件 → 点击装载；也可在仓库中单独安装 <code>urpppp.user.js</code>。',
      '涉及登录与教务操作，使用前请阅读 <code>README_.md</code> 中的风险说明。',
      '以后想再看这份引导，在浏览器控制台输入 <code>__urpppGuide()</code> 即可。',
    ],
    action: '去安装辅助插件',
    tab: 'system',
  },
];

const STYLES = /* @urppp-css */ `
html.urppp-guide-lock,
html.urppp-guide-lock body{overflow:hidden!important}
#urppp-guide{position:fixed;inset:0;z-index:13120;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;color:var(--text,#111);line-height:1.5;text-align:left;-webkit-font-smoothing:antialiased}
#urppp-guide *{box-sizing:border-box}
.urppp-guide-mask{position:absolute;inset:0;background:rgba(7,12,24,.46);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:urppp-guide-fade .2s ease-out}
.urppp-guide-card{position:relative;width:min(560px,100%);max-height:calc(100dvh - 40px);overflow:auto;overscroll-behavior:contain;background:var(--surface,#fff);color:var(--text,#111);border:1px solid var(--border,rgba(0,0,0,.08));border-radius:var(--radius,20px);box-shadow:var(--shadow,0 24px 70px rgba(0,0,0,.26));padding:22px 24px 20px;animation:urppp-guide-in .28s cubic-bezier(.16,1,.3,1);outline:none;scrollbar-width:thin}
html[data-urppp-skin="liquid-glass"] #urppp-guide .urppp-guide-card{background:var(--lg-glass-panel,var(--surface));-webkit-backdrop-filter:blur(var(--lg-blur,12px)) saturate(var(--lg-sat,1.5));backdrop-filter:blur(var(--lg-blur,12px)) saturate(var(--lg-sat,1.5))}
.urppp-guide-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px}
.urppp-guide-brand{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;letter-spacing:.02em;color:var(--text-secondary,rgba(0,0,0,.55))}
.urppp-guide-brand-dot{width:7px;height:7px;border-radius:50%;background:var(--primary,#0071e3);box-shadow:0 0 0 3px var(--ring,rgba(0,113,227,.16))}
.urppp-guide-brand em{font-style:normal;font-size:11px;font-weight:600;padding:2px 7px;border-radius:999px;background:var(--lg-within,rgba(0,0,0,.06));color:var(--text-secondary,rgba(0,0,0,.55))}
.urppp-guide-skip{border:0;background:transparent;color:var(--text-secondary,rgba(0,0,0,.55));font:inherit;font-size:12px;font-weight:600;cursor:pointer;padding:6px 8px;border-radius:8px;line-height:1.2}
.urppp-guide-skip:hover{background:var(--lg-within,rgba(0,0,0,.06));color:var(--text,#111)}
.urppp-guide-main{display:flex;gap:16px;align-items:flex-start}
.urppp-guide-icon{width:52px;height:52px;border-radius:16px;flex:none;display:flex;align-items:center;justify-content:center;color:var(--primary,#0071e3);background:var(--ring,rgba(0,113,227,.12));background:color-mix(in srgb,var(--primary,#0071e3) 13%,transparent)}
.urppp-guide-icon svg{width:26px;height:26px;display:block}
.urppp-guide-copy{min-width:0;flex:1}
.urppp-guide-kicker{font-size:12px;font-weight:700;color:var(--primary,#0071e3);letter-spacing:.04em;margin-bottom:4px}
.urppp-guide-card h2{margin:0 0 8px;font-size:23px;line-height:1.25;font-weight:750;letter-spacing:-.02em;color:var(--text,#111)}
.urppp-guide-desc{margin:0;font-size:14.5px;line-height:1.65;color:var(--text-secondary,rgba(0,0,0,.65))}
.urppp-guide-points{list-style:none;margin:14px 0 0;padding:0;display:flex;flex-direction:column;gap:9px}
.urppp-guide-points li{position:relative;padding-left:15px;font-size:13.5px;line-height:1.65;color:var(--text,#111)}
.urppp-guide-points li::before{content:"";position:absolute;left:0;top:.62em;width:5px;height:5px;border-radius:50%;background:var(--primary,#0071e3);opacity:.8}
.urppp-guide-points code{font-family:"SFMono-Regular",Consolas,"Liberation Mono",monospace;font-size:.92em;padding:1px 6px;border-radius:6px;background:var(--lg-within,rgba(0,0,0,.06));color:var(--text,#111);white-space:nowrap}
.urppp-guide-action{display:inline-flex;align-items:center;gap:5px;margin-top:14px;padding:0;border:0;background:transparent;color:var(--primary,#0071e3);font:inherit;font-size:13px;font-weight:650;cursor:pointer;line-height:1.4}
.urppp-guide-action span{transition:transform .18s cubic-bezier(.16,1,.3,1)}
.urppp-guide-action:hover span{transform:translateX(3px)}
.urppp-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:20px;padding-top:16px;border-top:1px solid var(--border,rgba(0,0,0,.08))}
.urppp-guide-dots{display:flex;align-items:center;gap:6px}
.urppp-guide-dot{width:7px;height:7px;padding:0;border:0;border-radius:999px;background:var(--border,rgba(0,0,0,.14));cursor:pointer;transition:width .2s cubic-bezier(.16,1,.3,1),background .2s}
.urppp-guide-dot:hover{background:var(--text-muted,rgba(0,0,0,.35))}
.urppp-guide-dot.ac{width:22px;background:var(--primary,#0071e3)}
.urppp-guide-actions{display:flex;align-items:center;gap:8px}
.urppp-guide-btn{appearance:none;border:1px solid transparent;border-radius:var(--radius-sm,12px);padding:8px 16px;font:inherit;font-size:13.5px;font-weight:600;line-height:1.2;cursor:pointer;transition:transform .15s,background .15s,opacity .15s;white-space:nowrap}
.urppp-guide-btn:active{transform:scale(.96)}
.urppp-guide-btn.ghost{background:var(--lg-within,rgba(0,0,0,.05));color:var(--text,#111)}
.urppp-guide-btn.ghost:hover{background:var(--lg-within-hover,rgba(0,0,0,.09))}
.urppp-guide-btn.primary{background:var(--primary,#0071e3);color:var(--primary-foreground,#fff);box-shadow:0 4px 14px var(--ring,rgba(0,113,227,.22))}
.urppp-guide-btn.primary:hover{filter:brightness(1.04)}
@keyframes urppp-guide-fade{from{opacity:0}to{opacity:1}}
@keyframes urppp-guide-in{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}
@media (max-width:600px){
  #urppp-guide{padding:12px;align-items:flex-end;padding-bottom:max(12px,env(safe-area-inset-bottom))}
  .urppp-guide-card{width:100%;max-height:calc(100dvh - 24px);padding:20px 18px 18px}
  .urppp-guide-main{gap:12px}
  .urppp-guide-icon{width:44px;height:44px;border-radius:13px}
  .urppp-guide-icon svg{width:22px;height:22px}
  .urppp-guide-card h2{font-size:20px}
  .urppp-guide-desc{font-size:14px}
  .urppp-guide-points li{font-size:13px}
  .urppp-guide-btn{padding:9px 14px;font-size:13px}
}
@media (prefers-reduced-motion:reduce){#urppp-guide *{animation:none!important;transition:none!important}}
`;

function buildMarkup(step, index, total) {
  const isLast = index === total - 1;
  const dots = ONBOARDING_STEPS.map((item, i) => (
    `<button type="button" class="urppp-guide-dot${i === index ? ' ac' : ''}" data-guide-dot="${i}" aria-label="第 ${i + 1} 步：${item.title}" aria-current="${i === index ? 'step' : 'false'}"></button>`
  )).join('');
  return `
    <div class="urppp-guide-mask" data-guide-close></div>
    <section class="urppp-guide-card" role="document" tabindex="-1" aria-describedby="urppp-guide-desc">
      <div class="urppp-guide-top">
        <span class="urppp-guide-brand"><span class="urppp-guide-brand-dot"></span>SCU URP++<em>新手指引</em></span>
        <button type="button" class="urppp-guide-skip" data-guide-close>${isLast ? '关闭' : '跳过'}</button>
      </div>
      <div class="urppp-guide-main">
        <div class="urppp-guide-icon" aria-hidden="true">${ICONS[step.icon] || ''}</div>
        <div class="urppp-guide-copy">
          <div class="urppp-guide-kicker">${index + 1} / ${total} · ${step.kicker}</div>
          <h2 id="urppp-guide-title">${step.title}</h2>
          <p class="urppp-guide-desc" id="urppp-guide-desc">${step.desc}</p>
          <ul class="urppp-guide-points">${step.points.map((point) => `<li>${point}</li>`).join('')}</ul>
          ${step.action ? `<button type="button" class="urppp-guide-action" data-guide-action="${step.tab || 'theme'}">${step.action}<span aria-hidden="true">→</span></button>` : ''}
        </div>
      </div>
      <div class="urppp-guide-foot">
        <div class="urppp-guide-dots" role="group" aria-label="引导进度">${dots}</div>
        <div class="urppp-guide-actions">
          ${index > 0 ? '<button type="button" class="urppp-guide-btn ghost" data-guide-prev>上一步</button>' : ''}
          <button type="button" class="urppp-guide-btn primary" data-guide-next>${isLast ? '开始使用' : '下一步'}</button>
        </div>
      </div>
    </section>`;
}

export function createOnboardingController({
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  gmGet,
  gmSet,
  onOpenSettings,
} = {}) {
  let root = null;
  let current = 0;
  let lastFocus = null;
  let keyBound = false;

  const isSeen = () => {
    try { return !!gmGet(ONBOARDING_SEEN_KEY, false); } catch (_) { return false; }
  };
  const markSeen = () => {
    try { gmSet(ONBOARDING_SEEN_KEY, true); } catch (_) { /* ignore */ }
  };
  const ensureStyle = () => {
    if (!doc || doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLES;
    (doc.head || doc.documentElement).appendChild(style);
  };

  function render() {
    if (!root) return;
    root.innerHTML = buildMarkup(ONBOARDING_STEPS[current], current, ONBOARDING_STEPS.length);
    const card = root.querySelector('.urppp-guide-card');
    if (card && typeof card.focus === 'function') {
      try { card.focus({ preventScroll: true }); } catch (_) { card.focus(); }
    }
  }

  function go(index) {
    const next = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, Number(index) || 0));
    if (next === current) return;
    current = next;
    render();
  }

  function close() {
    if (!root) return;
    root.removeEventListener('click', onClick);
    root.remove();
    root = null;
    if (doc && doc.documentElement) doc.documentElement.classList.remove('urppp-guide-lock');
    if (keyBound && doc) {
      doc.removeEventListener('keydown', onKey, true);
      keyBound = false;
    }
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch (_) { try { lastFocus.focus(); } catch (__) {} }
    }
    lastFocus = null;
  }

  function handleAction(tab) {
    const callback = onOpenSettings;
    const target = tab || (ONBOARDING_STEPS[current] && ONBOARDING_STEPS[current].tab) || 'theme';
    close();
    if (typeof callback === 'function') {
      try { callback(target); } catch (_) { /* ignore */ }
    }
  }

  function onClick(event) {
    const target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('[data-guide-close]')) {
      event.preventDefault();
      close();
      return;
    }
    const dot = target.closest('[data-guide-dot]');
    if (dot) { go(dot.dataset.guideDot); return; }
    if (target.closest('[data-guide-prev]')) {
      event.preventDefault();
      go(current - 1);
      return;
    }
    if (target.closest('[data-guide-next]')) {
      event.preventDefault();
      if (current >= ONBOARDING_STEPS.length - 1) close();
      else go(current + 1);
      return;
    }
    const action = target.closest('[data-guide-action]');
    if (action) {
      event.preventDefault();
      handleAction(action.dataset.guideAction);
    }
  }

  function onKey(event) {
    if (!root) return;
    const key = event.key;
    if (key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (!event.altKey && !event.metaKey && !event.ctrlKey) {
      if (key === 'ArrowRight') { event.preventDefault(); go(current + 1); return; }
      if (key === 'ArrowLeft') { event.preventDefault(); go(current - 1); return; }
    }
    if (key !== 'Tab') return;
    const items = Array.from(root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.disabled && el.offsetParent !== null);
    if (!items.length) {
      event.preventDefault();
      const card = root.querySelector('.urppp-guide-card');
      if (card) card.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = doc.activeElement;
    if (event.shiftKey && (active === first || !root.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !root.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  function open(step) {
    if (!doc || !doc.documentElement) return;
    ensureStyle();
    if (root && root.isConnected) {
      if (Number.isFinite(Number(step))) go(step);
      else render();
      return;
    }
    lastFocus = doc.activeElement;
    current = Number.isFinite(Number(step))
      ? Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, Number(step)))
      : 0;
    root = doc.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'urppp-guide-title');
    root.addEventListener('click', onClick);
    doc.documentElement.appendChild(root);
    doc.documentElement.classList.add('urppp-guide-lock');
    if (!keyBound) {
      doc.addEventListener('keydown', onKey, true);
      keyBound = true;
    }
    render();
    markSeen();
    if (win && typeof win.focus === 'function') {
      try { root.querySelector('.urppp-guide-card')?.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function reset() {
    try { gmSet(ONBOARDING_SEEN_KEY, false); } catch (_) { /* ignore */ }
    return true;
  }

  return {
    open,
    close,
    reset,
    hasSeen: isSeen,
    isOpen: () => !!(root && root.isConnected),
  };
}
