import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasCustomSkinOrder,
  moveSkinInOrder,
  normalizeSkinOrder,
  reorderSkinIds,
  sortSkinsByOrder,
} from '../src/features/settings/skin-order.js';
import { buildSettingsPanelHtml } from '../src/features/settings/panel-template.js';

const SAMPLE_SKINS = [
  { id: 'apple', name: '类Apple风格' },
  { id: 'editorial', name: '编辑杂志' },
  { id: 'liquid-glass', name: '液态玻璃' },
  { id: 'brutal', name: '新野兽派' },
];

test('normalizeSkinOrder cleans invalid items and deduplicates', () => {
  assert.deepEqual(normalizeSkinOrder(null), []);
  assert.deepEqual(normalizeSkinOrder([' apple ', '', 'editorial', 'apple', 123, 'brutal']), [
    'apple',
    'editorial',
    'brutal',
  ]);
});

test('sortSkinsByOrder applies saved order, ignores removed ids and appends newly installed skins', () => {
  const sorted = sortSkinsByOrder(SAMPLE_SKINS, ['liquid-glass', 'deleted-skin', 'apple']);
  assert.deepEqual(sorted.map((s) => s.id), ['liquid-glass', 'apple', 'editorial', 'brutal']);
  assert.deepEqual(sortSkinsByOrder(SAMPLE_SKINS, []).map((s) => s.id), [
    'apple',
    'editorial',
    'liquid-glass',
    'brutal',
  ]);
});

test('moveSkinInOrder shifts skin up or down and clamps at list boundaries', () => {
  const ids = ['apple', 'editorial', 'liquid-glass'];
  assert.deepEqual(moveSkinInOrder(ids, 'liquid-glass', -1), ['apple', 'liquid-glass', 'editorial']);
  assert.deepEqual(moveSkinInOrder(ids, 'apple', 1), ['editorial', 'apple', 'liquid-glass']);
  assert.deepEqual(moveSkinInOrder(ids, 'apple', -1), ids);
  assert.deepEqual(moveSkinInOrder(ids, 'liquid-glass', 1), ids);
});

test('reorderSkinIds supports dragging before or after a target card', () => {
  const ids = ['apple', 'editorial', 'liquid-glass', 'brutal'];
  assert.deepEqual(reorderSkinIds(ids, 'brutal', 'apple', false), [
    'brutal',
    'apple',
    'editorial',
    'liquid-glass',
  ]);
  assert.deepEqual(reorderSkinIds(ids, 'apple', 'liquid-glass', true), [
    'editorial',
    'liquid-glass',
    'apple',
    'brutal',
  ]);
  assert.deepEqual(reorderSkinIds(ids, 'apple', 'apple', false), ids);
});

test('hasCustomSkinOrder detects deviation from default order and template exposes sort controls', () => {
  assert.equal(hasCustomSkinOrder(SAMPLE_SKINS, []), false);
  assert.equal(hasCustomSkinOrder(SAMPLE_SKINS, ['apple', 'editorial', 'liquid-glass', 'brutal']), false);
  assert.equal(hasCustomSkinOrder(SAMPLE_SKINS, ['liquid-glass', 'apple']), true);

  const html = buildSettingsPanelHtml({ logoData: '', repositoryUrl: 'https://example.com', version: '2.1.0' });
  assert.match(html, /id="urppp-skin-sort-toggle"/);
  assert.match(html, /id="urppp-skin-sort-reset"/);
});
