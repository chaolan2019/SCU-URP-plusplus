import test from 'node:test';
import assert from 'node:assert/strict';
import { minifySvgTemplate } from '../tools/svg-optimizer.mjs';

test('minifies static SVG whitespace while preserving attribute contents', () => {
  const source = `\n  <svg viewBox="0 0 24 24">\n    <path d="M 1 2 L 3 4" fill="url(#grad one)"/>\n  </svg>\n`;
  assert.equal(minifySvgTemplate(source), '<svg viewBox="0 0 24 24"><path d="M 1 2 L 3 4" fill="url(#grad one)"/></svg>');
});

test('keeps required whitespace in SVG text nodes', () => {
  const source = '<svg><text>流光 折纸</text></svg>';
  assert.equal(minifySvgTemplate(source), '<svg><text>流光 折纸</text></svg>');
});
