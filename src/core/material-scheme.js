/**
 * @file Material You 动态配色方案引擎（HSL 近似 MD3 Tonal Palette）
 */
import { adjust, alpha, hexToRgb, mixHex, normalizeHexColor, parseHex, rgbToHex } from './color.js';

export const DEFAULT_SEED = '#B53434';

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: h * 360, s, l };
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255)
  };
}

function hslHex(h, s, l) {
  const { r, g, b } = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

function seedHsl(hex) {
  const { r, g, b } = hexToRgb(normalizeHexColor(hex) || DEFAULT_SEED);
  const hsl = rgbToHsl(r, g, b);
  // 过灰种子抬一点饱和，避免整套发死
  if (hsl.s < 0.12) hsl.s = 0.18;
  return hsl;
}

// tone：0 黑 → 100 白。浅色表面用绝对饱和度，避免再被 satMul 洗白
function tone(h, s, toneVal) {
  const t = Math.max(0, Math.min(100, toneVal)) / 100;
  const sat = Math.max(0, Math.min(0.95, s));
  return hslHex(h, sat, t);
}

function schemeProfile(id) {
  // surfaceSeed / bgSeed：直接混入种子色的比例（0=白，0.18=明显浅色卡）
  // 只有 paper 保持纯白卡片
  switch (id) {
    case 'paper':
    case 'neutral':
      return {
        chroma: 1.0, secShift: 0, primaryTone: 38,
        whiteCard: true,
        bgSeed: 0.05, surfaceSeed: 0, borderSeed: 0.08
      };
    case 'soft':
      return {
        chroma: 1.0, secShift: 10, primaryTone: 42,
        bgSeed: 0.14, surfaceSeed: 0.16, borderSeed: 0.18
      };
    case 'vibrant':
      return {
        chroma: 1.15, secShift: 14, primaryTone: 36,
        bgSeed: 0.2, surfaceSeed: 0.22, borderSeed: 0.26
      };
    case 'expressive':
      // 双色拼色：卡片 = 主色浅染；背景 = 协调次色浅染（不是随机脏偏色）
      return {
        chroma: 1.08, secShift: 0, primaryTone: 36,
        duo: true,
        bgSeed: 0.12, surfaceSeed: 0.15, borderSeed: 0.18
      };
    case 'tonal':
    default:
      return {
        chroma: 1.0, secShift: 18, primaryTone: 40,
        bgSeed: 0.12, surfaceSeed: 0.13, borderSeed: 0.16
      };
  }
}

// 白底直接掺色：mix=0.15 量级肉眼可见，又不会脏
function tintFromHex(hex, mix) {
  const c = normalizeHexColor(hex) || DEFAULT_SEED;
  const m = Math.max(0, Math.min(0.45, Number(mix) || 0));
  if (m <= 0.001) return '#FFFFFF';
  return mixHex('#FFFFFF', c, m);
}

// 协调次色：固定走「同色相邻色 / 柔和互补」，避免脏黄脏绿
// 红 → 暖杏/浅陶；蓝 → 青灰；绿 → 薄荷；紫 → 藕粉
function companionHue(h) {
  // 分段选和谐偏移，而不是死板 +40°
  if (h < 25 || h >= 345) return (h + 28) % 360;      // 红系 → 暖橙杏
  if (h < 55) return (h + 22) % 360;                  // 橙 → 琥珀
  if (h < 90) return (h + 160) % 360;                 // 黄绿 → 蓝绿对比
  if (h < 160) return (h + 40) % 360;                 // 绿 → 青绿
  if (h < 210) return (h + 35) % 360;                 // 青 → 蓝
  if (h < 265) return (h + 48) % 360;                 // 蓝 → 靛紫
  if (h < 310) return (h + 40) % 360;                 // 紫 → 品红
  return (h + 24) % 360;                              // 品红 → 玫红偏暖
}

function companionColor(seedHex) {
  const seed = normalizeHexColor(seedHex) || DEFAULT_SEED;
  const { h, s } = seedHsl(seed);
  const ch = companionHue(h);
  // 次色饱和略降、明度抬高，浅染时干净
  const sat = Math.min(0.72, Math.max(0.28, s * 0.78));
  return tone(ch, sat, 42);
}

/**
 * 从 seed 生成 light roles
 * - 多数方案：同色相染色
 * - expressive：双色拼色（卡=主色浅染，底=次色浅染）
 */
function buildMaterialSchemeVars(seedHex, schemeId) {
  const seed = normalizeHexColor(seedHex) || DEFAULT_SEED;
  const { h, s } = seedHsl(seed);
  const sid = schemeId || DEFAULT_SCHEME;
  const p = schemeProfile(sid);
  const cs = Math.min(0.92, Math.max(0.35, s * p.chroma));
  const secondaryHex = companionColor(seed);
  const { h: sh } = seedHsl(secondaryHex);

  const primary = tone(h, cs, p.primaryTone);
  const primaryHover = tone(h, cs, Math.max(24, p.primaryTone - 10));
  const primaryContainer = mixHex('#FFFFFF', seed, 0.18);

  let bg;
  let surface;
  let border;
  if (p.whiteCard) {
    bg = mixHex('#F1F5F9', mixHex('#FFFFFF', seed, 0.08), 0.5);
    surface = '#FFFFFF';
    border = '#E5E7EB';
  } else if (p.duo) {
    // 拼色：背景走次色，卡片走主色 —— 预览三块应能分清
    bg = mixHex(tintFromHex(secondaryHex, p.bgSeed + 0.04), '#EEF1F4', 0.1);
    surface = mixHex(tintFromHex(seed, p.surfaceSeed), '#FFFFFF', 0.1);
    border = mixHex('#E5E7EB', secondaryHex, 0.16);
  } else {
    bg = mixHex(tintFromHex(seed, p.bgSeed), '#E8EBEF', 0.12);
    surface = mixHex(tintFromHex(seed, p.surfaceSeed), '#FFFFFF', 0.12);
    border = mixHex('#E5E7EB', seed, Math.max(0.08, p.borderSeed * 0.7));
  }

  const inputBg = p.whiteCard
    ? '#F8FAFC'
    : mixHex(surface, tintFromHex(p.duo ? secondaryHex : seed, Math.max(0.05, (p.surfaceSeed || 0.1) * 0.55)), 0.35);
  const text = tone(h, Math.min(0.45, cs * 0.55), 14);
  const textSecondary = alpha(tone(h, cs * 0.3, 34), 0.88);
  const textMuted = alpha(tone(h, cs * 0.22, 46), 0.76);
  const ring = alpha(primary, 0.18);
  const shadow = '0 4px 12px ' + alpha(primary, 0.1) + ', 0 1px 2px ' + alpha(primary, 0.05);

  return {
    '--bg': bg,
    '--surface': surface,
    '--text': text,
    '--text-secondary': textSecondary,
    '--text-muted': textMuted,
    '--border': border,
    '--border-focus': primary,
    '--input-bg': inputBg,
    '--primary': primary,
    '--primary-hover': primaryHover,
    '--ring': ring,
    '--shadow': shadow,
    '--radius': '18px',
    '--radius-sm': '12px',
    '--primary-container': primaryContainer,
    '--secondary': secondaryHex,
  };
}

function buildSchemePreview(seedHex, schemeId) {
  const v = buildMaterialSchemeVars(seedHex, schemeId);
  return {
    id: schemeId,
    primary: v['--primary'],
    bg: v['--bg'],
    surface: v['--surface'],
    border: v['--border'],
    text: v['--text']
  };
}

export function listSchemePreviews(seedHex, schemeDefs, fallbackSeed) {
  const seed = normalizeHexColor(seedHex) || fallbackSeed;
  return schemeDefs.map((d) => Object.assign({}, d, buildSchemePreview(seed, d.id)));
}


export {
  rgbToHsl,
  hslToRgb,
  hslHex,
  seedHsl,
  tone,
  schemeProfile,
  tintFromHex,
  companionHue,
  companionColor,
  buildMaterialSchemeVars,
  buildSchemePreview,
};
