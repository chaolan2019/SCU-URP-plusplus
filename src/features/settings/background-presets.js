/**
 * @file 内置动态 SVG 背景预设（占位版，后续可按审阅结果逐一替换）。
 *
 * 每个预设均为独立可自驱动的 SMIL 动画 SVG（通过 data:image/svg+xml 直接给 CSS
 * background-image 使用，兼容普通页、清爽模式 clip-path 动画及模糊/遮罩叠加）。
 */

function toSvgDataUrl(svg) {
  const compact = String(svg).replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(compact);
}

const RAW_PRESETS = [
  {
    id: 'aurora',
    name: '极光占位',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0b1530"/>
          <stop offset="52%" stop-color="#122b4f"/>
          <stop offset="100%" stop-color="#0d1e38"/>
        </linearGradient>
        <radialGradient id="g1" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity=".72"/>
          <stop offset="55%" stop-color="#2563eb" stop-opacity=".28"/>
          <stop offset="100%" stop-color="#2563eb" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="g2" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#34d399" stop-opacity=".62"/>
          <stop offset="58%" stop-color="#0d9488" stop-opacity=".22"/>
          <stop offset="100%" stop-color="#0d9488" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="g3" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#818cf8" stop-opacity=".58"/>
          <stop offset="60%" stop-color="#6366f1" stop-opacity=".18"/>
          <stop offset="100%" stop-color="#6366f1" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="720" fill="url(#bg1)"/>
      <ellipse cx="320" cy="240" rx="460" ry="260" fill="url(#g1)">
        <animate attributeName="cx" values="280;560;280" dur="18s" repeatCount="indefinite"/>
        <animate attributeName="cy" values="220;340;220" dur="14s" repeatCount="indefinite"/>
      </ellipse>
      <ellipse cx="860" cy="420" rx="500" ry="280" fill="url(#g2)">
        <animate attributeName="cx" values="900;620;900" dur="22s" repeatCount="indefinite"/>
        <animate attributeName="cy" values="460;280;460" dur="16s" repeatCount="indefinite"/>
      </ellipse>
      <ellipse cx="640" cy="180" rx="420" ry="240" fill="url(#g3)">
        <animate attributeName="cx" values="680;420;680" dur="20s" repeatCount="indefinite"/>
        <animate attributeName="cy" values="170;420;170" dur="17s" repeatCount="indefinite"/>
      </ellipse>
    </svg>`,
  },
  {
    id: 'waves',
    name: '流波占位',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="wb" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#dbeafe"/>
          <stop offset="50%" stop-color="#e0f2fe"/>
          <stop offset="100%" stop-color="#ede9fe"/>
        </linearGradient>
        <linearGradient id="w1" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity=".46"/>
          <stop offset="100%" stop-color="#6366f1" stop-opacity=".42"/>
        </linearGradient>
        <linearGradient id="w2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#22d3ee" stop-opacity=".36"/>
          <stop offset="100%" stop-color="#818cf8" stop-opacity=".34"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="720" fill="url(#wb)"/>
      <g>
        <path d="M-200,420 C120,300 420,540 760,400 C1020,290 1240,460 1500,380 L1500,760 L-200,760 Z" fill="url(#w1)">
          <animateTransform attributeName="transform" type="translate" values="0,0;-140,18;0,0" dur="14s" repeatCount="indefinite"/>
        </path>
        <path d="M-240,500 C100,400 460,600 840,470 C1120,370 1320,540 1560,460 L1560,760 L-240,760 Z" fill="url(#w2)">
          <animateTransform attributeName="transform" type="translate" values="0,0;130,-16;0,0" dur="19s" repeatCount="indefinite"/>
        </path>
      </g>
    </svg>`,
  },
  {
    id: 'orbs',
    name: '光晕占位',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="ob" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#171928"/>
          <stop offset="55%" stop-color="#1f2544"/>
          <stop offset="100%" stop-color="#2c1f3a"/>
        </linearGradient>
        <radialGradient id="o1" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fb923c" stop-opacity=".82"/>
          <stop offset="60%" stop-color="#f43f5e" stop-opacity=".28"/>
          <stop offset="100%" stop-color="#f43f5e" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="o2" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#60a5fa" stop-opacity=".78"/>
          <stop offset="62%" stop-color="#3b82f6" stop-opacity=".24"/>
          <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="o3" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#c084fc" stop-opacity=".68"/>
          <stop offset="65%" stop-color="#9333ea" stop-opacity=".18"/>
          <stop offset="100%" stop-color="#9333ea" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="720" fill="url(#ob)"/>
      <circle cx="320" cy="480" r="320" fill="url(#o1)">
        <animate attributeName="cx" values="280;500;280" dur="16s" repeatCount="indefinite"/>
        <animate attributeName="cy" values="500;340;500" dur="13s" repeatCount="indefinite"/>
      </circle>
      <circle cx="880" cy="240" r="340" fill="url(#o2)">
        <animate attributeName="cx" values="920;680;920" dur="21s" repeatCount="indefinite"/>
        <animate attributeName="cy" values="220;420;220" dur="15s" repeatCount="indefinite"/>
      </circle>
      <circle cx="620" cy="360" r="280" fill="url(#o3)">
        <animate attributeName="r" values="260;330;260" dur="12s" repeatCount="indefinite"/>
        <animate attributeName="cx" values="560;720;560" dur="19s" repeatCount="indefinite"/>
      </circle>
    </svg>`,
  },
];

export const BACKGROUND_PRESETS = RAW_PRESETS.map((item) => ({
  id: item.id,
  name: item.name,
  svg: item.svg,
  dataUrl: toSvgDataUrl(item.svg),
}));

export function getBackgroundPreset(id) {
  const key = String(id || '').trim();
  return BACKGROUND_PRESETS.find((item) => item.id === key) || null;
}
