import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCompanionPluginIds,
  findMissingCompanionPlugins,
  formatCompanionPrompt,
} from '../src/features/settings/store-companion.js';

test('extractCompanionPluginIds reads explicit fields and falls back for liquid-glass', () => {
  assert.deepEqual(
    extractCompanionPluginIds({ id: 'foo', companionPlugins: ['a', ' b ', 'a', ''] }),
    ['a', 'b'],
  );
  assert.deepEqual(
    extractCompanionPluginIds({ id: 'foo', recommendedPlugins: 'bar' }),
    ['bar'],
  );
  assert.deepEqual(
    extractCompanionPluginIds({ id: 'liquid-glass' }),
    ['liquid-glass-refract'],
  );
  assert.deepEqual(
    extractCompanionPluginIds({ id: 'neu' }),
    [],
  );
});

test('findMissingCompanionPlugins filters installed or unavailable plugins', () => {
  const catalog = [
    { id: 'liquid-glass', type: 'theme', name: '液态玻璃', companionPlugins: ['liquid-glass-refract'] },
    { id: 'liquid-glass-refract', type: 'plugin', name: '液态玻璃光学引擎', entry: ['https://example.com/lg.js'] },
    { id: 'broken-plugin', type: 'plugin', name: '无地址插件', entry: [] },
  ];

  const missing = findMissingCompanionPlugins(catalog[0], catalog, () => false);
  assert.equal(missing.length, 1);
  assert.equal(missing[0].id, 'liquid-glass-refract');

  const noneMissing = findMissingCompanionPlugins(catalog[0], catalog, (id) => id === 'liquid-glass-refract');
  assert.equal(noneMissing.length, 0);

  const missingBroken = findMissingCompanionPlugins(
    { id: 'x', companionPlugins: ['broken-plugin', 'non-existent'] },
    catalog,
    () => false,
  );
  assert.equal(missingBroken.length, 0);
});

test('formatCompanionPrompt produces clear Chinese prompt for one or more plugins', () => {
  const single = formatCompanionPrompt(
    { id: 'liquid-glass', name: '液态玻璃' },
    [{ id: 'liquid-glass-refract', name: '液态玻璃光学引擎' }],
  );
  assert.match(single, /液态玻璃/);
  assert.match(single, /液态玻璃光学引擎/);
  assert.match(single, /配套插件/);

  const multi = formatCompanionPrompt(
    { id: 'demo', name: '示例主题' },
    [{ id: 'p1', name: '插件甲' }, { id: 'p2', name: '插件乙' }],
  );
  assert.match(multi, /「插件甲」、「插件乙」/);
  assert.equal(formatCompanionPrompt({ id: 'demo' }, []), '');
});
