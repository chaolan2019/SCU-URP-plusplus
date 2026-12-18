/**
 * @file 首次安装并登录后的界面交互式新手引导。
 * 全屏遮罩 + 真实界面入口高亮；遮罩在洞口保留点击能力，可直接操作高亮控件。
 * 只有「跳过」或完成引导才会关闭；通过 GM 存储记录已读状态，控制台入口可随时重新打开。
 */

export const ONBOARDING_SEEN_KEY = 'urppp_onboarding_seen_v1';

const STYLE_ID = 'urppp-guide-style';
const ROOT_ID = 'urppp-guide';

const ICONS = {
  theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H13a1.5 1.5 0 0 1 0-3h3a5 5 0 0 0 5-5c0-3.3-4-6-9-6Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/></svg>',
  clean: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Z"/><path d="M19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14Z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
  plugin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v4M15 3v4M7 7h10v4a5 5 0 0 1-10 0V7ZM12 16v4"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m5 17 4.5-4.5 3 3 2.5-2.5L19 17"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5c0 4.4 2.9 7.9 7 10 4.1-2.1 7-5.6 7-10V6l-7-3Z"/><path d="m9.5 12 1.8 1.8 3.5-3.8"/></svg>',
  archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16v3H4zM5 10v9h14v-9M10 14h4"/><path d="M6 7V5h12v2"/></svg>',
};

