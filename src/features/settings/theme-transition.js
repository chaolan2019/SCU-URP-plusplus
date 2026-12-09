/**
 * @file 主题切换全屏真实光学水波折射转场（Liquid Refraction Wipe）
 *
 * 物理管线：
 * 1. 预烘焙单张 512x512 径向水波高度场一阶导数法线贴图（主波峰 + 微弱内侧余波），惰性缓存复用。
 * 2. 通过原生 View Transitions API，对 ::view-transition-image-pair(root) 施加动态缩放的
 *    SVG feDisplacementMap 真实光学折射，并严格执行防折叠约束（scale <= 0.82 * sigmaPx），
 *    确保文字与卡片经过波峰时产生顺滑无锯齿的物理透镜弯折。
 * 3. 在顶层 ::view-transition-new(urppp-theme-fx) 上仅叠加极克制的单向环境光水痕与微弱焦散反光
 *    （零彩色发光、零粒子），与 clip-path 扩张半径通过 WAAPI anim.currentTime 严格锁相。
 */

const VT_STYLE_ID = 'urppp-skin-vt-style';
const FX_SVG_ID = 'urppp-theme-refract-svg';
const FX_FILTER_ID = 'urppp-theme-refract-filter';
const FX_CANVAS_ID = 'urppp-theme-fx-canvas';
const VT_ROOT_CLASS = 'urppp-skin-vt';

const DURATION_MS = 820;
const EASE_P1X = 0.28;
const EASE_P1Y = 0.42;
const EASE_P2X = 0.22;
const EASE_P2Y = 1.0;
const CSS_EASING = 'cubic-bezier(0.28, 0.42, 0.22, 1)';

// 归一化水波几何参数（烘焙在 512x512 贴图内，边缘严格归零防伪影）
const MAP_SIZE = 512;
const WAVE_R0 = 0.80;
const WAVE_SIGMA = 0.058;
const MAX_DISPLACE_PX = 26;

const VT_STYLE_TEXT = [
  `html.${VT_ROOT_CLASS}::view-transition-old(root),`,
  `html.${VT_ROOT_CLASS}::view-transition-new(root){animation:none!important;mix-blend-mode:normal!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-old(root){z-index:1!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-new(root){z-index:2!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-image-pair(root){filter:url(#${FX_FILTER_ID})!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-group(urppp-theme-fx){z-index:2147483647!important;animation:none!important;pointer-events:none!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-old(urppp-theme-fx),`,
  `html.${VT_ROOT_CLASS}::view-transition-new(urppp-theme-fx){animation:none!important;mix-blend-mode:normal!important;pointer-events:none!important;}`,
  `#${FX_CANVAS_ID}{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:2147483647!important;view-transition-name:urppp-theme-fx!important;}`,
].join('\n');

let activeAbort = null;
let cachedDisplacementHref = '';

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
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
 * 计算给定当前半径 r 与归一化时间 t 下的物理光学折射参数：
 * 严格遵循防坐标折叠条件（scale <= 0.82 * sigmaPx），杜绝任何波峰撕裂与锯齿。
 */
