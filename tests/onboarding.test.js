import test from 'node:test';
import assert from 'node:assert/strict';
import { ONBOARDING_SEEN_KEY, ONBOARDING_STEPS } from '../src/features/onboarding/index.js';

test('onboarding covers the four first-run topics in order', () => {
  assert.equal(ONBOARDING_SEEN_KEY, 'urppp_onboarding_seen_v1');
  assert.deepEqual(ONBOARDING_STEPS.map((step) => step.key), [
    'theme', 'clean', 'settings-theme', 'clean-default', 'settings-background',
    'settings-seed', 'settings-skin', 'settings-prefs', 'settings-privacy', 'settings-assist',
  ]);
  assert.match(ONBOARDING_STEPS[0].title, /主题配置与切换/);
  assert.match(ONBOARDING_STEPS[1].title, /清爽工作台/);
  assert.match(ONBOARDING_STEPS[2].title, /在设置里调整主题/);
  assert.match(ONBOARDING_STEPS[3].title, /默认进入清爽模式/);
  assert.match(ONBOARDING_STEPS[4].title, /动态壁纸/);
  assert.match(ONBOARDING_STEPS[5].title, /种子色/);
  assert.match(ONBOARDING_STEPS[6].title, /主题商店/);
  assert.match(ONBOARDING_STEPS[7].title, /功能开关与更新/);
  assert.match(ONBOARDING_STEPS[8].title, /隐私/);
  assert.match(ONBOARDING_STEPS[9].title, /辅助插件/);
  assert.deepEqual(ONBOARDING_STEPS[6].targets[0], '#urppp-settings-panel');
  const text = ONBOARDING_STEPS.flatMap((step) => [step.title, step.desc, ...step.points]).join('\n');
  assert.doesNotMatch(text, /JSON 导出|配置备份|清爽模式尺寸/);
});

test('onboarding points users to the console replay entry and settings entries', () => {
  const text = ONBOARDING_STEPS.flatMap((step) => [step.title, step.desc, ...step.points]).join('\n');
  assert.match(text, /__urpppGuide\(\)/);
  assert.match(text, /默认进入清爽模式/);
  assert.match(text, /主题选择/);
  assert.match(text, /辅助插件/);
  assert.equal(ONBOARDING_STEPS[2].settingsTab, 'theme');
  assert.equal(ONBOARDING_STEPS[3].settingsTab, 'theme');
  assert.equal(ONBOARDING_STEPS[4].settingsTab, 'theme');
  assert.equal(ONBOARDING_STEPS[5].settingsTab, 'theme');
  assert.equal(ONBOARDING_STEPS[6].settingsTab, 'skin');
  assert.equal(ONBOARDING_STEPS[7].settingsTab, 'system');
  assert.equal(ONBOARDING_STEPS[9].settingsTab, 'system');
});
