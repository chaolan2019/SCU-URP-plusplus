// Projects a resolved theme/settings snapshot onto settings panel controls.

export function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return { h: 0, s: 56, l: 46 };
  const num = parseInt(m[1], 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(h, s, l) {
  const hh = (((Number(h) || 0) % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, Number(s) || 0)) / 100;
  const ll = Math.max(0, Math.min(100, Number(l) || 0)) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) { r = c; g = x; }
  else if (hh < 120) { r = x; g = c; }
  else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; }
  else if (hh < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return ('#' + toHex(r) + toHex(g) + toHex(b)).toUpperCase();
}

export function hexToHsv(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return { h: 0, s: 71, v: 71 };
  const num = parseInt(m[1], 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 100),
    v: Math.round(max * 100),
  };
}

export function hsvToHex(h, s, v) {
  const hh = (((Number(h) || 0) % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, Number(s) || 0)) / 100;
  const vv = Math.max(0, Math.min(100, Number(v) || 0)) / 100;
  const c = vv * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vv - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) { r = c; g = x; }
  else if (hh < 120) { r = x; g = c; }
  else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; }
  else if (hh < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return ('#' + toHex(r) + toHex(g) + toHex(b)).toUpperCase();
}

export function syncColorStudio(panel, hex, hsvOverride) {
  if (!panel || !hex) return;
  const hsv = hsvOverride || hexToHsv(hex);
  const h = Math.round((((Number(hsv.h) || 0) % 360) + 360) % 360);
  const s = Math.max(0, Math.min(100, Math.round(Number(hsv.s) || 0)));
  const v = Math.max(0, Math.min(100, Math.round(Number(hsv.v) || 0)));
  const studio = panel.querySelector('#urppp-color-studio');
  if (studio && studio.style && typeof studio.style.setProperty === 'function') {
    studio.style.setProperty('--urppp-hue', String(h));
    studio.style.setProperty('--urppp-seed-preview', hex);
    studio.style.setProperty('--urppp-sv-x', s + '%');
    studio.style.setProperty('--urppp-sv-y', (100 - v) + '%');
  }
  const hueRange = panel.querySelector('#urppp-set-hue');
  if (hueRange) hueRange.value = String(h);
}

