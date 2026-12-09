// Theme settings commands with theme algorithms and persistence injected by the entry adapter.
import { hexToHsv, hsvToHex, syncColorStudio } from './theme-settings.js';

export function createThemeSettingsController(options) {
  const {
    document,
    theme,
    preferences,
    accent,
    syncPanel,
  } = options;

  function applyAccentTheme() {
    if (theme.getFollowSystem()) theme.apply(theme.resolveFollowTheme(), { system: true });
    else theme.apply('scu-red', { manual: true });
  }

  function renderSchemeChoices(panel, seed) {
    const schemes = panel.querySelector('#urppp-set-schemes');
    if (!schemes) return;
    const currentScheme = accent.getScheme();
    schemes.innerHTML = '';
    accent.listSchemePreviews(seed).forEach((item) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'urppp-set-scheme' + (item.id === currentScheme ? ' ac' : '');
      card.innerHTML = [
        '<div class="urppp-set-scheme-preview">',
        '  <span style="background:' + item.bg + '"></span>',
        '  <span style="background:' + item.surface + ';border-color:' + item.border + '"></span>',
        '  <span style="background:' + item.primary + '"></span>',
        '</div>',
        '<div class="urppp-set-scheme-meta">',
        '  <strong>' + item.name + '</strong>',
        '  <em>' + item.desc + '</em>',
        '</div>',
      ].join('');
      card.addEventListener('click', () => {
        accent.setAccent(seed);
        accent.setScheme(item.id);
        applyAccentTheme();
        syncPanel();
      });
      schemes.appendChild(card);
    });
  }

  function bind(panel) {
    panel.querySelectorAll('.urppp-set-mode').forEach((button) => {
      button.addEventListener('click', () => {
        if (!theme.isModeAvailable(button.dataset.theme)) return;
        theme.apply(button.dataset.theme, { manual: true });
        syncPanel();
      });
    });

    const followButton = panel.querySelector('#urppp-set-follow');
    if (followButton) followButton.addEventListener('click', () => {
      if (!theme.supportsDark()) return;
      const next = !theme.getFollowSystem();
      theme.setFollowSystem(next);
      if (next) theme.apply(theme.resolveFollowTheme(), { system: true });
      else theme.apply(theme.getCurrent(), { manual: true });
      syncPanel();
      theme.syncNavbar();
    });

    const dynamicFollowButton = panel.querySelector('#urppp-set-follow-dynamic');
    if (dynamicFollowButton) dynamicFollowButton.addEventListener('click', () => {
      if (!theme.supportsDynamic()) return;
      if (!theme.getFollowSystem()) {
        theme.setFollowSystem(true);
        theme.setFollowDynamic(true);
      } else {
        theme.setFollowDynamic(!theme.getFollowDynamic());
      }
      theme.apply(theme.resolveFollowTheme(), { system: true });
      syncPanel();
      theme.syncNavbar();
    });

    const cleanDefaultButton = panel.querySelector('#urppp-set-clean-default');
    if (cleanDefaultButton) cleanDefaultButton.addEventListener('click', () => {
      preferences.setCleanDefault(!preferences.getCleanDefault());
      syncPanel();
    });

    const cleanAnalysisButton = panel.querySelector('#urppp-set-clean-analysis');
    if (cleanAnalysisButton) cleanAnalysisButton.addEventListener('click', () => {
      const direct = preferences.getCleanAnalysis() === 'direct';
      preferences.setCleanAnalysis(direct ? 'tab' : 'direct');
      syncPanel();
    });

    const appleEdgeButton = panel.querySelector('#urppp-set-apple-edge');
    if (appleEdgeButton) appleEdgeButton.addEventListener('click', () => {
      preferences.setAppleEdge(!preferences.getAppleEdge());
      try { preferences.applySkin(); } catch (_) {}
      syncPanel();
    });

    const autoUpdateButton = panel.querySelector('#urppp-set-auto-update');
    if (autoUpdateButton) autoUpdateButton.addEventListener('click', () => {
      preferences.setAutoUpdate(!preferences.getAutoUpdate());
      syncPanel();
    });

    const preloadButton = panel.querySelector('#urppp-set-global-preload');
    if (preloadButton) preloadButton.addEventListener('click', () => {
      preferences.setGlobalPreload(!preferences.getGlobalPreload());
      syncPanel();
    });

    const scoreAlertButton = panel.querySelector('#urppp-set-score-alert-toggle');
    if (scoreAlertButton && typeof preferences.setScoreAlert === 'function') {
      scoreAlertButton.addEventListener('click', () => {
        preferences.setScoreAlert(!preferences.getScoreAlert());
        syncPanel();
      });
    }

    const skinTransitionButton = panel.querySelector('#urppp-set-skin-transition');
    if (skinTransitionButton && typeof preferences.setSkinTransition === 'function') {
      skinTransitionButton.addEventListener('click', () => {
        preferences.setSkinTransition(!preferences.getSkinTransition());
        syncPanel();
      });
    }

    const checkUpdateButton = panel.querySelector('#urppp-set-check-update');
    if (checkUpdateButton && !checkUpdateButton.__urpppBound) {
      checkUpdateButton.__urpppBound = true;
      checkUpdateButton.addEventListener('click', () => { preferences.checkUpdates(); });
    }

    const colorInput = panel.querySelector('#urppp-set-color');
    const hexInput = panel.querySelector('#urppp-set-hex');
    if (!colorInput || !hexInput) return;

    let currentHsv = hexToHsv(colorInput.value || hexInput.value || '#B53434');

    const previewColor = (rawHex, hsvKeep) => {
      const normalized = accent.normalize(rawHex);
      if (!normalized) return '';
      colorInput.value = normalized;
      hexInput.value = normalized;
      currentHsv = hsvKeep || hexToHsv(normalized);
      syncColorStudio(panel, normalized, currentHsv);
      renderSchemeChoices(panel, normalized);
      return normalized;
    };

    colorInput.addEventListener('input', () => {
      const upper = String(colorInput.value || '').toUpperCase();
      hexInput.value = upper;
      const normalized = accent.normalize(upper);
      if (normalized) {
        currentHsv = hexToHsv(normalized);
        syncColorStudio(panel, normalized, currentHsv);
      }
    });
    hexInput.addEventListener('input', () => {
      const normalized = accent.normalize(hexInput.value);
      if (normalized) {
        colorInput.value = normalized;
        currentHsv = hexToHsv(normalized);
        syncColorStudio(panel, normalized, currentHsv);
        renderSchemeChoices(panel, normalized);
      }
    });
    hexInput.addEventListener('change', () => {
      const color = accent.normalize(hexInput.value);
      if (color) previewColor(color);
    });

    const tuneButton = panel.querySelector('#urppp-set-tune');
    const popover = panel.querySelector('#urppp-color-popover');
    if (tuneButton && popover) {
      tuneButton.addEventListener('click', () => {
        const nextOpen = !!popover.hidden;
        popover.hidden = !nextOpen;
        tuneButton.classList.toggle('ac', nextOpen);
        tuneButton.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        if (nextOpen) {
          const seed = accent.normalize(hexInput.value) || accent.normalize(colorInput.value);
          if (seed) {
            currentHsv = hexToHsv(seed);
            syncColorStudio(panel, seed, currentHsv);
          }
        }
      });
    }

    const hueRange = panel.querySelector('#urppp-set-hue');
    if (hueRange) {
      hueRange.addEventListener('input', () => {
        const h = Number(hueRange.value) || 0;
        const nextHsv = { h, s: Math.max(12, currentHsv.s), v: Math.max(20, currentHsv.v) };
        previewColor(hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v), nextHsv);
      });
    }

    const svPad = panel.querySelector('#urppp-sv-pad');
    if (svPad) {
      let dragging = false;
      const pickFromEvent = (ev) => {
        if (!svPad.getBoundingClientRect) return;
        const rect = svPad.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const s = Math.max(0, Math.min(100, Math.round(((ev.clientX - rect.left) / rect.width) * 100)));
        const v = Math.max(0, Math.min(100, Math.round((1 - (ev.clientY - rect.top) / rect.height) * 100)));
        const h = hueRange ? (Number(hueRange.value) || currentHsv.h) : currentHsv.h;
        const nextHsv = { h, s, v };
        previewColor(hsvToHex(h, s, v), nextHsv);
      };
      svPad.addEventListener('pointerdown', (ev) => {
        dragging = true;
        try { svPad.setPointerCapture(ev.pointerId); } catch (_) {}
        pickFromEvent(ev);
      });
      svPad.addEventListener('pointermove', (ev) => {
        if (!dragging) return;
        pickFromEvent(ev);
      });
      const stopDrag = () => { dragging = false; };
      svPad.addEventListener('pointerup', stopDrag);
      svPad.addEventListener('pointercancel', stopDrag);
    }

    const generateButton = panel.querySelector('#urppp-set-gen');
    if (generateButton) generateButton.addEventListener('click', () => {
      const color = accent.normalize(hexInput.value) || colorInput.value;
      if (!color) return;
      accent.setAccent(accent.normalize(color));
      applyAccentTheme();
      syncPanel();
    });

    const saveButton = panel.querySelector('#urppp-set-save');
    if (saveButton) saveButton.addEventListener('click', () => {
      const color = accent.normalize(hexInput.value) || colorInput.value;
      if (!color) return;
      accent.savePreset(color);
      accent.setAccent(accent.normalize(color));
      applyAccentTheme();
      syncPanel();
    });

    colorInput.addEventListener('change', () => {
      const color = accent.normalize(colorInput.value);
      if (!color) return;
      hexInput.value = color;
      currentHsv = hexToHsv(color);
      syncColorStudio(panel, color, currentHsv);
      renderSchemeChoices(panel, color);
    });
  }

  return { bind, renderSchemeChoices };
}
