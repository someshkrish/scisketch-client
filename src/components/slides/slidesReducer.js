import { 
  figureToSceneGraph,
  addNodeToSceneGraph
} from "../utils/SceneGraphUtils";

// Utility function to generate consistent IDs
const generateId = () => {
  return `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

const normalizeOrder = (slides) => slides.map((slide, index) => ({
  ...slide,
  order: index
}));

/**
 * Recalculate node positions when canvas resizes
 */
const recalculateNodePositions = (sceneGraph, oldWidth, oldHeight, newWidth, newHeight, anchor) => {
  const deltaX = newWidth - oldWidth;
  const deltaY = newHeight - oldHeight;
  
  const shouldShiftX = anchor && (
    anchor === 'top-left' ||
    anchor === 'middle-left' ||
    anchor === 'bottom-left'
  );
  
  const shouldShiftY = anchor && (
    anchor === 'top-left' ||
    anchor === 'top-center' ||
    anchor === 'top-right'
  );
  
  if (!shouldShiftX && !shouldShiftY) {
    return sceneGraph;
  }
  
  const rootNode = sceneGraph.nodes[sceneGraph.root];
  if (!rootNode) return sceneGraph;
  
  const updatedNodes = { ...sceneGraph.nodes };
  
  // Update each child node's position
  rootNode.children.forEach(childId => {
    const node = updatedNodes[childId];
    if (!node) return;
    
    // Handle arrows/lines with points array
    if (node.properties.points && Array.isArray(node.properties.points)) {
      updatedNodes[childId] = {
        ...node,
        properties: {
          ...node.properties,
          points: node.properties.points.map((point, idx) =>
            idx % 2 === 0 
              ? point + (shouldShiftX ? deltaX : 0)
              : point + (shouldShiftY ? deltaY : 0)
          )
        }
      };
    } else {
      // Update x, y for other shapes
      updatedNodes[childId] = {
        ...node,
        transform: {
          ...node.transform,
          x: node.transform.x + (shouldShiftX ? deltaX : 0),
          y: node.transform.y + (shouldShiftY ? deltaY : 0)
        }
      };
    }
  });
  
  return {
    ...sceneGraph,
    nodes: updatedNodes
  };
};

export const slidesReducer = (state, action) => {
  switch (action.type) {
    case "CHANGE_SLIDE_COLOUR": {
      return {
        ...state,
        slides: state.slides.map(s =>
          s.id === action.id
            ? { ...s, colour: action.colour }
            : s
        ),
        colour: action.colour
      };
    }

    case "UPDATE_CANVA_SIZE": {
      return {
        ...state,
        slides: state.slides.map(s => ({
          ...s, 
          width: action.width, 
          height: action.height
        })),
        width: action.width,
        height: action.height
      };
    }

    case "ADD_SLIDE": {
      const slideId = generateId();
      const rootId = `${slideId}-root`;
      const length = state.slides.length;
      
      const newSlide = {
        id: slideId,
        order: length,
        title: `Slide ${length + 1}`,
        active: false,
        colour: state.colour,
        width: state.width,
        height: state.height,
        sceneGraph: {
          root: rootId,
          nodes: {
            [rootId]: {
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
            }
          }
        }
      };
      
      const slides = normalizeOrder([...state.slides, newSlide]);
      return {
        ...state,
        slides: slides.map(slide => ({
          ...slide,
          active: slide.id === slideId
        }))
      };
    }

    case "SELECT_SLIDE": {
      return { 
        ...state, 
        slides: state.slides.map(slide => ({
          ...slide,
          active: slide.id === action.id
        }))
      };
    }

    case "REMOVE_SLIDE": {
      if (state.slides.length <= 1) return state;

      const removedIndex = state.slides.findIndex(s => s.id === action.id);
      if (removedIndex === -1) return state;

      const slides = normalizeOrder(
        state.slides.filter(s => s.id !== action.id)
      );

      const nextIndex = removedIndex >= slides.length 
        ? slides.length - 1 
        : removedIndex;
      
      return {
        ...state,
        slides: slides.map(slide => ({
          ...slide,
          active: slide.order === nextIndex
        }))
      };
    }

    case "UPDATE_SCENE_GRAPH": {
      console.log("Updating scene graph for slide", action.sceneGraph);
      // Direct scene graph update
      return {
        ...state,
        slides: state.slides.map(s =>
          s.id === action.slideId
            ? { ...s, sceneGraph: action.sceneGraph }
            : s
        )
      };
    }

    case "ADD_SHAPE": {
      return {
        ...state,
        slides: state.slides.map(s => {
          if (s.id !== action.id) return s;

          let sg = s.sceneGraph;
          if (!sg) {
            // Initialize sceneGraph if missing
            const rootId = `${s.id}-root`;
            // Attempt to convert existing figure if present, otherwise empty
            sg = figureToSceneGraph(s.figure || [], rootId);
          }

          return {
            ...s,
            sceneGraph: addNodeToSceneGraph(sg, action.shape)
          };
        })
      };
    }

    case "UPDATE_FIGURE": {
      // Patch the existing sceneGraph in-place: update transforms/properties
      // of existing leaf nodes while preserving group hierarchy.
      return {
        ...state,
        slides: state.slides.map(s => {
          if (s.id !== action.id) return s;

          const sg = s.sceneGraph;
          if (!sg) {
            // Fallback: build from scratch if no sceneGraph exists
            const rootId = `${s.id}-root`;
            return { ...s, sceneGraph: figureToSceneGraph(action.figure, rootId) };
          }

          // Build a lookup from the incoming flat figure array
          const figureById = {};
          action.figure.forEach(shape => { figureById[shape.id] = shape; });

          const updatedNodes = { ...sg.nodes };

          // Update every leaf node that appears in the figure array
          Object.keys(updatedNodes).forEach(nodeId => {
            const incoming = figureById[nodeId];
            if (!incoming) return; // group / root node – leave untouched

            const existing = updatedNodes[nodeId];
            const { id: _id, type, x, y, rotation, scaleX, scaleY,
                    _groupId, _isInGroup, ...properties } = incoming;

            // If the node is inside a group we need to convert world coords
            // back to local coords relative to its parent.
            // For root-level nodes local == world so just assign directly.
            const isInGroup = existing.parent && existing.parent !== sg.root;

            let localX = x || 0;
            let localY = y || 0;

            if (isInGroup) {
              // The figure array carries world coordinates (produced by
              // localToWorld during sceneGraphToFigure). We must NOT
              // overwrite the local transform with world values – the
              // group's own transform already accounts for the offset.
              // So only apply the delta that was made to the world coords.
              // However, most call-sites that touch grouped shapes already
              // go through UPDATE_SCENE_GRAPH, so we skip transform updates
              // for grouped nodes here to avoid clobbering local coords.
              updatedNodes[nodeId] = {
                ...existing,
                properties: {
                  ...existing.properties,
                  ...properties,
                  opacity: properties.opacity ?? existing.properties.opacity ?? 1,
                  visible: properties.visible ?? existing.properties.visible ?? true,
                  draggable: properties.draggable ?? existing.properties.draggable ?? true,
                  locked: properties.locked ?? existing.properties.locked ?? false
                },
                metadata: {
                  ...existing.metadata,
                  modifiedAt: new Date().toISOString()
                }
              };
            } else {
              updatedNodes[nodeId] = {
                ...existing,
                type: type || existing.type,
                transform: {
                  ...existing.transform,
                  x: localX,
                  y: localY,
                  rotation: rotation || 0,
                  scaleX: scaleX || 1,
                  scaleY: scaleY || 1
                },
                properties: {
                  ...existing.properties,
                  ...properties,
                  opacity: properties.opacity ?? existing.properties.opacity ?? 1,
                  visible: properties.visible ?? existing.properties.visible ?? true,
                  draggable: properties.draggable ?? existing.properties.draggable ?? true,
                  locked: properties.locked ?? existing.properties.locked ?? false
                },
                metadata: {
                  ...existing.metadata,
                  modifiedAt: new Date().toISOString()
                }
              };
            }
          });

          // Handle new nodes not yet in the sceneGraph (e.g. dropped shapes)
          const rootNode = updatedNodes[sg.root];
          let rootChildren = [...rootNode.children];
          action.figure.forEach(shape => {
            if (!updatedNodes[shape.id]) {
              const { id, type, x, y, rotation, scaleX, scaleY,
                      _groupId, _isInGroup, ...properties } = shape;
              updatedNodes[id] = {
                id,
                type,
                parent: sg.root,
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
              rootChildren.push(id);
            }
          });

          // Handle deleted nodes: remove leaf nodes that are root-level
          // children but no longer in the figure array
          const figureIdSet = new Set(action.figure.map(s => s.id));
          rootChildren = rootChildren.filter(childId => {
            const child = updatedNodes[childId];
            // Keep groups (their children are managed separately)
            if (child && child.type === 'group') return true;
            // Keep if still in figure
            if (figureIdSet.has(childId)) return true;
            // Otherwise remove the node
            delete updatedNodes[childId];
            return false;
          });

          updatedNodes[sg.root] = { ...rootNode, children: rootChildren };

          return {
            ...s,
            sceneGraph: { ...sg, nodes: updatedNodes }
          };
        })
      };
    }

    case "REORDER_SLIDES": {
      const slides = [...state.slides];
      const [moved] = slides.splice(action.from, 1);
      slides.splice(action.to, 0, moved);
      return { ...state, slides: normalizeOrder(slides) };
    }

    case "RENAME_SLIDE": {
      return {
        ...state,
        slides: state.slides.map(s =>
          s.id === action.id ? { ...s, title: action.title } : s
        )
      };
    }

    case "UPDATE_FIGURE_POS_ON_ALL_SLIDES": {
      const { width, height, activeAnchor } = action;
      
      return {
        ...state,
        width,
        height,
        slides: state.slides.map(slide => ({
          ...slide,
          width,
          height,
          sceneGraph: recalculateNodePositions(
            slide.sceneGraph,
            slide.width,
            slide.height,
            width,
            height,
            activeAnchor
          )
        }))
      };
    }

    default:
      return state;
  }
};