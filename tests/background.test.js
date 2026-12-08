import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKGROUND_PRESETS,
  VIDEO_IDB_KEY,
  backgroundBlurValue,
  backgroundCssValue,
  backgroundMaskValue,
  isVideoBackground,
  isVideoFile,
  isVideoUrl,
  normalizeBackground,
  normalizeBackgroundUrl,
} from '../src/features/settings/background.js';
import { pruneSvgDefs } from '../src/features/settings/background-presets.js';
import {
  PRESET_MOTION_SPECS,
  computeCanvasDimensions,
  evaluateLayerTransform,
} from '../src/features/settings/background-preset-renderer.js';
import { buildSettingsPanelHtml } from '../src/features/settings/panel-template.js';
import {
  compositeBackgroundColor,
  evaluateBackgroundTone,
  relativeLuminance,
  resolveBackgroundTone,
  resolveGrayscaleInk,
  sampleGridRegionRgb,
} from '../src/features/settings/background-contrast.js';
import { parseCssRgba } from '../src/features/settings/background-text-adapt.js';

test('normalizeBackgroundUrl accepts http(s), protocol-relative and bare hosts', () => {
  assert.equal(normalizeBackgroundUrl('https://a.com/b.jpg'), 'https://a.com/b.jpg');
  assert.equal(normalizeBackgroundUrl('http://a.com/b.jpg'), 'http://a.com/b.jpg');
  assert.equal(normalizeBackgroundUrl('//cdn.a.com/b.jpg'), 'https://cdn.a.com/b.jpg');
  assert.equal(normalizeBackgroundUrl('a.com/b.jpg'), 'https://a.com/b.jpg');
  assert.equal(normalizeBackgroundUrl('data:image/png;base64,AAA'), 'data:image/png;base64,AAA');
});

test('normalizeBackgroundUrl rejects scripts and junk', () => {
  assert.equal(normalizeBackgroundUrl('javascript:alert(1)'), '');
  assert.equal(normalizeBackgroundUrl(''), '');
  assert.equal(normalizeBackgroundUrl('   '), '');
  assert.equal(normalizeBackgroundUrl('随便一段文字'), '');
});

test('normalizeBackground keeps only usable shapes', () => {
  assert.equal(normalizeBackground(null).kind, 'none');
  assert.equal(normalizeBackground({ kind: 'local', value: 'https://a.com/b.jpg' }).kind, 'none');
  assert.equal(normalizeBackground({ kind: 'local', value: 'data:image/webp;base64,AAA' }).kind, 'local');
  assert.equal(normalizeBackground({ kind: 'url', value: 'a.com/b.jpg' }).value, 'https://a.com/b.jpg');
  // 字符串形态（旧存储或手写配置）
  assert.equal(normalizeBackground('{"kind":"url","value":"https://a.com/b.jpg"}').kind, 'url');
});

test('normalizeBackground clamps effect options', () => {
  const bg = normalizeBackground({ kind: 'url', value: 'https://a.com/b.jpg', blur: 999, maskOpacity: 5, maskColor: 'red' });
  assert.equal(bg.blur, 24);
  assert.equal(bg.maskOpacity, 0.85);
  assert.equal(bg.maskColor, '#000000');
  const defaults = normalizeBackground({ kind: 'url', value: 'https://a.com/b.jpg' });
  assert.equal(defaults.blurEnabled, false);
  assert.equal(defaults.maskEnabled, false);
  assert.equal(defaults.darkBoost, false);
});

test('backgroundCssValue quotes the url and escapes quotes', () => {
  assert.equal(backgroundCssValue({ kind: 'none', value: '' }), 'none');
  assert.equal(backgroundCssValue({ kind: 'url', value: 'https://a.com/b.jpg' }), 'url("https://a.com/b.jpg")');
  assert.equal(backgroundCssValue({ kind: 'url', value: 'https://a.com/"x".jpg' }), 'url("https://a.com/\\"x\\".jpg")');
});

