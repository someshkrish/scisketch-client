// Applies a lint issue's fix (its `updates`, see slideLint.js) to a slide's scene graph, and undoes it again. Pure: takes a scene graph, returns a new
// one plus an `undo` patch (what the touched nodes and their parents' child lists looked like before), so "Revert" restores exactly what the fix changed
// and nothing the user did afterwards to other objects.
//
// An update is { nodeId, ...changes }. Geometry targets (x, y, x2, y2) are where the object's drawn bounding box / line end should be, in canvas px, so
// they are applied as a translation by (target - measured position): that is right for any anchor (centre-anchored circles, rotated objects). Returns null
// when any part of a fix can't be expressed on that node (an unknown key, a resize of a shape we can't resize, a moved child of a rotated group...):
// the editor then shows no Fix button instead of doing the wrong thing.
import { lineEnds } from './slideLint.js';

const LINE_TYPES = new Set(['line', 'arrow', 'freehand', 'connector']);
const BOX_TYPES = new Set(['rect', 'rounded_rect', 'roundedRect']);
const clone = (o) => JSON.parse(JSON.stringify(o));

/** Same issue = same rule on the same objects (used to match a resolved entry with a fresh scan). */
export const issueSignature = (issue) => `${issue.rule}|${(issue.nodeIds || []).join(',')}`;

const num = (v) => typeof v === 'number' && Number.isFinite(v);

/** True when moving the node by (dx, dy) in canvas px is the same as changing its own transform.x/y by (dx, dy): no rotated or scaled ancestor group. */
function translationOnlyAncestors(nodes, def) {
  let pid = def.parent;
  let guard = 0;
  while (pid && nodes[pid] && nodes[pid].type !== 'root' && guard < 100) {
    const t = nodes[pid].transform || {};
    if ((t.rotation || 0) !== 0 || (t.scaleX ?? 1) !== 1 || (t.scaleY ?? 1) !== 1 || (t.skewX || 0) !== 0 || (t.skewY || 0) !== 0) return false;
    pid = nodes[pid].parent;
    guard += 1;
  }
  return true;
}

/** Moves one end of a line to (tx, ty) (canvas px) keeping the other end where it is. endIndex 0 = start, 1 = end. Returns the changed { points, transform } or null. */
function moveLineEnd(def, endIndex, tx, ty) {
  const pts = def.properties?.points;
  if (!Array.isArray(pts) || pts.length < 4) return null;
  const e = lineEnds(def);
  const n = pts.length;
  const next = [...pts];
  const i = endIndex === 1 ? n - 2 : 0;
  next[i] += tx - e[endIndex * 2];
  next[i + 1] += ty - e[endIndex * 2 + 1];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let k = 0; k + 1 < n; k += 2) {
    minX = Math.min(minX, next[k]); maxX = Math.max(maxX, next[k]);
    minY = Math.min(minY, next[k + 1]); maxY = Math.max(maxY, next[k + 1]);
  }
  const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
  // the end that stays put: end = transform + point - 2*mid  =>  transform = end - point + 2*mid
  const keep = endIndex === 1 ? 0 : 1;
  const kp = keep === 1 ? n - 2 : 0;
  return { points: next, x: e[keep * 2] - next[kp] + 2 * midX, y: e[keep * 2 + 1] - next[kp + 1] + 2 * midY };
}

function descendants(nodes, id, out = []) {
  out.push(id);
  (nodes[id]?.children || []).forEach((c) => descendants(nodes, c, out));
  return out;
}

/**
 * @param sceneGraph { root, nodes }
 * @param updates    an issue's fix: [{ nodeId, ... }]
 * @param rects      measured bounding boxes at scan time { nodeId: {x,y,width,height} } (targets are relative to these)
 * @returns { sceneGraph, undo } or null if the fix can't be applied
 */
