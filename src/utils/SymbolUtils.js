/**
 * Symbol / instance utilities (Phase 9c, extended 9d/9e)
 *
 * Data model (see handoff.md's Phase 9 spec for the full reasoning):
 *
 *   sceneGraph.symbols[symbolId] = {
 *     id, name, rev,
 *     slots: [{ id, name, defaultColor }],   // auto-derived at creation (9e)
 *     width, height,                          // master bounds, for placement sizing
 *     rootIds: ['n1', 'n2'],                  // top-level ids inside `nodes` below
 *     nodes: { n1: {...}, n2: {...} }         // self-contained mini scene graph,
 *                                              // same node shape as sceneGraph.nodes
 *   }
 *
 * An instance is an ordinary `group` node in `sceneGraph.nodes`, carrying
 * `properties.symbolId` / `properties.symbolRev` / `properties.slotOverrides`.
 * Its children are materialized copies of the master's nodes (derived ids
 * `${instanceId}-s-${masterNodeId}`), each carrying `properties.symbolChildOf`.
 * Not a live reference -- see the spec's "the one decision that matters" for
 * why (every existing scene-graph consumer already handles a plain group).
 */

import { groupSelectedNodes } from './SceneGraphUtils';
import { boundsOfNodes } from './PathGeometry';

/**
 * Default name for a newly created symbol. Reuses the same "does this node
 * have a real user-given name" check the Layers panel / on-canvas label
 * resolver (nameForNode) uses as its own primary branch -- so a symbol
 * lifted from a group called "Mitochondrion" is named "Mitochondrion" too.
 * Deliberately does NOT fall through to nameForNode's generic per-type
 * name (e.g. "Group") the way the Layers panel does: that would still
 * collide across every unnamed symbol, just with a different bare string.
 * Falls back to the next free "Symbol N", counting any existing symbol
 * whose name is exactly "Symbol" (legacy, pre-fix) or "Symbol <n>" as
 * already taken, so a freshly created symbol can never collide with one
 * created before this fix landed.
 */
function defaultSymbolName(node, sceneGraph) {
  if (node?.properties?.name) return node.properties.name;
  const taken = Object.values(sceneGraph?.symbols || {})
    .map((s) => /^Symbol(?: (\d+))?$/.exec(s?.name || ''))
    .filter(Boolean)
    .map((m) => (m[1] ? parseInt(m[1], 10) : 1));
  const next = taken.length ? Math.max(...taken) + 1 : 1;
  return `Symbol ${next}`;
}

/**
 * Rename an existing symbol. Every instance reads `symbol.name` live (the
 * Symbols panel row, the SymbolSlotsPanel header, the on-canvas label, the
 * published-icon filename) rather than caching it, so this is the only
 * write needed -- no instance re-materialization required.
 */
export function renameSymbol(sceneGraph, symbolId, name) {
  const symbol = sceneGraph.symbols?.[symbolId];
  if (!symbol) return null;
  return { ...sceneGraph, symbols: { ...sceneGraph.symbols, [symbolId]: { ...symbol, name } } };
}

const genId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const SLOT_NAMES = ['Primary', 'Secondary', 'Accent'];

function estimateNodeArea(node) {
  const props = node.properties || {};
  const t = node.transform || {};
  const scale = Math.abs((t.scaleX ?? 1) * (t.scaleY ?? 1));
  if (props.width != null && props.height != null) return Math.abs(props.width * props.height) * scale;
  if (props.radius != null) return Math.PI * props.radius * props.radius * scale;
  if (props.radiusX != null && props.radiusY != null) return Math.PI * props.radiusX * props.radiusY * scale;
  return 1;
}

/**
 * Group a master's nodes by distinct fill colour, ranked by total rendered
 * area (largest first), and mark each participating node with the derived
 * slot's id. Gradient/pattern fills (non-string `fill`) and fill-less nodes
 * (groups, transparent shapes) are left alone -- 9e's automatic derivation
 * is solid-colour-only per the spec; a gradient slot would need its own,
 * separate mechanism.
 */