export const ONBOARDING_STEPS = [
  {
    key: 'theme',
    icon: 'theme',
    kicker: '主题与外观',
    title: '主题配置与切换',
    desc: '已高亮顶栏的主题区：三个圆点切换简约白、深邃暗与动态配色，旁边的齿轮打开完整设置。可以直接点开试试。',
    points: [
      '在「主题设置」里调整主题模式、跟随系统、自定义背景与种子色，以及清爽模式偏好。',
      '在「主题选择」里切换整套界面风格、拖动卡片排序、开关主题切换水波动画，也能进入主题商店。',
    ],
    targets: ['#urppp-clean-root.open #uc-top-theme', '#urppp-nav-theme', '#urppp-nav-settings'],
  },
  {
    key: 'clean',
    icon: 'clean',
    kicker: '清爽模式',
    title: '一键进入清爽工作台',
    desc: '高亮的是首页顶栏的「清爽」按钮，可以直接点击它打开更干净的双栏工作台。',
    points: [
      '想每次打开首页都自动进入：在后面的「主题设置 → 清爽模式」里开启「默认进入清爽模式」。',
      '清爽模式内顶栏左侧可快速切换配色，右侧可刷新或退出；更多尺寸与显示偏好可在设置里调整。',
    ],
    targets: ['#urppp-clean-root.open #uc-top-actions', '#urppp-nav-clean', '#urppp-nav-theme'],
  },
  {
    key: 'settings-theme',
    icon: 'settings',
    kicker: '主题设置',
    title: '在设置里调整主题',
    desc: '设置面板已打开到「主题设置」，可以直接点击切换主题模式、跟随系统与类Apple边缘线条。',
    points: [
      '「主题模式」提供简约白、深邃暗与动态配色，可再开启跟随系统或浅色动态。',
      '下方的种子色区域可以选颜色生成配色方案，也能调整调色板并保存预设。',
    ],
    settingsTab: 'theme',
    focusSelector: '#urppp-set-modes',
    targets: ['#urppp-set-modes', '#urppp-settings-panel .urppp-set-pane[data-pane="theme"]', '#urppp-settings-panel'],
  },
  {
    key: 'clean-default',
    icon: 'clean',
    kicker: '清爽模式',
    title: '开启默认进入清爽模式',
    desc: '高亮的是「清爽模式」区域：点击开关「默认进入清爽模式」，以后打开首页就会自动进入清爽工作台。',
    points: [
      '下方「清爽成绩分析展示」可选择选项卡或直接显示。',
      '清爽模式的界面、顶栏与移动端底栏尺寸在「系统设置」里调整。',
    ],
    settingsTab: 'theme',
    focusSelector: '#urppp-set-clean-prefs',
    targets: ['#urppp-set-clean-default', '#urppp-set-clean-prefs', '#urppp-settings-panel .urppp-set-pane[data-pane="theme"]'],
  },
  {
    key: 'settings-background',
    icon: 'image',
    kicker: '自定义背景',
    title: '图片、视频与动态壁纸',
    desc: '这里可以把纯色背景换成图片或视频，也可以直接选择三款动态壁纸预设。',
    points: [
      '图片 / 视频支持直链或本地导入；本地图片可裁切，并可叠加模糊遮罩、颜色遮罩与暗色压暗。',
      '「自适应字色」默认开启，会按壁纸局部明暗自动调整露在背景上的文字颜色。',
    ],
    settingsTab: 'theme',
    focusSelector: '.urppp-bg-actions',
    targets: ['.urppp-bg-actions', '#urppp-set-background', '#urppp-settings-panel .urppp-set-pane[data-pane="theme"]'],
  },
  {
    key: 'settings-skin',
    icon: 'theme',
    kicker: '主题选择与商店',
    title: '切换整套风格与主题商店',
    desc: '设置已切到「主题选择」：可以直接点选界面风格，或进入主题商店下载更多主题。',
    points: [
      '支持类Apple、编辑杂志、极简扁平、自然有机、新野兽派、新拟物与液态玻璃；安装液态玻璃时会提示一并安装配套光学插件。',
      '「卡片排序」可拖动调整顺序；「主题切换水波动画」开关位于风格卡片上方。',
    ],
    settingsTab: 'skin',
    focusSelector: '.urppp-theme-store-bar',
    targets: ['.urppp-theme-store-bar', '#urppp-skin-list', '#urppp-settings-panel .urppp-set-pane[data-pane="skin"]'],
  },
  {
    key: 'settings-prefs',
    icon: 'settings',
    kicker: '系统设置',
    title: '功能开关与清爽模式尺寸',
    desc: '设置已切到「系统设置」：这里管理出分提醒、全局预加载、自动检测更新与清爽模式尺寸。',
    points: [
      '「清爽模式尺寸」默认自适应屏幕；关闭后可手动调节界面、顶栏和移动端底栏大小。',
      '下方还有隐私模式、自定义身份、JSON 导出、配置备份与辅助插件。',
    ],
    settingsTab: 'system',
    focusSelector: '#urppp-set-prefs',
    targets: ['#urppp-set-prefs', '#urppp-clean-size-auto', '#urppp-settings-panel .urppp-set-pane[data-pane="system"]'],
  },
  {
    key: 'settings-privacy',
    icon: 'shield',
    kicker: '隐私与身份',
    title: '隐私遮罩与自定义身份',
    desc: '这里可以一键遮住敏感信息，或按字段自定义显示内容。',
    points: [
      '支持关闭 / 一键隐私 / 自定义；自定义模式可分别控制学号、学院专业、成绩、绩点、学分、课表与头像。',
      '开启「页面内修改」后可直接点击带标记的数据进行修改；下方还能设置自定义姓名与头像。',
    ],
    settingsTab: 'system',
    focusSelector: '#urppp-set-privacy',
    targets: ['#urppp-set-privacy', '#urppp-set-identity', '#urppp-settings-panel .urppp-set-pane[data-pane="system"]'],
  },
  {
    key: 'settings-data',
    icon: 'archive',
    kicker: '数据与备份',
    title: 'JSON 导出与配置备份',
    desc: '这里可以自定义课表 JSON 的字段格式，并把主题、清爽模式、商店源等配置导出备份或换设备恢复。',
    points: [
      '「JSON 导出格式」支持字段映射，只改变输出结构与字段名，不执行 JavaScript。',
      '配置备份可选择是否包含自定义背景、隐私与身份；导出内容不包含登录凭据与本地视频。',
    ],
    settingsTab: 'system',
    focusSelector: '#urppp-set-backup',
    targets: ['#urppp-set-backup', '#urppp-set-json-export', '#urppp-settings-panel .urppp-set-pane[data-pane="system"]'],
  },
  {
    key: 'settings-assist',
    icon: 'plugin',
    kicker: '系统设置与辅助插件',
    title: '按需装载辅助插件',
    desc: '已定位到系统设置底部的辅助插件区域：需要登录助手、二次验证或评教能力时再安装。',
    points: [
      '点击「装载辅助插件」即可安装；也可在仓库中单独安装 <code>urpppp.user.js</code>。',
      '涉及登录与教务操作，使用前请阅读 <code>README_.md</code> 中的风险说明。',
      '以后想再看这份引导，在浏览器控制台输入 <code>__urpppGuide()</code> 即可。',
    ],
    settingsTab: 'system',
    focusSelector: '#urppp-set-assist-slot',
    targets: ['#urppp-plugin-install', '#urppp-set-assist-slot', '#urppp-settings-panel .urppp-set-tabs [data-tab="system"]', '#urppp-settings-panel'],
  },
];