test('mask and blur values follow the toggles', () => {
  const off = normalizeBackground({ kind: 'url', value: 'https://a.com/b.jpg', maskEnabled: false, maskOpacity: 0.4 });
  assert.match(backgroundMaskValue(off), /rgba\(0,0,0,0\)/);
  assert.equal(backgroundBlurValue(off), '0px');

  const on = normalizeBackground({ kind: 'url', value: 'https://a.com/b.jpg', maskEnabled: true, maskColor: '#112233', maskOpacity: 0.4, blurEnabled: true, blur: 8 });
  assert.match(backgroundMaskValue(on), /rgba\(17,34,51,0.4\)/);
  assert.equal(backgroundBlurValue(on), '8px');
});

test('isVideoUrl and isVideoFile recognize supported video sources', () => {
  assert.equal(isVideoUrl('https://cdn.example.com/bg.mp4'), true);
  assert.equal(isVideoUrl('https://cdn.example.com/bg.webm?token=abc#t=1'), true);
  assert.equal(isVideoUrl('https://cdn.example.com/bg.MOV'), true);
  assert.equal(isVideoUrl('data:video/mp4;base64,AAAA'), true);
  assert.equal(isVideoUrl('https://cdn.example.com/bg.jpg'), false);
  assert.equal(isVideoFile({ type: 'video/mp4', name: 'clip.bin' }), true);
  assert.equal(isVideoFile({ type: '', name: 'loop.webm' }), true);
  assert.equal(isVideoFile({ type: 'image/png', name: 'pic.png' }), false);
});

