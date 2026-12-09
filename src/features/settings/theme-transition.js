/**
 * @file 主题切换全屏光学冲击波刷新特效
 *
 * 优先借助原生 View Transitions API（::view-transition-new(root) 径向扩张揭示 +
 * 独立顶层 live Canvas ::view-transition-new(urppp-theme-fx) 零延迟锁相绘制棱镜色散波前与星尘），
 * 不支持 View Transitions 时自动降级为全屏光学波幕扫屏切换；遵循 prefers-reduced-motion。
 */

const VT_STYLE_ID = 'urppp-skin-vt-style';
const FX_CANVAS_ID = 'urppp-theme-fx-canvas';
const VT_ROOT_CLASS = 'urppp-skin-vt';

const CLIP_DURATION_MS = 760;
const TOTAL_DURATION_MS = 920;
const CLIP_RATIO = CLIP_DURATION_MS / TOTAL_DURATION_MS;
const EASE_P1X = 0.32;
const EASE_P1Y = 0.08;
const EASE_P2X = 0.24;
const EASE_P2Y = 1.0;
const CSS_EASING = 'cubic-bezier(0.32, 0.08, 0.24, 1)';

const VT_STYLE_TEXT = [
  `html.${VT_ROOT_CLASS}::view-transition-old(root),`,
  `html.${VT_ROOT_CLASS}::view-transition-new(root){animation:none!important;mix-blend-mode:normal!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-old(root){z-index:1!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-new(root){z-index:2!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-group(urppp-theme-fx){z-index:2147483647!important;animation:none!important;pointer-events:none!important;}`,
  `html.${VT_ROOT_CLASS}::view-transition-old(urppp-theme-fx),`,
  `html.${VT_ROOT_CLASS}::view-transition-new(urppp-theme-fx){animation:none!important;mix-blend-mode:normal!important;pointer-events:none!important;}`,
  `#${FX_CANVAS_ID}{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:2147483647!important;view-transition-name:urppp-theme-fx!important;}`,
].join('\n');

let activeAbort = null;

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
  return Math.ceil(Math.hypot(dx, dy)) + 28;
}

