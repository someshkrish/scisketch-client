import test from 'node:test';
import assert from 'node:assert/strict';
import { lineageOf, formatSize, totalSizeMb } from './revisionUtils.js';

const rev = (id, parentId, extra = {}) => ({ id, parentId, name: id, sizeMb: 0.1, ...extra });

test('lineageOf walks from a revision back through the ones it was based on', () => {
    const all = [rev('c', 'a'), rev('b', 'a'), rev('a', null)];
    assert.deepEqual(lineageOf(all, 'c').map((r) => r.id), ['c', 'a']);
    assert.deepEqual(lineageOf(all, 'b').map((r) => r.id), ['b', 'a']);
    assert.deepEqual(lineageOf(all, 'a').map((r) => r.id), ['a']);
});

test('lineageOf stops at a deleted parent, at a loop, and for an unknown id', () => {
    assert.deepEqual(lineageOf([rev('b', 'gone')], 'b').map((r) => r.id), ['b']);
    assert.deepEqual(lineageOf([rev('a', 'b'), rev('b', 'a')], 'a').map((r) => r.id), ['a', 'b']);
    assert.deepEqual(lineageOf([rev('a', null)], 'nope'), []);
});

test('formatSize shows KB below a megabyte and MB above, never 0 KB', () => {
    assert.equal(formatSize(0.4), '410 KB');
    assert.equal(formatSize(0), '1 KB');
    assert.equal(formatSize(1), '1.0 MB');
    assert.equal(formatSize(8.44), '8.4 MB');
    assert.equal(formatSize(undefined), '1 KB');
});

test('totalSizeMb adds up only the chosen revisions', () => {
    const all = [rev('a', null, { sizeMb: 0.5 }), rev('b', 'a', { sizeMb: 0.25 }), rev('c', 'b', { sizeMb: 1 })];
    assert.equal(totalSizeMb(all, ['a', 'c']), 1.5);
    assert.equal(totalSizeMb(all, []), 0);
});