function deriveSlots(nodes) {
  const byColor = new Map();
  Object.values(nodes).forEach((node) => {
    const fill = node.properties?.fill;
    if (typeof fill !== 'string' || !fill || fill === 'transparent' || fill === 'none') return;
    const entry = byColor.get(fill) || { color: fill, area: 0, nodeIds: [] };
    entry.area += estimateNodeArea(node);
    entry.nodeIds.push(node.id);
    byColor.set(fill, entry);
  });

  const ranked = [...byColor.values()].sort((a, b) => b.area - a.area);
  const slots = ranked.map((entry, i) => ({
    id: genId('slot'),
    name: SLOT_NAMES[i] || `Colour ${i + 1}`,
    defaultColor: entry.color,
  }));

  const nextNodes = { ...nodes };
  ranked.forEach((entry, i) => {
    const slotId = slots[i].id;
    entry.nodeIds.forEach((nodeId) => {
      nextNodes[nodeId] = { ...nextNodes[nodeId], properties: { ...nextNodes[nodeId].properties, fillSlot: slotId } };
    });
  });

  return { slots, nodes: nextNodes };
}

/** Deep-collect a node and every descendant into a flat { id: node } map. */
function collectSubtree(sceneGraph, rootIds, out = {}) {
  const walk = (id) => {
    const node = sceneGraph.nodes[id];
    if (!node) return;
    out[id] = node;
    (node.children || []).forEach(walk);
  };
  rootIds.forEach(walk);
  return out;
}

/**
 * Build the materialized nodes for one instance of `symbolId`, keyed under
 * derived ids, plus the instance's own group node (parented to
 * `sceneGraph.root` -- callers that need a different parent, e.g.
 * createSymbolFromNodes reinserting at the original group's position, patch
 * `.parent` and the real parent's `.children` themselves; see placeInstance
 * for the common case). Does not touch any existing node.
 */
function buildMaterializedInstance(sceneGraph, symbolId, instanceId, { x = 0, y = 0, rotation = 0, scaleX = 1, scaleY = 1, slotOverrides = {} } = {}) {
  const symbol = sceneGraph.symbols?.[symbolId];
  if (!symbol) return null;

  const idMap = {};
  const deriveId = (masterId) => idMap[masterId] || (idMap[masterId] = `${instanceId}-s-${masterId}`);
  const timestamp = new Date().toISOString();
  const newNodes = {};

  const clone = (masterId, parentNewId) => {
    const masterNode = symbol.nodes[masterId];
    if (!masterNode) return;
    const newId = deriveId(masterId);
    const fillSlot = masterNode.properties?.fillSlot;
    const strokeSlot = masterNode.properties?.strokeSlot;
    newNodes[newId] = {
      ...masterNode,
      id: newId,
      parent: parentNewId,
      children: (masterNode.children || []).map((cid) => deriveId(cid)),
      properties: {
        ...masterNode.properties,
        // Slot markers resolve here (a slotted child's default fill/stroke IS the master's own; an override replaces it), ahead of 9e's own UI since materialization has to honor overrides regardless of when they're set.
        ...(fillSlot && slotOverrides[fillSlot] ? { fill: slotOverrides[fillSlot] } : {}),
        ...(strokeSlot && slotOverrides[strokeSlot] ? { stroke: slotOverrides[strokeSlot] } : {}),
        // Materialized children are never directly editable -- only via "Edit master" (Phase 9d), which unlocks them for the duration of that session and re-locks by re-materializing on exit.
        locked: true,
        symbolChildOf: instanceId,
      },
      metadata: { createdAt: timestamp, modifiedAt: timestamp },
    };
    (masterNode.children || []).forEach((cid) => clone(cid, newId));
  };

  symbol.rootIds.forEach((rid) => clone(rid, instanceId));

  newNodes[instanceId] = {
    id: instanceId,
    type: 'group',
    parent: sceneGraph.root,
    children: symbol.rootIds.map(deriveId),
    transform: { x, y, rotation, scaleX, scaleY, skewX: 0, skewY: 0 },
    properties: {
      opacity: 1,
      visible: true,
      draggable: true,
      locked: false,
      symbolId,
      symbolRev: symbol.rev,
      slotOverrides,
    },
    metadata: { createdAt: timestamp, modifiedAt: timestamp },
  };

  return newNodes;
}

/**
 * Place a new instance of `symbolId` at (x, y), parented under `parentId`
 * (defaults to the scene root -- the normal "drop from the Symbols panel"
 * case). Returns { sceneGraph, instanceId } or null if the symbol doesn't exist.
 */