test('normalizeBackground supports preset, video-url and local-video', () => {
  assert.equal(BACKGROUND_PRESETS.length, 3);
  const firstId = BACKGROUND_PRESETS[0].id;
  const preset = normalizeBackground({ kind: 'preset', value: firstId });
  assert.equal(preset.kind, 'preset');
  assert.equal(preset.value, firstId);
  assert.match(backgroundCssValue(preset), /^url\("data:image\/svg\+xml;charset=utf-8,/);
  assert.equal(normalizeBackground({ kind: 'preset', value: 'aurora' }).value, 'golden-gate');
  assert.equal(normalizeBackground({ kind: 'preset', value: 'waves' }).value, 'ventura');
  assert.equal(normalizeBackground({ kind: 'preset', value: 'orbs' }).value, 'monterey');
  assert.equal(normalizeBackground({ kind: 'preset', value: 'non-existent' }).kind, 'none');

  const vUrl = normalizeBackground({ kind: 'video-url', value: 'cdn.a.com/loop.mp4' });
  assert.equal(vUrl.kind, 'video-url');
  assert.equal(vUrl.value, 'https://cdn.a.com/loop.mp4');
  assert.equal(isVideoBackground(vUrl), true);
  assert.equal(backgroundCssValue(vUrl), 'none');

  const vLocal = normalizeBackground({ kind: 'local-video', value: VIDEO_IDB_KEY, videoSize: 2048, videoName: 'rain.mp4' });
  assert.equal(vLocal.kind, 'local-video');
  assert.equal(vLocal.videoSize, 2048);
  assert.equal(vLocal.videoName, 'rain.mp4');
  assert.equal(isVideoBackground(vLocal), true);
  assert.equal(normalizeBackground({ kind: 'local-video', value: 'https://a.com/x.mp4' }).kind, 'none');
});

test('settings panel template renders 3 animated SVG presets and video file accept', () => {
  const html = buildSettingsPanelHtml({ logoData: '', repositoryUrl: 'https://example.com', version: '2.1.0' });
  const presetMatches = html.match(/class="urppp-bg-preset"/g) || [];
  assert.equal(presetMatches.length, 3);
  assert.match(html, /accept="image\/\*,video\/mp4,video\/webm/);
  for (const preset of BACKGROUND_PRESETS) {
    assert.ok(Array.isArray(preset.layers) && preset.layers.length >= 4);
    assert.doesNotMatch(preset.svg, /<filter\b/);
    assert.doesNotMatch(preset.svg, /<animate(?:Transform)?\b/);
    assert.ok(preset.thumbUrl && preset.thumbUrl.startsWith('data:image/svg+xml;charset=utf-8,'));
    const motionLayers = preset.layers.filter((layer) => layer.role === 'motion');
    assert.ok(motionLayers.length >= 3);
    for (const layer of motionLayers) {
      assert.ok(layer.anim && layer.dataUrl.startsWith('data:image/svg+xml;charset=utf-8,'));
      assert.doesNotMatch(decodeURIComponent(layer.dataUrl), /<(?:filter|animate|animateTransform)\b/);
    }
  }
  assert.match(html, /id="urppp-bg-auto-text"/);
});

test('background contrast composites mask/darkBoost and uses hysteresis', () => {
  assert.equal(normalizeBackground({ kind: 'url', value: 'https://a.com/b.jpg' }).autoTextColor, true);
  assert.equal(normalizeBackground({ kind: 'url', value: 'https://a.com/b.jpg', autoTextColor: false }).autoTextColor, false);

  assert.ok(relativeLuminance({ r: 255, g: 255, b: 255 }) > 0.99);
  assert.ok(relativeLuminance({ r: 0, g: 0, b: 0 }) < 0.01);

  // 白底加 70% 黑色遮罩后应判为深底（需要浅色字）
  const whiteRgb = { r: 245, g: 245, b: 245 };
  const masked = compositeBackgroundColor(whiteRgb, { maskEnabled: true, maskColor: '#000000', maskOpacity: 0.7, darkBoost: false }, false);
  assert.ok(masked.r < 90);
  assert.equal(evaluateBackgroundTone(whiteRgb, { maskEnabled: false, darkBoost: false }, false, ''), 'light');
  assert.equal(evaluateBackgroundTone(whiteRgb, { maskEnabled: true, maskColor: '#000000', maskOpacity: 0.7, darkBoost: false }, false, ''), 'dark');

  // 中间亮度的迟滞带 [0.27, 0.33] 维持上一次判定，防止动态背景反复闪烁
  assert.equal(resolveBackgroundTone(0.30, 'dark'), 'dark');
  assert.equal(resolveBackgroundTone(0.30, 'light'), 'light');
  assert.equal(resolveBackgroundTone(0.20, 'light'), 'dark');
  assert.equal(resolveBackgroundTone(0.45, 'dark'), 'light');
});

test('regional grayscale ink differentiates brightness zones and parses modern CSS colors', () => {
  // 6 档灰阶字色随局部亮度分级变化
  const d0 = resolveGrayscaleInk(0.02, '');
  const d1 = resolveGrayscaleInk(0.10, '');
  const d2 = resolveGrayscaleInk(0.22, '');
  const l2 = resolveGrayscaleInk(0.40, '');
  const l1 = resolveGrayscaleInk(0.65, '');
  const l0 = resolveGrayscaleInk(0.90, '');
  assert.equal(d0.tier, 'dark-0');
  assert.equal(d1.tier, 'dark-1');
  assert.equal(d2.tier, 'dark-2');
  assert.equal(l2.tier, 'light-2');
  assert.equal(l1.tier, 'light-1');
  assert.equal(l0.tier, 'light-0');
  assert.notEqual(d0.primary, d2.primary);
  assert.notEqual(l2.primary, l0.primary);
  assert.equal(resolveGrayscaleInk(0.30, 'dark-2').polarity, 'dark');
  assert.equal(resolveGrayscaleInk(0.30, 'light-2').polarity, 'light');

  // 构造左暗右亮的双区网格，验证同一页面不同区域读出不同亮度
  const w = 8;
  const h = 4;
  const data = new Uint8ClampedArray(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 3;
      const v = x < w / 2 ? 20 : 240;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
    }
  }
  const grid = { width: w, height: h, aspect: 2, data, avgRgb: { r: 130, g: 130, b: 130 } };
  const vp = { width: 1000, height: 500 };
  const leftRgb = sampleGridRegionRgb(grid, { left: 40, top: 40, width: 200, height: 60 }, vp);
  const rightRgb = sampleGridRegionRgb(grid, { left: 720, top: 40, width: 200, height: 60 }, vp);
  assert.ok(leftRgb.r < 30);
  assert.ok(rightRgb.r > 230);
  assert.equal(resolveGrayscaleInk(relativeLuminance(leftRgb), '').polarity, 'dark');
  assert.equal(resolveGrayscaleInk(relativeLuminance(rightRgb), '').polarity, 'light');

  // parseCssRgba 需正确识别 color-mix 输出的 color(srgb ...) 及透明色
  assert.equal(parseCssRgba('rgba(0, 0, 0, 0)').a, 0);
  assert.equal(parseCssRgba('transparent').a, 0);
  assert.equal(parseCssRgba('rgb(28, 28, 28)').a, 1);
  const srgbOpaque = parseCssRgba('color(srgb 0.94 0.93 0.91)');
  assert.equal(srgbOpaque.a, 1);
  assert.ok(srgbOpaque.r > 230);
  const srgbAlpha = parseCssRgba('color(srgb 0.2 0.4 0.8 / 0.15)');
  assert.ok(Math.abs(srgbAlpha.a - 0.15) < 0.001);
});

test('preset defs pruning and single-canvas motion math stay accurate', () => {
  const sampleDefs = `
    <linearGradient id="used-a"><stop offset="0%" stop-color="#000"/></linearGradient>
    <radialGradient id="unused-b"><stop offset="0%" stop-color="#fff"/></radialGradient>
  `;
  const pruned = pruneSvgDefs(sampleDefs, '<rect fill="url(#used-a)"/>');
  assert.match(pruned, /id="used-a"/);
  assert.doesNotMatch(pruned, /id="unused-b"/);

  for (const preset of BACKGROUND_PRESETS) {
    for (const layer of preset.layers) {
      if (layer.role === 'motion') {
        assert.ok(PRESET_MOTION_SPECS[layer.anim], 'missing motion spec for ' + layer.anim);
      }
      const raw = decodeURIComponent(layer.dataUrl.slice('data:image/svg+xml;charset=utf-8,'.length));
      // 验证裁剪后每层不会携带未被引用的渐变定义
      const defIds = [...raw.matchAll(/<(?:linear|radial)Gradient\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
      for (const id of defIds) {
        assert.ok(raw.includes(`url(#${id})`), `unreferenced def ${id} in ${preset.id}`);
      }
    }
  }

  // 漂移曲线：0 / 周期末回原点，半周期达峰值
  const d0 = evaluateLayerTransform('urpppBgDriftA', 0, 12000);
  const dHalf = evaluateLayerTransform('urpppBgDriftA', 6000, 12000);
  const dEnd = evaluateLayerTransform('urpppBgDriftA', 12000, 12000);
  assert.ok(Math.abs(d0.dx) < 1e-6 && Math.abs(dEnd.dx) < 1e-6);
  assert.ok(Math.abs(dHalf.dx - (-0.044)) < 1e-6 && Math.abs(dHalf.dy - 0.036) < 1e-6);

  // 花萼摆动：到达正负拐点并回归 0
  const sPeak1 = evaluateLayerTransform('urpppBgSwayB', 4200, 10000);
  const sPeak2 = evaluateLayerTransform('urpppBgSwayB', 7600, 10000);
  assert.ok(Math.abs(sPeak1.deg - 4.8) < 1e-6);
  assert.ok(Math.abs(sPeak2.deg - (-2.6)) < 1e-6);

  // 画布分辨率上限：锐利模式桌面 <= 1920、移动 <= 960，开启背景模糊自动减半
  const desk = computeCanvasDimensions(1710, 984, false, 2, false);
  assert.equal(desk.width, 1920);
  assert.ok(desk.height >= 1095 && desk.height <= 1115);
  const deskBlur = computeCanvasDimensions(1710, 984, false, 2, true);
  assert.equal(deskBlur.width, 960);
  const mob = computeCanvasDimensions(390, 844, true, 3, false);
  assert.equal(mob.height, 960);
  assert.ok(mob.width >= 435 && mob.width <= 455);
});
