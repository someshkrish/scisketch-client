import { recalculateShapePositions } from "../utils/ShapeUtils";

// Utility function to generate consistent IDs across all browsers
const generateId = () => {
  return `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

export const slidesReducer = (state, action) => {
  const normalizeOrder = (slides) => slides.map((slide, index) => ({
    ...slide,
    order: index
  }));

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
      const length = state.slides.length;
      const slides = normalizeOrder([...state.slides, {
        id: canvaId,
        order: length,
        title: `Slide ${length+1}`,
        figure: [],
        active: false,
        colour: state.colour,
        width: state.width,
        height: state.height
      }]);
      return {
        ...state,
        slides: slides.map(slide => ({
          ...slide,
          active: slide.id ===canvaId
        }))
      };
    }

    case "SELECT_SLIDE": {
      return { ...state, 
        slides: state.slides.map(slide => ({
          ...slide,
          active: slide.id === action.id
      }))};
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
        slides : slides.map(slide => ({
          ...slide,
          active: slide.order === nextIndex
        }))
      };
    }

    case "UPDATE_FIGURE": {
      return {
        ...state,
        slides: state.slides.map(s =>
          s.active
            ? { ...s, figure: action.figure }
            : s
        )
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
        slides: state.slides.map(slide => ({
          ...slide,
          width: width,
          height: height,
          figure: recalculateShapePositions(
            slide.figure,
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