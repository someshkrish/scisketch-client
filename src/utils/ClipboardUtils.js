/**
 * SC4 -- the one duplicate / copy / paste / cut core. Every entry point (Cmd+D, menu Duplicate, Cmd+C/X, Cmd+V,
 * menu Cut/Copy/Paste) works on the selection's TOP-LEVEL ids, never its leaves, so a plain group is copied as an
 * intact subtree and a symbol instance is re-placed as a real instance (freshly materialized, locked children,
 * `symbolChildOf` pointing at the new instance) instead of being flattened into orphan leaves.
 *
 * Lives beside SceneGraphUtils rather than inside it because an instance has to go back through SymbolUtils'
 * placeInstance, and SymbolUtils already imports SceneGraphUtils.
 */
import { placeInstance } from './SymbolUtils';
import { isNodeLocked } from './SceneGraphUtils';

export const DUPLICATE_OFFSET = 24;

const genNodeId = (type) => `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/**
 * Capture a node as a plain, scene-graph-independent descriptor (this is what the clipboard stores, and it
 * outlives a sketch switch). An instance is { kind: 'instance', symbolId, transform, properties } -- its
 * materialized children are NOT captured, they are re-derived from the symbol on placement. A group nests its
 * children's descriptors; anything else is a leaf.
 */
export function snapshotNode(sceneGraph, nodeId) {
  const node = sceneGraph?.nodes?.[nodeId];
  if (!node || node.type === 'root') return null;
  const transform = { ...node.transform };
  const properties = { ...node.properties };
  if (properties.symbolId) {
    return { kind: 'instance', symbolId: properties.symbolId, transform, properties };
  }
  if (node.type === 'group') {
    return {
      kind: 'group',
      transform,
      properties,
      children: (node.children || []).map((cid) => snapshotNode(sceneGraph, cid)).filter(Boolean),
    };
  }
  return { kind: 'leaf', type: node.type, transform, properties };
}

export function snapshotSelection(sceneGraph, topLevelIds) {
  return (topLevelIds || []).map((id) => snapshotNode(sceneGraph, id)).filter(Boolean);
}

function insertChild(sceneGraph, parentId, childId, index) {
  const parent = sceneGraph.nodes[parentId];
  const children = [...(parent.children || [])];
  const at = index == null || index > children.length ? children.length : index;
  children.splice(at, 0, childId);
  return { ...sceneGraph, nodes: { ...sceneGraph.nodes, [parentId]: { ...parent, children } } };
}

/**
 * Materialize one descriptor under `parentId` at `insertIndex`. Returns { sceneGraph, id } or null when it can't
 * be placed (an instance whose symbol this scene graph doesn't have). `topLevel` copies come out unlocked (BF2 D5:
 * a duplicate of a locked node is an independent, editable copy) and get the x/y offset; a group's descendants
 * keep their group-local coordinates and their own flags. `keepInstanceLink` keeps `symbolChildOf` (a duplicate
 * inside an Edit-master session stays a child of that instance); a paste drops it, so nothing pasted can claim to
 * belong to an instance it isn't parented under.
 */
function materialize(sceneGraph, desc, parentId, insertIndex, { dx, dy, topLevel, keepInstanceLink, skipped }) {
  const t = desc.transform || {};
  const dropLink = (props) => {
    if (keepInstanceLink || !props.symbolChildOf) return props;
    const { symbolChildOf, ...rest } = props; // eslint-disable-line no-unused-vars
    return rest;
  };

  if (desc.kind === 'instance') {
    const placed = placeInstance(sceneGraph, desc.symbolId, (t.x || 0) + dx, (t.y || 0) + dy, {
      rotation: t.rotation,
      scaleX: t.scaleX,
      scaleY: t.scaleY,
      parentId,
      insertIndex,
      slotOverrides: desc.properties?.slotOverrides,
    });
    if (!placed) {
      skipped.push(desc);
      return null;
    }
    const placedNode = placed.sceneGraph.nodes[placed.instanceId];
    const properties = {
      ...dropLink(desc.properties),
      // What placeInstance derived for the new instance wins over the copied values.
      symbolId: placedNode.properties.symbolId,
      symbolRev: placedNode.properties.symbolRev,
      slotOverrides: placedNode.properties.slotOverrides,
      locked: topLevel ? false : !!desc.properties?.locked,
    };
    const transform = { ...placedNode.transform, skewX: t.skewX || 0, skewY: t.skewY || 0 };
    return {
      sceneGraph: {
        ...placed.sceneGraph,
        nodes: { ...placed.sceneGraph.nodes, [placed.instanceId]: { ...placedNode, properties, transform } },
      },
      id: placed.instanceId,
    };
  }

  const type = desc.kind === 'group' ? 'group' : desc.type;
  const id = genNodeId(type);
  const timestamp = new Date().toISOString();
  const node = {
    id,
    type,
    parent: parentId,
    children: [],
    transform: { skewX: 0, skewY: 0, ...t, x: (t.x || 0) + dx, y: (t.y || 0) + dy },
    properties: { ...dropLink(desc.properties), ...(topLevel ? { locked: false } : {}) },
    metadata: { createdAt: timestamp, modifiedAt: timestamp },
  };
  let next = insertChild({ ...sceneGraph, nodes: { ...sceneGraph.nodes, [id]: node } }, parentId, id, insertIndex);

  if (desc.kind === 'group') {
    for (const child of desc.children) {
      const result = materialize(next, child, id, undefined, { dx: 0, dy: 0, topLevel: false, keepInstanceLink, skipped });
      if (result) next = result.sceneGraph;
    }
  }
  return { sceneGraph: next, id };
}

/**
 * Duplicate each top-level node next to its original: same parent, the slot right after it in draw order,
 * offset by DUPLICATE_OFFSET. Returns { sceneGraph, newIds } (newIds in selection order).
 */
export function duplicateNodes(sceneGraph, topLevelIds) {
  let next = sceneGraph;
  const newIds = [];
  const skipped = [];
  topLevelIds.forEach((id) => {
    const original = sceneGraph.nodes[id];
    const desc = snapshotNode(sceneGraph, id);
    if (!original || !desc) return;
    const parentId = original.parent || sceneGraph.root;
    const index = (next.nodes[parentId]?.children || []).indexOf(id);
    const result = materialize(next, desc, parentId, index < 0 ? undefined : index + 1, {
      dx: DUPLICATE_OFFSET, dy: DUPLICATE_OFFSET, topLevel: true, keepInstanceLink: true, skipped,
    });
    if (result) {
      next = result.sceneGraph;
      newIds.push(result.id);
    }
  });
  return { sceneGraph: next, newIds, skipped };
}

/**
 * Paste clipboard descriptors at the end of the scene root, offset by DUPLICATE_OFFSET. An instance whose symbol
 * is missing from `sceneGraph.symbols` (the clipboard outlived a switch to another sketch) is skipped and
 * reported in `skipped`; symbol definitions are never copied across sketches.
 */
export function pasteDescriptors(sceneGraph, descriptors) {
  let next = sceneGraph;
  const newIds = [];
  const skipped = [];
  descriptors.forEach((desc) => {
    const result = materialize(next, desc, sceneGraph.root, undefined, {
      dx: DUPLICATE_OFFSET, dy: DUPLICATE_OFFSET, topLevel: true, keepInstanceLink: false, skipped,
    });
    if (result) {
      next = result.sceneGraph;
      newIds.push(result.id);
    }
  });
  return { sceneGraph: next, newIds, skipped };
}

const hasUserLockBelow = (nodes, id) => (nodes[id]?.children || []).some((cid) => {
  const child = nodes[cid];
  return !!child && ((child.properties?.locked && !child.properties?.symbolChildOf) || hasUserLockBelow(nodes, cid));
});

/**
 * SC6 -- which of the selection's top-level ids a Delete may remove. A node that is locked itself or under a locked
 * ancestor is skipped silently; a symbol-instance child outside its Edit master (`editMaster`) and a plain group
 * holding a user-locked node (`containsLocked`) are refused with feedback. A whole instance is deletable: its
 * children's structural lock (`symbolChildOf`) is not a user lock.
 */
export function planDelete(sceneGraph, nodeIds, editingInstanceId) {
  const nodes = sceneGraph?.nodes || {};
  const plan = { ids: [], editMaster: false, containsLocked: false };
  nodeIds.forEach((id) => {
    if (!nodes[id]) return;
    const owner = nodes[id].properties?.symbolChildOf;
    if (owner && owner !== editingInstanceId) { plan.editMaster = true; return; }
    if (isNodeLocked(sceneGraph, id)) return;
    if (hasUserLockBelow(nodes, id)) { plan.containsLocked = true; return; }
    plan.ids.push(id);
  });
  return plan;
}

/**
 * Remove each node together with all its descendants (cut, delete). A plain group (not an instance, not the root)
 * left childless by the removal is pruned too, cascading upward; groups that were already empty are never touched.
 */
export function removeNodesWithSubtrees(sceneGraph, nodeIds) {
  const nodes = { ...sceneGraph.nodes };
  const drop = (id) => {
    const node = nodes[id];
    if (!node) return;
    (node.children || []).forEach(drop);
    delete nodes[id];
  };
  const emptied = [];
  nodeIds.forEach((id) => {
    const node = nodes[id];
    if (!node) return;
    const parent = nodes[node.parent];
    if (parent) {
      nodes[node.parent] = { ...parent, children: (parent.children || []).filter((cid) => cid !== id) };
      emptied.push(node.parent);
    }
    drop(id);
  });
  emptied.forEach((startId) => {
    let current = nodes[startId];
    while (current && current.type === 'group' && !current.properties?.symbolId && current.parent && !current.children?.length) {
      const parent = nodes[current.parent];
      delete nodes[current.id];
      if (!parent) break;
      nodes[parent.id] = { ...parent, children: (parent.children || []).filter((cid) => cid !== current.id) };
      current = nodes[parent.id];
    }
  });
  return { ...sceneGraph, nodes };
}
