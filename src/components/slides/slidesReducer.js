export const slidesReducer = (state, action) => {

  const normalizeOrder = (slides) =>
    slides.map((slide, index) => ({
      ...slide,
      order: index
    }));

  switch (action.type) {
    case "ADD_SLIDE": {
      const canvaId = crypto.randomUUID();
      const length = state.slides.length;
      const slides = [...state.slides, {
            id: canvaId,
            order: length,
            title: `Slide ${length+1}`,
            figure: {}
          }]
      return {
        ...state,
        slides: normalizeOrder(slides),
        activeSlideId: canvaId
      };
    }

    case "SELECT_SLIDE":
      return { ...state, activeSlideId: action.id };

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
        slides,
        activeSlideId: slides[nextIndex]?.id ?? null
      };
    }

    case "UPDATE_FIGURE":
      return {
        ...state,
        slides: state.slides.map(s =>
          s.id === state.activeSlideId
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