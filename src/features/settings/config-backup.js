/**
 * @file 配置一键导出与恢复（系统设置 JSON 备份 / 还原）
 */
import { BACKGROUND_KEY } from './background.js';
import { SKIN_ORDER_KEY } from './skin-order.js';

export const CONFIG_BACKUP_FORMAT = 'scu-urppp-config';
export const CONFIG_BACKUP_SCHEMA_VERSION = 1;

export const CORE_CONFIG_KEYS = Object.freeze([
  'urppp_theme_v3',
  'urppp_skin_v1',
  'urppp_accent_v1',
  'urppp_accent_presets_v1',
  'urppp_scheme_v1',
  'urppp_theme_follow_system_v1',
  'urppp_follow_use_dynamic_v1',
  'urppp_apple_edge_line_v1',
  'urppp_skin_transition_v1',
  'urppp_brutal_palette_v1',
  'urppp_brutal_active_palette_v1',
  SKIN_ORDER_KEY,
  'urppp_clean_default_v1',
  'urppp_clean_analysis_v1',
  'urppp_clean_size_v1',
  'urppp_auto_update_check_v1',
  'urppp_global_preload_v1',
  'urppp_score_alert_enabled_v1',
  'urppp_schedule_json_format_v1',
  'urppp_schedule_first_monday_v1',
  'urppp_store_sources',
]);

export const PRIVACY_CONFIG_KEYS = Object.freeze([
  'urppp_privacy_v1',
  'urppp_custom_identity_v1',
]);

const ALLOWED_CORE_SET = new Set(CORE_CONFIG_KEYS);
const ALLOWED_PRIVACY_SET = new Set(PRIVACY_CONFIG_KEYS);

const PLUGIN_KEY_BLOCKLIST = /(?:_code|_meta|_ver|_cache|_hash|token|secret|password|passwd|apikey|api_key|cookie|auth)$/i;

export function isExportablePluginKey(key) {
  const k = String(key || '');
  if (!k.startsWith('urppp_plugin_') && !k.startsWith('urppp_lg2_')) return false;
  if (PLUGIN_KEY_BLOCKLIST.test(k)) return false;
  return true;
}

function sanitizeBackgroundForExport(rawVal) {
  if (rawVal == null || rawVal === '') return { value: undefined, omittedVideo: false };
  let parsed = rawVal;
  let wasString = false;
  if (typeof rawVal === 'string') {
    wasString = true;
    try { parsed = JSON.parse(rawVal); } catch (_) { return { value: rawVal, omittedVideo: false }; }
  }
  if (!parsed || typeof parsed !== 'object') return { value: rawVal, omittedVideo: false };
  if (parsed.kind === 'video' && typeof parsed.source === 'string' && parsed.source.startsWith('idb://')) {
    const cleaned = { ...parsed, kind: 'none', source: '', videoName: '' };
    return {
      value: wasString ? JSON.stringify(cleaned) : cleaned,
      omittedVideo: true,
    };
  }
  return { value: rawVal, omittedVideo: false };
}

export function buildConfigBackupPayload({
  gmGet,
  gmList,
  appVersion = '',
  includeBackground = true,
  includePrivacy = false,
  includePlugins = true,
  now = new Date(),
}) {
  const settings = {};
  const pluginSettings = {};
  let omittedVideo = false;

  const readKey = (key) => {
    try { return gmGet(key, undefined); } catch (_) { return undefined; }
  };

  CORE_CONFIG_KEYS.forEach((key) => {
    const val = readKey(key);
    if (val !== undefined) settings[key] = val;
  });

  if (includePrivacy) {
    PRIVACY_CONFIG_KEYS.forEach((key) => {
      const val = readKey(key);
      if (val !== undefined) settings[key] = val;
    });
  }

  if (includeBackground) {
    const rawBg = readKey(BACKGROUND_KEY);
    const sanitized = sanitizeBackgroundForExport(rawBg);
    if (sanitized.value !== undefined) settings[BACKGROUND_KEY] = sanitized.value;
    omittedVideo = sanitized.omittedVideo;
  }

  if (includePlugins && typeof gmList === 'function') {
    let keys = [];
    try { keys = gmList() || []; } catch (_) { keys = []; }
    keys.forEach((key) => {
      if (!isExportablePluginKey(key)) return;
      const val = readKey(key);
      if (val !== undefined && typeof val !== 'function') pluginSettings[key] = val;
    });
  }

  return {
    payload: {
      format: CONFIG_BACKUP_FORMAT,
      schemaVersion: CONFIG_BACKUP_SCHEMA_VERSION,
      appVersion: String(appVersion || ''),
      exportedAt: (now instanceof Date ? now : new Date()).toISOString(),
      includes: {
        background: !!includeBackground,
        privacy: !!includePrivacy,
        plugins: !!includePlugins,
      },
      settings,
      pluginSettings,
    },
    omittedVideo,
    count: Object.keys(settings).length + Object.keys(pluginSettings).length,
  };
}

