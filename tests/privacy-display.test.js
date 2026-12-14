import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPersonalDisplayController,
  mergePersonalDisplayRoot,
} from '../src/features/privacy/display.js';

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

test('personal display mutation scopes are merged and bounded by observed roots', () => {
  const makeRoot = (parent = null) => ({
    parent,
    querySelectorAll() { return []; },
    contains(candidate) {
      for (let node = candidate; node; node = node.parent) if (node === this) return true;
      return false;
    },
  });
  const parent = makeRoot();
  const child = makeRoot(parent);
  const sibling = makeRoot();
  const roots = mergePersonalDisplayRoot([], parent);
  assert.equal(mergePersonalDisplayRoot(roots, child), roots);
  const merged = mergePersonalDisplayRoot(roots, sibling);
  assert.deepEqual(merged, [parent, sibling]);
  assert.deepEqual(mergePersonalDisplayRoot(merged, parent), merged);
  const unrelated = makeRoot();
  const extended = mergePersonalDisplayRoot(merged, unrelated);
  assert.equal(extended.length, 3);
  assert.equal(extended[2], unrelated);
});

test('disabled personal display skips repeated document passes', () => {
  const { controller, calls } = createDisabledPrivacyController();
  const root = { querySelectorAll() { calls.personal += 1; return []; } };
  controller.applyPersonalDisplay(root);
  controller.applyPersonalDisplay(root);
  assert.deepEqual(calls, { styles: 0, personal: 0, custom: 0 });
  assert.equal(controller.personalDisplayIsEnabled(), false);
});