export function applyFix(sceneGraph, updates, rects, now = new Date().toISOString()) {
  if (!sceneGraph?.nodes || !Array.isArray(updates) || updates.length === 0) return null;
  const nodes = { ...sceneGraph.nodes };
  const undo = { nodes: {}, children: {} };
  const rememberNode = (id) => { if (!(id in undo.nodes)) undo.nodes[id] = sceneGraph.nodes[id] ? clone(sceneGraph.nodes[id]) : null; };
  const rememberChildren = (pid) => { if (!(pid in undo.children)) undo.children[pid] = [...(sceneGraph.nodes[pid]?.children || [])]; };

  for (const u of updates) {
    const def = nodes[u.nodeId];
    if (!def || def.type === 'root') return null;
    const parent = def.parent ? nodes[def.parent] : null;

    if (u.remove) {
      if (!parent) return null;
      const ids = descendants(nodes, u.nodeId);
      ids.forEach((id) => { rememberNode(id); delete nodes[id]; });
      rememberChildren(parent.id);
      nodes[parent.id] = { ...parent, children: (parent.children || []).filter((c) => c !== u.nodeId) };
      continue;
    }
    if (u.toFront) {
      if (!parent) return null;
      rememberChildren(parent.id);
      nodes[parent.id] = { ...parent, children: [...(parent.children || []).filter((c) => c !== u.nodeId), u.nodeId] };
      continue;
    }

    rememberNode(u.nodeId);
    const next = { ...def, transform: { ...(def.transform || {}) }, properties: { ...(def.properties || {}) }, metadata: { ...(def.metadata || {}), modifiedAt: now } };
    const isLine = LINE_TYPES.has(def.type);
    const rect = rects?.[u.nodeId];

    for (const [key, value] of Object.entries(u)) {
      if (key === 'nodeId') continue;
      switch (key) {
        case 'x': case 'y': case 'x2': case 'y2': {
          if (!num(value)) return null;
          if (isLine) {
            if (key === 'x2' || key === 'y2') {
              const cur = lineEnds(next);
              const moved = moveLineEnd(next, 1, key === 'x2' ? value : cur[2], key === 'y2' ? value : cur[3]);
              if (!moved) return null;
              next.properties.points = moved.points; next.transform.x = moved.x; next.transform.y = moved.y;
            } else {
              const cur = lineEnds(next);
              const moved = moveLineEnd(next, 0, key === 'x' ? value : cur[0], key === 'y' ? value : cur[1]);
              if (!moved) return null;
              next.properties.points = moved.points; next.transform.x = moved.x; next.transform.y = moved.y;
            }
          } else {
            if (key === 'x2' || key === 'y2' || !rect || !translationOnlyAncestors(nodes, def)) return null;
            const d = value - (key === 'x' ? rect.x : rect.y);
            next.transform[key] = (next.transform[key] || 0) + d;
          }
          break;
        }
        case 'width':
          if (!num(value) || value <= 0 || !(def.type === 'text' || BOX_TYPES.has(def.type))) return null;
          next.properties.width = value;
          break;
        case 'height':
          if (!num(value) || value <= 0 || !BOX_TYPES.has(def.type)) return null;
          next.properties.height = value;
          break;
        case 'fontSize':
          if (!num(value) || value <= 0 || def.type !== 'text') return null;
          next.properties.fontSize = value;
          break;
        case 'fill':
          if (typeof value !== 'string' || def.type !== 'text') return null;
          next.properties.fill = value;
          break;
        case 'strokeWidth':
          if (!num(value) || !isLine) return null;
          next.properties.strokeWidth = value;
          break;
        case 'arrowEnd': case 'arrowStart':
          if (typeof value !== 'string' || !isLine) return null;
          next.properties[key] = value;
          break;
        default:
          return null;
      }
    }
    nodes[u.nodeId] = next;
  }
  return { sceneGraph: { ...sceneGraph, nodes }, undo };
}

/** Puts back what applyFix recorded: the touched nodes and the touched parents' child lists. Everything else in the graph stays as it is now. */
export function revertFix(sceneGraph, undo) {
  const nodes = { ...sceneGraph.nodes };
  for (const [id, before] of Object.entries(undo.nodes)) {
    if (before === null) delete nodes[id];
    else nodes[id] = clone(before);
  }
  for (const [pid, children] of Object.entries(undo.children)) {
    if (nodes[pid]) nodes[pid] = { ...nodes[pid], children: [...children] };
  }
  return { ...sceneGraph, nodes };
}