export function placeInstance(sceneGraph, symbolId, x, y, options = {}) {
  if (!sceneGraph?.symbols?.[symbolId]) return null;
  const instanceId = options.instanceId || genId('inst');
  const parentId = options.parentId || sceneGraph.root;
  const parentNode = sceneGraph.nodes[parentId];
  if (!parentNode) return null;

  const materialized = buildMaterializedInstance(sceneGraph, symbolId, instanceId, { x, y, rotation: options.rotation, scaleX: options.scaleX, scaleY: options.scaleY, slotOverrides: options.slotOverrides });
  if (!materialized) return null;
  materialized[instanceId] = { ...materialized[instanceId], parent: parentId };

  const insertIndex = options.insertIndex ?? (parentNode.children || []).length;
  const nextParentChildren = [...(parentNode.children || [])];
  nextParentChildren.splice(insertIndex, 0, instanceId);

  return {
    sceneGraph: {
      ...sceneGraph,
      nodes: {
        ...sceneGraph.nodes,
        ...materialized,
        [parentId]: { ...parentNode, children: nextParentChildren },
      },
    },
    instanceId,
  };
}

/**
 * Lift the subtree under `nodeIds` (either a single existing group, or 2+
 * top-level nodes to be grouped first) into a new `sceneGraph.symbols` entry,
 * and replace the original selection in place with an instance of it --
 * same position, same parent, same draw-order slot, so the canvas renders
 * pixel-identically and only the selection's *type* changes.
 *
 * Reuses groupSelectedNodes (the plain "Group" action's own logic) for the
 * multi-node case rather than re-deriving world-bounds math -- it already
 * does exactly "wrap N selected nodes, correctly re-parented with
 * world-preserving transforms" and is the tested, shipped mechanism for it.
 */
export function createSymbolFromNodes(sceneGraph, nodeIds, options = {}) {
  if (!sceneGraph?.nodes || !nodeIds?.length) return null;

  let working = sceneGraph;
  let groupId;

  if (nodeIds.length === 1 && sceneGraph.nodes[nodeIds[0]]?.type === 'group') {
    groupId = nodeIds[0];
  } else {
    const grouped = groupSelectedNodes(sceneGraph, nodeIds);
    if (!grouped) return null; // e.g. a single non-group node -- nothing to lift
    working = grouped.sceneGraph;
    groupId = grouped.newGroupId;
  }

  const groupNode = working.nodes[groupId];
  if (!groupNode || !(groupNode.children || []).length) return null;

  const collectedNodes = collectSubtree(working, groupNode.children);
  const { slots, nodes: subtreeNodes } = deriveSlots(collectedNodes);
  const { width, height } = boundsOfNodes(working.nodes, groupNode.children);

  const symbolId = genId('sym');
  const symbol = {
    id: symbolId,
    name: options.name || defaultSymbolName(groupNode, working),
    rev: 1,
    slots,
    width,
    height,
    rootIds: [...groupNode.children],
    nodes: subtreeNodes,
  };

  // Remove the lifted group + its subtree from the live graph -- it now
  // lives only inside the symbol master. Remember its exact slot (parent +
  // index) so the replacement instance lands in the identical draw-order
  // position, not appended to the end.
  const parentId = groupNode.parent;
  const parentNode = working.nodes[parentId];
  const insertIndex = parentNode ? (parentNode.children || []).indexOf(groupId) : undefined;

  const nextNodes = { ...working.nodes };
  delete nextNodes[groupId];
  Object.keys(subtreeNodes).forEach((id) => { delete nextNodes[id]; });
  if (parentNode) {
    nextNodes[parentId] = { ...parentNode, children: (parentNode.children || []).filter((id) => id !== groupId) };
  }

  const withoutGroup = {
    ...working,
    nodes: nextNodes,
    symbols: { ...(working.symbols || {}), [symbolId]: symbol },
  };

  const placed = placeInstance(withoutGroup, symbolId, groupNode.transform?.x || 0, groupNode.transform?.y || 0, {
    parentId,
    insertIndex,
    rotation: groupNode.transform?.rotation,
    scaleX: groupNode.transform?.scaleX,
    scaleY: groupNode.transform?.scaleY,
  });
  if (!placed) return null;

  return { sceneGraph: placed.sceneGraph, symbolId, instanceId: placed.instanceId };
}

