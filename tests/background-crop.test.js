import test from 'node:test';
import assert from 'node:assert/strict';
import { centeredCropRect, clampCropRect, resizeCropRect } from '../src/features/settings/background-crop.js';

const BOUNDS = { width: 400, height: 300 };

test('centeredCropRect without aspect covers the whole image', () => {
  assert.deepEqual(centeredCropRect(BOUNDS, 0), { x: 0, y: 0, width: 400, height: 300 });
});

test('centeredCropRect keeps the requested aspect and stays centered', () => {
  const wide = centeredCropRect(BOUNDS, 16 / 9);
  assert.equal(wide.width, 400);
  assert.ok(Math.abs(wide.height - 225) < 0.001);
  assert.equal(wide.x, 0);
  assert.ok(Math.abs(wide.y - 37.5) < 0.001);

  const tall = centeredCropRect(BOUNDS, 9 / 16);
  assert.equal(tall.height, 300);
  assert.ok(Math.abs(tall.width - 168.75) < 0.001);
  assert.ok(Math.abs(tall.x - 115.625) < 0.001);
});

test('clampCropRect keeps the selection inside the image', () => {
  assert.deepEqual(clampCropRect({ x: -50, y: -20, width: 200, height: 100 }, BOUNDS), { x: 0, y: 0, width: 200, height: 100 });
  assert.deepEqual(clampCropRect({ x: 350, y: 280, width: 200, height: 100 }, BOUNDS), { x: 200, y: 200, width: 200, height: 100 });
  assert.deepEqual(clampCropRect({ x: 0, y: 0, width: 900, height: 900 }, BOUNDS), { x: 0, y: 0, width: 400, height: 300 });
});

test('resizeCropRect grows with the handle and stops at the edges', () => {
  const start = { x: 50, y: 50, width: 100, height: 100 };
  const grown = resizeCropRect(start, 'se', 40, 30, BOUNDS, 0);
  assert.deepEqual(grown, { x: 50, y: 50, width: 140, height: 130 });

  const clamped = resizeCropRect(start, 'se', 500, 500, BOUNDS, 0);
  assert.equal(clamped.x + clamped.width, 400);
  assert.equal(clamped.y + clamped.height, 300);
});

test('resizeCropRect keeps the aspect ratio when one is locked', () => {
  const start = { x: 0, y: 0, width: 320, height: 180 };
  const grown = resizeCropRect(start, 'se', 80, 0, BOUNDS, 16 / 9);
  assert.ok(Math.abs(grown.width / grown.height - 16 / 9) < 0.01);
  assert.ok(grown.width > 320);
  assert.ok(grown.x + grown.width <= 400 + 0.001);
});
