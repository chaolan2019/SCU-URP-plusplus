/**
 * @file 主题切换全屏真实光学水波折射转场（Liquid Refraction Wipe）
 *
 * 跨平台双级物理管线（Mac / Windows / Android 均清晰且丝滑）：
 * 1. 全端通用 GPU 合成层：原生 View Transitions 驱动新主题圆形揭示 + 点击点径向微透镜涌动（scale 1.03->1），
 *    配合单次径向渐变的透明水浪明暗偶极子（浅色靠冷灰折射阴影托出亮脊，暗色靠冰白高光配深影）及两道衰减余波涟漪。
 *    零彩色发光、零粒子，浅/暗色主题均一眼清晰。
 * 2. 桌面端增强真实像素折射：在非移动端/非低核设备上叠加精简版零模糊 SVG feDisplacementMap
 *    （256x256 预烘焙并预解码的高斯导数法线贴图，去除了极慢的全屏 feGaussianBlur，限制最大贴图尺寸防爆纹理，
 *    且每帧连续变化 scale 强制 D3D11/Ganesh 合成器刷新；若检测到单帧卡顿自动熔断切换纯 GPU 模式）。
 * 3. 移动端（Android/iOS/触控设备）直接跳过会打破 TBDR 分块缓存的全屏 SVG 滤镜，Canvas 锁定 dpr=1，
 *    将单帧渲染压至 1ms 内，保证满帧不卡顿。
 */

