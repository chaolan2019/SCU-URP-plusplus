import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersonalDisplayController } from '../src/features/privacy/display.js';

function createDisabledPrivacyController() {
  const calls = { styles: 0, personal: 0, custom: 0 };
  const failIfCalled = (key) => () => {
    calls[key] += 1;
    throw new Error(`unexpected ${key} pass while privacy is disabled`);
  };
  const controller = createPersonalDisplayController({
    DIRECT_EDIT_LABELS: {},
    getPrivacySettings: () => ({ mode: 'off' }),
    setPrivacySettings: () => {},
    getCustomIdentity: () => ({ nameEnabled: false, avatarEnabled: false, avatar: '' }),
    ensureFeatureStyles: failIfCalled('styles'),
    showFeatureToast: () => {},
    getCleanState: () => ({ open: false }),
    renderCleanMode: () => {},
  });
  return { controller, calls };
}

test('disabled personal display skips repeated document passes', () => {
  const { controller, calls } = createDisabledPrivacyController();
  const root = { querySelectorAll() { calls.personal += 1; return []; } };
  controller.applyPersonalDisplay(root);
  controller.applyPersonalDisplay(root);
  assert.deepEqual(calls, { styles: 0, personal: 0, custom: 0 });
  assert.equal(controller.personalDisplayIsEnabled(), false);
});
