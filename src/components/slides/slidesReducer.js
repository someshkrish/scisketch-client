export const slidesReducer = (state, action) => {
  switch (action.type) {
    case "ADD_SLIDE": {
      const id = state.slides.length + 1;
      return {
        ...state,
        slides: [
          ...state.slides,
          {
            id,
            title: `Slide ${id}`,
            figure: {}
          }
        ],
        activeSlideId: id
      };
    }

    case "SELECT_SLIDE":
      return { ...state, activeSlideId: action.id };

    case "REMOVE_SLIDE": {
      const slides = state.slides.filter(s => s.id !== action.id);
      return {
        slides,
        activeSlideId: slides[0]?.id ?? null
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
      return { ...state, slides };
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