/**
 * @file 主题切换全屏真实光学水波折射转场（Liquid Refraction Wipe）
 *
 * 跨平台双级物理管线（Mac / Windows / Android 均清晰、带圆形遮罩且丝滑）：
 * 1. 宿主上下文穿透：在油猴（Tampermonkey）@grant 沙箱下优先使用 unsafeWindow.document 调用
 *    原生 startViewTransition，避免沙箱 Proxy 隐藏或拦截 API 导致静默退化到无遮罩路径。
 * 2. 纯原生 CSS @keyframes 百分比圆形遮罩揭示：用百分比坐标与参考半径（免疫 Chromium 高 DPI
 *    设备下 view-transition 伪元素 px 坐标缩放 bug，且摆脱 WAAPI pseudoElement 沙箱差异），
 *    从点击点向外揭示新主题并叠加轻微径向透镜涌动（scale 1.03->1）。
 * 3. 波前明暗偶极子光学层（Canvas）：迎光亮脊 + 外沿冷灰折射暗谷 + 两道衰减余波涟漪，
 *    零彩色发光、零粒子，浅/暗色均清晰；移动端跳过全屏 SVG 滤镜并锁定 dpr=1，桌面端叠加零模糊
 *    256x256 实时 feDisplacementMap 真实像素折射（带帧耗时自动熔断保护）。
 */

const VT_STYLE_ID = 'urppp-skin-vt-style';
const FX_SVG_ID = 'urppp-theme-refract-svg';
const FX_FILTER_ID = 'urppp-theme-refract-filter';
const FX_CANVAS_ID = 'urppp-theme-fx-canvas';
const VT_ROOT_CLASS = 'urppp-skin-vt';
const VT_REFRACT_CLASS = 'urppp-skin-vt-refract';
const VT_REVEAL_ANIM = 'urppp-vt-reveal-new';

const DESKTOP_DURATION_MS = 780;
const MOBILE_DURATION_MS = 680;
const EASE_P1X = 0.22;
const EASE_P1Y = 0.61;
const EASE_P2X = 0.36;
const EASE_P2Y = 1.0;
const CSS_EASING = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

// 归一化水波几何参数（烘焙在 256x256 贴图内，边缘严格归零防伪影）
const MAP_SIZE = 256;
const WAVE_R0 = 0.78;
const WAVE_SIGMA = 0.068;
const MAX_DISPLACE_PX = 34;
const MAX_FEIMAGE_SIZE_PX = 3400;
const SLOW_FRAME_MS = 38;

const VT_STYLE_TEXT = [
  `@keyframes urppp-vt-hold-old{0%{opacity:1;}100%{opacity:1;}}`,
  `@property --urppp-vt-reveal-radius{syntax:"<percentage>";inherits:false;initial-value:0%;}`,
  `@keyframes ${VT_REVEAL_ANIM}{`,
  `  0%{--urppp-vt-reveal-radius:0%;transform:scale(var(--urppp-vt-s0,1.014));}`,
  `  100%{--urppp-vt-reveal-radius:var(--urppp-vt-mask-rmaxp,120%);transform:scale(1);}`,
  `}`,
  `html.${VT_ROOT_CLASS}::view-transition-group(root){animation:none!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-old(root){animation:urppp-vt-hold-old var(--urppp-vt-dur,${DESKTOP_DURATION_MS}ms) linear both!important;mix-blend-mode:normal!important;z-index:1!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-new(root){clip-path:none!important;mask-image:radial-gradient(circle farthest-corner at var(--urppp-vt-oxp,50%) var(--urppp-vt-oyp,50%),#000 0%,#000 var(--urppp-vt-reveal-radius,0%),transparent calc(var(--urppp-vt-reveal-radius,0%) + .15%))!important;mask-mode:alpha!important;animation-name:${VT_REVEAL_ANIM}!important;animation-duration:var(--urppp-vt-dur,${DESKTOP_DURATION_MS}ms)!important;animation-timing-function:${CSS_EASING}!important;animation-delay:0ms!important;animation-fill-mode:both!important;mix-blend-mode:normal!important;z-index:2!important;transform-origin:var(--urppp-vt-oxp,50%) var(--urppp-vt-oyp,50%)!important;}`,
  `html.${VT_ROOT_CLASS}.${VT_REFRACT_CLASS}::view-transition-image-pair(root){filter:url(#${FX_FILTER_ID})!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-group(urppp-theme-fx){z-index:2147483647!important;animation:none!important;pointer-events:none!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-old(urppp-theme-fx),`,
  `html.${VT_ROOT_CLASS}::view-transition-new(urppp-theme-fx){animation:none!important;mix-blend-mode:normal!important;pointer-events:none!important;}`,
  `#${FX_CANVAS_ID}{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:2147483647!important;view-transition-name:urppp-theme-fx!important;}`,
].join('\n');