/**
 * Detach an instance: strip symbolId/symbolRev/slotOverrides from it and
 * symbolChildOf from every descendant, turning it into an ordinary group
 * the Symbols panel no longer tracks. The symbol definition itself, and
 * any other instances of it, are untouched.
 */
export function detachInstance(sceneGraph, instanceId) {
  const node = sceneGraph?.nodes?.[instanceId];
  if (!node?.properties?.symbolId) return sceneGraph;

  const { symbolId, symbolRev, slotOverrides, ...restProps } = node.properties;
  const nextNodes = { ...sceneGraph.nodes, [instanceId]: { ...node, properties: restProps } };

  const stripDescendants = (id) => {
    const child = nextNodes[id];
    if (!child) return;
    if (child.properties?.symbolChildOf) {
      const { symbolChildOf, ...rest } = child.properties;
      nextNodes[id] = { ...child, properties: rest };
    }
    (child.children || []).forEach(stripDescendants);
  };
  (node.children || []).forEach(stripDescendants);

  return { ...sceneGraph, nodes: nextNodes };
}

/** Rebuild one instance's materialized children in place, keeping its own transform/slotOverrides. Returns a node-id map to merge in, or null if `node` isn't a real instance. */
function rematerializeInstance(sceneGraph, node, symbolsOverride) {
  const symbolId = node.properties?.symbolId;
  if (!symbolId) return null;
  const sg = symbolsOverride ? { ...sceneGraph, symbols: symbolsOverride } : sceneGraph;
  const materialized = buildMaterializedInstance(sg, symbolId, node.id, {
    x: node.transform?.x, y: node.transform?.y, rotation: node.transform?.rotation,
    scaleX: node.transform?.scaleX, scaleY: node.transform?.scaleY,
    slotOverrides: node.properties?.slotOverrides || {},
  });
  if (!materialized) return null;
  materialized[node.id] = { ...materialized[node.id], parent: node.parent };
  return materialized;
}

/** Re-materialize every instance of `symbolId` against `symbolsWithUpdate`, replacing each one's children in `nodes`. */
function rematerializeAllInstances(sceneGraph, symbolId, symbolsWithUpdate, nodes) {
  let nextNodes = nodes;
  const removeSubtree = (id) => {
    (nextNodes[id]?.children || []).forEach(removeSubtree);
    delete nextNodes[id];
  };
  Object.values(sceneGraph.nodes).forEach((node) => {
    if (node.properties?.symbolId !== symbolId) return;
    (node.children || []).forEach(removeSubtree);
    const materialized = rematerializeInstance(sceneGraph, node, symbolsWithUpdate);
    if (materialized) nextNodes = { ...nextNodes, ...materialized };
  });
  return nextNodes;
}

/**
 * Rename a symbol slot. Metadata-only -- no node stores the slot's name
 * (only its id, via fillSlot), so nothing needs re-materializing.
 */
export function renameSymbolSlot(sceneGraph, symbolId, slotId, name) {
  const symbol = sceneGraph.symbols?.[symbolId];
  if (!symbol) return null;
  const slots = symbol.slots.map((s) => (s.id === slotId ? { ...s, name } : s));
  return { ...sceneGraph, symbols: { ...sceneGraph.symbols, [symbolId]: { ...symbol, slots } } };
}

/**
 * Unassign a slot from one master node: the node keeps its current resolved
 * colour (already stored as a concrete `fill` alongside `fillSlot`, per
 * buildMaterializedInstance's convention) but stops tracking the slot, so
 * future recolours of that slot no longer touch it. Bumps rev and
 * re-materializes every instance, same as a master geometry edit, since
 * existing instances' materialized copies still carry the old `fillSlot`.
 */
export function unassignSlotFromNode(sceneGraph, symbolId, masterNodeId) {
  const symbol = sceneGraph.symbols?.[symbolId];
  const masterNode = symbol?.nodes?.[masterNodeId];
  if (!masterNode?.properties?.fillSlot) return null;

  const { fillSlot, ...restProps } = masterNode.properties;
  const updatedSymbol = {
    ...symbol,
    rev: symbol.rev + 1,
    nodes: { ...symbol.nodes, [masterNodeId]: { ...masterNode, properties: restProps } },
  };
  const symbolsWithUpdate = { ...sceneGraph.symbols, [symbolId]: updatedSymbol };
  const nextNodes = rematerializeAllInstances(sceneGraph, symbolId, symbolsWithUpdate, { ...sceneGraph.nodes });

  return { ...sceneGraph, nodes: nextNodes, symbols: symbolsWithUpdate };
}

