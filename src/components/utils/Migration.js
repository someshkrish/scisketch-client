/**
 * Migration utilities for converting between old (figure array) and new (scene graph) formats
 */

/**
 * Check if slide has scene graph structure
 */
export function hasSceneGraph(slide) {
    return slide && slide.sceneGraph && slide.sceneGraph.root && slide.sceneGraph.nodes;
  }
  
  /**
   * Migrate a single slide from figure array to sceneGraph
   */
  export function migrateSlideToSceneGraph(slide) {
    const rootId = `${slide.id}-root`;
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
    
    // Convert each figure element to a node
    (slide.figure || []).forEach(element => {
      const nodeId = element.id;
      
      // Extract transform properties
      const transform = {
        x: element.x || 0,
        y: element.y || 0,
        rotation: element.rotation || 0,
        scaleX: element.scaleX || 1,
        scaleY: element.scaleY || 1,
        skewX: 0,
        skewY: 0
      };
      
      // Extract properties (everything except transform and metadata)
      const { id, type, x, y, rotation, scaleX, scaleY, ...properties } = element;
      
      // Create node
      nodes[nodeId] = {
        id: nodeId,
        type: element.type,
        parent: rootId,
        children: [],
        transform,
        properties: {
          ...properties,
          opacity: properties.opacity ?? 1,
          visible: properties.visible ?? true,
          draggable: properties.draggable ?? true,
          locked: properties.locked ?? false,
          name: properties.name || `${type}-${nodeId}`
        },
        metadata: {
          createdAt: new Date().toISOString(),
          modifiedAt: new Date().toISOString()
        }
      };
      
      // Add to root's children
      nodes[rootId].children.push(nodeId);
    });
    
    return {
      ...slide,
      sceneGraph: {
        root: rootId,
        nodes
      },
      // Keep figure for backwards compatibility during transition
      figure: slide.figure || []
    };
  }
  
  /**
   * Convert sceneGraph back to figure array (for backwards compatibility)
   */
  export function sceneGraphToFigure(sceneGraph) {
    if (!sceneGraph || !sceneGraph.nodes) return [];
    
    const rootNode = sceneGraph.nodes[sceneGraph.root];
    if (!rootNode) return [];
    
    return rootNode.children.map(childId => {
      const node = sceneGraph.nodes[childId];
      if (!node) return null;
      
      return {
        id: node.id,
        type: node.type,
        x: node.transform.x,
        y: node.transform.y,
        rotation: node.transform.rotation,
        scaleX: node.transform.scaleX,
        scaleY: node.transform.scaleY,
        ...node.properties
      };
    }).filter(Boolean);
  }
  
  /**
   * Migrate entire state from v1.0 to v2.0
   */
  export function migrateStateToSceneGraph(state) {
    return {
      ...state,
      version: '2.0',
      slides: state.slides.map(slide => {
        if (hasSceneGraph(slide)) {
          return slide; // Already migrated
        }
        return migrateSlideToSceneGraph(slide);
      }),
      metadata: {
        createdAt: new Date().toISOString(),
        modifiedAt: new Date().toISOString(),
        version: '2.0'
      }
    };
  }
  
  /**
   * Ensure slide has sceneGraph (migrate if needed)
   */
  export function ensureSceneGraph(slide) {
    if (hasSceneGraph(slide)) {
      return slide;
    }
    return migrateSlideToSceneGraph(slide);
  }
  
  /**
   * Sync figure array with sceneGraph (for backwards compatibility)
   */
  export function syncFigureArray(slide) {
    if (!hasSceneGraph(slide)) return slide;
    
    return {
      ...slide,
      figure: sceneGraphToFigure(slide.sceneGraph)
    };
  }