export function parseCssColorToRgb(raw, fallback = [37, 99, 235]) {
  const s = String(raw || '').trim();
  if (!s) return fallback.slice();
  const hex3 = /^#([0-9a-f]{3})$/i.exec(s);
  if (hex3) {
    const h = hex3[1];
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  const hex6 = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (hex6) {
    const h = hex6[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = /rgba?\(\s*([0-9.]+)[\s,]+([0-9.]+)[\s,]+([0-9.]+)/i.exec(s);
  if (rgb) {
    return [
      clamp(Math.round(Number(rgb[1])), 0, 255),
      clamp(Math.round(Number(rgb[2])), 0, 255),
      clamp(Math.round(Number(rgb[3])), 0, 255),
    ];
  }
  return fallback.slice();
}

function rgbToHsl([r, g, b]) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [(h / 6) * 360, s, l];
}

function hslToRgb([h, s, l]) {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let rn = 0; let gn = 0; let bn = 0;
  if (hue < 60) { rn = c; gn = x; }
  else if (hue < 120) { rn = x; gn = c; }
  else if (hue < 180) { gn = c; bn = x; }
  else if (hue < 240) { gn = x; bn = c; }
  else if (hue < 300) { rn = x; bn = c; }
  else { rn = c; bn = x; }
  return [
    Math.round((rn + m) * 255),
    Math.round((gn + m) * 255),
    Math.round((bn + m) * 255),
  ];
}

function shiftRgbHue(rgb, deg, satBoost = 0, lightTarget = null) {
  const [h, s, l] = rgbToHsl(rgb);
  const nextS = clamp(s + satBoost, 0.25, 0.96);
  const nextL = lightTarget != null ? clamp(lightTarget, 0.15, 0.92) : clamp(l, 0.42, 0.72);
  return hslToRgb([h + deg, nextS, nextL]);
}

function rgba(rgb, alpha) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(alpha, 0, 1).toFixed(3)})`;
}

/** 按目标皮肤与实时颜色 token 生成专属光学特效配置 */
export function buildThemeFxProfile(skinId, { primary = '', dark = false } = {}) {
  const id = String(skinId || 'apple').toLowerCase();
  const basePrimary = parseCssColorToRgb(primary, dark ? [96, 165, 250] : [0, 113, 227]);

  if (id === 'liquid-glass') {
    return {
      mode: 'prism',
      primary: basePrimary,
      outer: [56, 212, 255],
      inner: [139, 92, 246],
      core: [255, 255, 255],
      bandWidth: 112,
      ringWidth: 3.2,
      dispersion: 6.5,
      particleCount: 64,
      particleShape: 'streak',
      echoRing: true,
      flareArcs: 4,
      dark,
    };
  }
  if (id === 'editorial') {
    const ink = dark ? [243, 240, 234] : [26, 25, 22];
    const gold = dark ? [214, 186, 140] : [176, 134, 82];
    return {
      mode: 'editorial',
      primary: ink,
      outer: gold,
      inner: ink,
      core: dark ? [255, 252, 245] : [255, 250, 240],
      bandWidth: 54,
      ringWidth: 2.2,
      dispersion: 2.0,
      particleCount: 28,
      particleShape: 'dot',
      echoRing: false,
      flareArcs: 2,
      dark,
    };
  }
  if (id === 'brutal') {
    return {
      mode: 'brutal',
      primary: basePrimary,
      outer: dark ? [255, 255, 255] : [16, 16, 16],
      inner: shiftRgbHue(basePrimary, 140, 0.25, 0.56),
      core: [255, 255, 255],
      bandWidth: 52,
      ringWidth: 4.8,
      dispersion: 8.0,
      particleCount: 52,
      particleShape: 'square',
      echoRing: true,
      flareArcs: 3,
      dark,
    };
  }
  if (id === 'neu') {
    return {
      mode: 'soft',
      primary: basePrimary,
      outer: dark ? [148, 163, 184] : [255, 255, 255],
      inner: shiftRgbHue(basePrimary, -20, 0.05, dark ? 0.65 : 0.55),
      core: [255, 255, 255],
      bandWidth: 118,
      ringWidth: 2.4,
      dispersion: 2.8,
      particleCount: 32,
      particleShape: 'dot',
      echoRing: true,
      flareArcs: 3,
      dark,
    };
  }
  if (id === 'organic') {
    return {
      mode: 'organic',
      primary: basePrimary,
      outer: shiftRgbHue(basePrimary, -28, 0.12, 0.62),
      inner: shiftRgbHue(basePrimary, 28, 0.08, 0.50),
      core: [255, 253, 245],
      bandWidth: 98,
      ringWidth: 2.7,
      dispersion: 3.8,
      particleCount: 44,
      particleShape: 'dot',
      echoRing: true,
      flareArcs: 3,
      dark,
    };
  }
  return {
    mode: 'prism',
    primary: basePrimary,
    outer: shiftRgbHue(basePrimary, -38, 0.16, 0.62),
    inner: shiftRgbHue(basePrimary, 36, 0.14, 0.58),
    core: [255, 255, 255],
    bandWidth: 96,
    ringWidth: 2.8,
    dispersion: 5.0,
    particleCount: 56,
    particleShape: 'streak',
    echoRing: true,
    flareArcs: 4,
    dark,
  };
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

function readLiveThemeTokens(doc) {
  try {
    const html = doc && doc.documentElement;
    if (!html || typeof getComputedStyle !== 'function') return { primary: '', dark: false };
    const cs = getComputedStyle(html);
    const primary = (cs.getPropertyValue('--primary') || '').trim();
    const dark = html.classList.contains('urppp-theme-dark') || !!(doc.body && doc.body.classList.contains('urppp-dark'));
    return { primary, dark };
  } catch (_) {
    return { primary: '', dark: false };
  }
}

/** 构造波前伴生微粒池：按确定分布 + 轻微伪随机，保证视觉丰满均匀 */
function createParticles(count, profile) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const frac = (i + 0.5) / count;
    const jitter = Math.sin(i * 12.9898) * 43758.5453;
    const randA = jitter - Math.floor(jitter);
    const jitter2 = Math.sin((i + 17) * 78.233) * 19341.123;
    const randB = jitter2 - Math.floor(jitter2);
    const palettePick = i % 3 === 0 ? profile.core : (i % 3 === 1 ? profile.outer : profile.primary);
    list.push({
      angle: frac * Math.PI * 2 + (randA - 0.5) * 0.24,
      birthT: 0.03 + randB * 0.68,
      lifeMs: 300 + randA * 240,
      radialSpeed: 72 + randB * 160,
      tangentSpeed: (randA - 0.5) * 95,
      size: 2.1 + randB * 2.8,
      color: palettePick,
      spawned: false,
      bornAt: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
    });
  }
  return list;
}

/** 在指定画布上渲染单帧光学冲击波与星尘 */
function renderFxFrame(ctx, state, elapsedMs, progress) {
  const { vw, vh, ox, oy, maxR, profile, particles, fallbackMask } = state;
  ctx.clearRect(0, 0, vw, vh);

  const r = Math.max(0, maxR * progress);
  const tClip = clamp(elapsedMs / CLIP_DURATION_MS, 0, 1);
  const fadeOut = elapsedMs <= CLIP_DURATION_MS * 0.72
    ? 1
    : clamp(1 - (elapsedMs - CLIP_DURATION_MS * 0.72) / (TOTAL_DURATION_MS - CLIP_DURATION_MS * 0.72), 0, 1);

  // 降级模式：无 View Transition 时在前半程绘制半透明主题光幕掩护切换
  if (fallbackMask && fallbackMask.alpha > 0.005) {
    ctx.save();
    const maskGrad = ctx.createRadialGradient(ox, oy, 0, ox, oy, Math.max(40, fallbackMask.radius));
    maskGrad.addColorStop(0, rgba(profile.core, fallbackMask.alpha * 0.42));
    maskGrad.addColorStop(0.65, rgba(profile.primary, fallbackMask.alpha * 0.72));
    maskGrad.addColorStop(1, rgba(profile.outer, fallbackMask.alpha * 0.12));
    ctx.fillStyle = maskGrad;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  // 1. 起爆点星芒脉冲（0 ~ 280ms）
  if (elapsedMs < 280) {
    const bp = clamp(elapsedMs / 280, 0, 1);
    const bEase = evalCubicBezier(0.16, 1, 0.3, 1, bp);
    const burstR = 14 + bEase * 96;
    const burstAlpha = (1 - bp) * (1 - bp);
    ctx.save();
    const bg = ctx.createRadialGradient(ox, oy, 0, ox, oy, burstR);
    bg.addColorStop(0, rgba(profile.core, 0.72 * burstAlpha));
    bg.addColorStop(0.45, rgba(profile.primary, 0.36 * burstAlpha));
    bg.addColorStop(1, rgba(profile.primary, 0));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(ox, oy, burstR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba(profile.core, 0.85 * burstAlpha);
    ctx.lineWidth = Math.max(1, 2.5 * (1 - bp));
    ctx.beginPath();
    ctx.arc(ox, oy, 8 + bEase * 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 2. 波前能量光带 + 棱镜三色色散环
  if (r > 2 && fadeOut > 0.005) {
    const bandW = profile.bandWidth * (0.65 + 0.35 * (1 - tClip * 0.5));
    const innerEdge = Math.max(0, r - bandW);
    const outerEdge = r + bandW * 0.36;
    const rStop = clamp((r - innerEdge) / Math.max(1, outerEdge - innerEdge), 0.1, 0.92);

    ctx.save();
    if (profile.mode !== 'editorial') {
      ctx.globalCompositeOperation = profile.dark ? 'screen' : 'source-over';
    }
    const waveGrad = ctx.createRadialGradient(ox, oy, innerEdge, ox, oy, outerEdge);
    waveGrad.addColorStop(0, rgba(profile.primary, 0));
    waveGrad.addColorStop(Math.max(0.05, rStop - 0.16), rgba(profile.inner, 0.16 * fadeOut));
    waveGrad.addColorStop(rStop, rgba(profile.primary, (profile.mode === 'editorial' ? 0.20 : 0.34) * fadeOut));
    waveGrad.addColorStop(Math.min(0.98, rStop + 0.08), rgba(profile.outer, 0.22 * fadeOut));
    waveGrad.addColorStop(1, rgba(profile.outer, 0));
    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    ctx.arc(ox, oy, outerEdge, 0, Math.PI * 2);
    if (innerEdge > 1) {
      ctx.arc(ox, oy, innerEdge, 0, Math.PI * 2, true);
    }
    ctx.fill();

    const disp = profile.dispersion * (0.45 + 0.55 * (1 - tClip));
    // 外散色环
    ctx.strokeStyle = rgba(profile.outer, 0.72 * fadeOut);
    ctx.lineWidth = Math.max(1, profile.ringWidth * 0.72 * (0.55 + 0.45 * fadeOut));
    ctx.beginPath();
    ctx.arc(ox, oy, r + disp, 0, Math.PI * 2);
    ctx.stroke();

    // 内散主色环
    if (r > disp + 2) {
      ctx.strokeStyle = rgba(profile.primary, 0.80 * fadeOut);
      ctx.lineWidth = Math.max(1, profile.ringWidth * 0.85 * (0.55 + 0.45 * fadeOut));
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(1, r - disp * 0.82), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 核心刀锋高光环（精准咬合 clip-path 半径 r）
    ctx.shadowColor = rgba(profile.primary, 0.72 * fadeOut);
    ctx.shadowBlur = profile.mode === 'brutal' ? 0 : 14 * fadeOut;
    ctx.strokeStyle = rgba(profile.core, (profile.mode === 'editorial' ? 0.78 : 0.96) * fadeOut);
    ctx.lineWidth = Math.max(1.2, profile.ringWidth * (0.52 + 0.48 * fadeOut));
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.stroke();

    // 旋转光学折射炫光弧段（沿冲击波前沿游走的高光弧）
    const arcCount = profile.flareArcs || 0;
    if (arcCount > 0 && r > 18) {
      ctx.lineCap = 'round';
      ctx.shadowColor = rgba(profile.outer, 0.85 * fadeOut);
      ctx.shadowBlur = profile.mode === 'brutal' ? 0 : 18 * fadeOut;
      const spin = tClip * 1.15;
      for (let k = 0; k < arcCount; k++) {
        const a0 = spin + (k * Math.PI * 2) / arcCount;
        const arcSpan = (profile.mode === 'editorial' ? 0.24 : 0.34) * (1 - tClip * 0.28);
        ctx.strokeStyle = rgba(profile.core, (profile.mode === 'editorial' ? 0.68 : 0.92) * fadeOut);
        ctx.lineWidth = Math.max(1.8, profile.ringWidth * 1.45 * fadeOut);
        ctx.beginPath();
        ctx.arc(ox, oy, r, a0, a0 + arcSpan);
        ctx.stroke();
      }
    }

    // 次级余震细环
    if (profile.echoRing && r > 42) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba(profile.inner, 0.40 * fadeOut);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(ox, oy, r * 0.84, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. 波前飞散星尘与速度线
  const dt = Math.max(0.004, Math.min(0.04, (elapsedMs - state.lastElapsed) / 1000));
  state.lastElapsed = elapsedMs;

  ctx.save();
  if (profile.mode !== 'editorial' && profile.mode !== 'brutal') {
    ctx.globalCompositeOperation = profile.dark ? 'lighter' : 'source-over';
  }
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    if (!pt.spawned && tClip >= pt.birthT && r > 12) {
      pt.spawned = true;
      pt.bornAt = elapsedMs;
      const cos = Math.cos(pt.angle);
      const sin = Math.sin(pt.angle);
      pt.x = ox + cos * r;
      pt.y = oy + sin * r;
      pt.vx = cos * pt.radialSpeed - sin * pt.tangentSpeed;
      pt.vy = sin * pt.radialSpeed + cos * pt.tangentSpeed;
    }
    if (!pt.spawned) continue;
    const age = elapsedMs - pt.bornAt;
    if (age < 0 || age > pt.lifeMs) continue;
    const lifeNorm = age / pt.lifeMs;
    const drag = Math.pow(0.08, dt);
    pt.vx *= drag;
    pt.vy *= drag;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;

    const alpha = Math.sin(Math.min(1, lifeNorm * 5) * (Math.PI / 2)) * (1 - lifeNorm) * (1 - lifeNorm * 0.4);
    if (alpha <= 0.01) continue;

    if (profile.particleShape === 'square') {
      const sz = pt.size * (1.2 - lifeNorm * 0.5);
      ctx.fillStyle = rgba(pt.color, alpha * 0.92);
      ctx.fillRect(pt.x - sz / 2, pt.y - sz / 2, sz, sz);
    } else if (profile.particleShape === 'streak') {
      const tailLen = Math.min(20, Math.hypot(pt.vx, pt.vy) * 0.085);
      const spd = Math.hypot(pt.vx, pt.vy) || 1;
      const tx = pt.x - (pt.vx / spd) * tailLen;
      const ty = pt.y - (pt.vy / spd) * tailLen;
      ctx.strokeStyle = rgba(pt.color, alpha * 0.85);
      ctx.lineWidth = Math.max(1, pt.size * 0.65 * (1 - lifeNorm * 0.4));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();

      ctx.fillStyle = rgba(profile.core, alpha * 0.95);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.9, pt.size * 0.42), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = rgba(pt.color, alpha * 0.88);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.9, pt.size * (1 - lifeNorm * 0.45)), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function createFxCanvas(doc, win) {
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

/**
 * 触发全屏主题切换刷新特效。
 * @param {object} options
 * @param {string} options.skinId 目标皮肤 id
 * @param {Event} [options.event] 触发点击事件（用于获取精确起爆坐标）
 * @param {Element} [options.element] 触发按钮元素（键盘触发时回退其中心点）
 * @param {() => boolean} options.apply 真正应用皮肤的同步回调，返回 false 时取消转场
 * @param {Document} [options.doc]
 * @param {Window} [options.win]
 * @returns {boolean} 是否成功启动应用流程
 */
export function runThemeRefreshTransition({
  skinId,
  event = null,
  element = null,
  apply,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  if (typeof apply !== 'function') return false;

  // 若已有进行中的转场，立即安全打断清理，避免叠影或卡死
  if (typeof activeAbort === 'function') {
    try { activeAbort(); } catch (_) { /* ignore */ }
    activeAbort = null;
  }

  // 无障碍减弱动效或非浏览器环境：直接同步切换
  if (!doc || !doc.documentElement || prefersReducedMotion(win)) {
    return !!apply();
  }

  const vw = Math.max(1, (win && win.innerWidth) || doc.documentElement.clientWidth || 1280);
  const vh = Math.max(1, (win && win.innerHeight) || doc.documentElement.clientHeight || 720);
  const origin = resolveTransitionOrigin({ event, element, vw, vh });
  const maxR = computeMaxRadius(origin.x, origin.y, vw, vh);

  // 路径 A：原生 View Transitions API + 独立顶层实时 Canvas 光学冲击波
  if (supportsViewTransition(doc)) {
    ensureVtStyle(doc);
    const { canvas, ctx } = createFxCanvas(doc, win);
    if (!ctx) return !!apply();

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
      const tokens = readLiveThemeTokens(doc);
      const profile = buildThemeFxProfile(skinId, tokens);
      const particles = createParticles(profile.particleCount, profile);
      const fxState = {
        vw,
        vh,
        ox: origin.x,
        oy: origin.y,
        maxR,
        profile,
        particles,
        lastElapsed: 0,
        fallbackMask: null,
      };

      // 用 3 关键帧保持 View Transition 存活至粒子淡出完毕（0 -> CLIP_RATIO 扩张，CLIP_RATIO -> 1 保持满屏让余韵收尾）
      try {
        anim = doc.documentElement.animate(
          [
            { clipPath: `circle(0px at ${origin.x}px ${origin.y}px)`, offset: 0, easing: CSS_EASING },
            { clipPath: `circle(${maxR}px at ${origin.x}px ${origin.y}px)`, offset: CLIP_RATIO },
            { clipPath: `circle(${maxR}px at ${origin.x}px ${origin.y}px)`, offset: 1 },
          ],
          {
            duration: TOTAL_DURATION_MS,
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
        const elapsed = clamp(animTime, 0, TOTAL_DURATION_MS);
        const tClip = clamp(elapsed / CLIP_DURATION_MS, 0, 1);
        const progress = evalCubicBezier(EASE_P1X, EASE_P1Y, EASE_P2X, EASE_P2Y, tClip);
        renderFxFrame(ctx, fxState, elapsed, progress);
        if (elapsed < TOTAL_DURATION_MS) {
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

  // 路径 B：不支持 View Transitions 时降级为全屏光学波幕扫屏切换
  const { canvas, ctx } = createFxCanvas(doc, win);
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

  const initTokens = readLiveThemeTokens(doc);
  let profile = buildThemeFxProfile(skinId, initTokens);
  const particles = createParticles(profile.particleCount, profile);
  const fxState = {
    vw,
    vh,
    ox: origin.x,
    oy: origin.y,
    maxR,
    profile,
    particles,
    lastElapsed: 0,
    fallbackMask: { radius: 0, alpha: 0 },
  };

  const startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const switchAt = Math.round(CLIP_DURATION_MS * 0.45);
  const tick = (now) => {
    if (cleaned) return;
    const elapsed = clamp(now - startTs, 0, TOTAL_DURATION_MS);
    const tClip = clamp(elapsed / CLIP_DURATION_MS, 0, 1);
    const progress = evalCubicBezier(EASE_P1X, EASE_P1Y, EASE_P2X, EASE_P2Y, tClip);
    if (!switched && elapsed >= switchAt) {
      switched = true;
      const ok = !!apply();
      if (!ok) {
        cleanup();
        return;
      }
      profile = buildThemeFxProfile(skinId, readLiveThemeTokens(doc));
      fxState.profile = profile;
    }
    const maskWave = elapsed < switchAt
      ? clamp(elapsed / switchAt, 0, 1)
      : clamp(1 - (elapsed - switchAt) / (TOTAL_DURATION_MS - switchAt), 0, 1);
    fxState.fallbackMask.radius = maxR * Math.min(1, progress * 1.15);
    fxState.fallbackMask.alpha = maskWave * 0.52;
    renderFxFrame(ctx, fxState, elapsed, progress);
    if (elapsed < TOTAL_DURATION_MS) {
      rafId = win.requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };
  rafId = win.requestAnimationFrame(tick);
  return true;
}