/**
 * List every group node inside a symbol master, in document order (a
 * depth-first, pre-order walk from rootIds) -- for the publish modal's
 * Parts section (Phase 11f). `isPart`/`name` read the master's own stored
 * properties, never a rendered fallback: LayersPanel's "Group"/"Rectangle"
 * placeholder labels are derived at render time and never stored, so an
 * unnamed node must read back as unnamed here too, not as "Group".
 */
export function listSymbolPartCandidates(symbol) {
  if (!symbol) return [];
  const result = [];
  const visited = new Set();
  const walk = (id, depth) => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = symbol.nodes?.[id];
    if (!node) return;
    if (node.type === 'group') {
      result.push({
        id,
        name: node.properties?.name || '',
        depth,
        isPart: node.properties?.isPart === true,
      });
    }
    (node.children || []).forEach((cid) => walk(cid, depth + 1));
  };
  (symbol.rootIds || []).forEach((id) => walk(id, 0));
  return result;
}

/**
 * Mark (or unmark) a master group node as a publishable part (Phase 11f).
 * Metadata-only, like renameSymbolSlot above -- nothing reads `isPart` off
 * a materialized instance copy (only buildIconArtifact reads the master),
 * so this deliberately does NOT bump rev or re-materialize; doing so would
 * destroy and rebuild every placed instance for zero visual change.
 */
export function setSymbolNodePart(sceneGraph, symbolId, nodeId, isPart) {
  const symbol = sceneGraph.symbols?.[symbolId];
  const node = symbol?.nodes?.[nodeId];
  if (!node) return null;
  const nextSymbol = {
    ...symbol,
    nodes: { ...symbol.nodes, [nodeId]: { ...node, properties: { ...node.properties, isPart } } },
  };
  return { ...sceneGraph, symbols: { ...sceneGraph.symbols, [symbolId]: nextSymbol } };
}

/**
 * Rename a master node -- Phase 11f's part-naming UI writes here, but it
 * is the same `properties.name` field LayersPanel's own rename writes: one
 * concept, two editing surfaces, not a parallel "part name". Same
 * no-rev-bump reasoning as setSymbolNodePart above.
 */
export function renameSymbolNode(sceneGraph, symbolId, nodeId, name) {
  const symbol = sceneGraph.symbols?.[symbolId];
  const node = symbol?.nodes?.[nodeId];
  if (!node) return null;
  const nextSymbol = {
    ...symbol,
    nodes: { ...symbol.nodes, [nodeId]: { ...node, properties: { ...node.properties, name } } },
  };
  return { ...sceneGraph, symbols: { ...sceneGraph.symbols, [symbolId]: nextSymbol } };
}

/**
 * Recolour one instance: replace its `slotOverrides` wholesale and
 * re-materialize *only that instance* -- the master and every sibling
 * instance are untouched, matching the spec's "no effect on the master or
 * its siblings."
 */
export function applyInstanceSlotOverrides(sceneGraph, instanceId, slotOverrides) {
  const instanceNode = sceneGraph.nodes[instanceId];
  if (!instanceNode?.properties?.symbolId) return null;

  const nextNodes = { ...sceneGraph.nodes };
  const removeSubtree = (id) => {
    (nextNodes[id]?.children || []).forEach(removeSubtree);
    delete nextNodes[id];
  };
  (instanceNode.children || []).forEach(removeSubtree);

  const updatedInstanceNode = { ...instanceNode, properties: { ...instanceNode.properties, slotOverrides } };
  const materialized = rematerializeInstance(sceneGraph, updatedInstanceNode);
  if (!materialized) return null;

  return { ...sceneGraph, nodes: { ...nextNodes, ...materialized } };
}

