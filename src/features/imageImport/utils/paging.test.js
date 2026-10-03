import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPage, pageWindow, rangeLabel } from './paging.js';

test('pageWindow shows every page when there are few', () => {
  assert.deepEqual(pageWindow(0, 1), [0]);
  assert.deepEqual(pageWindow(0, 3), [0, 1, 2]);
  assert.deepEqual(pageWindow(2, 5), [0, 1, 2, 3, 4]);
});

test('pageWindow keeps first, last and a window around the current page, with gaps as null', () => {
  assert.deepEqual(pageWindow(5, 20), [0, null, 4, 5, 6, null, 19]);
  assert.deepEqual(pageWindow(0, 20), [0, 1, null, 19]);
  assert.deepEqual(pageWindow(19, 20), [0, null, 18, 19]);
});

test('a single skipped page is shown instead of an ellipsis', () => {
  assert.deepEqual(pageWindow(3, 7), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(pageWindow(3, 20), [0, 1, 2, 3, 4, null, 19]);
  assert.deepEqual(pageWindow(4, 20), [0, null, 3, 4, 5, null, 19]);   // a gap of two or more pages is an ellipsis
});

test('pageWindow clamps an out-of-range page and handles an empty list', () => {
  assert.deepEqual(pageWindow(99, 3), [0, 1, 2]);
  assert.deepEqual(pageWindow(-4, 3), [0, 1, 2]);
  assert.deepEqual(pageWindow(0, 0), []);
});

test('rangeLabel is 1-based and bounded by the total', () => {
  assert.deepEqual(rangeLabel(0, 12, 34), { from: 1, to: 12, total: 34 });
  assert.deepEqual(rangeLabel(2, 12, 34), { from: 25, to: 34, total: 34 });
  assert.deepEqual(rangeLabel(0, 12, 5), { from: 1, to: 5, total: 5 });
  assert.deepEqual(rangeLabel(0, 12, 0), { from: 0, to: 0, total: 0 });
  assert.deepEqual(rangeLabel(0, 12, undefined), { from: 0, to: 0, total: 0 });
});

test('clampPage keeps the page inside the available range', () => {
  assert.equal(clampPage(5, 3), 2);
  assert.equal(clampPage(-1, 3), 0);
  assert.equal(clampPage(1, 3), 1);
  assert.equal(clampPage(4, 0), 0);
});