const STYLES = /* @urppp-css */ `
html.urppp-guide-lock,
html.urppp-guide-lock body{overflow:hidden!important}
#urppp-guide{position:fixed;inset:0;z-index:13120;pointer-events:none;box-sizing:border-box;color:var(--text,#111);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;line-height:1.5;text-align:left;-webkit-font-smoothing:antialiased}
#urppp-guide *{box-sizing:border-box}
.urppp-guide-mask{position:fixed;inset:0;display:block;width:100%;height:100%;pointer-events:none;z-index:0;animation:urppp-guide-fade .2s ease-out}
.urppp-guide-mask-shade{fill:rgba(6,10,22,.64)}
.urppp-guide-block{position:fixed;z-index:0;display:none;background:transparent;pointer-events:auto;touch-action:none}
.urppp-guide-spot{position:fixed;z-index:1;pointer-events:none;border:2px solid var(--primary,#0071e3);border-radius:14px;opacity:0;transition:opacity .16s ease;box-shadow:0 0 0 4px rgba(255,255,255,.24),0 0 0 7px var(--ring,rgba(0,113,227,.24)),0 14px 38px rgba(0,0,0,.28)}
.urppp-guide-spot.on{opacity:1}
.urppp-guide-tip{position:fixed;z-index:2;width:380px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;overscroll-behavior:contain;pointer-events:auto;background:var(--surface,#fff);color:var(--text,#111);border:1px solid var(--border,rgba(0,0,0,.08));border-radius:var(--radius,20px);box-shadow:var(--shadow,0 22px 64px rgba(0,0,0,.30));padding:16px 18px 14px;outline:none!important;scrollbar-width:thin;animation:urppp-guide-fade .18s ease-out}
html[data-urppp-skin="liquid-glass"] #urppp-guide .urppp-guide-tip{background:var(--lg-glass-panel,var(--surface));-webkit-backdrop-filter:blur(var(--lg-blur,12px)) saturate(var(--lg-sat,1.5));backdrop-filter:blur(var(--lg-blur,12px)) saturate(var(--lg-sat,1.5))}
.urppp-guide-tip.is-centered{left:50%;top:50%;transform:translate(-50%,-50%);width:420px}
.urppp-guide-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.urppp-guide-brand{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:700;letter-spacing:.02em;color:var(--text-secondary,rgba(0,0,0,.55))}
.urppp-guide-brand-dot{width:6px;height:6px;border-radius:50%;background:var(--primary,#0071e3);box-shadow:0 0 0 3px var(--ring,rgba(0,113,227,.16))}
.urppp-guide-brand em{font-style:normal;font-size:10px;font-weight:600;padding:2px 6px;border-radius:999px;background:var(--lg-within,rgba(0,0,0,.06));color:var(--text-secondary,rgba(0,0,0,.55))}
.urppp-guide-count{font-size:11px;font-weight:650;font-variant-numeric:tabular-nums;color:var(--text-muted,rgba(0,0,0,.45));margin-left:auto}
.urppp-guide-skip{border:0;background:transparent;color:var(--text-secondary,rgba(0,0,0,.55));font:inherit;font-size:12px;font-weight:600;cursor:pointer;padding:5px 7px;border-radius:8px;line-height:1.2}
.urppp-guide-skip:hover{background:var(--lg-within,rgba(0,0,0,.06));color:var(--text,#111)}
.urppp-guide-main{display:flex;gap:11px;align-items:flex-start}
.urppp-guide-icon{width:38px;height:38px;border-radius:12px;flex:none;display:flex;align-items:center;justify-content:center;color:var(--primary,#0071e3);background:var(--ring,rgba(0,113,227,.12));background:color-mix(in srgb,var(--primary,#0071e3) 13%,transparent)}
.urppp-guide-icon svg{width:20px;height:20px;display:block}
.urppp-guide-copy{min-width:0;flex:1}
.urppp-guide-kicker{font-size:11px;font-weight:700;color:var(--primary,#0071e3);letter-spacing:.04em;margin-bottom:2px}
.urppp-guide-tip h2{margin:0 0 5px;font-size:19px;line-height:1.3;font-weight:750;letter-spacing:-.02em;color:var(--text,#111)}
.urppp-guide-desc{margin:0;font-size:13px;line-height:1.6;color:var(--text-secondary,rgba(0,0,0,.65))}
.urppp-guide-points{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.urppp-guide-points li{position:relative;padding-left:13px;font-size:12.5px;line-height:1.6;color:var(--text,#111)}
.urppp-guide-points li::before{content:"";position:absolute;left:0;top:.62em;width:4px;height:4px;border-radius:50%;background:var(--primary,#0071e3);opacity:.8}
.urppp-guide-points code{font-family:"SFMono-Regular",Consolas,"Liberation Mono",monospace;font-size:.92em;padding:1px 5px;border-radius:6px;background:var(--lg-within,rgba(0,0,0,.06));color:var(--text,#111);white-space:nowrap}
.urppp-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border,rgba(0,0,0,.08))}
.urppp-guide-dots{display:flex;align-items:center;gap:5px}
.urppp-guide-dot{width:6px;height:6px;padding:0;border:0;border-radius:999px;background:var(--border,rgba(0,0,0,.14));cursor:pointer;transition:width .2s cubic-bezier(.16,1,.3,1),background .2s}
.urppp-guide-dot:hover{background:var(--text-muted,rgba(0,0,0,.35))}
.urppp-guide-dot.ac{width:18px;background:var(--primary,#0071e3)}
.urppp-guide-actions{display:flex;align-items:center;gap:6px}
.urppp-guide-btn{appearance:none;border:1px solid transparent;border-radius:var(--radius-sm,12px);padding:7px 13px;font:inherit;font-size:12.5px;font-weight:600;line-height:1.2;cursor:pointer;transition:transform .15s,background .15s,opacity .15s;white-space:nowrap}
.urppp-guide-btn:active{transform:scale(.96)}
.urppp-guide-btn.ghost{background:var(--lg-within,rgba(0,0,0,.05));color:var(--text,#111)}
.urppp-guide-btn.ghost:hover{background:var(--lg-within-hover,rgba(0,0,0,.09))}
.urppp-guide-btn.primary{background:var(--primary,#0071e3);color:var(--primary-foreground,#fff);box-shadow:0 4px 14px var(--ring,rgba(0,113,227,.22))}
.urppp-guide-btn.primary:hover{filter:brightness(1.04)}
@keyframes urppp-guide-fade{from{opacity:0}to{opacity:1}}
@media (max-width:600px){
  .urppp-guide-tip{width:auto;left:12px!important;right:12px;bottom:max(12px,env(safe-area-inset-bottom));top:auto!important;max-height:min(62vh,540px);padding:15px 16px 13px;transform:none}
  .urppp-guide-tip.is-centered{left:12px!important;right:12px;top:50%!important;bottom:auto;transform:translateY(-50%);width:auto}
  .urppp-guide-main{gap:10px}
  .urppp-guide-icon{width:34px;height:34px;border-radius:11px}
  .urppp-guide-icon svg{width:18px;height:18px}
  .urppp-guide-tip h2{font-size:18px}
  .urppp-guide-points li{font-size:12.5px}
  .urppp-guide-btn{padding:8px 12px;font-size:12.5px}
}
@media (prefers-reduced-motion:reduce){#urppp-guide *{animation:none!important;transition:none!important}}
`;