/**
 * Commit an "Edit master" session on `instanceId`: read its current
 * (edited) child subtree back into `sceneGraph.symbols[symbolId].nodes`,
 * bump `rev`, and re-materialize every instance of that symbol (the
 * just-edited one included) from the updated master, each keeping its own
 * transform/slotOverrides. Master node ids are recovered by reversing
 * buildMaterializedInstance's own `${instanceId}-s-${masterId}` convention
 * rather than tracking a parallel id map. Returns the fully-updated scene
 * graph, or null if `instanceId` isn't a real instance.
 *
 * The trap this exists to avoid: a slotted child's *resolved* colour must
 * not be written back as the master's new default when that resolution
 * came from *this instance's own* `slotOverrides` -- that would silently
 * leak one instance's personal recolour into every other instance sharing
 * the slot. It's told apart from a genuine master-level edit (made
 * directly on the child, e.g. via the Edit Panel while unlocked, which
 * *should* propagate, per 9d) by checking whether the editing instance
 * itself carried an override for that slot: no override means the read
 * value is the master's own (unchanged or freshly edited) and is safe to
 * keep; an override means it must fall back to the old master value
 * instead.
 */
export function commitMasterEdit(sceneGraph, instanceId, symbolId) {
  const symbol = sceneGraph.symbols?.[symbolId];
  const instanceNode = sceneGraph.nodes[instanceId];
  if (!symbol || !instanceNode) return null;

  const editingOverrides = instanceNode.properties?.slotOverrides || {};
  const prefix = `${instanceId}-s-`;
  const idBack = (id) => (id.startsWith(prefix) ? id.slice(prefix.length) : id);

  const newMasterNodes = {};
  const walk = (derivedId) => {
    const node = sceneGraph.nodes[derivedId];
    if (!node) return;
    const masterId = idBack(derivedId);
    const oldMasterNode = symbol.nodes[masterId];
    const { symbolChildOf, fillSlot, strokeSlot, fill, stroke, ...restProps } = node.properties || {};
    const resolvedFill = fillSlot && editingOverrides[fillSlot] !== undefined ? oldMasterNode?.properties?.fill : fill;
    const resolvedStroke = strokeSlot && editingOverrides[strokeSlot] !== undefined ? oldMasterNode?.properties?.stroke : stroke;
    newMasterNodes[masterId] = {
      ...node,
      id: masterId,
      children: (node.children || []).map(idBack),
      properties: {
        ...restProps,
        ...(fillSlot ? { fillSlot, fill: resolvedFill } : { fill }),
        ...(strokeSlot ? { strokeSlot, stroke: resolvedStroke } : { stroke }),
        locked: true,
      },
    };
    (node.children || []).forEach(walk);
  };
  (instanceNode.children || []).forEach(walk);

  // A slot's own defaultColor is a cache of its assigned node(s)' fill, set
  // once at symbol-creation time -- a genuine master edit (the branch above
  // that keeps a non-overridden fill) can change that fill, so the cache
  // needs refreshing here or every OTHER instance's slot panel would show
  // the old colour while every instance's actual materialized render (which
  // reads the node fill directly, not the slot cache) shows the new one.
  const defaultColorBySlot = {};
  Object.values(newMasterNodes).forEach((node) => {
    const slotId = node.properties?.fillSlot;
    if (slotId && defaultColorBySlot[slotId] === undefined) defaultColorBySlot[slotId] = node.properties.fill;
  });
  const refreshedSlots = symbol.slots.map((slot) => (
    defaultColorBySlot[slot.id] !== undefined ? { ...slot, defaultColor: defaultColorBySlot[slot.id] } : slot
  ));

  const updatedSymbol = { ...symbol, rev: symbol.rev + 1, rootIds: instanceNode.children.map(idBack), nodes: newMasterNodes, slots: refreshedSlots };
  const symbolsWithUpdate = { ...sceneGraph.symbols, [symbolId]: updatedSymbol };
  const nextNodes = rematerializeAllInstances(sceneGraph, symbolId, symbolsWithUpdate, { ...sceneGraph.nodes });

  return { ...sceneGraph, nodes: nextNodes, symbols: symbolsWithUpdate };
}

/**
 * SC9 -- true when an Edit-master session changed nothing: `symbols` and every node outside the instance's subtree
 * are as they were at entry, and inside the subtree only the `locked` flags (which entering unlocked) differ. The
 * exit uses it to skip commitMasterEdit, which would otherwise bump `rev` and re-materialize every instance.
 */
