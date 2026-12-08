/**
 * @file 内置 Apple 风格动态 SVG 背景预设（预烘焙低分位图单画布合成版）。
 *
 * 每款预设拆分为静止底图与 4 个无滤镜、无 SMIL 的独立静态矢量图层，各层仅保留
 * 实际引用的渐变定义。运行时由 background-preset-renderer 一次性把各层 SVG 光栅化
 * 为低分辨率 GPU ImageBitmap，再合批到唯一 1 张不透明 <canvas> 上按受控帧率输出，
 * 避免多全屏矢量瓦片叠加、高倍 overdraw 与运行期 SVG 重复计算。
 */

function toSvgDataUrl(svg) {
  const compact = String(svg).replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(compact);
}

/** 按图层实际引用的 url(#id) 裁剪渐变定义，减少无用解析与脚本产物体积 */
export function pruneSvgDefs(defs, body) {
  const rawDefs = String(defs || '');
  const rawBody = String(body || '');
  const used = new Set();
  const refRe = /url\(#([^)\s'"]+)\)/g;
  let m;
  while ((m = refRe.exec(rawBody)) !== null) used.add(m[1]);
  if (!used.size) return '';
  const kept = [];
  const blockRe = /<(linearGradient|radialGradient)\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/\1>/g;
  while ((m = blockRe.exec(rawDefs)) !== null) {
    if (used.has(m[2])) kept.push(m[0]);
  }
  return kept.join('');
}

function wrapSvg(defs, body, width = 1200, height = 720) {
  const trimmedDefs = pruneSvgDefs(defs, body);
  const defsBlock = trimmedDefs ? `<defs>${trimmedDefs}</defs>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice">${defsBlock}${body}</svg>`;
}

function buildLayeredPreset({ id, name, defs, base, layers }) {
  const fullSvg = wrapSvg(defs, base + layers.map((l) => l.body).join(''), 1200, 720);
  const staticUrl = toSvgDataUrl(fullSvg);
  const builtLayers = [
    {
      role: 'base',
      dataUrl: toSvgDataUrl(wrapSvg(defs, base, 1200, 720)),
      anim: '',
      dur: '',
      origin: '50% 50%',
    },
    ...layers.map((layer) => ({
      role: 'motion',
      dataUrl: toSvgDataUrl(wrapSvg(defs, layer.body, 1200, 720)),
      anim: layer.anim,
      dur: layer.dur,
      origin: layer.origin || '50% 50%',
    })),
  ];
  return {
    id,
    name,
    svg: fullSvg,
    dataUrl: staticUrl,
    thumbUrl: staticUrl,
    layers: builtLayers,
  };
}

const RAW_PRESETS = [
  buildLayeredPreset({
    id: 'golden-gate',
    name: '流光折纸',
    defs: `
      <linearGradient id="gg-base" x1="25%" y1="0%" x2="88%" y2="85%">
        <stop offset="0%" stop-color="#3c3532"/>
        <stop offset="38%" stop-color="#5d544f"/>
        <stop offset="72%" stop-color="#cfc5ba"/>
        <stop offset="100%" stop-color="#f3eee7"/>
      </linearGradient>
      <linearGradient id="gg-corridor" x1="8%" y1="92%" x2="96%" y2="8%">
        <stop offset="0%" stop-color="#5d4c3e"/>
        <stop offset="28%" stop-color="#a79480"/>
        <stop offset="60%" stop-color="#dcd2c7"/>
        <stop offset="88%" stop-color="#f1ebe3"/>
        <stop offset="100%" stop-color="#faf7f2"/>
      </linearGradient>
      <linearGradient id="gg-f2" x1="18%" y1="36%" x2="80%" y2="16%">
        <stop offset="0%" stop-color="#524434"/>
        <stop offset="30%" stop-color="#8b7860"/>
        <stop offset="62%" stop-color="#d2c3ad"/>
        <stop offset="86%" stop-color="#eee4d5"/>
        <stop offset="100%" stop-color="#f8f3ea"/>
      </linearGradient>
      <radialGradient id="gg-f2-ao" cx="38%" cy="42%" r="54%">
        <stop offset="0%" stop-color="#403324" stop-opacity="0.54"/>
        <stop offset="56%" stop-color="#7c684f" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#fff8ee" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="gg-f3" x1="2%" y1="54%" x2="46%" y2="16%">
        <stop offset="0%" stop-color="#a88b5a"/>
        <stop offset="28%" stop-color="#866f4d"/>
        <stop offset="58%" stop-color="#c3ad8c"/>
        <stop offset="84%" stop-color="#e7dcc9"/>
        <stop offset="100%" stop-color="#f5efe4"/>
      </linearGradient>
      <radialGradient id="gg-f3-ao" cx="12%" cy="32%" r="48%">
        <stop offset="0%" stop-color="#4c3d28" stop-opacity="0.56"/>
        <stop offset="58%" stop-color="#88704e" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#fff7ea" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="gg-f4" x1="30%" y1="70%" x2="96%" y2="16%">
        <stop offset="0%" stop-color="#3c3a4c"/>
        <stop offset="32%" stop-color="#606378"/>
        <stop offset="64%" stop-color="#a7aebf"/>
        <stop offset="88%" stop-color="#dce0e9"/>
        <stop offset="100%" stop-color="#f4f6f9"/>
      </linearGradient>
      <radialGradient id="gg-f4-depth" cx="46%" cy="78%" r="48%">
        <stop offset="0%" stop-color="#2c293c" stop-opacity="0.58"/>
        <stop offset="56%" stop-color="#52556d" stop-opacity="0.2"/>
        <stop offset="100%" stop-color="#eef2f8" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="gg-f5" x1="66%" y1="76%" x2="100%" y2="30%">
        <stop offset="0%" stop-color="#58687e"/>
        <stop offset="34%" stop-color="#879ab1"/>
        <stop offset="68%" stop-color="#cfd7e2"/>
        <stop offset="92%" stop-color="#eef1f5"/>
        <stop offset="100%" stop-color="#fafbfd"/>
      </linearGradient>
      <radialGradient id="gg-f5-blue" cx="84%" cy="92%" r="44%">
        <stop offset="0%" stop-color="#5a7494" stop-opacity="0.55"/>
        <stop offset="54%" stop-color="#8ba0ba" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="gg-rim-warm" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#d4c5b0" stop-opacity="0.45"/>
        <stop offset="46%" stop-color="#fffdf9" stop-opacity="0.92"/>
        <stop offset="84%" stop-color="#f5ede0" stop-opacity="0.86"/>
        <stop offset="100%" stop-color="#d2c7b8" stop-opacity="0.3"/>
      </linearGradient>
      <linearGradient id="gg-rim-cool" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#8792a8" stop-opacity="0.35"/>
        <stop offset="44%" stop-color="#eef3fa" stop-opacity="0.86"/>
        <stop offset="80%" stop-color="#ffffff" stop-opacity="0.94"/>
        <stop offset="100%" stop-color="#cfd6e3" stop-opacity="0.4"/>
      </linearGradient>
    `,
    base: `
      <rect width="1200" height="720" fill="url(#gg-base)"/>
      <path d="M-160,880 C110,490 520,365 895,220 C1065,152 1210,55 1380,-110 L1380,880 Z" fill="url(#gg-corridor)"/>
    `,
    layers: [
      {
        anim: 'urpppBgDriftA',
        dur: '12s',
        body: `
          <g transform="translate(14,20)" fill="none" stroke="#2c2116">
            <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150" stroke-width="64" opacity="0.022"/>
            <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150" stroke-width="50" opacity="0.028"/>
            <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150" stroke-width="38" opacity="0.032"/>
            <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150" stroke-width="26" opacity="0.038"/>
            <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150" stroke-width="16" opacity="0.046"/>
            <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150" stroke-width="8" opacity="0.06"/>
          </g>
          <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150 L-220,-150 Z" fill="url(#gg-f2)"/>
          <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150 L-220,-150 Z" fill="url(#gg-f2-ao)"/>
          <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150" fill="none" stroke="#fff9ef" stroke-width="9" opacity="0.12"/>
          <path d="M-140,920 C12,542 178,392 474,296 C726,214 892,178 880,90 C868,12 748,-48 560,-150" fill="none" stroke="url(#gg-rim-warm)" stroke-width="2.6"/>
        `,
      },
      {
        anim: 'urpppBgDriftB',
        dur: '10.5s',
        body: `
          <g transform="translate(14,18)" fill="none" stroke="#2c2116">
            <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150" stroke-width="60" opacity="0.022"/>
            <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150" stroke-width="46" opacity="0.028"/>
            <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150" stroke-width="34" opacity="0.032"/>
            <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150" stroke-width="22" opacity="0.038"/>
            <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150" stroke-width="12" opacity="0.05"/>
            <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150" stroke-width="6" opacity="0.06"/>
          </g>
          <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150 L-220,-150 Z" fill="url(#gg-f3)"/>
          <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150 L-220,-150 Z" fill="url(#gg-f3-ao)"/>
          <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150" fill="none" stroke="#fffaf0" stroke-width="8.5" opacity="0.13"/>
          <path d="M-130,920 C4,532 142,396 296,282 C412,194 456,122 435,54 C416,-12 318,-56 185,-150" fill="none" stroke="url(#gg-rim-warm)" stroke-width="2.6"/>
        `,
      },
      {
        anim: 'urpppBgDriftC',
        dur: '13s',
        body: `
          <g transform="translate(-12,16)" fill="none" stroke="#181c2b">
            <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140" stroke-width="58" opacity="0.022"/>
            <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140" stroke-width="44" opacity="0.028"/>
            <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140" stroke-width="30" opacity="0.034"/>
            <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140" stroke-width="18" opacity="0.044"/>
            <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140" stroke-width="8" opacity="0.058"/>
          </g>
          <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140 L1420,920 Z" fill="url(#gg-f4)"/>
          <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140 L1420,920 Z" fill="url(#gg-f4-depth)"/>
          <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140" fill="none" stroke="#ffffff" stroke-width="8" opacity="0.12"/>
          <path d="M352,920 C362,568 486,442 746,320 C966,218 1155,115 1420,-140" fill="none" stroke="url(#gg-rim-cool)" stroke-width="2.5"/>
        `,
      },
      {
        anim: 'urpppBgDriftD',
        dur: '14s',
        body: `
          <g transform="translate(-10,14)" fill="none" stroke="#181c2b">
            <path d="M802,920 C800,564 886,416 1036,244 C1140,126 1245,25 1420,-140" stroke-width="52" opacity="0.022"/>
            <path d="M802,920 C800,564 886,416 1036,244 C1140,126 1245,25 1420,-140" stroke-width="36" opacity="0.03"/>
            <path d="M802,920 C800,564 886,416 1036,244 C1140,126 1245,25 1420,-140" stroke-width="22" opacity="0.04"/>
            <path d="M802,920 C800,564 886,416 1036,244 C1140,126 1245,25 1420,-140" stroke-width="10" opacity="0.056"/>
          </g>
          <path d="M802,920 C800,564 886,416 1036,244 C1140,126 1245,25 1420,-140 L1420,920 Z" fill="url(#gg-f5)"/>
          <path d="M802,920 C800,564 886,416 1036,244 C1140,126 1245,25 1420,-140 L1420,920 Z" fill="url(#gg-f5-blue)"/>
          <path d="M802,920 C800,564 886,416 1036,244 C1140,126 1245,25 1420,-140" fill="none" stroke="#ffffff" stroke-width="7.5" opacity="0.13"/>
          <path d="M802,920 C800,564 886,416 1036,244 C1140,126 1245,25 1420,-140" fill="none" stroke="url(#gg-rim-cool)" stroke-width="2.4"/>
        `,
      },
    ],
  }),

  buildLayeredPreset({
    id: 'ventura',
    name: '晴空花萼',
    defs: `
      <linearGradient id="vn-sky" x1="18%" y1="0%" x2="82%" y2="100%">
        <stop offset="0%" stop-color="#87d2fa"/>
        <stop offset="44%" stop-color="#489ee8"/>
        <stop offset="100%" stop-color="#195ec1"/>
      </linearGradient>
      <radialGradient id="vn-sky-bokeh" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#1f69c8" stop-opacity="0.72"/>
        <stop offset="52%" stop-color="#1b61be" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#1b61be" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="vn-sky-low" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#144ba8" stop-opacity="0.75"/>
        <stop offset="58%" stop-color="#1752b0" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#1752b0" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="vn-sun-halo" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff4a8" stop-opacity="0.46"/>
        <stop offset="56%" stop-color="#ffcf66" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#ffcf66" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="vn-p0" x1="16%" y1="4%" x2="78%" y2="96%">
        <stop offset="0%" stop-color="#fff49a"/>
        <stop offset="44%" stop-color="#ffc147"/>
        <stop offset="100%" stop-color="#eb6d20"/>
      </linearGradient>
      <linearGradient id="vn-p1" x1="36%" y1="4%" x2="64%" y2="96%">
        <stop offset="0%" stop-color="#fff594"/>
        <stop offset="22%" stop-color="#ffc849"/>
        <stop offset="56%" stop-color="#f68724"/>
        <stop offset="84%" stop-color="#cf4013"/>
        <stop offset="100%" stop-color="#98220a"/>
      </linearGradient>
      <radialGradient id="vn-p1-core" cx="56%" cy="72%" r="46%">
        <stop offset="0%" stop-color="#8c1a08" stop-opacity="0.86"/>
        <stop offset="52%" stop-color="#d23f14" stop-opacity="0.44"/>
        <stop offset="100%" stop-color="#ffaa2b" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="vn-p2" x1="12%" y1="12%" x2="82%" y2="92%">
        <stop offset="0%" stop-color="#ffda68"/>
        <stop offset="30%" stop-color="#fa9f33"/>
        <stop offset="64%" stop-color="#e85820"/>
        <stop offset="100%" stop-color="#be2b12"/>
      </linearGradient>
      <linearGradient id="vn-p3" x1="14%" y1="12%" x2="72%" y2="96%">
        <stop offset="0%" stop-color="#ffe174"/>
        <stop offset="38%" stop-color="#f8902a"/>
        <stop offset="76%" stop-color="#dc4a1a"/>
        <stop offset="100%" stop-color="#b22a12"/>
      </linearGradient>
      <linearGradient id="vn-p4" x1="0%" y1="16%" x2="88%" y2="94%">
        <stop offset="0%" stop-color="#ffe582"/>
        <stop offset="34%" stop-color="#fba138"/>
        <stop offset="76%" stop-color="#e55a22"/>
        <stop offset="100%" stop-color="#c63717"/>
      </linearGradient>
      <linearGradient id="vn-p5" x1="72%" y1="6%" x2="26%" y2="96%">
        <stop offset="0%" stop-color="#ffdd6e"/>
        <stop offset="30%" stop-color="#f9a035"/>
        <stop offset="68%" stop-color="#e3561e"/>
        <stop offset="100%" stop-color="#b32910"/>
      </linearGradient>
      <linearGradient id="vn-p6" x1="76%" y1="14%" x2="28%" y2="95%">
        <stop offset="0%" stop-color="#ffbf4b"/>
        <stop offset="44%" stop-color="#e96a25"/>
        <stop offset="100%" stop-color="#c43815"/>
      </linearGradient>
      <linearGradient id="vn-rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fffbe4" stop-opacity="0.72"/>
        <stop offset="48%" stop-color="#ffd57a" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="#f26b29" stop-opacity="0.06"/>
      </linearGradient>
    `,
    base: `
      <rect width="1200" height="720" fill="url(#vn-sky)"/>
      <ellipse cx="990" cy="140" rx="420" ry="320" fill="url(#vn-sky-bokeh)"/>
      <ellipse cx="90" cy="660" rx="380" ry="320" fill="url(#vn-sky-low)"/>
      <ellipse cx="560" cy="260" rx="520" ry="260" fill="url(#vn-sun-halo)"/>
    `,
    layers: [
      {
        anim: 'urpppBgSwayA',
        dur: '11s',
        origin: '52% 122%',
        body: `
          <path d="M-200,220 C70,152 248,162 415,288 C525,370 570,585 520,960 L418,960 C355,635 190,475 -200,432 Z" fill="url(#vn-p0)"/>
          <path d="M72,292 C182,152 405,64 626,86 C835,106 995,216 1042,412 C1075,588 1005,775 860,960 L435,960 C325,638 182,458 72,292 Z" fill="url(#vn-p1)"/>
          <path d="M72,292 C182,152 405,64 626,86 C835,106 995,216 1042,412 C1075,588 1005,775 860,960 L435,960 C325,638 182,458 72,292 Z" fill="url(#vn-p1-core)"/>
        `,
      },
      {
        anim: 'urpppBgSwayB',
        dur: '10.2s',
        origin: '50% 122%',
        body: `
          <g transform="translate(2,8)" fill="none" stroke="#7c1905" stroke-linecap="butt">
            <path d="M138,242 C178,296 265,342 298,358 C520,464 795,570 842,960" stroke-width="44" opacity="0.026"/>
            <path d="M138,242 C178,296 265,342 298,358 C520,464 795,570 842,960" stroke-width="28" opacity="0.036"/>
            <path d="M138,242 C178,296 265,342 298,358 C520,464 795,570 842,960" stroke-width="15" opacity="0.052"/>
            <path d="M138,242 C178,296 265,342 298,358 C520,464 795,570 842,960" stroke-width="6" opacity="0.07"/>
          </g>
          <path d="M128,218 C96,252 174,300 298,358 C520,464 795,570 842,960 L470,960 C412,632 288,424 128,218 Z" fill="url(#vn-p2)"/>
          <path d="M128,218 C96,252 174,300 298,358 C520,464 795,570 842,960" fill="none" stroke="url(#vn-rim)" stroke-width="1.6"/>
        `,
      },
      {
        anim: 'urpppBgSwayC',
        dur: '11.8s',
        origin: '42% 124%',
        body: `
          <g transform="translate(2,10)" fill="none" stroke="#7c1905">
            <path d="M-200,322 C105,405 315,515 478,638 C550,694 595,775 620,960" stroke-width="42" opacity="0.05"/>
            <path d="M-200,322 C105,405 315,515 478,638 C550,694 595,775 620,960" stroke-width="20" opacity="0.09"/>
          </g>
          <path d="M-200,322 C105,405 315,515 478,638 C550,694 595,775 620,960 L378,960 C318,642 195,512 -200,432 Z" fill="url(#vn-p3)"/>
          <path d="M-200,322 C105,405 315,515 478,638 C550,694 595,775 620,960" fill="none" stroke="url(#vn-rim)" stroke-width="1.4"/>
          <g transform="translate(2,10)" fill="none" stroke="#6a1604">
            <path d="M-200,372 C275,498 418,652 452,960" stroke-width="38" opacity="0.05"/>
            <path d="M-200,372 C275,498 418,652 452,960" stroke-width="18" opacity="0.09"/>
          </g>
          <path d="M-200,412 C110,498 292,612 372,960 L452,960 C418,652 275,498 -200,372 Z" fill="url(#vn-p4)"/>
          <path d="M-200,372 C275,498 418,652 452,960" fill="none" stroke="url(#vn-rim)" stroke-width="1.4"/>
        `,
      },
      {
        anim: 'urpppBgSwayD',
        dur: '10.6s',
        origin: '66% 124%',
        body: `
          <g transform="translate(-8,10)" fill="none" stroke="#7c1905">
            <path d="M768,960 C852,555 992,310 1420,-40" stroke-width="46" opacity="0.05"/>
            <path d="M768,960 C852,555 992,310 1420,-40" stroke-width="22" opacity="0.09"/>
            <path d="M768,960 C852,555 992,310 1420,-40" stroke-width="10" opacity="0.11"/>
          </g>
          <path d="M768,960 C852,555 992,310 1420,-40 L1420,960 Z" fill="url(#vn-p5)"/>
          <path d="M768,960 C852,555 992,310 1420,-40" fill="none" stroke="url(#vn-rim)" stroke-width="1.8"/>
          <g transform="translate(-6,10)" fill="none" stroke="#7c1905">
            <path d="M872,960 C955,602 1072,462 1420,235" stroke-width="40" opacity="0.05"/>
            <path d="M872,960 C955,602 1072,462 1420,235" stroke-width="18" opacity="0.09"/>
          </g>
          <path d="M872,960 C955,602 1072,462 1420,235 L1420,960 Z" fill="url(#vn-p6)"/>
          <path d="M872,960 C955,602 1072,462 1420,235" fill="none" stroke="url(#vn-rim)" stroke-width="1.5"/>
        `,
      },
    ],
  }),

  buildLayeredPreset({
    id: 'monterey',
    name: '暮峡层岚',
    defs: `
      <linearGradient id="mn-sky" x1="48%" y1="0%" x2="52%" y2="100%">
        <stop offset="0%" stop-color="#191c3a"/>
        <stop offset="38%" stop-color="#2c2552"/>
        <stop offset="72%" stop-color="#4e2a6d"/>
        <stop offset="100%" stop-color="#6e2e82"/>
      </linearGradient>
      <radialGradient id="mn-valley-glow" cx="56%" cy="52%" r="48%">
        <stop offset="0%" stop-color="#f7b4d0" stop-opacity="0.72"/>
        <stop offset="36%" stop-color="#d25bc0" stop-opacity="0.44"/>
        <stop offset="74%" stop-color="#6a2296" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#1b1442" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="mn-mist-floor" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#e37bd6" stop-opacity="0.42"/>
        <stop offset="56%" stop-color="#8728d6" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#221066" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="mn-far-1" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#585082" stop-opacity="0.42"/>
        <stop offset="65%" stop-color="#3c2864" stop-opacity="0.54"/>
        <stop offset="100%" stop-color="#2b194f" stop-opacity="0.08"/>
      </linearGradient>
      <linearGradient id="mn-far-2" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#83599c" stop-opacity="0.48"/>
        <stop offset="68%" stop-color="#53237a" stop-opacity="0.68"/>
        <stop offset="100%" stop-color="#35155e" stop-opacity="0.12"/>
      </linearGradient>
      <linearGradient id="mn-r1" x1="20%" y1="12%" x2="88%" y2="88%">
        <stop offset="0%" stop-color="#eab6cd" stop-opacity="0.52"/>
        <stop offset="55%" stop-color="#bc68a4" stop-opacity="0.74"/>
        <stop offset="100%" stop-color="#6e2685" stop-opacity="0.9"/>
      </linearGradient>
      <linearGradient id="mn-r2" x1="16%" y1="14%" x2="90%" y2="86%">
        <stop offset="0%" stop-color="#e593bd" stop-opacity="0.68"/>
        <stop offset="56%" stop-color="#ab45a8" stop-opacity="0.86"/>
        <stop offset="100%" stop-color="#5d1b8e" stop-opacity="0.96"/>
      </linearGradient>
      <linearGradient id="mn-r3" x1="18%" y1="16%" x2="92%" y2="90%">
        <stop offset="0%" stop-color="#d46cb1" stop-opacity="0.82"/>
        <stop offset="56%" stop-color="#8d27b5" stop-opacity="0.94"/>
        <stop offset="100%" stop-color="#4b1291"/>
      </linearGradient>
      <linearGradient id="mn-r4" x1="24%" y1="18%" x2="94%" y2="94%">
        <stop offset="0%" stop-color="#b442be" stop-opacity="0.88"/>
        <stop offset="58%" stop-color="#6d17c2" stop-opacity="0.96"/>
        <stop offset="100%" stop-color="#38108f"/>
      </linearGradient>
      <linearGradient id="mn-l1" x1="0%" y1="0%" x2="72%" y2="100%">
        <stop offset="0%" stop-color="#e38297"/>
        <stop offset="46%" stop-color="#cb47a1"/>
        <stop offset="100%" stop-color="#891dbc"/>
      </linearGradient>
      <linearGradient id="mn-l2" x1="0%" y1="8%" x2="78%" y2="96%">
        <stop offset="0%" stop-color="#d546a8"/>
        <stop offset="50%" stop-color="#a220c4"/>
        <stop offset="100%" stop-color="#6813c2"/>
      </linearGradient>
      <linearGradient id="mn-l3" x1="0%" y1="14%" x2="84%" y2="95%">
        <stop offset="0%" stop-color="#b626c4"/>
        <stop offset="52%" stop-color="#7c15cc"/>
        <stop offset="100%" stop-color="#4e10ba"/>
      </linearGradient>
      <linearGradient id="mn-l4" x1="0%" y1="22%" x2="90%" y2="92%">
        <stop offset="0%" stop-color="#8c17c9"/>
        <stop offset="52%" stop-color="#5811c0"/>
        <stop offset="100%" stop-color="#35119b"/>
      </linearGradient>
      <linearGradient id="mn-l5" x1="0%" y1="30%" x2="94%" y2="92%">
        <stop offset="0%" stop-color="#5d13bd"/>
        <stop offset="54%" stop-color="#381296"/>
        <stop offset="100%" stop-color="#21136e"/>
      </linearGradient>
      <linearGradient id="mn-l6" x1="0%" y1="40%" x2="96%" y2="96%">
        <stop offset="0%" stop-color="#33148a"/>
        <stop offset="56%" stop-color="#1d1261"/>
        <stop offset="100%" stop-color="#11103e"/>
      </linearGradient>
      <linearGradient id="mn-l7" x1="0%" y1="48%" x2="92%" y2="100%">
        <stop offset="0%" stop-color="#1b1254"/>
        <stop offset="56%" stop-color="#100e39"/>
        <stop offset="100%" stop-color="#080921"/>
      </linearGradient>
    `,
    base: `
      <rect width="1200" height="720" fill="url(#mn-sky)"/>
      <path d="M80,260 C235,195 295,128 378,108 C452,90 508,58 592,72 C682,86 742,148 825,168 C905,186 968,142 1140,185 L1140,680 L80,680 Z" fill="url(#mn-far-1)"/>
      <path d="M160,345 C310,270 368,225 432,174 C495,124 548,158 612,218 C672,275 735,282 818,248 C895,216 965,162 1160,152 L1160,700 L160,700 Z" fill="url(#mn-far-2)"/>
      <ellipse cx="660" cy="395" rx="460" ry="275" fill="url(#mn-valley-glow)"/>
    `,
    layers: [
      {
        anim: 'urpppBgDriftR',
        dur: '12s',
        body: `
          <path d="M478,510 C535,412 588,332 645,252 C698,178 755,172 812,112 C868,54 918,8 1020,-100 L1460,-100 L1460,860 L478,860 Z" fill="url(#mn-r1)"/>
          <path d="M525,532 C605,445 678,365 738,278 C796,192 865,165 928,108 C992,50 1095,22 1460,-80 L1460,860 L525,860 Z" fill="url(#mn-r2)"/>
          <path d="M548,552 C645,505 735,432 820,342 C898,260 952,202 1032,162 C1105,126 1215,88 1460,22 L1460,880 L548,880 Z" fill="url(#mn-r3)"/>
          <path d="M590,565 C712,532 835,485 955,398 C1055,326 1185,252 1460,170 L1460,880 L590,880 Z" fill="url(#mn-r4)"/>
        `,
      },
      {
        anim: 'urpppBgDriftL1',
        dur: '13.5s',
        body: `
          <ellipse cx="760" cy="525" rx="460" ry="135" fill="url(#mn-mist-floor)"/>
          <path d="M-200,14 C25,68 95,88 158,125 C215,158 258,205 318,242 C382,282 435,332 492,402 C552,476 625,516 742,505 C872,492 985,436 1112,382 C1195,346 1315,308 1460,278 L1460,920 L-200,920 Z" fill="url(#mn-l1)"/>
          <path d="M-200,64 C38,126 115,152 182,196 C248,238 308,274 378,336 C446,396 508,468 602,508 C712,554 848,522 982,468 C1105,418 1265,368 1460,334 L1460,920 L-200,920 Z" fill="url(#mn-l2)"/>
          <path d="M-200,156 C48,206 135,232 225,286 C308,336 375,396 462,455 C558,520 658,554 795,546 C945,536 1135,466 1460,414 L1460,920 L-200,920 Z" fill="url(#mn-l3)"/>
        `,
      },
      {
        anim: 'urpppBgDriftL2',
        dur: '11s',
        body: `
          <path d="M-200,260 C58,312 162,332 272,382 C382,432 478,498 598,546 C725,596 878,582 1035,545 C1165,516 1300,488 1460,470 L1460,920 L-200,920 Z" fill="url(#mn-l4)"/>
          <path d="M-200,356 C72,406 188,425 322,478 C452,530 568,582 718,604 C888,628 1115,584 1460,530 L1460,920 L-200,920 Z" fill="url(#mn-l5)"/>
        `,
      },
      {
        anim: 'urpppBgDriftL3',
        dur: '9.5s',
        body: `
          <path d="M-200,454 C95,505 225,535 375,588 C525,642 688,668 872,658 C1065,648 1245,614 1460,588 L1460,940 L-200,940 Z" fill="url(#mn-l6)"/>
          <path d="M-200,540 C112,586 268,626 438,674 C605,720 792,732 1005,712 C1155,698 1300,678 1460,664 L1460,960 L-200,960 Z" fill="url(#mn-l7)"/>
        `,
      },
    ],
  }),
];

const LEGACY_PRESET_ALIAS = Object.freeze({
  aurora: 'golden-gate',
  waves: 'ventura',
  orbs: 'monterey',
});

export const BACKGROUND_PRESETS = RAW_PRESETS;

export function getBackgroundPreset(id) {
  const raw = String(id || '').trim();
  const key = LEGACY_PRESET_ALIAS[raw] || raw;
  return BACKGROUND_PRESETS.find((item) => item.id === key) || null;
}
