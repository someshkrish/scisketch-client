import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFix, revertFix, issueSignature } from './applyFix.js';
import { lineEnds } from './slideLint.js';

const T = (x = 0, y = 0, extra = {}) => ({ x, y, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0, ...extra });
const node = (id, type, parent, props = {}, transform = T(), children = []) => ({ id, type, parent, children, transform, properties: props, metadata: {} });
const graph = () => ({
  root: 'root',
  nodes: {
    root: node('root', 'root', null, {}, T(), ['card', 'txt', 'arr', 'grp']),
    card: node('card', 'rect', 'root', { width: 200, height: 80, fill: '#eee' }, T(100, 100)),
    txt: node('txt', 'text', 'root', { text: 'Hello', fontSize: 6, fill: '#ccc', width: 400 }, T(120, 110)),
    arr: node('arr', 'arrow', 'root', { points: [0, 0, 200, 90], arrowEnd: 'arrow', strokeWidth: 0.4 }, T(620, 420)),
    grp: node('grp', 'group', 'root', {}, T(300, 300, { rotation: 30 }), ['kid']),
    kid: node('kid', 'rect', 'grp', { width: 10, height: 10 }, T(5, 5)),
  },
});
const rects = { card: { x: 100, y: 100, width: 200, height: 80 }, txt: { x: 120, y: 110, width: 400, height: 24 }, kid: { x: 310, y: 310, width: 10, height: 10 } };

test('property fixes change only the node asked and can be reverted exactly', () => {
  const g = graph();
  const r = applyFix(g, [{ nodeId: 'txt', fontSize: 12, fill: '#111827', width: 182 }, { nodeId: 'card', height: 138 }], rects);
  assert.equal(r.sceneGraph.nodes.txt.properties.fontSize, 12);
  assert.equal(r.sceneGraph.nodes.txt.properties.fill, '#111827');
  assert.equal(r.sceneGraph.nodes.txt.properties.width, 182);
  assert.equal(r.sceneGraph.nodes.card.properties.height, 138);
  assert.equal(g.nodes.txt.properties.fontSize, 6, 'the original is untouched');
  assert.equal(r.sceneGraph.nodes.arr, g.nodes.arr, 'untouched nodes are shared');
  const back = revertFix(r.sceneGraph, r.undo);
  assert.deepEqual(back.nodes.txt, g.nodes.txt);
  assert.deepEqual(back.nodes.card, g.nodes.card);
});

test('a position target moves the node by the difference to its measured box, whatever its anchor', () => {
  const r = applyFix(graph(), [{ nodeId: 'txt', x: 13, y: 60 }], rects);
  assert.equal(r.sceneGraph.nodes.txt.transform.x, 120 + (13 - 120));
  assert.equal(r.sceneGraph.nodes.txt.transform.y, 110 + (60 - 110));
  assert.equal(applyFix(graph(), [{ nodeId: 'txt', x: 13 }], {}), null, 'no measured box, no move');
});

test('a child of a rotated group is not moved by guesswork', () => {
  assert.equal(applyFix(graph(), [{ nodeId: 'kid', x: 50, y: 50 }], rects), null);
});

test('arrow ends move one end and keep the other where it was; the arrowhead can be dropped', () => {
  const g = graph();
  const before = lineEnds(g.nodes.arr);
  const r = applyFix(g, [{ nodeId: 'arr', x2: 500, y2: 240 }], rects);
  const after = lineEnds(r.sceneGraph.nodes.arr);
  assert.ok(Math.abs(after[2] - 500) < 1e-9 && Math.abs(after[3] - 240) < 1e-9, 'the end went there');
  assert.ok(Math.abs(after[0] - before[0]) < 1e-9 && Math.abs(after[1] - before[1]) < 1e-9, 'the start stayed');
  const s = applyFix(g, [{ nodeId: 'arr', x: 100, y: 400 }], rects);
  const afterStart = lineEnds(s.sceneGraph.nodes.arr);
  assert.ok(Math.abs(afterStart[0] - 100) < 1e-9 && Math.abs(afterStart[1] - 400) < 1e-9);
  assert.ok(Math.abs(afterStart[2] - before[2]) < 1e-9 && Math.abs(afterStart[3] - before[3]) < 1e-9, 'the end stayed');
  const h = applyFix(g, [{ nodeId: 'arr', arrowEnd: 'none' }, { nodeId: 'arr', strokeWidth: 1 }], rects);
  assert.equal(h.sceneGraph.nodes.arr.properties.arrowEnd, 'none');
  assert.equal(h.sceneGraph.nodes.arr.properties.strokeWidth, 1);
});

test('removing deletes the node and its descendants, and revert brings them back in their old place', () => {
  const g = graph();
  const r = applyFix(g, [{ nodeId: 'grp', remove: true }], rects);
  assert.equal(r.sceneGraph.nodes.grp, undefined);
  assert.equal(r.sceneGraph.nodes.kid, undefined);
  assert.deepEqual(r.sceneGraph.nodes.root.children, ['card', 'txt', 'arr']);
  const back = revertFix(r.sceneGraph, r.undo);
  assert.deepEqual(back.nodes.root.children, ['card', 'txt', 'arr', 'grp']);
  assert.deepEqual(back.nodes.kid, g.nodes.kid);
});

test('to-front reorders only the parent child list, and reverts', () => {
  const g = graph();
  const r = applyFix(g, [{ nodeId: 'card', toFront: true }], rects);
  assert.deepEqual(r.sceneGraph.nodes.root.children, ['txt', 'arr', 'grp', 'card']);
  assert.deepEqual(revertFix(r.sceneGraph, r.undo).nodes.root.children, g.nodes.root.children);
});

test('revert leaves later edits to other objects alone', () => {
  const g = graph();
  const r = applyFix(g, [{ nodeId: 'txt', fontSize: 12 }], rects);
  const edited = { ...r.sceneGraph, nodes: { ...r.sceneGraph.nodes, card: { ...r.sceneGraph.nodes.card, properties: { ...r.sceneGraph.nodes.card.properties, fill: '#f00' } } } };
  const back = revertFix(edited, r.undo);
  assert.equal(back.nodes.txt.properties.fontSize, 6);
  assert.equal(back.nodes.card.properties.fill, '#f00');
});

test('what can not be expressed is refused, not guessed', () => {
  assert.equal(applyFix(graph(), [{ nodeId: 'txt', height: 5 }], rects), null, 'text has no height');
  assert.equal(applyFix(graph(), [{ nodeId: 'card', fontSize: 5 }], rects), null);
  assert.equal(applyFix(graph(), [{ nodeId: 'card', mystery: 1 }], rects), null);
  assert.equal(applyFix(graph(), [{ nodeId: 'gone', x: 1 }], rects), null);
  assert.equal(applyFix(graph(), [], rects), null);
  assert.equal(applyFix(graph(), [{ nodeId: 'root', remove: true }], rects), null);
});

test('issueSignature identifies the same finding across scans', () => {
  assert.equal(issueSignature({ rule: 'low-contrast', nodeIds: ['a'] }), issueSignature({ rule: 'low-contrast', nodeIds: ['a'], key: 'x' }));
  assert.notEqual(issueSignature({ rule: 'low-contrast', nodeIds: ['a'] }), issueSignature({ rule: 'low-contrast', nodeIds: ['b'] }));
});
