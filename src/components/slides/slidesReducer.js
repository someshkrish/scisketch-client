// Utility function to generate consistent IDs across all browsers
const generateId = () => {
  return `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

export const slidesReducer = (state, action) => {
  console.log("reducer execution: ", action)
  const normalizeOrder = (slides) =>
    slides.map((slide, index) => ({
      ...slide,
      order: index
    }));

  switch (action.type) {
    case "ADD_SLIDE": {
      const canvaId = generateId();
      const length = state.slides.length;
      const slides = normalizeOrder([...state.slides, {
            id: canvaId,
            order: length,
            title: `Slide ${length+1}`,
            figure: {},
            active: false
          }]);
      return {
        ...state,
        slides: slides.map(slide => ({
          ...slide,
          active: slide.id ===canvaId
        }))
      };
    }

    case "SELECT_SLIDE":
      return { ...state, 
        slides: state.slides.map(slide => ({
          ...slide,
          active: slide.id === action.id
        }))};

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
      
      console.log("selected id: ", slides[nextIndex]?.id ?? null);
      return {
        ...state,
        slides : slides.map(slide => ({
          ...slide,
          active: slide.order === nextIndex
        }))
      };
    }

    case "UPDATE_FIGURE":
      return {
        ...state,
        slides: state.slides.map(s =>
          s.active
            ? { ...s, figure: action.figure }
            : s
        )
      };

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

    default:
      return state;
  }
};