export function parseConfigBackupText(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text || ''));
  } catch (_) {
    throw new Error('配置文件不是有效的 JSON 格式');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('配置文件结构无效');
  }
  if (parsed.format !== CONFIG_BACKUP_FORMAT) {
    throw new Error('不是 SCU URP++ 配置文件');
  }
  if (Number(parsed.schemaVersion) !== CONFIG_BACKUP_SCHEMA_VERSION) {
    throw new Error('不支持的配置文件版本：' + String(parsed.schemaVersion ?? '未知'));
  }
  if (!parsed.settings || typeof parsed.settings !== 'object' || Array.isArray(parsed.settings)) {
    throw new Error('配置文件缺少 settings 字段');
  }
  return parsed;
}

export function applyConfigBackupPayload(payload, { gmSet }) {
  if (!payload || typeof payload !== 'object') throw new Error('无效的配置数据');
  const settings = payload.settings || {};
  const pluginSettings = (payload.pluginSettings && typeof payload.pluginSettings === 'object' && !Array.isArray(payload.pluginSettings))
    ? payload.pluginSettings
    : {};

  let appliedCore = 0;
  let appliedBackground = false;
  let appliedPrivacy = false;
  let appliedPlugin = 0;

  Object.keys(settings).forEach((key) => {
    const val = settings[key];
    if (val === undefined) return;
    if (ALLOWED_CORE_SET.has(key)) {
      gmSet(key, val);
      appliedCore += 1;
      return;
    }
    if (ALLOWED_PRIVACY_SET.has(key)) {
      gmSet(key, val);
      appliedPrivacy = true;
      return;
    }
    if (key === BACKGROUND_KEY) {
      const sanitized = sanitizeBackgroundForExport(val);
      if (sanitized.value !== undefined) {
        gmSet(BACKGROUND_KEY, sanitized.value);
        appliedBackground = true;
      }
    }
  });

  Object.keys(pluginSettings).forEach((key) => {
    if (!isExportablePluginKey(key)) return;
    const val = pluginSettings[key];
    if (val === undefined) return;
    gmSet(key, val);
    appliedPlugin += 1;
  });

  return {
    appliedCore,
    appliedBackground,
    appliedPrivacy,
    appliedPlugin,
    total: appliedCore + (appliedBackground ? 1 : 0) + (appliedPrivacy ? 1 : 0) + appliedPlugin,
  };
}

export function createConfigBackupController({
  gmGet,
  gmSet,
  gmList,
  appVersion,
  downloadBlob,
  onAfterImport,
  showToast,
}) {
  function setStatus(panel, text, isError) {
    const el = panel && panel.querySelector('#urppp-backup-status');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', !!isError);
  }

  function bind(panel) {
    if (!panel) return;
    const exportBtn = panel.querySelector('#urppp-backup-export');
    const importBtn = panel.querySelector('#urppp-backup-import');
    const fileInput = panel.querySelector('#urppp-backup-file');
    const bgToggle = panel.querySelector('#urppp-backup-inc-bg');
    const privToggle = panel.querySelector('#urppp-backup-inc-privacy');

    let includeBackground = true;
    let includePrivacy = false;

    const syncToggle = (btn, label, on) => {
      if (!btn) return;
      btn.classList.toggle('ac', !!on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = `${label}：${on ? '开' : '关'}`;
    };

    if (bgToggle) {
      syncToggle(bgToggle, '含自定义背景', includeBackground);
      bgToggle.addEventListener('click', () => {
        includeBackground = !includeBackground;
        syncToggle(bgToggle, '含自定义背景', includeBackground);
      });
    }
    if (privToggle) {
      syncToggle(privToggle, '含隐私与身份', includePrivacy);
      privToggle.addEventListener('click', () => {
        includePrivacy = !includePrivacy;
        syncToggle(privToggle, '含隐私与身份', includePrivacy);
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        try {
          const { payload, omittedVideo, count } = buildConfigBackupPayload({
            gmGet,
            gmList,
            appVersion,
            includeBackground,
            includePrivacy,
            includePlugins: true,
          });
          const stamp = new Date().toISOString().slice(0, 10);
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
          downloadBlob(blob, `scu-urppp-config-${stamp}.json`);
          const note = omittedVideo ? '（本地视频背景体积过大，已跳过，需在新设备重新选择）' : '';
          const msg = `已导出 ${count} 项配置${note}`;
          setStatus(panel, msg, false);
          if (typeof showToast === 'function') showToast(msg);
        } catch (err) {
          const msg = '导出失败：' + (err && err.message || String(err));
          setStatus(panel, msg, true);
          if (typeof showToast === 'function') showToast(msg, true);
        }
      });
    }

    if (importBtn && fileInput) {
      importBtn.addEventListener('click', () => {
        fileInput.value = '';
        fileInput.click();
      });
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const payload = parseConfigBackupText(text);
          const result = applyConfigBackupPayload(payload, { gmSet });
          if (typeof onAfterImport === 'function') {
            try { onAfterImport(result); } catch (_) { /* ignore */ }
          }
          const msg = `已恢复 ${result.total} 项配置（部分插件参数刷新页面后生效）`;
          setStatus(panel, msg, false);
          if (typeof showToast === 'function') showToast(msg);
        } catch (err) {
          const msg = '导入失败：' + (err && err.message || String(err));
          setStatus(panel, msg, true);
          if (typeof showToast === 'function') showToast(msg, true);
        }
      });
    }
  }

  return { bind };
}