export function isMasterEditUnchanged(startSg, currentSg, instanceId) {
  if (!startSg?.nodes || !currentSg?.nodes) return false;
  if (startSg.root !== currentSg.root) return false;
  if (startSg.symbols !== currentSg.symbols && JSON.stringify(startSg.symbols) !== JSON.stringify(currentSg.symbols)) return false;

  const before = startSg.nodes;
  const after = currentSg.nodes;
  const inSubtree = new Set();
  const collect = (id) => (before[id]?.children || []).forEach((childId) => { inSubtree.add(childId); collect(childId); });
  collect(instanceId);

  const withoutLock = (node) => {
    const props = { ...node.properties };
    delete props.locked;
    return JSON.stringify({ ...node, properties: props });
  };
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const id of ids) {
    const a = before[id];
    const b = after[id];
    if (a === b) continue;
    if (!a || !b) return false;
    if (inSubtree.has(id) ? withoutLock(a) !== withoutLock(b) : JSON.stringify(a) !== JSON.stringify(b)) return false;
  }
  return true;
}

export const ICON_ARTIFACT_FORMAT = 'scisketch-icon@1';

/**
 * Build a self-contained icon artifact from a symbol -- verbatim the fields
 * the spec calls out (format, name, slots, width, height, rootIds, nodes),
 * deliberately dropping `id`/`rev`: an import creates its own id and starts
 * rev fresh, so carrying the source symbol's would be misleading, not useful.
 */
export function buildIconArtifact(symbol) {
  if (!symbol) return null;
  return {
    format: ICON_ARTIFACT_FORMAT,
    name: symbol.name,
    slots: symbol.slots,
    width: symbol.width,
    height: symbol.height,
    rootIds: symbol.rootIds,
    nodes: symbol.nodes,
  };
}

/**
 * Import an icon artifact into `sceneGraph`: register it as a new symbol
 * (fresh id, rev 1) and place one instance of it, reusing placeInstance --
 * the same "create symbol, then place" shape createSymbolFromNodes already
 * produces. Each symbol's `nodes` map is its own isolated namespace (never
 * merged into the live document's `sceneGraph.nodes`), so copying an
 * artifact's `nodes` verbatim under a new symbolId can't collide with
 * anything already in the target document, regardless of which document
 * the artifact came from.
 */
export function importIconArtifact(sceneGraph, artifact, options = {}) {
  if (!sceneGraph?.nodes || artifact?.format !== ICON_ARTIFACT_FORMAT) return null;

  const symbolId = genId('sym');
  const symbol = {
    id: symbolId,
    name: artifact.name || 'Imported icon',
    rev: 1,
    slots: artifact.slots || [],
    width: artifact.width || 0,
    height: artifact.height || 0,
    rootIds: artifact.rootIds || [],
    nodes: artifact.nodes || {},
  };

  const withSymbol = { ...sceneGraph, symbols: { ...(sceneGraph.symbols || {}), [symbolId]: symbol } };
  const placed = placeInstance(withSymbol, symbolId, options.x ?? 100, options.y ?? 100);
  if (!placed) return null;

  return { sceneGraph: placed.sceneGraph, symbolId, instanceId: placed.instanceId };
}

/**
 * Phase 11g -- extract one part (a node marked `isPart` in 11f) out of its
 * parent icon's artifact into a self-contained artifact of its own, for
 * the icon panel to load and place independently. `nodeId` + every
 * descendant, walked directly over the artifact's own flat `nodes` map
 * (not `collectSubtree`, which expects a live `sceneGraph.nodes`).
 *
 * No bounds math needed here, deliberately: the extracted subtree's
 * transforms stay in the parent's coordinate space, but
 * svgStringToPathDescriptors (PathGeometry.js) ignores an SVG's declared
 * viewBox/width/height and fits the actual drawn content's bounding box
 * instead -- so rendering only the part subtree auto-crops and normalises
 * it, and every downstream placement step (buildSvgImportShape,
 * handleItemClick, handleDragStart) works completely unchanged.
 */
export function extractPartArtifact(artifact, nodeId) {
  if (!artifact?.nodes?.[nodeId]) return null;

  const collected = {};
  const visited = new Set();
  const walk = (id) => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = artifact.nodes[id];
    if (!node) return;
    collected[id] = node;
    (node.children || []).forEach(walk);
  };
  walk(nodeId);

  return {
    format: ICON_ARTIFACT_FORMAT,
    name: artifact.nodes[nodeId].properties?.name || artifact.name,
    slots: [],
    width: artifact.width,
    height: artifact.height,
    rootIds: [nodeId],
    nodes: collected,
  };
}