let maskSeq = 0;

function buildMarkup(step, index, total, maskId) {
  const isLast = index === total - 1;
  const dots = ONBOARDING_STEPS.map((item, i) => (
    `<button type="button" class="urppp-guide-dot${i === index ? ' ac' : ''}" data-guide-dot="${i}" aria-label="第 ${i + 1} 步：${item.title}" aria-current="${i === index ? 'step' : 'false'}"></button>`
  )).join('');
  return `
    <svg class="urppp-guide-mask" aria-hidden="true" focusable="false" preserveAspectRatio="none">
      <defs>
        <mask id="${maskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
          <rect data-guide-mask-bg x="0" y="0" width="100%" height="100%" fill="#fff"></rect>
          <rect data-guide-mask-hole x="0" y="0" width="0" height="0" rx="14" ry="14" fill="#000"></rect>
        </mask>
      </defs>
      <rect class="urppp-guide-mask-shade" x="0" y="0" width="100%" height="100%" mask="url(#${maskId})"></rect>
    </svg>
    <div class="urppp-guide-block" data-guide-block="top"></div>
    <div class="urppp-guide-block" data-guide-block="bottom"></div>
    <div class="urppp-guide-block" data-guide-block="left"></div>
    <div class="urppp-guide-block" data-guide-block="right"></div>
    <div class="urppp-guide-spot" aria-hidden="true"></div>
    <section class="urppp-guide-tip" role="document" tabindex="-1">
      <div class="urppp-guide-top">
        <span class="urppp-guide-brand"><span class="urppp-guide-brand-dot"></span>SCU URP++<em>新手指引</em></span>
        <span class="urppp-guide-count">${index + 1} / ${total}</span>
        <button type="button" class="urppp-guide-skip" data-guide-close>跳过</button>
      </div>
      <div class="urppp-guide-main">
        <div class="urppp-guide-icon" aria-hidden="true">${ICONS[step.icon] || ''}</div>
        <div class="urppp-guide-copy">
          <div class="urppp-guide-kicker">${step.kicker}</div>
          <h2 id="urppp-guide-title">${step.title}</h2>
          <p class="urppp-guide-desc" id="urppp-guide-desc">${step.desc}</p>
        </div>
      </div>
      <ul class="urppp-guide-points">${step.points.map((point) => `<li>${point}</li>`).join('')}</ul>
      <div class="urppp-guide-foot">
        <div class="urppp-guide-dots" role="group" aria-label="引导进度">${dots}</div>
        <div class="urppp-guide-actions">
          ${index > 0 ? '<button type="button" class="urppp-guide-btn ghost" data-guide-prev>上一步</button>' : ''}
          <button type="button" class="urppp-guide-btn primary" data-guide-next>${isLast ? '完成引导' : '下一步'}</button>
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
  onCloseSettings,
} = {}) {
  let root = null;
  let tip = null;
  let spotlight = null;
  let mask = null;
  let maskHole = null;
  let blocks = {};
  let current = 0;
  let lastFocus = null;
  let keyBound = false;
  let frame = 0;
  let refreshTimers = [];
  let maskId = '';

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
  const isSettingsOpen = () => {
    if (!doc) return false;
    const panel = doc.getElementById('urppp-settings-panel');
    return !!(panel && panel.classList && panel.classList.contains('open'));
  };

  function resolveTarget(step) {
    if (!step || !doc) return null;
    const selectors = Array.isArray(step.targets) ? step.targets : [step.targets];
    for (const selector of selectors) {
      if (!selector) continue;
      const el = doc.querySelector(selector);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) continue;
      const style = win && win.getComputedStyle ? win.getComputedStyle(el) : null;
      if (style && (style.visibility === 'hidden' || style.display === 'none' || style.pointerEvents === 'none')) continue;
      return el;
    }
    return null;
  }

  function clearRefreshTimers() {
    refreshTimers.forEach((timer) => clearTimeout(timer));
    refreshTimers = [];
  }

  function setBlock(name, left, top, width, height) {
    const el = blocks[name];
    if (!el) return;
    if (!(width > 0) || !(height > 0)) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.width = `${Math.round(width)}px`;
    el.style.height = `${Math.round(height)}px`;
  }

  function layoutBlocks(vw, vh, hole) {
    if (!hole) {
      setBlock('top', 0, 0, vw, vh);
      setBlock('bottom', 0, 0, 0, 0);
      setBlock('left', 0, 0, 0, 0);
      setBlock('right', 0, 0, 0, 0);
      return;
    }
    setBlock('top', 0, 0, vw, hole.y);
    setBlock('bottom', 0, hole.y + hole.h, vw, vh - (hole.y + hole.h));
    setBlock('left', 0, hole.y, hole.x, hole.h);
    setBlock('right', hole.x + hole.w, hole.y, vw - (hole.x + hole.w), hole.h);
  }

  function position() {
    if (!root || !tip) return;
    const vw = Math.max(0, win.innerWidth || doc.documentElement.clientWidth || 0);
    const vh = Math.max(0, win.innerHeight || doc.documentElement.clientHeight || 0);
    if (mask) {
      mask.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      mask.setAttribute('width', String(vw));
      mask.setAttribute('height', String(vh));
      const bg = mask.querySelector('[data-guide-mask-bg]');
      if (bg) { bg.setAttribute('width', String(vw)); bg.setAttribute('height', String(vh)); }
    }
    const step = ONBOARDING_STEPS[current];
    const target = resolveTarget(step);
    const mobile = vw <= 600;
    tip.classList.remove('is-centered');
    tip.style.left = '';
    tip.style.top = '';

    if (!target) {
      if (maskHole) {
        maskHole.setAttribute('width', '0');
        maskHole.setAttribute('height', '0');
      }
      if (spotlight) spotlight.classList.remove('on');
      layoutBlocks(vw, vh, null);
      if (!mobile) tip.classList.add('is-centered');
      return;
    }

    const rect = target.getBoundingClientRect();
    const pad = 9;
    const x = Math.max(0, rect.left - pad);
    const y = Math.max(0, rect.top - pad);
    const w = Math.min(vw - x, rect.width + pad * 2);
    const h = Math.min(vh - y, rect.height + pad * 2);
    if (maskHole) {
      maskHole.setAttribute('x', String(x));
      maskHole.setAttribute('y', String(y));
      maskHole.setAttribute('width', String(w));
      maskHole.setAttribute('height', String(h));
    }
    if (spotlight) {
      spotlight.style.left = `${x}px`;
      spotlight.style.top = `${y}px`;
      spotlight.style.width = `${w}px`;
      spotlight.style.height = `${h}px`;
      spotlight.classList.add('on');
    }
    layoutBlocks(vw, vh, { x, y, w, h });
    if (mobile) return;

    const gap = 12;
    const margin = 14;
    const tw = tip.offsetWidth || 380;
    const th = tip.offsetHeight || 280;

    const panel = doc.getElementById('urppp-settings-panel');
    if (panel && panel.classList && panel.classList.contains('open') && panel.contains(target)) {
      const pr = panel.getBoundingClientRect();
      const sideLeft = pr.right + 16;
      if (sideLeft + tw <= vw - margin) {
        const sideTop = Math.max(margin, Math.min(vh - th - margin, rect.top + rect.height / 2 - th / 2));
        tip.style.left = `${Math.round(sideLeft)}px`;
        tip.style.top = `${Math.round(sideTop)}px`;
        return;
      }
    }

    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(margin, Math.min(vw - tw - margin, left));
    let top;
    if (rect.bottom + gap + th <= vh - margin) top = rect.bottom + gap;
    else if (rect.top - gap - th >= margin) top = rect.top - gap - th;
    else top = Math.max(margin, Math.min(vh - th - margin, (vh - th) / 2));
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function schedulePosition(delay) {
    if (!root) return;
    const run = () => {
      if (!root) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { try { position(); } catch (_) {} });
    };
    if (delay) {
      const timer = setTimeout(run, delay);
      refreshTimers.push(timer);
    } else {
      run();
    }
  }

  function applyStepContext(prevStep) {
    const step = ONBOARDING_STEPS[current];
    const prev = prevStep || null;
    if (step && step.settingsTab && typeof onOpenSettings === 'function') {
      try { onOpenSettings(step.settingsTab, step.focusSelector); } catch (_) { /* ignore */ }
      [90, 240, 500, 850, 1200].forEach((delay) => schedulePosition(delay));
      return;
    }
    if (prev && prev.settingsTab && typeof onCloseSettings === 'function') {
      try { onCloseSettings(); } catch (_) { /* ignore */ }
      [80, 260].forEach((delay) => schedulePosition(delay));
    }
  }

  function render() {
    if (!root) return;
    const step = ONBOARDING_STEPS[current];
    maskId = `urppp-guide-mask-${++maskSeq}`;
    root.innerHTML = buildMarkup(step, current, ONBOARDING_STEPS.length, maskId);
    tip = root.querySelector('.urppp-guide-tip');
    spotlight = root.querySelector('.urppp-guide-spot');
    mask = root.querySelector('.urppp-guide-mask');
    maskHole = root.querySelector('[data-guide-mask-hole]');
    blocks = {};
    ['top', 'bottom', 'left', 'right'].forEach((name) => {
      blocks[name] = root.querySelector(`[data-guide-block="${name}"]`);
    });
    schedulePosition(0);
    schedulePosition(80);
    if (tip) {
      try { tip.focus({ preventScroll: true }); } catch (_) { try { tip.focus(); } catch (__) {} }
    }
  }

  function go(index) {
    const next = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, Number(index) || 0));
    if (next === current) return;
    const prevStep = ONBOARDING_STEPS[current];
    current = next;
    render();
    applyStepContext(prevStep);
  }

  function followSettingsAfterUserClick() {
    if (!root) return;
    if (isSettingsOpen() && current < 2) {
      go(2);
      return;
    }
    schedulePosition(0);
  }

  function onDocClick() {
    if (!root) return;
    [60, 200, 460].forEach((delay) => {
      const timer = setTimeout(() => { if (root) followSettingsAfterUserClick(); }, delay);
      refreshTimers.push(timer);
    });
  }

  function close() {
    if (!root) return;
    clearRefreshTimers();
    cancelAnimationFrame(frame);
    frame = 0;
    root.removeEventListener('click', onClick);
    if (doc) doc.removeEventListener('click', onDocClick, true);
    if (win) {
      win.removeEventListener('resize', onViewportChange, true);
      win.removeEventListener('scroll', onViewportChange, true);
    }
    root.remove();
    root = null;
    tip = null;
    spotlight = null;
    mask = null;
    maskHole = null;
    blocks = {};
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

  function onViewportChange() {
    schedulePosition(0);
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
    }
  }

  function onKey(event) {
    if (!root) return;
    const key = event.key;
    if (!event.altKey && !event.metaKey && !event.ctrlKey) {
      if (key === 'ArrowRight') { event.preventDefault(); go(current + 1); return; }
      if (key === 'ArrowLeft') { event.preventDefault(); go(current - 1); return; }
    }
    if (key !== 'Tab') return;
    const items = Array.from(root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.disabled && el.offsetParent !== null);
    if (!items.length) {
      event.preventDefault();
      if (tip) tip.focus();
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
    doc.addEventListener('click', onDocClick, true);
    if (win) {
      win.addEventListener('resize', onViewportChange, true);
      win.addEventListener('scroll', onViewportChange, true);
    }
    render();
    applyStepContext(null);
    markSeen();
  }

  function reset() {
    try { gmSet(ONBOARDING_SEEN_KEY, false); } catch (_) { /* ignore */ }
    return true;
  }

  return {
    open,
    close,
    reset,
    refresh: () => schedulePosition(0),
    hasSeen: isSeen,
    isOpen: () => !!(root && root.isConnected),
  };
}
