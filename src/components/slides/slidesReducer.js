import { recalculateShapePositions } from "../utils/ShapeUtils";
import { SceneGraph } from "../utils/SceneGraph";
import { migrateSlideToSceneGraph, sceneGraphToFigure, hasSceneGraph, ensureSceneGraph, syncFigureArray } from "../utils/Migration";

// Utility function to generate consistent IDs across all browsers
const generateId = () => {
  return `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

const normalizeOrder = (slides) => slides.map((slide, index) => ({
  ...slide,
  order: index
}));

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
        slides: state.slides.map(s => {
          return {...s, width: action.width, height: action.height}
        }),
        width: action.width,
        height: action.height
      };
    }

    case "ADD_SLIDE": {
      const canvaId = generateId();
      const rootId = `${canvaId}-root`;
      const length = state.slides.length;
      
      // Create new slide with sceneGraph structure
      const newSlide = {
        id: canvaId,
        order: length,
        title: `Slide ${length+1}`,
        figure: [], // Keep for backwards compat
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
          active: slide.id === canvaId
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

      const removedIndex = state.slides.findIndex(
        s => s.id === action.id
      );

      if (removedIndex === -1) return state;

      const slides = normalizeOrder(
        state.slides.filter(s => s.id !== action.id)
      );

      const nextIndex =
        removedIndex >= slides.length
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

    case "UPDATE_FIGURE": {
      return {
        ...state,
        slides: state.slides.map(s => {
          if (!s.active) return s;
          
          // Update the slide with new figure array
          const updatedSlide = { ...s, figure: action.figure };
          
          // Migrate to sceneGraph
          const migrated = ensureSceneGraph(updatedSlide);
          
          // Return with both figure and sceneGraph
          return migrated;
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
        width: width,
        height: height,
        slides: state.slides.map(slide => {
          // Recalculate positions on figure array
          const updatedFigure = recalculateShapePositions(
            slide.figure,
            slide.width,
            slide.height,
            width,
            height,
            activeAnchor
          );
          
          const updatedSlide = {
            ...slide,
            width: width,
            height: height,
            figure: updatedFigure
          };
          
          // Migrate to sceneGraph
          return ensureSceneGraph(updatedSlide);
        })
      };
    }

    default:
      return state;
  }
};