const VT_STYLE_ID = 'urppp-skin-vt-style';
const FX_SVG_ID = 'urppp-theme-refract-svg';
const FX_FILTER_ID = 'urppp-theme-refract-filter';
const FX_CANVAS_ID = 'urppp-theme-fx-canvas';
const VT_ROOT_CLASS = 'urppp-skin-vt';
const VT_REFRACT_CLASS = 'urppp-skin-vt-refract';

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
  `html.${VT_ROOT_CLASS}::view-transition-old(root),`,
  `html.${VT_ROOT_CLASS}::view-transition-new(root){animation:none!important;mix-blend-mode:normal!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-old(root){z-index:1!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-new(root){z-index:2!important;transform-origin:var(--urppp-vt-ox,50%) var(--urppp-vt-oy,50%)!important;}`,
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

  // 平滑起波 + 中段微倾斜（避免连续帧 scale 锁死常量导致部分合成器不标脏） + 尾段自然平复
  const rampIn = smoothstep(u / 0.14);
  const midSlope = u <= 0.58
    ? 1 - 0.14 * clamp((u - 0.14) / 0.44, 0, 1)
    : 0.86 * Math.pow(clamp(1 - (u - 0.58) / 0.42, 0, 1), 1.6);
  const envelope = rampIn * midSlope;

  // 超过安全贴图上限前平滑渐隐，避免大屏后期 feImage 尺寸击穿 GPU 纹理限制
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
        // 边缘羽化窗口（0.88 -> 0.96 归零），确保贴图四边严格等于中性灰 128，绝不露边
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
  // 预解码 PNG 进浏览器图片缓存，避免 Windows/Chromium 首次挂载 feImage 时因异步解码丢失前几帧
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
  if (cachedDisplacementHref || !doc || prefersReducedMotion(win) || !supportsViewTransition(doc)) return false;
  if (!shouldUseSvgRefraction(win, doc)) return false;
  const run = () => { try { getDisplacementMapHref(doc, win); } catch (_) { /* ignore */ } };
  if (win && typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(run, { timeout: 600 });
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
  return !!(doc && typeof doc.startViewTransition === 'function');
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
  // 移动端锁定 dpr=1（减少 80%+ 填充开销，柔和光学水波无需 3x 超采样）；桌面端上限 1.5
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

/**
 * 透明物理光学水波偶极子渲染层：
 * 利用「迎光亮脊 + 紧贴外沿的折射阴影谷」明暗对偶，确保在纯白浅色底与纯黑暗色底上都清澈立体，
 * 附带两道按物理波长衰减的跟随余波涟漪；全程零彩色发光、零粒子，单帧耗时 < 1ms。
 */
function renderWaterGlint(ctx, { vw, vh, ox, oy, frame, t, dark, boost = 1, fallbackWashAlpha = 0 }) {
  ctx.clearRect(0, 0, vw, vh);
  const { r, sigmaPx, envelope } = frame;

  // 降级模式（不支持 View Transitions 时）提供柔和中性水雾协助过渡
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

  if (enabled === false || !doc || !doc.documentElement || prefersReducedMotion(win)) {
    return !!apply();
  }

  const vw = Math.max(1, (win && win.innerWidth) || doc.documentElement.clientWidth || 1280);
  const vh = Math.max(1, (win && win.innerHeight) || doc.documentElement.clientHeight || 720);
  const origin = resolveTransitionOrigin({ event, element, vw, vh });
  const maxR = computeMaxRadius(origin.x, origin.y, vw, vh);
  const useSvgRefract = shouldUseSvgRefraction(win, doc);
  const durationMs = useSvgRefract ? DESKTOP_DURATION_MS : MOBILE_DURATION_MS;

  // 路径 A：原生 View Transitions API（桌面端叠加零模糊 SVG 真实折射 + 全端 GPU 径向微涌动与光学水浪偶极子）
  if (supportsViewTransition(doc)) {
    const mapHref = useSvgRefract ? getDisplacementMapHref(doc, win) : '';
    const { canvas, ctx } = createGlintCanvas(doc, win, !useSvgRefract);
    if (!ctx) return !!apply();

    ensureVtStyle(doc);
    let svg = null;
    let feImg = null;
    let feDisp = null;
    let refractActive = false;

    if (useSvgRefract && mapHref) {
      const mounted = mountRefractFilterSvg(doc, vw, vh, mapHref);
      svg = mounted.svg;
      feImg = mounted.feImg;
      feDisp = mounted.feDisp;
      refractActive = !!(svg && feImg && feDisp);
    }

    let applied = false;
    let cleaned = false;
    let rafId = 0;
    let anim = null;
    let vt = null;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (rafId && win && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(rafId);
      rafId = 0;
      if (anim) {
        try { anim.cancel(); } catch (_) { /* ignore */ }
        anim = null;
      }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if (svg && svg.parentNode) svg.parentNode.removeChild(svg);
      doc.documentElement.classList.remove(VT_ROOT_CLASS);
      doc.documentElement.classList.remove(VT_REFRACT_CLASS);
      try {
        if (doc.documentElement.style && typeof doc.documentElement.style.removeProperty === 'function') {
          doc.documentElement.style.removeProperty('--urppp-vt-ox');
          doc.documentElement.style.removeProperty('--urppp-vt-oy');
        }
      } catch (_) { /* ignore */ }
      if (activeAbort === abort) activeAbort = null;
    };

    const abort = () => {
      if (vt && typeof vt.skipTransition === 'function') {
        try { vt.skipTransition(); } catch (_) { /* ignore */ }
      }
      cleanup();
    };
    activeAbort = abort;

    try {
      if (doc.documentElement.style && typeof doc.documentElement.style.setProperty === 'function') {
        doc.documentElement.style.setProperty('--urppp-vt-ox', `${origin.x}px`);
        doc.documentElement.style.setProperty('--urppp-vt-oy', `${origin.y}px`);
      }
    } catch (_) { /* ignore */ }
    doc.documentElement.classList.add(VT_ROOT_CLASS);
    if (refractActive) doc.documentElement.classList.add(VT_REFRACT_CLASS);

    try {
      vt = doc.startViewTransition(() => {
        applied = !!apply();
        if (applied) {
          doc.documentElement.appendChild(canvas);
        }
      });
    } catch (_) {
      cleanup();
      return applied || !!apply();
    }

    vt.ready.then(() => {
      if (cleaned || !applied) {
        abort();
        return;
      }
      const dark = isDarkTheme(doc);
      // 纯 GPU 径向透镜微涌动：无 SVG 折射时略增强涌动感，确保全端肉眼有清晰水波张力
      const swellStart = refractActive ? 'scale(1.016)' : 'scale(1.032)';
      const swellMid = refractActive ? 'scale(1.005)' : 'scale(1.011)';

      try {
        anim = doc.documentElement.animate(
          [
            {
              offset: 0,
              clipPath: `circle(0px at ${origin.x}px ${origin.y}px)`,
              transform: swellStart,
            },
            {
              offset: 0.5,
              clipPath: `circle(${(maxR * 0.5).toFixed(1)}px at ${origin.x}px ${origin.y}px)`,
              transform: swellMid,
            },
            {
              offset: 1,
              clipPath: `circle(${maxR}px at ${origin.x}px ${origin.y}px)`,
              transform: 'scale(1)',
            },
          ],
          {
            duration: durationMs,
            easing: CSS_EASING,
            fill: 'forwards',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      } catch (_) {
        abort();
        return;
      }

      const nowFn = () => ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now());
      const startTs = nowFn();
      let prevFrameTs = startTs;
      let slowFrames = 0;

      const tick = (now) => {
        if (cleaned) return;
        const ts = Number.isFinite(now) ? now : nowFn();
        const dt = ts - prevFrameTs;
        prevFrameTs = ts;

        // 动态帧耗时熔断：若低配核显出现连续掉帧，自动卸掉 SVG 滤镜并由纯 GPU 水波丝滑接管
        if (refractActive && dt > SLOW_FRAME_MS && ts - startTs > 45) {
          slowFrames += 1;
          if (slowFrames >= 2) {
            refractActive = false;
            doc.documentElement.classList.remove(VT_REFRACT_CLASS);
            if (feDisp) feDisp.setAttribute('scale', '0');
          }
        } else if (dt > 0 && dt <= SLOW_FRAME_MS) {
          slowFrames = 0;
        }

        const animTime = anim && Number.isFinite(anim.currentTime) ? anim.currentTime : (ts - startTs);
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
          rafId = win && typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame(tick) : 0;
        }
      };
      tick(startTs);
    }).catch(() => {
      cleanup();
    });

    vt.finished.then(cleanup, cleanup);
    return true;
  }

  // 路径 B：不支持 View Transitions 时降级为纯 GPU 透明水波扫屏切换
  const { canvas, ctx } = createGlintCanvas(doc, win, !useSvgRefract);
  if (!ctx || !win || typeof win.requestAnimationFrame !== 'function') {
    return !!apply();
  }
  canvas.style.cssText = 'position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:2147483647!important;';
  doc.documentElement.appendChild(canvas);

  let cleaned = false;
  let switched = false;
  let rafId = 0;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (rafId && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(rafId);
    rafId = 0;
    if (!switched) {
      switched = true;
      try { apply(); } catch (_) { /* ignore */ }
    }
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    if (activeAbort === cleanup) activeAbort = null;
  };
  activeAbort = cleanup;

  let dark = isDarkTheme(doc);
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
      dark = isDarkTheme(doc);
    }
    const wash = t < switchT ? clamp(t / switchT, 0, 1) : clamp(1 - (t - switchT) / (1 - switchT), 0, 1);
    const frame = computeRefractionFrame(maxR * progress, t, origin.x, origin.y);
    renderWaterGlint(ctx, { vw, vh, ox: origin.x, oy: origin.y, frame, t, dark, boost: 1.18, fallbackWashAlpha: wash });
    if (t < 1) rafId = win.requestAnimationFrame(tick);
    else cleanup();
  };
  rafId = win.requestAnimationFrame(tick);
  return true;
}