export function computeRefractionFrame(r, t, ox, oy) {
  const safeR = Math.max(0, Number(r) || 0);
  const u = clamp(t, 0, 1);
  const boxHalf = safeR / WAVE_R0;
  const boxSize = boxHalf * 2;
  const sigmaPx = boxHalf * WAVE_SIGMA;

  // 起步柔和起波、中段稳定折射、收尾自然平复
  const rampIn = clamp(u / 0.12, 0, 1);
  const rampOut = u <= 0.68 ? 1 : clamp(1 - (u - 0.68) / 0.32, 0, 1);
  const envelope = rampIn * (rampOut * rampOut);

  const safeScaleCap = sigmaPx * 0.82;
  const scale = Math.min(MAX_DISPLACE_PX, safeScaleCap) * envelope;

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

/** 生成 512x512 物理水波法线位移贴图（单向平滑高斯导数主波 + 柔和次级内余波） */
function getDisplacementMapHref(doc) {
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
      if (dist > 0.001 && dist < 0.97) {
        // 边缘羽化窗口（0.90 -> 0.97 归零），确保贴图四边严格等于中性灰 128
        const edgeFade = dist > 0.90 ? clamp((0.97 - dist) / 0.07, 0, 1) : 1;
        const t1 = (dist - WAVE_R0) / WAVE_SIGMA;
        const slope1 = t1 * Math.exp(-0.5 * t1 * t1) * 1.64872;
        // 极柔和的次级内侧水纹余波
        const t2 = (dist - (WAVE_R0 - WAVE_SIGMA * 2.5)) / (WAVE_SIGMA * 0.95);
        const slope2 = t2 * Math.exp(-0.5 * t2 * t2) * 1.64872 * 0.24;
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
  return cachedDisplacementHref;
}

/** 空闲预热：提前烘焙 512x512 水波法线贴图，消除首次点击应用主题的预热延迟 */
export function warmThemeTransition(
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null
) {
  if (cachedDisplacementHref || !doc || prefersReducedMotion(win) || !supportsViewTransition(doc)) return false;
  const run = () => { try { getDisplacementMapHref(doc); } catch (_) { /* ignore */ } };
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
  }
}

function mountRefractFilterSvg(doc, vw, vh, mapHref) {
  const old = doc.getElementById(FX_SVG_ID);
  if (old && old.parentNode) old.parentNode.removeChild(old);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('id', FX_SVG_ID);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('style', 'position:fixed;width:0;height:0;overflow:hidden;pointer-events:none;');

  const pad = 48;
  svg.innerHTML = [
    '<defs>',
    `  <filter id="${FX_FILTER_ID}" filterUnits="userSpaceOnUse" x="${-pad}" y="${-pad}" width="${vw + pad * 2}" height="${vh + pad * 2}" color-interpolation-filters="sRGB">`,
    '    <feFlood flood-color="rgb(128,128,128)" result="neutral"/>',
    `    <feImage id="urppp-refract-img" href="${mapHref}" x="0" y="0" width="2" height="2" preserveAspectRatio="none" result="ring"/>`,
    '    <feComposite in="ring" in2="neutral" operator="over" result="rawmap"/>',
    '    <feGaussianBlur in="rawmap" stdDeviation="1.8" edgeMode="duplicate" result="map"/>',
    '    <feDisplacementMap id="urppp-refract-disp" in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="disp"/>',
    '    <feComposite in="disp" in2="SourceGraphic" operator="over"/>',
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

function createGlintCanvas(doc, win) {
  const vw = Math.max(1, (win && win.innerWidth) || (doc.documentElement && doc.documentElement.clientWidth) || 1280);
  const vh = Math.max(1, (win && win.innerHeight) || (doc.documentElement && doc.documentElement.clientHeight) || 720);
  const dpr = Math.min(1.5, Math.max(1, (win && win.devicePixelRatio) || 1));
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
 * 极克制的纯透明水波环境光高光层：
 * 左上 45° 自然光源迎光水痕 + 右下背光极淡暗影 + 内侧微弱透镜焦散反光；零彩色发光、零粒子。
 */
function renderWaterGlint(ctx, { vw, vh, ox, oy, frame, t, dark, fallbackWashAlpha = 0 }) {
  ctx.clearRect(0, 0, vw, vh);
  const { r, sigmaPx, envelope } = frame;

  // 降级模式（无 View Transitions 时）提供极淡的中性玻璃薄雾协助切换
  if (fallbackWashAlpha > 0.005) {
    ctx.save();
    const fillRgb = dark ? '16,18,24' : '255,255,255';
    const wash = ctx.createRadialGradient(ox, oy, 0, ox, oy, Math.max(36, r * 1.15));
    wash.addColorStop(0, `rgba(${fillRgb},${(fallbackWashAlpha * 0.35).toFixed(3)})`);
    wash.addColorStop(0.75, `rgba(${fillRgb},${(fallbackWashAlpha * 0.22).toFixed(3)})`);
    wash.addColorStop(1, `rgba(${fillRgb},0)`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  // 点击瞬间极淡的水滴起波微痕（前 200ms）
  if (t < 0.26) {
    const bt = clamp(t / 0.26, 0, 1);
    const bAlpha = (1 - bt) * (1 - bt) * (dark ? 0.24 : 0.30);
    const br = 6 + evalCubicBezier(0.16, 1, 0.3, 1, bt) * 52;
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${bAlpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, 1.8 * (1 - bt));
    ctx.beginPath();
    ctx.arc(ox, oy, br, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (r < 4 || envelope < 0.01) return;

  ctx.save();
  // 1. 主波峰单向环境光水痕（左上迎光透亮、右下背光微压影）
  const rimGrad = ctx.createLinearGradient(ox - r, oy - r, ox + r, oy + r);
  const hiAlpha = (dark ? 0.34 : 0.48) * envelope;
  const midAlpha = (dark ? 0.09 : 0.14) * envelope;
  const shAlpha = (dark ? 0.10 : 0.14) * envelope;
  rimGrad.addColorStop(0, `rgba(255,255,255,${hiAlpha.toFixed(3)})`);
  rimGrad.addColorStop(0.32, `rgba(255,255,255,${midAlpha.toFixed(3)})`);
  rimGrad.addColorStop(0.55, 'rgba(255,255,255,0)');
  rimGrad.addColorStop(0.82, `rgba(0,0,0,${(shAlpha * 0.6).toFixed(3)})`);
  rimGrad.addColorStop(1, `rgba(0,0,0,${shAlpha.toFixed(3)})`);

  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = clamp(sigmaPx * 0.085, 1.4, 2.8);
  ctx.beginPath();
  ctx.arc(ox, oy, r, 0, Math.PI * 2);
  ctx.stroke();

  // 2. 波峰内侧微弱透镜焦散反光（反向高光，赋予水波厚度感）
  const innerR = Math.max(2, r - clamp(sigmaPx * 0.55, 6, 22));
  if (innerR > 10) {
    const causticGrad = ctx.createLinearGradient(ox + innerR, oy + innerR, ox - innerR, oy - innerR);
    const cAlpha = (dark ? 0.14 : 0.22) * envelope;
    causticGrad.addColorStop(0, `rgba(255,255,255,${cAlpha.toFixed(3)})`);
    causticGrad.addColorStop(0.38, `rgba(255,255,255,${(cAlpha * 0.22).toFixed(3)})`);
    causticGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = causticGrad;
    ctx.lineWidth = clamp(sigmaPx * 0.22, 2.5, 9);
    ctx.beginPath();
    ctx.arc(ox, oy, innerR, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 触发全屏真实光学水波折射主题刷新。
 * @param {object} options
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

  // 路径 A：原生 View Transitions API + SVG feDisplacementMap 真实光学水波折射
  if (supportsViewTransition(doc)) {
    const mapHref = getDisplacementMapHref(doc);
    const { canvas, ctx } = createGlintCanvas(doc, win);
    if (!mapHref || !ctx) return !!apply();

    ensureVtStyle(doc);
    const { svg, feImg, feDisp } = mountRefractFilterSvg(doc, vw, vh, mapHref);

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
      if (activeAbort === abort) activeAbort = null;
    };

    const abort = () => {
      if (vt && typeof vt.skipTransition === 'function') {
        try { vt.skipTransition(); } catch (_) { /* ignore */ }
      }
      cleanup();
    };
    activeAbort = abort;

    doc.documentElement.classList.add(VT_ROOT_CLASS);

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

      try {
        anim = doc.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${origin.x}px ${origin.y}px)`,
              `circle(${maxR}px at ${origin.x}px ${origin.y}px)`,
            ],
          },
          {
            duration: DURATION_MS,
            easing: CSS_EASING,
            fill: 'forwards',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      } catch (_) {
        abort();
        return;
      }

      const startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const tick = (now) => {
        if (cleaned) return;
        const animTime = anim && Number.isFinite(anim.currentTime) ? anim.currentTime : (now - startTs);
        const t = clamp(animTime / DURATION_MS, 0, 1);
        const progress = evalCubicBezier(EASE_P1X, EASE_P1Y, EASE_P2X, EASE_P2Y, t);
        const frame = computeRefractionFrame(maxR * progress, t, origin.x, origin.y);

        if (feImg && frame.size > 1) {
          feImg.setAttribute('x', frame.x.toFixed(1));
          feImg.setAttribute('y', frame.y.toFixed(1));
          feImg.setAttribute('width', frame.size.toFixed(1));
          feImg.setAttribute('height', frame.size.toFixed(1));
        }
        if (feDisp) {
          feDisp.setAttribute('scale', String(frame.scale));
        }
        renderWaterGlint(ctx, { vw, vh, ox: origin.x, oy: origin.y, frame, t, dark });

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

  // 路径 B：不支持 View Transitions 时降级为极简透明水波扫屏切换
  const { canvas, ctx } = createGlintCanvas(doc, win);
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
  const switchT = 0.42;
  const tick = (now) => {
    if (cleaned) return;
    const t = clamp((now - startTs) / DURATION_MS, 0, 1);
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
    renderWaterGlint(ctx, { vw, vh, ox: origin.x, oy: origin.y, frame, t, dark, fallbackWashAlpha: wash });
    if (t < 1) rafId = win.requestAnimationFrame(tick);
    else cleanup();
  };
  rafId = win.requestAnimationFrame(tick);
  return true;
}