let activeAbort = null;
let cachedDisplacementHref = '';
let decodedImagePromise = null;

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function smoothstep(u) {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * 解析真实页面宿主 document/window：
 * 油猴 @grant 沙箱下的 document Proxy 在部分 Edge/Chrome MV3 环境中可能未透出 startViewTransition，
 * 当调用方未传入自定义 mock 时自动穿透到 unsafeWindow.document。
 */
export function resolveHostContext(doc, win) {
  const isDefaultDoc = typeof document !== 'undefined' && doc === document;
  const isDefaultWin = typeof window !== 'undefined' && win === window;
  let hostDoc = doc;
  let hostWin = win;
  let usedUnsafeDoc = false;
  try {
    const rawWin = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : null;
    if (isDefaultWin && rawWin) hostWin = rawWin;
    if (isDefaultDoc && rawWin && rawWin.document && typeof rawWin.document.startViewTransition === 'function') {
      hostDoc = rawWin.document;
      usedUnsafeDoc = (hostDoc !== doc);
    }
  } catch (_) { /* ignore */ }
  return { hostDoc, hostWin, usedUnsafeDoc };
}

/** 精确求值 CSS cubic-bezier(x1, y1, x2, y2) 在归一化时间 t∈[0,1] 处的进度 */
export function evalCubicBezier(x1, y1, x2, y2, t) {
  const u = clamp(t, 0, 1);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (s) => ((ax * s + bx) * s + cx) * s;
  const sampleDX = (s) => (3 * ax * s + 2 * bx) * s + cx;
  const sampleY = (s) => ((ay * s + by) * s + cy) * s;

  let s = u;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(s) - u;
    if (Math.abs(err) < 1e-5) break;
    const d = sampleDX(s);
    if (Math.abs(d) < 1e-6) break;
    s = clamp(s - err / d, 0, 1);
  }
  return clamp(sampleY(s), 0, 1);
}

export function resolveTransitionOrigin({ event, element, vw = 1280, vh = 720 } = {}) {
  const safeW = Math.max(1, Number(vw) || 1280);
  const safeH = Math.max(1, Number(vh) || 720);
  if (event && Number.isFinite(event.clientX) && Number.isFinite(event.clientY) && (event.clientX > 0 || event.clientY > 0)) {
    return {
      x: clamp(event.clientX, 0, safeW),
      y: clamp(event.clientY, 0, safeH),
    };
  }
  if (element && typeof element.getBoundingClientRect === 'function') {
    try {
      const rect = element.getBoundingClientRect();
      if (rect && (rect.width > 0 || rect.height > 0)) {
        return {
          x: clamp(rect.left + rect.width / 2, 0, safeW),
          y: clamp(rect.top + rect.height / 2, 0, safeH),
        };
      }
    } catch (_) { /* ignore */ }
  }
  return { x: Math.round(safeW / 2), y: Math.round(safeH / 2) };
}

export function computeMaxRadius(x, y, vw, vh) {
  const dx = Math.max(x, Math.max(0, vw - x));
  const dy = Math.max(y, Math.max(0, vh - y));
  return Math.ceil(Math.hypot(dx, dy)) + 36;
}

/**
 * 将圆形遮罩的像素圆心与半径转换为 CSS Shapes 标准百分比（半径基准 = sqrt(w^2 + h^2) / sqrt(2)），
 * 彻底免疫 Chromium 高 DPI 屏上 view-transition 伪元素 px 长度误除 devicePixelRatio 的问题。
 */
export function computeClipPercents(x, y, maxR, vw, vh) {
  const safeW = Math.max(1, Number(vw) || 1280);
  const safeH = Math.max(1, Number(vh) || 720);
  const refLen = Math.max(1, Math.hypot(safeW, safeH) / Math.SQRT2);
  const maxPct = (Math.max(1, Number(maxR) || refLen) / refLen) * 100;
  const cx = clamp(x, 0, safeW);
  const cy = clamp(y, 0, safeH);
  const farthestCorner = Math.hypot(Math.max(cx, safeW - cx), Math.max(cy, safeH - cy));
  const maskMaxPct = (Math.max(1, Number(maxR) || farthestCorner) / Math.max(1, farthestCorner)) * 100;
  return {
    oxPct: `${((cx / safeW) * 100).toFixed(3)}%`,
    oyPct: `${((cy / safeH) * 100).toFixed(3)}%`,
    rMidPct: `${(maxPct * 0.5).toFixed(3)}%`,
    rMaxPct: `${maxPct.toFixed(3)}%`,
    maskRMaxPct: `${maskMaxPct.toFixed(3)}%`,
  };
}

