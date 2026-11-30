import test from 'node:test';
import assert from 'node:assert/strict';
import {
  backgroundCssValue,
  normalizeBackground,
  normalizeBackgroundUrl,
} from '../src/features/settings/background.js';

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
  assert.deepEqual(normalizeBackground(null), { kind: 'none', value: '' });
  assert.deepEqual(normalizeBackground({ kind: 'local', value: 'https://a.com/b.jpg' }), { kind: 'none', value: '' });
  assert.deepEqual(normalizeBackground({ kind: 'local', value: 'data:image/webp;base64,AAA' }), { kind: 'local', value: 'data:image/webp;base64,AAA' });
  assert.deepEqual(normalizeBackground({ kind: 'url', value: 'a.com/b.jpg' }), { kind: 'url', value: 'https://a.com/b.jpg' });
  // 字符串形态（旧存储或手写配置）
  assert.deepEqual(normalizeBackground('{"kind":"url","value":"https://a.com/b.jpg"}'), { kind: 'url', value: 'https://a.com/b.jpg' });
});

test('backgroundCssValue quotes the url and escapes quotes', () => {
  assert.equal(backgroundCssValue({ kind: 'none', value: '' }), 'none');
  assert.equal(backgroundCssValue({ kind: 'url', value: 'https://a.com/b.jpg' }), 'url("https://a.com/b.jpg")');
  assert.equal(backgroundCssValue({ kind: 'url', value: 'https://a.com/"x".jpg' }), 'url("https://a.com/\\"x\\".jpg")');
});
