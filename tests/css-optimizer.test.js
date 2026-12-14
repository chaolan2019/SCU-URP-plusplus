import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeAdjacentCssRules } from '../tools/css-optimizer.mjs';

test('merges adjacent rules with identical declarations without crossing order boundaries', () => {
  const css = '.a{color:red}.b{color:red}.c{color:blue}.d{color:red}';
  assert.equal(mergeAdjacentCssRules(css), '.a,.b{color:red}.c{color:blue}.d{color:red}');
});

test('merges rules inside media queries and preserves keyframe steps', () => {
  const css = '@media (max-width: 600px){.a{display:none}.b{display:none}}@keyframes fade{0%{opacity:0}100%{opacity:1}}';
  assert.equal(
    mergeAdjacentCssRules(css),
    '@media (max-width: 600px){.a,.b{display:none}}@keyframes fade{0%{opacity:0}100%{opacity:1}}',
  );
});

test('does not merge declarations that contain quoted braces or parentheses', () => {
  const css = '.a{content:"}";background:linear-gradient(90deg,red,blue)}.b{content:"}";background:linear-gradient(90deg,red,blue)}';
  assert.equal(
    mergeAdjacentCssRules(css),
    '.a,.b{content:"}";background:linear-gradient(90deg,red,blue)}',
  );
});

test('keeps vendor pseudo-elements separate from standard rules and other engines', () => {
  const rules = ['.a', 'input::-webkit-color-swatch', 'input::-moz-color-swatch', '.b',
    'input::-webkit-slider-thumb', 'input::-moz-range-thumb', '.c'];
  const css = rules.map(selector => selector + '{border:0}').join('');
  assert.equal(mergeAdjacentCssRules(css), css);
});

test('keeps at-rule declarations and selector blocks in their original order', () => {
  const css = '@font-face{font-family:x;src:url(x)}@supports (display:grid){.a{display:grid}.b{display:grid}}';
  assert.equal(
    mergeAdjacentCssRules(css),
    '@font-face{font-family:x;src:url(x)}@supports (display:grid){.a,.b{display:grid}}',
  );
});
