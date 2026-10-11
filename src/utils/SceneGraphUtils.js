/**
 * Scene Graph Helper Utilities
 * Functions for converting between sceneGraph and render trees/flat arrays
 */

/**
 * Convert sceneGraph to hierarchical render tree (for Konva Group rendering)
 * Returns array of { type: 'group'|'shape', ...data }
 */
export function sceneGraphToRenderTree(sceneGraph) {
  if (!sceneGraph || !sceneGraph.nodes || !sceneGraph.root) {
    return [];
  }

  const rootNode = sceneGraph.nodes[sceneGraph.root];
  if (!rootNode || !rootNode.children) {
    return [];
  }

  // BF2 (D3) -- lock inherits down the tree: a node under a locked
  // ancestor is treated as locked even when its own flag is false.
  // Threaded through the recursion (each level already knows its
  // parent's resolved state) rather than re-walked per node via
  // isNodeLocked, since this function already visits every node once.
  // Baked into the render tree here, not computed downstream, so
  // RenderShape's `!shape.locked` and RenderGroup's
  // `!group.properties?.locked` -- the two places that actually gate
  // Konva's `draggable` -- pick it up with no changes of their own.
  const buildTree = (nodeId, inheritedLocked = false) => {
    const node = sceneGraph.nodes[nodeId];
    if (!node) return null;

    const effectiveLocked = inheritedLocked || !!node.properties?.locked;

    if (node.type === 'group') {
      // Build group with its children
      const children = (node.children || [])
        .map(childId => buildTree(childId, effectiveLocked))
        .filter(Boolean);

      return {
        type: 'group',
        id: node.id,
        transform: node.transform || { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
        properties: { ...node.properties, locked: effectiveLocked },
        children
      };
    } else if (node.type !== 'root') {
      // It's a shape - convert to flat shape object with LOCAL coordinates
      return {
        type: 'shape',
        shape: {
          id: node.id,
          type: node.type,
          x: node.transform?.x || 0,
          y: node.transform?.y || 0,
          rotation: node.transform?.rotation || 0,
          scaleX: node.transform?.scaleX || 1,
          scaleY: node.transform?.scaleY || 1,
          ...node.properties,
          locked: effectiveLocked
        }
      };
    }

    return null;
  };

  // Build tree for each root child
  return rootNode.children
    .map(childId => buildTree(childId))
    .filter(Boolean);
}

/**
 * Convert sceneGraph to flat figure array (for backward compatibility)
 * Extracts nodes from sceneGraph and flattens to shape objects with WORLD coordinates
 */
export function sceneGraphToFigure(sceneGraph) {
  if (!sceneGraph || !sceneGraph.nodes || !sceneGraph.root) {
    return [];
  }

  const rootNode = sceneGraph.nodes[sceneGraph.root];
  if (!rootNode || !rootNode.children) {
    return [];
  }

  const result = [];

  // Process each root child
  rootNode.children.forEach(childId => {
    collectRenderableNodes(sceneGraph, childId, result);
  });

  // Convert to flat shapes with world coordinates
  return result.map(node => {
    const worldTransform = localToWorld(sceneGraph, node.id);

    return {
      id: node.id,
      type: node.type,
      ...worldTransform,
      ...node.properties,
      // Store group info for selection
      _groupId: node.parent !== sceneGraph.root ? node.parent : null,
      _isInGroup: node.parent !== sceneGraph.root
    };
  }).filter(Boolean);
}

/**
 * Convert flat figure array to sceneGraph structure
 */
export function figureToSceneGraph(figure, rootId) {
  const nodes = {};

  // Create root node
  nodes[rootId] = {
    id: rootId,
    type: 'root',
    parent: null,
    children: [],
    transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
    properties: {},
    metadata: {
      createdAt: new Date().toISOString(),
      modifiedAt: new Date().toISOString()
    }
  };

  // Convert each shape to a node
  figure.forEach(shape => {
    const { id, type, x, y, rotation, scaleX, scaleY, ...properties } = shape;

    nodes[id] = {
      id,
      type,
      parent: rootId,
      children: [],
      transform: {
        x: x || 0,
        y: y || 0,
        rotation: rotation || 0,
        scaleX: scaleX || 1,
        scaleY: scaleY || 1,
        skewX: 0,
        skewY: 0
      },
      properties: {
        ...properties,
        opacity: properties.opacity ?? 1,
        visible: properties.visible ?? true,
        draggable: properties.draggable ?? true,
        locked: properties.locked ?? false
      },
      metadata: {
        createdAt: new Date().toISOString(),
        modifiedAt: new Date().toISOString()
      }
    };

    // Add to root's children
    nodes[rootId].children.push(id);
  });

  return {
    root: rootId,
    nodes
  };
}

/**
 * Update a node's transform in the sceneGraph
 */
export function updateNodeTransform(sceneGraph, nodeId, transformUpdates) {
  const node = sceneGraph.nodes[nodeId];
  if (!node) return sceneGraph;

  return {
    ...sceneGraph,
    nodes: {
      ...sceneGraph.nodes,
      [nodeId]: {
        ...node,
        transform: {
          ...node.transform,
          ...transformUpdates
        },
        metadata: {
          ...node.metadata,
          modifiedAt: new Date().toISOString()
        }
      }
    }
  };
}

/**
 * Update a node's properties in the sceneGraph
 */
export function updateNodeProperties(sceneGraph, nodeId, propertyUpdates) {
  const node = sceneGraph.nodes[nodeId];
  if (!node) return sceneGraph;

  return {
    ...sceneGraph,
    nodes: {
      ...sceneGraph.nodes,
      [nodeId]: {
        ...node,
        properties: {
          ...node.properties,
          ...propertyUpdates
        },
        metadata: {
          ...node.metadata,
          modifiedAt: new Date().toISOString()
        }
      }
    }
  };
}

/**
 * Add a new node to sceneGraph. `shape.children`, if present, is an array of
 * child shape descriptors (own id/type/properties, no x/y needed -- they sit
 * at the new node's local origin) that become real child nodes parented to
 * the new node in the same call -- e.g. a multi-path SVG import (Phase 8e)
 * landing as one `group` node with several `path` children, the same shape
 * handleConvertToPath already builds manually for compound shapes. Ordinary
 * single-node callers never pass `children`, so this is purely additive.
 */
export function addNodeToSceneGraph(sceneGraph, shape) {
  const { id, type, x, y, rotation, scaleX, scaleY, children: childShapes, ...properties } = shape;
  const rootId = sceneGraph.root;
  const timestamp = new Date().toISOString();

  const childIds = [];
  const childNodes = {};
  if (Array.isArray(childShapes)) {
    childShapes.forEach((child) => {
      const { id: childId, type: childType, x: cx, y: cy, rotation: cr, scaleX: csx, scaleY: csy, ...childProperties } = child;
      childIds.push(childId);
      childNodes[childId] = {
        id: childId,
        type: childType,
        parent: id,
        children: [],
        transform: {
          x: cx || 0,
          y: cy || 0,
          rotation: cr || 0,
          scaleX: csx || 1,
          scaleY: csy || 1,
          skewX: 0,
          skewY: 0
        },
        properties: {
          ...childProperties,
          opacity: childProperties.opacity ?? 1,
          visible: childProperties.visible ?? true,
          draggable: childProperties.draggable ?? true,
          locked: childProperties.locked ?? false
        },
        metadata: { createdAt: timestamp, modifiedAt: timestamp }
      };
    });
  }

  const newNode = {
    id,
    type,
    parent: rootId,
    children: childIds,
    transform: {
      x: x || 0,
      y: y || 0,
      rotation: rotation || 0,
      scaleX: scaleX || 1,
      scaleY: scaleY || 1,
      skewX: 0,
      skewY: 0
    },
    properties: {
      ...properties,
      opacity: properties.opacity ?? 1,
      visible: properties.visible ?? true,
      draggable: properties.draggable ?? true,
      locked: properties.locked ?? false
    },
    metadata: {
      createdAt: timestamp,
      modifiedAt: timestamp
    }
  };

  return {
    ...sceneGraph,
    nodes: {
      ...sceneGraph.nodes,
      ...childNodes,
      [id]: newNode,
      [rootId]: {
        ...sceneGraph.nodes[rootId],
        children: sceneGraph.nodes[rootId].children.includes(id)
          ? sceneGraph.nodes[rootId].children
          : [...sceneGraph.nodes[rootId].children, id]
      }
    }
  };
}

/**
 * Remove a node from sceneGraph
 */
export function removeNodeFromSceneGraph(sceneGraph, nodeId) {
  const node = sceneGraph.nodes[nodeId];
  if (!node) return sceneGraph;

  const parentId = node.parent;
  const parent = sceneGraph.nodes[parentId];

  const newNodes = { ...sceneGraph.nodes };
  delete newNodes[nodeId];

  // Remove from parent's children
  if (parent) {
    newNodes[parentId] = {
      ...parent,
      children: parent.children.filter(id => id !== nodeId)
    };
  }

  return {
    ...sceneGraph,
    nodes: newNodes
  };
}

/**
 * Reorder children in sceneGraph (for z-index changes)
 */
export function reorderChildren(sceneGraph, parentId, fromIndex, toIndex) {
  const parent = sceneGraph.nodes[parentId];
  if (!parent) return sceneGraph;

  const children = [...parent.children];
  const [moved] = children.splice(fromIndex, 1);
  children.splice(toIndex, 0, moved);

  return {
    ...sceneGraph,
    nodes: {
      ...sceneGraph.nodes,
      [parentId]: {
        ...parent,
        children
      }
    }
  };
}

/**
 * Get the top-level group ID for a node (for selection)
 * Returns null if node is not in a group
 *
 * Phase 9b -- `stopAtParentId`, when given, halts the climb at the node
 * whose *parent* is `stopAtParentId` instead of climbing to the true
 * outermost group -- the isolation-mode boundary, mirroring
 * canvasAreaUtils.js's getRootGroup (a different, render-time-map-based
 * climb used for click/hover resolution; this one walks the scene graph's
 * own `parent` references and is what selectedTopLevelIds and the
 * Selection class's add()/remove() use). Omitted, this is the original
 * unconditional full climb every pre-9b call site still relies on.
 */
export function getTopLevelGroup(sceneGraph, nodeId, stopAtParentId = null) {
  const node = sceneGraph.nodes[nodeId];
  if (!node) return null;

  // Not in a group
  if (node.parent === sceneGraph.root || !node.parent) {
    return null;
  }

  // A node that is *itself* already a direct child of the isolation root
  // has no group to expand within the current scope -- same as a true
  // top-level node above (mirrors that check, at the isolation boundary
  // instead of the scene root). Returning nodeId here (an earlier version
  // of this fix did) is wrong: callers treat a truthy return as "expand
  // this as a group," and nodeId is a leaf, not a group.
  if (stopAtParentId != null && node.parent === stopAtParentId) {
    return null;
  }

  // Walk up to find top-level group
  let currentId = node.parent;
  let current = sceneGraph.nodes[currentId];

  while (current && current.parent !== sceneGraph.root) {
    if (stopAtParentId != null && current.parent === stopAtParentId) {
      return currentId;
    }
    currentId = current.parent;
    current = sceneGraph.nodes[currentId];
  }

  return currentId;
}

/**
 * Get all node IDs in a group (including nested groups)
 */
export function getGroupNodes(sceneGraph, groupId) {
  const group = sceneGraph.nodes[groupId];
  if (!group || group.type !== 'group') return [];

  const result = [];

  function collect(nodeId) {
    const node = sceneGraph.nodes[nodeId];
    if (!node) return;

    if (node.type === 'group') {
      (node.children || []).forEach(collect);
    } else {
      result.push(nodeId);
    }
  }

  (group.children || []).forEach(collect);
  return result;
}

/**
 * Recursively collect all renderable nodes (excluding groups)
 */
function collectRenderableNodes(sceneGraph, nodeId, result = []) {
  const node = sceneGraph.nodes[nodeId];
  if (!node) return result;

  // If it's a group, recurse into children
  if (node.type === 'group') {
    (node.children || []).forEach(childId => {
      collectRenderableNodes(sceneGraph, childId, result);
    });
  } else if (node.type !== 'root') {
    // It's a renderable shape
    result.push(node);
  }

  return result;
}

/**
 * Convert local coordinates to world coordinates
 * Applies parent transforms recursively
 */
function localToWorld(sceneGraph, nodeId) {
  const node = sceneGraph.nodes[nodeId];
  if (!node) return { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };

  // Base case: root or no parent
  if (!node.parent || node.parent === sceneGraph.root) {
    return {
      x: node.transform?.x || 0,
      y: node.transform?.y || 0,
      rotation: node.transform?.rotation || 0,
      scaleX: node.transform?.scaleX || 1,
      scaleY: node.transform?.scaleY || 1
    };
  }

  // Recursive case: apply parent transform
  const parentWorld = localToWorld(sceneGraph, node.parent);
  const parent = sceneGraph.nodes[node.parent];

  // Apply parent's rotation to child's position
  const angle = (parentWorld.rotation || 0) * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const localX = (node.transform?.x || 0) * (parent?.transform?.scaleX || 1);
  const localY = (node.transform?.y || 0) * (parent?.transform?.scaleY || 1);

  return {
    x: parentWorld.x + (localX * cos - localY * sin),
    y: parentWorld.y + (localX * sin + localY * cos),
    rotation: parentWorld.rotation + (node.transform?.rotation || 0),
    scaleX: parentWorld.scaleX * (node.transform?.scaleX || 1),
    scaleY: parentWorld.scaleY * (node.transform?.scaleY || 1)
  };
}

/**
 * Update group transform in scene graph
 */
export function updateGroupTransform(sceneGraph, groupId, transformUpdates) {
  const group = sceneGraph.nodes[groupId];
  if (!group || group.type !== 'group') return sceneGraph;

  return {
    ...sceneGraph,
    nodes: {
      ...sceneGraph.nodes,
      [groupId]: {
        ...group,
        transform: {
          ...group.transform,
          ...transformUpdates
        },
        metadata: {
          ...group.metadata,
          modifiedAt: new Date().toISOString()
        }
      }
    }
  };
}

function ensureTransform(transform = {}) {
  return {
    x: transform.x || 0,
    y: transform.y || 0,
    rotation: transform.rotation || 0,
    scaleX: transform.scaleX || 1,
    scaleY: transform.scaleY || 1,
    skewX: transform.skewX || 0,
    skewY: transform.skewY || 0
  };
}

function getParentWorldTransform(sceneGraph, parentId) {
  if (!parentId || parentId === sceneGraph.root) {
    return ensureTransform();
  }
  return ensureTransform(localToWorld(sceneGraph, parentId));
}

function worldToLocal(parentWorld, worldTransform) {
  const parent = ensureTransform(parentWorld);
  const world = ensureTransform(worldTransform);

  const dx = world.x - parent.x;
  const dy = world.y - parent.y;
  const angle = -(parent.rotation || 0) * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const unrotatedX = dx * cos - dy * sin;
  const unrotatedY = dx * sin + dy * cos;

  return {
    x: unrotatedX / (parent.scaleX || 1),
    y: unrotatedY / (parent.scaleY || 1),
    rotation: (world.rotation || 0) - (parent.rotation || 0),
    scaleX: (world.scaleX || 1) / (parent.scaleX || 1),
    scaleY: (world.scaleY || 1) / (parent.scaleY || 1),
    skewX: world.skewX || 0,
    skewY: world.skewY || 0
  };
}

/**
 * Checks if a node has a selected ancestor in the scene graph.
 * @param {Object} sceneGraph - The scene graph object containing nodes and root reference.
 * @param {Set} selectedSet - A Set of selected node IDs.
 * @param {string|number} nodeId - The ID of the node to check for selected ancestors.
 * @returns {boolean} True if the node has a selected ancestor, false otherwise.
 */
function hasSelectedAncestor(sceneGraph, selectedSet, nodeId) {
  let current = sceneGraph.nodes[nodeId];
  while (current && current.parent && current.parent !== sceneGraph.root) {
    if (selectedSet.has(current.parent)) {
      return true;
    }
    current = sceneGraph.nodes[current.parent];
  }
  return false;
}

/**
 * Group selected nodes/groups into a new group.
 * Preserves world transforms and allows mixed selection of individual + group nodes.
 */
export function groupSelectedNodes(sceneGraph, selectedIds = []) {
  if (!sceneGraph || !sceneGraph.nodes || !sceneGraph.root) {
    return null;
  }

  const uniqueSelected = Array.from(new Set(selectedIds)).filter((id) => {
    const node = sceneGraph.nodes[id];
    return node && node.type !== 'root';
  });

  if (uniqueSelected.length < 2) {
    return null;
  }

  const selectedSet = new Set(uniqueSelected);
  const movableIds = uniqueSelected.filter((id) => !hasSelectedAncestor(sceneGraph, selectedSet, id));

  if (movableIds.length < 2) {
    return null;
  }

  const firstNode = sceneGraph.nodes[movableIds[0]];
  const sameParent = movableIds.every((id) => sceneGraph.nodes[id]?.parent === firstNode.parent);
  const commonParentId = sameParent ? firstNode.parent : sceneGraph.root;
  const parentNode = sceneGraph.nodes[commonParentId];

  if (!parentNode) {
    return null;
  }

  const worldEntries = movableIds.map((id) => ({ id, world: ensureTransform(localToWorld(sceneGraph, id)) }));
  const groupWorldX = Math.min(...worldEntries.map((entry) => entry.world.x));
  const groupWorldY = Math.min(...worldEntries.map((entry) => entry.world.y));
  const groupWorldTransform = ensureTransform({ x: groupWorldX, y: groupWorldY });

  const parentWorld = getParentWorldTransform(sceneGraph, commonParentId);
  const newGroupLocalTransform = worldToLocal(parentWorld, groupWorldTransform);

  const timestamp = new Date().toISOString();
  const newGroupId = `group-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const updatedNodes = { ...sceneGraph.nodes };

  updatedNodes[newGroupId] = {
    id: newGroupId,
    type: 'group',
    parent: commonParentId,
    children: [],
    transform: newGroupLocalTransform,
    properties: {
      opacity: 1,
      visible: true,
      draggable: true,
      locked: false
    },
    metadata: {
      createdAt: timestamp,
      modifiedAt: timestamp
    }
  };

  const parentChildren = [...(parentNode.children || [])];
  const indexCandidates = movableIds
    .map((id) => parentChildren.indexOf(id))
    .filter((index) => index >= 0);
  const insertIndex = indexCandidates.length ? Math.min(...indexCandidates) : parentChildren.length;

  const nextParentChildren = parentChildren.filter((id) => !movableIds.includes(id));
  nextParentChildren.splice(insertIndex, 0, newGroupId);

  updatedNodes[commonParentId] = {
    ...parentNode,
    children: nextParentChildren,
    metadata: {
      ...parentNode.metadata,
      modifiedAt: timestamp
    }
  };

  movableIds.forEach((nodeId) => {
    const node = updatedNodes[nodeId];
    if (!node) return;

    const oldParentId = node.parent;
    if (oldParentId && oldParentId !== commonParentId) {
      const oldParent = updatedNodes[oldParentId];
      if (oldParent) {
        updatedNodes[oldParentId] = {
          ...oldParent,
          children: (oldParent.children || []).filter((id) => id !== nodeId),
          metadata: {
            ...oldParent.metadata,
            modifiedAt: timestamp
          }
        };
      }
    }

    const nodeWorld = ensureTransform(localToWorld(sceneGraph, nodeId));
    const nodeLocalToGroup = worldToLocal(groupWorldTransform, nodeWorld);

    updatedNodes[nodeId] = {
      ...node,
      parent: newGroupId,
      transform: nodeLocalToGroup,
      metadata: {
        ...node.metadata,
        modifiedAt: timestamp
      }
    };

    updatedNodes[newGroupId] = {
      ...updatedNodes[newGroupId],
      children: [...updatedNodes[newGroupId].children, nodeId],
      metadata: {
        ...updatedNodes[newGroupId].metadata,
        modifiedAt: timestamp
      }
    };
  });

  return {
    sceneGraph: {
      ...sceneGraph,
      nodes: updatedNodes
    },
    newGroupId
  };
}

/**
 * Ungroup only one level: remove selected group and move its direct children
 * to the group's parent while preserving world transforms.
 */
export function ungroupOneLevel(sceneGraph, groupId) {
  if (!sceneGraph || !sceneGraph.nodes || !groupId) {
    return null;
  }

  const groupNode = sceneGraph.nodes[groupId];
  if (!groupNode || groupNode.type !== 'group') {
    return null;
  }

  const parentId = groupNode.parent;
  const parentNode = sceneGraph.nodes[parentId];
  if (!parentNode) {
    return null;
  }

  const promotedChildren = [...(groupNode.children || [])];
  const parentChildren = [...(parentNode.children || [])];
  const groupIndex = parentChildren.indexOf(groupId);
  if (groupIndex === -1) {
    return null;
  }

  const timestamp = new Date().toISOString();
  const parentWorld = getParentWorldTransform(sceneGraph, parentId);
  const updatedNodes = { ...sceneGraph.nodes };

  promotedChildren.forEach((childId) => {
    const child = updatedNodes[childId];
    if (!child) return;

    const childWorld = ensureTransform(localToWorld(sceneGraph, childId));
    const localToParent = worldToLocal(parentWorld, childWorld);

    updatedNodes[childId] = {
      ...child,
      parent: parentId,
      transform: localToParent,
      metadata: {
        ...child.metadata,
        modifiedAt: timestamp
      }
    };
  });

  const nextParentChildren = [...parentChildren];
  nextParentChildren.splice(groupIndex, 1, ...promotedChildren);

  updatedNodes[parentId] = {
    ...parentNode,
    children: nextParentChildren,
    metadata: {
      ...parentNode.metadata,
      modifiedAt: timestamp
    }
  };

  delete updatedNodes[groupId];

  return {
    sceneGraph: {
      ...sceneGraph,
      nodes: updatedNodes
    },
    unpackedNodeIds: promotedChildren
  };
}

/**
 * Update multiple nodes' properties in a single sceneGraph (batch)
 */
export function updateNodesProperties(sceneGraph, nodeIds = [], propertyUpdates = {}) {
  if (!sceneGraph || !sceneGraph.nodes) return sceneGraph;
  const updatedNodes = { ...sceneGraph.nodes };
  const now = new Date().toISOString();

  nodeIds.forEach((id) => {
    const node = updatedNodes[id];
    if (!node) return;
    updatedNodes[id] = {
      ...node,
      properties: {
        ...node.properties,
        ...propertyUpdates,
      },
      metadata: {
        ...node.metadata,
        modifiedAt: now,
      },
    };
  });

  return {
    ...sceneGraph,
    nodes: updatedNodes,
  };
}

/**
 * Update multiple nodes' transforms (or group transforms for groups)
 */
export function updateNodesTransforms(sceneGraph, nodeIds = [], transformUpdates = {}) {
  if (!sceneGraph || !sceneGraph.nodes) return sceneGraph;
  let next = { ...sceneGraph };
  nodeIds.forEach((id) => {
    const node = next.nodes[id];
    if (!node) return;
    if (node.type === 'group') {
      next = updateGroupTransform(next, id, transformUpdates);
    } else {
      next = updateNodeTransform(next, id, transformUpdates);
    }
  });
  return next;
}

/**
 * Arrange a node's z-order relative to its siblings. Works for single node.
 * operation: 'bringToFront'|'sendToBack'|'forward'|'backward' or shorthand 'front'/'back'/'forward'/'backward'
 */
export function arrangeNode(sceneGraph, nodeId, operation) {
  if (!sceneGraph || !sceneGraph.nodes || !nodeId) return sceneGraph;
  const node = sceneGraph.nodes[nodeId];
  if (!node) return sceneGraph;

  const parentId = node.parent || sceneGraph.root;
  const parent = sceneGraph.nodes[parentId];
  if (!parent) return sceneGraph;

  const children = [...parent.children];
  const idx = children.indexOf(nodeId);
  if (idx === -1) return sceneGraph;

  children.splice(idx, 1);
  const op = String(operation || '').toLowerCase();
  if (op === 'front' || op === 'bringtofront' || op === 'bringtofront') children.push(nodeId);
  else if (op === 'back' || op === 'sendtoback') children.unshift(nodeId);
  else if (op === 'forward') children.splice(Math.min(idx + 1, children.length), 0, nodeId);
  else if (op === 'backward') children.splice(Math.max(idx - 1, 0), 0, nodeId);
  else children.push(nodeId);

  return {
    ...sceneGraph,
    nodes: {
      ...sceneGraph.nodes,
      [parentId]: {
        ...parent,
        children,
      },
    },
  };
}

/**
 * Delete many nodes and clean up empty groups created as a result.
 * Preserves order and will remove empty group parents.
 */
export function deleteNodes(sceneGraph, nodeIds = []) {
  if (!sceneGraph || !sceneGraph.nodes) return sceneGraph;
  let next = { ...sceneGraph, nodes: { ...sceneGraph.nodes } };

  nodeIds.forEach((id) => {
    if (!next.nodes[id]) return;
    next = removeNodeFromSceneGraph(next, id);
  });

  // Remove any group nodes that have become empty
  Object.keys(next.nodes).forEach((nid) => {
    const n = next.nodes[nid];
    if (n && n.type === 'group' && (!n.children || n.children.length === 0)) {
      next = removeNodeFromSceneGraph(next, nid);
    }
  });

  return next;
}

/** Fallback display name by node type (i18n key suffix), used only when a node has no name of its own. */
const DEFAULT_NODE_NAMES = {
  group: 'group',
  path: 'path',
  bioPath: 'path',
  rect: 'rectangle',
  rectangle: 'rectangle',
  circle: 'circle',
  ellipse: 'ellipse',
  text: 'text',
  label: 'label',
  image: 'image',
  img: 'image',
  line: 'line',
  arrow: 'arrow',
};

/** English fallbacks, used when no translator is passed. */
const DEFAULT_NODE_NAME_EN = {
  group: 'Group', path: 'Path', rectangle: 'Rectangle', circle: 'Circle', ellipse: 'Ellipse',
  text: 'Text', label: 'Label', image: 'Image', line: 'Line', arrow: 'Arrow', object: 'Object', symbol: 'Symbol',
};

/**
 * The single place that decides what a scene-graph node is called for
 * display. Used by the Layers panel row, the on-canvas selected-object
 * label, and the default name a newly created symbol inherits -- all three
 * call this instead of deriving their own naming rules, so they can't
 * disagree about what the same object is called. `sceneGraph` is optional
 * but required to resolve a symbol instance's name; without it, an
 * instance falls through to its generic type name like any other node.
 * `t` (optional i18n translator) localises only the names derived from the
 * node type at render time -- a name stored on the node (the user's own, or
 * a symbol's) is returned verbatim, never translated.
 */
export function nameForNode(node, sceneGraph, t) {
  const fallback = (key) => (t ? t(`sketch.nodeNames.${key}`) : DEFAULT_NODE_NAME_EN[key]);
  if (!node) return fallback('object');
  const symbolId = node.properties?.symbolId;
  if (symbolId && sceneGraph?.symbols?.[symbolId]) {
    return sceneGraph.symbols[symbolId].name || fallback('symbol');
  }
  if (node.properties?.name) return node.properties.name;
  const typeKey = DEFAULT_NODE_NAMES[node.type];
  if (typeKey) return fallback(typeKey);
  return node.type ? node.type[0].toUpperCase() + node.type.slice(1) : fallback('object');
}

/**
 * BF2 -- true if `nodeId` or any ancestor carries `properties.locked`.
 * Lock inherits down the tree (design D3): without this, lock is
 * trivially bypassable by drilling into a locked group and selecting a
 * child directly. Walks `parent` to root, so it's O(depth), not O(tree).
 */
export function isNodeLocked(sceneGraph, nodeId) {
  let current = sceneGraph?.nodes?.[nodeId];
  while (current) {
    if (current.properties?.locked) return true;
    current = current.parent ? sceneGraph.nodes[current.parent] : null;
  }
  return false;
}

/**
 * BF2 -- true if this node is a materialized symbol-instance child
 * (`buildMaterializedInstance` stamps `properties.symbolChildOf` on every
 * descendant it creates, stripped only by `detachInstance`). Distinct
 * from `isNodeLocked`: an instance child is *also* locked, but the two
 * need opposite answers to "should this still be selectable?" (design
 * D1 vs D2) -- a user lock stays selectable so its Unlock button in the
 * Edit Panel stays reachable; an instance child does not, because its
 * escape hatch is "Edit master", not Unlock.
 */
export function isInstanceChild(node) {
  return !!node?.properties?.symbolChildOf;
}
