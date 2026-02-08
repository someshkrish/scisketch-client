import { 
  sceneGraphToFigure, 
  figureToSceneGraph,
  updateNodeTransform,
  updateNodeProperties,
  addNodeToSceneGraph,
  removeNodeFromSceneGraph,
  reorderChildren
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

    case "UPDATE_FIGURE": {
      // Convert figure array to sceneGraph
      return {
        ...state,
        slides: state.slides.map(s => {
          if (!s.active) return s;
          
          const rootId = s.sceneGraph.root;
          const newSceneGraph = figureToSceneGraph(action.figure, rootId);
          
          return {
            ...s,
            sceneGraph: newSceneGraph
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