/**
 * 判断当前设备是否适合叠加桌面级 SVG feDisplacementMap 实时折射：
 * 移动端（Android/iOS/触控小屏）与低核心设备改走纯 GPU 合成器水波，避免 TBDR 全屏滤镜卡顿。
 */
export function shouldUseSvgRefraction(
  win = typeof window !== 'undefined' ? window : null,
  doc = typeof document !== 'undefined' ? document : null
) {
  try {
    if (doc && doc.documentElement && doc.documentElement.classList && doc.documentElement.classList.contains('urppp-mobile')) {
      return false;
    }
    const ua = (win && win.navigator && win.navigator.userAgent) || '';
    // Windows Edge/D3D 合成路径上，View Transition 整组 SVG filter 会压掉新快照的 clip/mask。
    // Windows 保留原生快照揭示与 Canvas 波前，关闭整组 SVG 位移滤镜以避免遮罩层被绕过。
    if (/Windows NT|Win64|Win32/i.test(ua)) return false;
    if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua)) return false;
    if (win && typeof win.matchMedia === 'function') {
      const vw = Number(win.innerWidth) || 0;
      const vh = Number(win.innerHeight) || 0;
      if (win.matchMedia('(pointer: coarse)').matches && Math.min(vw, vh) <= 900) return false;
    }
    const cores = win && win.navigator && Number(win.navigator.hardwareConcurrency);
    if (Number.isFinite(cores) && cores > 0 && cores <= 2) return false;
  } catch (_) { /* ignore */ }
  return true;
}

/**
 * 计算给定当前半径 r 与归一化时间 t 下的物理光学折射参数：
 * 严格遵循防坐标折叠条件（scale <= 0.82 * sigmaPx），且中段采用微倾斜包络消除平台期，
 * 保证每帧 scale 连续变化以驱动 Windows D3D11/Ganesh 合成器及时重绘。
 */
export function computeRefractionFrame(r, t, ox, oy) {
  const safeR = Math.max(0, Number(r) || 0);
  const u = clamp(t, 0, 1);
  const boxHalf = safeR / WAVE_R0;
  const boxSize = boxHalf * 2;
  const sigmaPx = boxHalf * WAVE_SIGMA;

  const rampIn = smoothstep(u / 0.14);
  const midSlope = u <= 0.58
    ? 1 - 0.14 * clamp((u - 0.14) / 0.44, 0, 1)
    : 0.86 * Math.pow(clamp(1 - (u - 0.58) / 0.42, 0, 1), 1.6);
  const envelope = rampIn * midSlope;

  const sizeGuard = boxSize > MAX_FEIMAGE_SIZE_PX
    ? clamp(1 - (boxSize - MAX_FEIMAGE_SIZE_PX) / 900, 0, 1)
    : 1;

  const safeScaleCap = sigmaPx * 0.82;
  const scale = Math.min(MAX_DISPLACE_PX, safeScaleCap) * envelope * sizeGuard;

  return {
    r: safeR,
    x: ox - boxHalf,
    y: oy - boxHalf,
    size: boxSize,
    sigmaPx,
    scale: Number(scale.toFixed(2)),
    envelope: Number(envelope.toFixed(3)),
  };
}

/** 生成 256x256 物理水波法线位移贴图（解析平滑高斯导数主波 + 柔和次级内余波，无需额外高斯模糊） */
function getDisplacementMapHref(doc, win) {
  if (cachedDisplacementHref) return cachedDisplacementHref;
  if (!doc || typeof doc.createElement !== 'function') return '';
  const canvas = doc.createElement('canvas');
  canvas.width = MAP_SIZE;
  canvas.height = MAP_SIZE;
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx || typeof ctx.createImageData !== 'function') return '';

  const img = ctx.createImageData(MAP_SIZE, MAP_SIZE);
  const d = img.data;
  const half = MAP_SIZE / 2;

  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const dist = Math.hypot(dx, dy);
      let nx = 0;
      let ny = 0;
      if (dist > 0.001 && dist < 0.96) {
        const edgeFade = dist > 0.88 ? clamp((0.96 - dist) / 0.08, 0, 1) : 1;
        const t1 = (dist - WAVE_R0) / WAVE_SIGMA;
        const slope1 = t1 * Math.exp(-0.5 * t1 * t1) * 1.64872;
        const t2 = (dist - (WAVE_R0 - WAVE_SIGMA * 2.4)) / (WAVE_SIGMA * 0.92);
        const slope2 = t2 * Math.exp(-0.5 * t2 * t2) * 1.64872 * 0.30;
        const mag = clamp((slope1 + slope2) * edgeFade, -1, 1);
        nx = (dx / dist) * mag;
        ny = (dy / dist) * mag;
      }
      const idx = (y * MAP_SIZE + x) * 4;
      d[idx] = Math.round(128 + nx * 126);
      d[idx + 1] = Math.round(128 + ny * 126);
      d[idx + 2] = 128;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  try {
    cachedDisplacementHref = canvas.toDataURL('image/png');
  } catch (_) {
    cachedDisplacementHref = '';
  }
  if (cachedDisplacementHref && !decodedImagePromise) {
    try {
      const ImgCtor = (win && win.Image) || (typeof Image === 'function' ? Image : null);
      if (ImgCtor) {
        const pre = new ImgCtor();
        pre.src = cachedDisplacementHref;
        decodedImagePromise = typeof pre.decode === 'function'
          ? pre.decode().catch(() => {})
          : Promise.resolve();
      }
    } catch (_) { /* ignore */ }
  }
  return cachedDisplacementHref;
}