export function syncThemeSettingsControls(panel, state) {
  const {
    seed,
    currentTheme,
    followSystem,
    skinId,
    darkSupported,
    dynamicSupported,
    fixedPalettes,
    followUseDynamic,
    cleanDefault,
    cleanAnalysis,
    appleEdge,
    autoUpdate,
    globalPreload,
    scoreAlert,
    skinTransition = true,
    modeAvailability,
  } = state;
  const colorInput = panel.querySelector('#urppp-set-color');
  const hexInput = panel.querySelector('#urppp-set-hex');
  if (colorInput) colorInput.value = seed;
  if (hexInput) hexInput.value = seed;
  syncColorStudio(panel, seed);

  panel.querySelectorAll('.urppp-set-mode').forEach((button) => {
    const theme = button.dataset.theme;
    const available = modeAvailability[theme] !== false;
    const active = !followSystem && theme === currentTheme && available;
    button.disabled = !available;
    button.classList.toggle('ac', active);
    button.classList.toggle('urppp-dyn-disabled', !available);
    button.setAttribute('aria-disabled', available ? 'false' : 'true');
    if (!available) {
      button.title = theme === 'dark'
        ? '当前界面风格不支持暗色模式'
        : '当前界面风格不支持动态配色';
    } else {
      button.removeAttribute('title');
    }
  });

  const followButton = panel.querySelector('#urppp-set-follow');
  if (followButton) {
    followButton.disabled = !darkSupported;
    followButton.classList.toggle('ac', followSystem && darkSupported);
    followButton.classList.toggle('urppp-dyn-disabled', !darkSupported);
    followButton.setAttribute('aria-pressed', followSystem && darkSupported ? 'true' : 'false');
    followButton.textContent = followSystem && darkSupported ? '跟随系统：开' : '跟随系统：关';
    followButton.title = darkSupported ? '' : '当前界面风格不支持暗色模式';
  }

  const dynamicFollowButton = panel.querySelector('#urppp-set-follow-dynamic');
  if (dynamicFollowButton) {
    dynamicFollowButton.classList.toggle('ac', followUseDynamic && dynamicSupported);
    dynamicFollowButton.setAttribute('aria-pressed', followUseDynamic && dynamicSupported ? 'true' : 'false');
    dynamicFollowButton.textContent = followUseDynamic ? '浅色用动态配色：开' : '浅色用动态配色：关';
    dynamicFollowButton.disabled = !followSystem || !dynamicSupported;
    dynamicFollowButton.classList.toggle('urppp-dyn-disabled', !dynamicSupported);
    dynamicFollowButton.style.opacity = !dynamicSupported ? '0.5' : (followSystem ? '1' : '0.5');
    dynamicFollowButton.title = dynamicSupported ? '' : '当前界面风格不支持动态配色';
  }

  const dynamicSection = panel.querySelector('#urppp-set-dynamic');
  if (dynamicSection) {
    // 不支持动态配色的主题：整体隐藏动态配色 section（不再划线禁用）
    dynamicSection.style.display = dynamicSupported ? '' : 'none';
    dynamicSection.style.opacity = '1';
    dynamicSection.classList.toggle('urppp-dyn-disabled', false);
    dynamicSection.querySelectorAll('button, input, .urppp-set-scheme, .urppp-set-swatch').forEach((element) => {
      element.disabled = false;
      element.classList.toggle('urppp-dyn-disabled', false);
    });
    dynamicSection.querySelectorAll('h3, .urppp-set-tip, label').forEach((element) => {
      element.classList.toggle('urppp-dyn-disabled', false);
    });
  }

  const brutalSection = panel.querySelector('#urppp-set-brutal');
  if (brutalSection) brutalSection.style.display = fixedPalettes ? '' : 'none';

  const cleanDefaultButton = panel.querySelector('#urppp-set-clean-default');
  if (cleanDefaultButton) {
    cleanDefaultButton.classList.toggle('ac', cleanDefault);
    cleanDefaultButton.setAttribute('aria-pressed', cleanDefault ? 'true' : 'false');
    cleanDefaultButton.textContent = cleanDefault ? '默认进入清爽模式：开' : '默认进入清爽模式：关';
  }

  const cleanAnalysisButton = panel.querySelector('#urppp-set-clean-analysis');
  if (cleanAnalysisButton) {
    const direct = cleanAnalysis === 'direct';
    cleanAnalysisButton.classList.toggle('ac', direct);
    cleanAnalysisButton.setAttribute('aria-pressed', direct ? 'true' : 'false');
    cleanAnalysisButton.textContent = direct ? '清爽成绩分析展示：直接显示' : '清爽成绩分析展示：选项卡';
  }

  const appleEdgeButton = panel.querySelector('#urppp-set-apple-edge');
  const appleEdgeTip = panel.querySelector('#urppp-set-apple-edge-tip');
  if (appleEdgeButton) {
    const appleSkin = skinId === 'apple';
    appleEdgeButton.style.display = appleSkin ? '' : 'none';
    appleEdgeButton.hidden = !appleSkin;
    if (appleEdgeTip) appleEdgeTip.style.display = appleSkin ? '' : 'none';
    if (appleSkin) {
      appleEdgeButton.classList.toggle('ac', appleEdge);
      appleEdgeButton.setAttribute('aria-pressed', appleEdge ? 'true' : 'false');
      appleEdgeButton.textContent = appleEdge ? '类Apple边缘线条：开' : '类Apple边缘线条：关';
    }
  }

  const autoUpdateButton = panel.querySelector('#urppp-set-auto-update');
  if (autoUpdateButton) {
    autoUpdateButton.classList.toggle('ac', autoUpdate);
    autoUpdateButton.setAttribute('aria-pressed', autoUpdate ? 'true' : 'false');
    autoUpdateButton.textContent = autoUpdate ? '自动检测更新：开' : '自动检测更新：关';
  }
  const preloadButton = panel.querySelector('#urppp-set-global-preload');
  if (preloadButton) {
    preloadButton.classList.toggle('ac', globalPreload);
    preloadButton.setAttribute('aria-pressed', globalPreload ? 'true' : 'false');
    preloadButton.textContent = globalPreload ? '全局预加载：开' : '全局预加载：关';
  }
  const scoreAlertButton = panel.querySelector('#urppp-set-score-alert-toggle');
  if (scoreAlertButton) {
    const on = !!scoreAlert;
    scoreAlertButton.classList.toggle('ac', on);
    scoreAlertButton.setAttribute('aria-pressed', on ? 'true' : 'false');
    scoreAlertButton.textContent = on ? '新出分变动提示：开' : '新出分变动提示：关';
  }
  const skinTransitionButton = panel.querySelector('#urppp-set-skin-transition');
  if (skinTransitionButton) {
    const on = skinTransition !== false;
    skinTransitionButton.classList.toggle('ac', on);
    skinTransitionButton.setAttribute('aria-pressed', on ? 'true' : 'false');
    skinTransitionButton.textContent = on ? '主题切换水波动画：开' : '主题切换水波动画：关';
  }
}
