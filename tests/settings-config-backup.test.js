import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG_BACKUP_FORMAT,
  CONFIG_BACKUP_SCHEMA_VERSION,
  buildConfigBackupPayload,
  parseConfigBackupText,
  applyConfigBackupPayload,
  isExportablePluginKey,
} from '../src/features/settings/config-backup.js';
import { BACKGROUND_KEY } from '../src/features/settings/background.js';

test('config backup exports whitelisted core, background, optional privacy, and safe plugin keys', () => {
  const store = new Map([
    ['urppp_theme_v3', 'dark'],
    ['urppp_skin_v1', 'liquid-glass'],
    ['urppp_skin_order', '["liquid-glass","apple"]'],
    ['urppp_privacy_v1', '{"hideName":true}'],
    [BACKGROUND_KEY, JSON.stringify({ kind: 'preset', presetId: 'aurora', opacity: 1 })],
    ['urppp_lg2_mode', 'lite'],
    ['urppp_plugin_assist_auto_eval', true],
    ['urppp_plugin_assist_code', '(() => {})()'],
    ['urppp_plugin_agent_api_key', 'sk-secret'],
    ['urppp_catalog_cache', '[]'],
  ]);
  const gmGet = (k, d) => (store.has(k) ? store.get(k) : d);
  const gmList = () => Array.from(store.keys());

  const withoutPrivacy = buildConfigBackupPayload({
    gmGet,
    gmList,
    appVersion: '2.2.0',
    includeBackground: true,
    includePrivacy: false,
    includePlugins: true,
    now: new Date('2026-12-08T15:00:00Z'),
  });
  assert.equal(withoutPrivacy.payload.format, CONFIG_BACKUP_FORMAT);
  assert.equal(withoutPrivacy.payload.schemaVersion, CONFIG_BACKUP_SCHEMA_VERSION);
  assert.equal(withoutPrivacy.payload.settings.urppp_theme_v3, 'dark');
  assert.equal(withoutPrivacy.payload.settings.urppp_skin_v1, 'liquid-glass');
  assert.equal(withoutPrivacy.payload.settings.urppp_privacy_v1, undefined);
  assert.equal(withoutPrivacy.payload.settings.urppp_catalog_cache, undefined);
  assert.ok(withoutPrivacy.payload.settings[BACKGROUND_KEY]);
  assert.equal(withoutPrivacy.payload.pluginSettings.urppp_lg2_mode, 'lite');
  assert.equal(withoutPrivacy.payload.pluginSettings.urppp_plugin_assist_auto_eval, true);
  assert.equal(withoutPrivacy.payload.pluginSettings.urppp_plugin_assist_code, undefined);
  assert.equal(withoutPrivacy.payload.pluginSettings.urppp_plugin_agent_api_key, undefined);
  assert.equal(withoutPrivacy.omittedVideo, false);

  const withPrivacy = buildConfigBackupPayload({
    gmGet,
    gmList,
    includeBackground: false,
    includePrivacy: true,
    includePlugins: false,
  });
  assert.equal(withPrivacy.payload.settings.urppp_privacy_v1, '{"hideName":true}');
  assert.equal(withPrivacy.payload.settings[BACKGROUND_KEY], undefined);
  assert.deepEqual(withPrivacy.payload.pluginSettings, {});
});

test('config backup strips idb local video background and flags omittedVideo', () => {
  const store = new Map([
    [BACKGROUND_KEY, JSON.stringify({ kind: 'video', source: 'idb://custom-video', videoName: 'bg.mp4', opacity: 0.9 })],
  ]);
  const { payload, omittedVideo } = buildConfigBackupPayload({
    gmGet: (k, d) => (store.has(k) ? store.get(k) : d),
    gmList: () => Array.from(store.keys()),
    includeBackground: true,
  });
  assert.equal(omittedVideo, true);
  const bg = JSON.parse(payload.settings[BACKGROUND_KEY]);
  assert.equal(bg.kind, 'none');
  assert.equal(bg.source, '');
});

test('config restore validates format and blocks unsafe keys from untrusted JSON', () => {
  assert.throws(() => parseConfigBackupText('not json'), /JSON/);
  assert.throws(() => parseConfigBackupText('{"format":"other","schemaVersion":1,"settings":{}}'), /不是 SCU URP\+\+/);
  assert.throws(() => parseConfigBackupText('{"format":"scu-urppp-config","schemaVersion":99,"settings":{}}'), /不支持/);

  const parsed = parseConfigBackupText(JSON.stringify({
    format: CONFIG_BACKUP_FORMAT,
    schemaVersion: 1,
    settings: {
      urppp_theme_v3: 'scu-red',
      urppp_skin_v1: 'neu',
      evil_unknown_key: 'hack',
    },
    pluginSettings: {
      urppp_lg2_bend: 2.1,
      urppp_plugin_x_code: 'alert(1)',
      urppp_plugin_x_token: 'abc',
    },
  }));

  const written = new Map();
  const res = applyConfigBackupPayload(parsed, { gmSet: (k, v) => written.set(k, v) });
  assert.equal(res.appliedCore, 2);
  assert.equal(res.appliedPlugin, 1);
  assert.equal(written.get('urppp_theme_v3'), 'scu-red');
  assert.equal(written.get('urppp_lg2_bend'), 2.1);
  assert.equal(written.has('evil_unknown_key'), false);
  assert.equal(written.has('urppp_plugin_x_code'), false);
  assert.equal(written.has('urppp_plugin_x_token'), false);
  assert.equal(isExportablePluginKey('urppp_plugin_assist_code'), false);
  assert.equal(isExportablePluginKey('urppp_lg2_mode'), true);
});