/** 空闲预热：桌面端提前烘焙并解码 256x256 水波法线贴图，消除首次点击应用主题的预热延迟 */
export function warmThemeTransition(
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null
) {
  const { hostDoc, hostWin } = resolveHostContext(doc, win);
  if (cachedDisplacementHref || !hostDoc || prefersReducedMotion(hostWin) || !supportsViewTransition(hostDoc)) return false;
  if (!shouldUseSvgRefraction(hostWin, hostDoc)) return false;
  const run = () => { try { getDisplacementMapHref(hostDoc, hostWin); } catch (_) { /* ignore */ } };
  if (hostWin && typeof hostWin.requestIdleCallback === 'function') {
    hostWin.requestIdleCallback(run, { timeout: 600 });
  } else {
    const timer = setTimeout(run, 120);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }
  return true;
}

export function prefersReducedMotion(win = typeof window !== 'undefined' ? window : null) {
  try {
    return !!(win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

export function supportsViewTransition(doc = typeof document !== 'undefined' ? document : null) {
  if (doc && typeof doc.startViewTransition === 'function') return true;
  try {
    if (typeof document !== 'undefined' && doc === document && typeof unsafeWindow !== 'undefined' && unsafeWindow && unsafeWindow.document) {
      return typeof unsafeWindow.document.startViewTransition === 'function';
    }
  } catch (_) { /* ignore */ }
  return false;
}

function ensureVtStyle(doc) {
  if (!doc || !doc.head) return;
  let styleEl = doc.getElementById(VT_STYLE_ID);
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = VT_STYLE_ID;
    styleEl.textContent = VT_STYLE_TEXT;
    doc.head.appendChild(styleEl);
  } else if (styleEl.textContent !== VT_STYLE_TEXT) {
    styleEl.textContent = VT_STYLE_TEXT;
  }
}

/**
 * 精简版零模糊 SVG 折射滤镜：
 * 砍掉极慢的全屏 feGaussianBlur 与冗余末尾合成，仅保留中性底 + 动态法线贴图 + feDisplacementMap。
 */
function mountRefractFilterSvg(doc, vw, vh, mapHref) {
  const old = doc.getElementById(FX_SVG_ID);
  if (old && old.parentNode) old.parentNode.removeChild(old);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('id', FX_SVG_ID);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('xmlns', ns);
  svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  svg.setAttribute('style', 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;pointer-events:none;');

  const pad = 40;
  svg.innerHTML = [
    '<defs>',
    `  <filter id="${FX_FILTER_ID}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="${-pad}" y="${-pad}" width="${vw + pad * 2}" height="${vh + pad * 2}" color-interpolation-filters="sRGB">`,
    '    <feFlood flood-color="rgb(128,128,128)" result="neutral"/>',
    `    <feImage id="urppp-refract-img" href="${mapHref}" xlink:href="${mapHref}" x="0" y="0" width="2" height="2" preserveAspectRatio="none" result="ring"/>`,
    '    <feComposite in="ring" in2="neutral" operator="over" result="map"/>',
    '    <feDisplacementMap id="urppp-refract-disp" in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G"/>',
    '  </filter>',
    '</defs>',
  ].join('');
  (doc.body || doc.documentElement).appendChild(svg);

  return {
    svg,
    feImg: svg.querySelector('#urppp-refract-img'),
    feDisp: svg.querySelector('#urppp-refract-disp'),
  };
}

function createGlintCanvas(doc, win, isMobile) {
  const vw = Math.max(1, (win && win.innerWidth) || (doc.documentElement && doc.documentElement.clientWidth) || 1280);
  const vh = Math.max(1, (win && win.innerHeight) || (doc.documentElement && doc.documentElement.clientHeight) || 720);
  const dpr = isMobile ? 1 : Math.min(1.5, Math.max(1, (win && win.devicePixelRatio) || 1));
  const old = doc.getElementById(FX_CANVAS_ID);
  if (old && old.parentNode) old.parentNode.removeChild(old);
  const canvas = doc.createElement('canvas');
  canvas.id = FX_CANVAS_ID;
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (ctx && typeof ctx.setTransform === 'function') {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  return { canvas, ctx, vw, vh };
}

function isDarkTheme(doc) {
  try {
    const html = doc && doc.documentElement;
    return !!(html && html.classList && html.classList.contains('urppp-theme-dark'))
      || !!(doc && doc.body && doc.body.classList && doc.body.classList.contains('urppp-dark'));
  } catch (_) {
    return false;
  }
}

function setRootVars(root, entries) {
  if (!root || !root.style || typeof root.style.setProperty !== 'function') return;
  for (let i = 0; i < entries.length; i++) {
    try { root.style.setProperty(entries[i][0], entries[i][1]); } catch (_) { /* ignore */ }
  }
}

function clearRootVars(root, keys) {
  if (!root || !root.style || typeof root.style.removeProperty !== 'function') return;
  for (let i = 0; i < keys.length; i++) {
    try { root.style.removeProperty(keys[i]); } catch (_) { /* ignore */ }
  }
}

const ROOT_VT_VARS = [
  '--urppp-vt-oxp',
  '--urppp-vt-oyp',
  '--urppp-vt-rmaxp',
  '--urppp-vt-mask-rmaxp',
  '--urppp-vt-dur',
  '--urppp-vt-s0',
];

function findRevealAnimation(doc) {
  try {
    if (!doc || typeof doc.getAnimations !== 'function') return null;
    const list = doc.getAnimations();
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a) continue;
      if (a.animationName === VT_REVEAL_ANIM) return a;
      if (a.effect && a.effect.pseudoElement === '::view-transition-new(root)') return a;
    }
  } catch (_) { /* ignore */ }
  return null;
}

/**
 * 透明物理光学水波偶极子渲染层：
 * 利用「迎光亮脊 + 紧贴外沿的折射阴影谷」明暗对偶，确保在纯白浅色底与纯黑暗色底上都清澈立体，
 * 附带两道按物理波长衰减的跟随余波涟漪；全程零彩色发光、零粒子，单帧耗时 < 1ms。
 */
function renderWaterGlint(ctx, { vw, vh, ox, oy, frame, t, dark, boost = 1, fallbackWashAlpha = 0 }) {
  ctx.clearRect(0, 0, vw, vh);
  const { r, sigmaPx, envelope } = frame;

  if (fallbackWashAlpha > 0.005) {
    ctx.save();
    const fillRgb = dark ? '16,18,24' : '255,255,255';
    const wash = ctx.createRadialGradient(ox, oy, 0, ox, oy, Math.max(40, r * 1.15));
    wash.addColorStop(0, `rgba(${fillRgb},${(fallbackWashAlpha * 0.42).toFixed(3)})`);
    wash.addColorStop(0.75, `rgba(${fillRgb},${(fallbackWashAlpha * 0.24).toFixed(3)})`);
    wash.addColorStop(1, `rgba(${fillRgb},0)`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  // 1. 点击落点水滴起波微环（前 28% 时间，明暗成对）
  if (t < 0.28) {
    const bt = clamp(t / 0.28, 0, 1);
    const fade = (1 - bt) * (1 - bt);
    const br = 8 + evalCubicBezier(0.16, 1, 0.3, 1, bt) * 64;
    ctx.save();
    ctx.strokeStyle = dark
      ? `rgba(255,255,255,${(fade * 0.42).toFixed(3)})`
      : `rgba(15,23,42,${(fade * 0.22).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, 2.2 * (1 - bt));
    ctx.beginPath();
    ctx.arc(ox, oy, br, 0, Math.PI * 2);
    ctx.stroke();

    if (br > 4) {
      ctx.strokeStyle = `rgba(255,255,255,${(fade * (dark ? 0.26 : 0.65)).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, 1.5 * (1 - bt));
      ctx.beginPath();
      ctx.arc(ox, oy, br - 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (r < 6 || envelope < 0.01) return;

  const vis = clamp(envelope * boost, 0, 1.25);
  const bandW = clamp(sigmaPx * 1.25, 22, 62);
  const innerEdge = Math.max(0, r - bandW * 0.56);
  const outerEdge = r + bandW * 0.44;

  ctx.save();

  // 2. 主波峰立体水浪厚度剖面（单次径向渐变 stroke：内侧焦散亮带 -> 波峰脊 -> 外沿折射暗谷）
  if (outerEdge > innerEdge + 2) {
    const bodyGrad = ctx.createRadialGradient(ox, oy, innerEdge, ox, oy, outerEdge);
    if (dark) {
      bodyGrad.addColorStop(0, 'rgba(255,255,255,0)');
      bodyGrad.addColorStop(0.32, `rgba(255,255,255,${clamp(0.12 * vis, 0, 0.22).toFixed(3)})`);
      bodyGrad.addColorStop(0.58, `rgba(255,255,255,${clamp(0.36 * vis, 0, 0.52).toFixed(3)})`);
      bodyGrad.addColorStop(0.76, `rgba(0,0,0,${clamp(0.30 * vis, 0, 0.45).toFixed(3)})`);
      bodyGrad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      bodyGrad.addColorStop(0, 'rgba(255,255,255,0)');
      bodyGrad.addColorStop(0.28, `rgba(255,255,255,${clamp(0.26 * vis, 0, 0.42).toFixed(3)})`);
      bodyGrad.addColorStop(0.52, `rgba(255,255,255,${clamp(0.72 * vis, 0, 0.88).toFixed(3)})`);
      bodyGrad.addColorStop(0.74, `rgba(15,23,42,${clamp(0.20 * vis, 0, 0.30).toFixed(3)})`);
      bodyGrad.addColorStop(0.88, `rgba(15,23,42,${clamp(0.08 * vis, 0, 0.14).toFixed(3)})`);
      bodyGrad.addColorStop(1, 'rgba(15,23,42,0)');
    }
    ctx.strokeStyle = bodyGrad;
    ctx.lineWidth = outerEdge - innerEdge;
    ctx.beginPath();
    ctx.arc(ox, oy, (innerEdge + outerEdge) * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. 主波峰 45° 自然光源迎光亮脊与背光冷影折痕（清晰勾勒液态波前）
  const rimGrad = ctx.createLinearGradient(ox - r, oy - r, ox + r, oy + r);
  const hiA = clamp((dark ? 0.72 : 0.90) * vis, 0, 0.95);
  const midA = clamp((dark ? 0.24 : 0.34) * vis, 0, 0.48);
  const shA = clamp((dark ? 0.44 : 0.30) * vis, 0, 0.55);
  const shadowRgb = dark ? '0,0,0' : '15,23,42';
  rimGrad.addColorStop(0, `rgba(255,255,255,${hiA.toFixed(3)})`);
  rimGrad.addColorStop(0.36, `rgba(255,255,255,${midA.toFixed(3)})`);
  rimGrad.addColorStop(0.54, 'rgba(255,255,255,0)');
  rimGrad.addColorStop(0.78, `rgba(${shadowRgb},${(shA * 0.72).toFixed(3)})`);
  rimGrad.addColorStop(1, `rgba(${shadowRgb},${shA.toFixed(3)})`);

  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = clamp(bandW * 0.085, 1.8, 3.4);
  ctx.beginPath();
  ctx.arc(ox, oy, r, 0, Math.PI * 2);
  ctx.stroke();

  // 4. 两道按物理波长排布的衰减余波涟漪（Secondary & Tertiary Ripples）
  const trails = [
    { ratio: 0.84, weight: 0.40, width: clamp(bandW * 0.055, 1.2, 2.2) },
    { ratio: 0.69, weight: 0.19, width: clamp(bandW * 0.04, 0.9, 1.6) },
  ];
  for (let i = 0; i < trails.length; i++) {
    const tr = r * trails[i].ratio;
    if (tr < 14) continue;
    const tw = vis * trails[i].weight;
    const g = ctx.createLinearGradient(ox + tr, oy + tr, ox - tr, oy - tr);
    g.addColorStop(0, `rgba(255,255,255,${clamp((dark ? 0.56 : 0.78) * tw, 0, 0.85).toFixed(3)})`);
    g.addColorStop(0.42, 'rgba(255,255,255,0)');
    g.addColorStop(0.78, `rgba(${shadowRgb},${clamp((dark ? 0.34 : 0.26) * tw, 0, 0.42).toFixed(3)})`);
    g.addColorStop(1, `rgba(${shadowRgb},${clamp((dark ? 0.42 : 0.32) * tw, 0, 0.48).toFixed(3)})`);
    ctx.strokeStyle = g;
    ctx.lineWidth = trails[i].width;
    ctx.beginPath();
    ctx.arc(ox, oy, tr, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * 触发全屏真实光学水波折射主题刷新。
 * @param {object} options
 * @param {boolean} [options.enabled=true]
 * @param {string} [options.skinId]
 * @param {Event} [options.event]
 * @param {Element} [options.element]
 * @param {() => boolean} options.apply 同步应用新皮肤的回调，返回 false 时取消转场
 * @param {Document} [options.doc]
 * @param {Window} [options.win]
 * @returns {boolean}
 */
export function runThemeRefreshTransition({
  enabled = true,
  event = null,
  element = null,
  apply,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  if (typeof apply !== 'function') return false;

  if (typeof activeAbort === 'function') {
    try { activeAbort(); } catch (_) { /* ignore */ }
    activeAbort = null;
  }

  const { hostDoc, hostWin, usedUnsafeDoc } = resolveHostContext(doc, win);
  const targetDoc = hostDoc || doc;
  const targetWin = hostWin || win;

  if (enabled === false || !targetDoc || !targetDoc.documentElement || prefersReducedMotion(targetWin)) {
    return !!apply();
  }

  const vw = Math.max(1, (targetWin && targetWin.innerWidth) || targetDoc.documentElement.clientWidth || 1280);
  const vh = Math.max(1, (targetWin && targetWin.innerHeight) || targetDoc.documentElement.clientHeight || 720);
  const origin = resolveTransitionOrigin({ event, element, vw, vh });
  const maxR = computeMaxRadius(origin.x, origin.y, vw, vh);
  const clipPct = computeClipPercents(origin.x, origin.y, maxR, vw, vh);
  const useSvgRefract = shouldUseSvgRefraction(targetWin, targetDoc);
  const durationMs = useSvgRefract ? DESKTOP_DURATION_MS : MOBILE_DURATION_MS;

  const recordDiag = (info) => {
    try {
      if (targetWin) targetWin.__urpppLastTransition = Object.assign({ usedUnsafeDoc, vw, vh }, info);
    } catch (_) { /* ignore */ }
  };

  // 路径 A：原生 View Transitions API（纯 CSS @keyframes 百分比圆形遮罩 + GPU 涌动 + 光学水波层）
  if (typeof targetDoc.startViewTransition === 'function') {
    const mapHref = useSvgRefract ? getDisplacementMapHref(targetDoc, targetWin) : '';
    const { canvas, ctx } = createGlintCanvas(targetDoc, targetWin, !useSvgRefract);
    if (!ctx) return !!apply();

    ensureVtStyle(targetDoc);
    let svg = null;
    let feImg = null;
    let feDisp = null;
    let refractActive = false;

    if (useSvgRefract && mapHref) {
      const mounted = mountRefractFilterSvg(targetDoc, vw, vh, mapHref);
      svg = mounted.svg;
      feImg = mounted.feImg;
      feDisp = mounted.feDisp;
      refractActive = !!(svg && feImg && feDisp);
    }

    let applied = false;
    let cleaned = false;
    let rafId = 0;
    let vt = null;
    const rootEl = targetDoc.documentElement;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (rafId && targetWin && typeof targetWin.cancelAnimationFrame === 'function') targetWin.cancelAnimationFrame(rafId);
      rafId = 0;
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if (svg && svg.parentNode) svg.parentNode.removeChild(svg);
      rootEl.classList.remove(VT_ROOT_CLASS);
      rootEl.classList.remove(VT_REFRACT_CLASS);
      clearRootVars(rootEl, ROOT_VT_VARS);
      if (activeAbort === abort) activeAbort = null;
    };

    const abort = () => {
      if (vt && typeof vt.skipTransition === 'function') {
        try { vt.skipTransition(); } catch (_) { /* ignore */ }
      }
      cleanup();
    };
    activeAbort = abort;

    setRootVars(rootEl, [
      ['--urppp-vt-oxp', clipPct.oxPct],
      ['--urppp-vt-oyp', clipPct.oyPct],
      ['--urppp-vt-rmaxp', clipPct.rMaxPct],
      ['--urppp-vt-mask-rmaxp', clipPct.maskRMaxPct],
      ['--urppp-vt-dur', `${durationMs}ms`],
      ['--urppp-vt-s0', refractActive ? '1.014' : '1.022'],
    ]);
    rootEl.classList.add(VT_ROOT_CLASS);
    if (refractActive) rootEl.classList.add(VT_REFRACT_CLASS);

    try {
      vt = targetDoc.startViewTransition.call(targetDoc, () => {
        applied = !!apply();
        if (applied) {
          rootEl.appendChild(canvas);
        }
      });
    } catch (err) {
      recordDiag({ path: 'vt-error', error: String(err && err.message || err) });
      cleanup();
      return applied || !!apply();
    }

    recordDiag({ path: 'vt', refract: refractActive, durationMs, clipPct });

    vt.ready.then(() => {
      if (cleaned || !applied) {
        abort();
        return;
      }
      const dark = isDarkTheme(targetDoc);
      const nowFn = () => ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now());
      const revealAnim = findRevealAnimation(targetDoc);
      recordDiag({ path: revealAnim ? 'vt-mask-running' : 'vt-mask-css-unconfirmed', mask: 'radial-gradient', refract: refractActive, durationMs, clipPct });
      const startTs = nowFn();
      let prevFrameTs = startTs;
      let slowFrames = 0;

      const tick = (now) => {
        if (cleaned) return;
        const ts = Number.isFinite(now) ? now : nowFn();
        const dt = ts - prevFrameTs;
        prevFrameTs = ts;

        if (refractActive && dt > SLOW_FRAME_MS && ts - startTs > 45) {
          slowFrames += 1;
          if (slowFrames >= 2) {
            refractActive = false;
            rootEl.classList.remove(VT_REFRACT_CLASS);
            if (feDisp) feDisp.setAttribute('scale', '0');
          }
        } else if (dt > 0 && dt <= SLOW_FRAME_MS) {
          slowFrames = 0;
        }

        const animTime = revealAnim && Number.isFinite(revealAnim.currentTime) ? revealAnim.currentTime : (ts - startTs);
        const t = clamp(animTime / durationMs, 0, 1);
        const progress = evalCubicBezier(EASE_P1X, EASE_P1Y, EASE_P2X, EASE_P2Y, t);
        const frame = computeRefractionFrame(maxR * progress, t, origin.x, origin.y);

        if (refractActive && feImg && feDisp) {
          if (frame.size > 1 && frame.scale > 0.05) {
            feImg.setAttribute('x', frame.x.toFixed(1));
            feImg.setAttribute('y', frame.y.toFixed(1));
            feImg.setAttribute('width', frame.size.toFixed(1));
            feImg.setAttribute('height', frame.size.toFixed(1));
            feDisp.setAttribute('scale', String(frame.scale));
          } else {
            feDisp.setAttribute('scale', '0');
          }
        }

        renderWaterGlint(ctx, {
          vw,
          vh,
          ox: origin.x,
          oy: origin.y,
          frame,
          t,
          dark,
          boost: refractActive ? 1.0 : 1.18,
        });

        if (t < 1) {
          rafId = targetWin && typeof targetWin.requestAnimationFrame === 'function' ? targetWin.requestAnimationFrame(tick) : 0;
        }
      };
      tick(startTs);
    }).catch((err) => {
      recordDiag({ path: 'vt-ready-reject', error: String(err && err.message || err) });
      cleanup();
    });

    vt.finished.then(cleanup, cleanup);
    return true;
  }

  // 路径 B：不支持 View Transitions 时降级为纯 GPU 透明水波扫屏切换
  recordDiag({ path: 'fallback', refract: false, durationMs });
  const { canvas, ctx } = createGlintCanvas(targetDoc, targetWin, !useSvgRefract);
  if (!ctx || !targetWin || typeof targetWin.requestAnimationFrame !== 'function') {
    return !!apply();
  }
  canvas.style.cssText = 'position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:2147483647!important;';
  targetDoc.documentElement.appendChild(canvas);

  let cleaned = false;
  let switched = false;
  let rafId = 0;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (rafId && typeof targetWin.cancelAnimationFrame === 'function') targetWin.cancelAnimationFrame(rafId);
    rafId = 0;
    if (!switched) {
      switched = true;
      try { apply(); } catch (_) { /* ignore */ }
    }
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    if (activeAbort === cleanup) activeAbort = null;
  };
  activeAbort = cleanup;

  let dark = isDarkTheme(targetDoc);
  const startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const switchT = 0.38;
  const tick = (now) => {
    if (cleaned) return;
    const t = clamp((now - startTs) / durationMs, 0, 1);
    const progress = evalCubicBezier(EASE_P1X, EASE_P1Y, EASE_P2X, EASE_P2Y, t);
    if (!switched && t >= switchT) {
      switched = true;
      if (!apply()) {
        cleanup();
        return;
      }
      dark = isDarkTheme(targetDoc);
    }
    const wash = t < switchT ? clamp(t / switchT, 0, 1) : clamp(1 - (t - switchT) / (1 - switchT), 0, 1);
    const frame = computeRefractionFrame(maxR * progress, t, origin.x, origin.y);
    renderWaterGlint(ctx, { vw, vh, ox: origin.x, oy: origin.y, frame, t, dark, boost: 1.18, fallbackWashAlpha: wash });
    if (t < 1) rafId = targetWin.requestAnimationFrame(tick);
    else cleanup();
  };
  rafId = targetWin.requestAnimationFrame(tick);
  return true;
}
