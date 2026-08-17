/**
 * Symbol / instance utilities (Phase 9c)
 *
 * Data model (see handoff.md's Phase 9 spec for the full reasoning):
 *
 *   sceneGraph.symbols[symbolId] = {
 *     id, name, rev,
 *     slots: [{ id, name, defaultColor }],   // empty until 9e derives them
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

const genId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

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

  const materialized = buildMaterializedInstance(sceneGraph, symbolId, instanceId, { x, y, rotation: options.rotation, scaleX: options.scaleX, scaleY: options.scaleY });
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

  const subtreeNodes = collectSubtree(working, groupNode.children);
  const childTransforms = groupNode.children.map((id) => working.nodes[id]?.transform).filter(Boolean);
  const xs = childTransforms.map((t) => t.x || 0);
  const ys = childTransforms.map((t) => t.y || 0);
  const width = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
  const height = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;

  const symbolId = genId('sym');
  const symbol = {
    id: symbolId,
    name: options.name || 'Symbol',
    rev: 1,
    slots: [],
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
 * The trap this exists to avoid: an edited child's *resolved* fill/stroke
 * (if it came from a slot) must not be written back as a fixed color --
 * that would silently turn the slot into a constant for every future
 * instance. Not yet reachable in practice (9e hasn't shipped slot markers
 * on any real symbol), but the strip below is unconditional so it's
 * correct the moment 9e does.
 */
export function commitMasterEdit(sceneGraph, instanceId, symbolId) {
  const symbol = sceneGraph.symbols?.[symbolId];
  const instanceNode = sceneGraph.nodes[instanceId];
  if (!symbol || !instanceNode) return null;

  const prefix = `${instanceId}-s-`;
  const idBack = (id) => (id.startsWith(prefix) ? id.slice(prefix.length) : id);

  const newMasterNodes = {};
  const walk = (derivedId) => {
    const node = sceneGraph.nodes[derivedId];
    if (!node) return;
    const { symbolChildOf, fillSlot, strokeSlot, fill, stroke, ...restProps } = node.properties || {};
    newMasterNodes[idBack(derivedId)] = {
      ...node,
      id: idBack(derivedId),
      children: (node.children || []).map(idBack),
      properties: {
        ...restProps,
        ...(fillSlot ? { fillSlot } : { fill }),
        ...(strokeSlot ? { strokeSlot } : { stroke }),
        locked: true,
      },
    };
    (node.children || []).forEach(walk);
  };
  (instanceNode.children || []).forEach(walk);

  const updatedSymbol = { ...symbol, rev: symbol.rev + 1, rootIds: instanceNode.children.map(idBack), nodes: newMasterNodes };
  const symbolsWithUpdate = { ...sceneGraph.symbols, [symbolId]: updatedSymbol };

  let nextNodes = { ...sceneGraph.nodes };
  const removeSubtree = (id) => {
    (nextNodes[id]?.children || []).forEach(removeSubtree);
    delete nextNodes[id];
  };

  Object.values(sceneGraph.nodes).forEach((node) => {
    if (node.properties?.symbolId !== symbolId) return;
    (node.children || []).forEach(removeSubtree);
    const materialized = buildMaterializedInstance({ ...sceneGraph, symbols: symbolsWithUpdate }, symbolId, node.id, {
      x: node.transform?.x, y: node.transform?.y, rotation: node.transform?.rotation,
      scaleX: node.transform?.scaleX, scaleY: node.transform?.scaleY,
      slotOverrides: node.properties?.slotOverrides || {},
    });
    if (!materialized) return;
    materialized[node.id] = { ...materialized[node.id], parent: node.parent };
    nextNodes = { ...nextNodes, ...materialized };
  });

  return { ...sceneGraph, nodes: nextNodes, symbols: symbolsWithUpdate };
}
