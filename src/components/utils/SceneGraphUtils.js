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
  
  const buildTree = (nodeId) => {
    const node = sceneGraph.nodes[nodeId];
    if (!node) return null;
    
    if (node.type === 'group') {
      // Build group with its children
      const children = (node.children || [])
        .map(childId => buildTree(childId))
        .filter(Boolean);
      
      return {
        type: 'group',
        id: node.id,
        transform: node.transform,
        properties: node.properties,
        children
      };
    } else if (node.type !== 'root') {
      // It's a shape - convert to flat shape object with LOCAL coordinates
      return {
        type: 'shape',
        shape: {
          id: node.id,
          type: node.type,
          x: node.transform.x,
          y: node.transform.y,
          rotation: node.transform.rotation || 0,
          scaleX: node.transform.scaleX || 1,
          scaleY: node.transform.scaleY || 1,
          ...node.properties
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
 * Add a new node to sceneGraph
 */
export function addNodeToSceneGraph(sceneGraph, shape) {
  const { id, type, x, y, rotation, scaleX, scaleY, ...properties } = shape;
  const rootId = sceneGraph.root;
  
  const newNode = {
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
  
  return {
    ...sceneGraph,
    nodes: {
      ...sceneGraph.nodes,
      [id]: newNode,
      [rootId]: {
        ...sceneGraph.nodes[rootId],
        children: [...sceneGraph.nodes[rootId].children, id]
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
 */
export function getTopLevelGroup(sceneGraph, nodeId) {
  const node = sceneGraph.nodes[nodeId];
  if (!node) return null;
  
  // Not in a group
  if (node.parent === sceneGraph.root || !node.parent) {
    return null;
  }
  
  // Walk up to find top-level group
  let currentId = node.parent;
  let current = sceneGraph.nodes[currentId];
  
  while (current && current.parent !== sceneGraph.root) {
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
      x: node.transform.x,
      y: node.transform.y,
      rotation: node.transform.rotation || 0,
      scaleX: node.transform.scaleX || 1,
      scaleY: node.transform.scaleY || 1
    };
  }
  
  // Recursive case: apply parent transform
  const parentWorld = localToWorld(sceneGraph, node.parent);
  const parent = sceneGraph.nodes[node.parent];
  
  // Apply parent's rotation to child's position
  const angle = (parentWorld.rotation || 0) * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  
  const localX = node.transform.x * (parent.transform.scaleX || 1);
  const localY = node.transform.y * (parent.transform.scaleY || 1);
  
  return {
    x: parentWorld.x + (localX * cos - localY * sin),
    y: parentWorld.y + (localX * sin + localY * cos),
    rotation: parentWorld.rotation + (node.transform.rotation || 0),
    scaleX: parentWorld.scaleX * (node.transform.scaleX || 1),
    scaleY: parentWorld.scaleY * (node.transform.scaleY || 1)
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