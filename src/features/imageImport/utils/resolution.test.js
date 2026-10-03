import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultOptionFor, effectiveDpiInFrame, formatSizeMb, isOptionAllowed, planGraph, planSlide, RESOLUTION_OPTIONS,
} from './resolution.js';

// The first block repeats the expected values of ImageImportServiceTest (server) -- same formula, same numbers.

test('without a frame dpi is relative to the slide native size: 96 native, 300 is 3.125x', () => {
  const native = planSlide(960, 672, 96);
  assert.deepEqual([native.width, native.height, native.effectiveDpi, native.capped], [960, 672, 96, false]);
  const print = planSlide(960, 672, 300);
  assert.deepEqual([print.width, print.height, print.effectiveDpi], [3000, 2100, 300]);
});

test('with a frame the slide is fitted by the limiting dimension and the dpi is the resolution in that frame', () => {
  // 960x672 slide, frame 8 x 3 in at 300 dpi: height limits (3 in = 900 px)
  const p = planSlide(960, 672, 300, { width: 8, height: 3 });
  assert.deepEqual([p.width, p.height, p.effectiveDpi, p.capped], [1286, 900, 300, false]);
  // frame 8 x 6 in at 300 dpi: width limits (8 in = 2400 px)
  const q = planSlide(960, 672, 300, { width: 8, height: 6 });
  assert.deepEqual([q.width, q.height, q.effectiveDpi], [2400, 1680, 300]);
});

test('a small frame needs fewer pixels than the native slide', () => {
  const p = planSlide(960, 672, 150, { width: 2, height: 2 });
  assert.equal(p.width, 300);
});

test('a huge frame is capped at the platform maximum and reports the dpi actually reached', () => {
  const p = planSlide(960, 672, 600, { width: 40, height: 30 });
  assert.equal(p.capped, true);
  assert.equal(p.width, 6000);
  assert.ok(p.effectiveDpi < 600);
});

test('a very large slide is capped by the side and pixel limits', () => {
  const p = planSlide(8000, 6000, 300);
  assert.equal(p.capped, true);
  assert.ok(p.width <= 12000 && p.height <= 12000);
  assert.ok(p.width * p.height <= 100000000 + 100000);
});

test('the file size estimate follows the pixel count (0.5 MB per megapixel, 0.2 MB floor)', () => {
  assert.ok(Math.abs(planSlide(960, 672, 96).estimatedMb - 0.32) < 0.01);
  assert.ok(Math.abs(planSlide(960, 672, 300).estimatedMb - 3.15) < 0.05);
  assert.ok(planSlide(960, 672, 24).estimatedMb >= 0.2);
});

test('graph size is approximate: figure inches times dpi', () => {
  const g = planGraph(300);
  assert.deepEqual([g.width, g.height], [2700, 1650]);
  assert.deepEqual([planGraph(150).width, planGraph(150).height], [1350, 825]);
  assert.ok(Math.abs(planGraph(300).estimatedMb - 0.4455) < 0.001);   // charts: 0.1 MB per megapixel
  assert.deepEqual([planGraph(300, { width: 6, height: 6 }).width], [1800]);
});

test('plan limits: options above the plan ceiling are not allowed', () => {
  const [screen, standard, print, maximum] = RESOLUTION_OPTIONS;
  assert.equal(isOptionAllowed(print, 300), true);
  assert.equal(isOptionAllowed(maximum, 300), false);
  assert.equal(isOptionAllowed(maximum, undefined), true);   // unknown ceiling does not block
  assert.equal(isOptionAllowed(standard, 150), true);
  assert.equal(isOptionAllowed(print, 150), false);
  assert.equal(isOptionAllowed(screen, 96), true);
});

test('the default option is Print when allowed, otherwise the highest allowed', () => {
  assert.equal(defaultOptionFor(600).id, 'print');
  assert.equal(defaultOptionFor(300).id, 'print');
  assert.equal(defaultOptionFor(150).id, 'standard');
  assert.equal(defaultOptionFor(96).id, 'screen');
  assert.equal(defaultOptionFor(undefined).id, 'print');
});

test('the default skips options a size limit would cut short', () => {
  const capped = (ids) => (o) => ids.includes(o.id);
  assert.equal(defaultOptionFor(600, capped(['maximum'])).id, 'print');                 // print is delivered in full
  assert.equal(defaultOptionFor(600, capped(['print', 'maximum'])).id, 'standard');    // best uncapped
  assert.equal(defaultOptionFor(600, capped(['standard', 'print', 'maximum'])).id, 'screen');
  assert.equal(defaultOptionFor(600, capped(['screen', 'standard', 'print', 'maximum'])).id, 'screen'); // nothing fits: lowest
  assert.equal(defaultOptionFor(150, capped(['standard'])).id, 'screen');
});

test('formatSizeMb', () => {
  assert.equal(formatSizeMb(0.2), '205 KB');
  assert.equal(formatSizeMb(1.84), '1.8 MB');
  assert.equal(formatSizeMb(9.45), '9.5 MB');
  assert.equal(formatSizeMb(39.4), '39 MB');
});

test('effectiveDpiInFrame: pixels over the inches the image occupies', () => {
  // 2400x1680 in a 768x576 px (8x6 in) frame: width-limited, 2400 / 8 in = 300
  assert.equal(effectiveDpiInFrame(2400, 1680, 768, 576), 300);
  // the same image in a frame twice as wide and tall at 16 in: 150
  assert.equal(effectiveDpiInFrame(2400, 1680, 1536, 1152), 150);
  // a tall narrow frame is height limited
  assert.equal(effectiveDpiInFrame(1000, 1000, 960, 480), 200);   // placed 480 px = 5 in -> 1000 / 5 = 200
});

test('effectiveDpiInFrame returns null for missing or zero sizes', () => {
  assert.equal(effectiveDpiInFrame(0, 10, 100, 100), null);
  assert.equal(effectiveDpiInFrame(10, 10, 0, 100), null);
  assert.equal(effectiveDpiInFrame(undefined, 10, 100, 100), null);
});
