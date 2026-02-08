/**
 * Scene Graph Helper Utilities
 * Functions for converting between sceneGraph and flat arrays
 */

/**
 * Convert sceneGraph to flat figure array (for rendering)
 * Extracts nodes from sceneGraph and flattens to shape objects
 */
export function sceneGraphToFigure(sceneGraph) {
    if (!sceneGraph || !sceneGraph.nodes || !sceneGraph.root) {
      return [];
    }
    
    const rootNode = sceneGraph.nodes[sceneGraph.root];
    if (!rootNode || !rootNode.children) {
      return [];
    }
    
    // Get all children of root and convert to flat shapes
    return rootNode.children.map(childId => {
      const node = sceneGraph.nodes[childId];
      if (!node) return null;
      
      // Merge transform and properties into flat shape object
      return {
        id: node.id,
        type: node.type,
        ...node.transform,
        ...node.properties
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