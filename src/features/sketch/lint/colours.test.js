import test from 'node:test';
import assert from 'node:assert/strict';
import { parseColour, luminance, contrast, isVisibleFill, suggestColour, toHsl } from './colours.js';

test('parseColour reads hex, rgb(a) and names, and rejects the rest', () => {
  assert.deepEqual(parseColour('#F00'), [255, 0, 0, 1]);
  assert.deepEqual(parseColour(' #111827 '), [17, 24, 39, 1]);
  assert.ok(Math.abs(parseColour('#00000080')[3] - 0.5) < 0.01);
  assert.deepEqual(parseColour('rgba(10, 20, 30, 0.5)'), [10, 20, 30, 0.5]);
  assert.deepEqual(parseColour('WHITE'), [255, 255, 255, 1]);
  assert.equal(parseColour('transparent')[3], 0);
  assert.equal(parseColour('var(--x)'), null);
  assert.equal(parseColour(null), null);
});

test('contrast follows WCAG', () => {
  assert.ok(Math.abs(contrast(luminance(255, 255, 255), luminance(0, 0, 0)) - 21) < 0.01);
  assert.equal(contrast(0.5, 0.5), 1);
  assert.ok(Math.abs(contrast(luminance(0x76, 0x76, 0x76), 1) - 4.54) < 0.02); // #767676 on white: the classic AA pass
});

test('isVisibleFill needs a readable colour with some alpha', () => {
  assert.equal(isVisibleFill('transparent'), false);
  assert.equal(isVisibleFill('nonsense'), false);
  assert.equal(isVisibleFill('#FFF'), true);
});

test('suggestColour keeps the hue, moves the least and really reaches the target', () => {
  const bg = 0.01;
  const s = suggestColour(parseColour('#B45309'), bg, 4.6, 0.005, '#111827', '#FFFFFF');
  const c = parseColour(s.hex);
  assert.ok(s.ratio >= 4.6);
  assert.ok(Math.abs(s.ratio - contrast(luminance(c[0], c[1], c[2]), bg)) < 1e-9, 'the reported ratio is the real one');
  assert.ok(c[0] > c[1] && c[1] > c[2], `still orange: ${s.hex}`);
  assert.ok(toHsl(c[0], c[1], c[2])[2] > toHsl(180, 83, 9)[2], 'lighter than the original');

  // a grey stays a grey; white text on a light-orange tag can only go darker
  const g = suggestColour(parseColour('#FFFFFF'), 0.21, 4.6, 0.005, '#111827', '#FFFFFF');
  assert.ok(g.ratio >= 4.6);
  assert.equal(g.hex.slice(1, 3), g.hex.slice(3, 5));

  // out of reach by lightness alone: the better of the dark / light fallbacks
  assert.equal(suggestColour(parseColour('#FF0000'), 0.18, 7.5, 0.005, '#111827', '#FFFFFF').hex, '#FFFFFF');
});
