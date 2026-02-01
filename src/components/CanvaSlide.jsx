import { useEffect, useReducer } from "react";
import Canvas from "./Canvas";
import SlidesConsole from "./slides/SlidesConsole";
import initialFigure from "./shapes.json";
import { slidesReducer } from "./slides/slidesReducer";

const LS_KEY = "slidesState";

const loadState = () => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function CanvaSlide ({ showRuler, setShowRuler }) {
  const initializer = () => {
    console.log("initializer...")
    const saved = loadState();
    if (saved && saved.slides?.length) {
      return saved;
    }
    const id = crypto.randomUUID();
    return {
      slides: [
        {
          id,
          order: 0,
          title: "Slide 1",
          figure: JSON.parse(JSON.stringify(initialFigure))
        }
      ],
      activeSlideId: id
    };
  };

  const [state, dispatch] = useReducer(slidesReducer, null, initializer);

  useEffect(() => {
    console.log('Active slide changed:', state.activeSlideId);
    // Force any side effects here
  }, [state]);

  // console.log("main slides: ", state);
  const { slides, activeSlideId } = state;
  const activeSlide = slides.find(s => s.id === activeSlideId);

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  }, [state]);

  return (
    <>
      <SlidesConsole
        slides={slides}
        activeSlideId={activeSlideId}
        order={activeSlide?.order}
        onAdd={() => dispatch({ type: "ADD_SLIDE"})}
        onSelect={(id) => dispatch({ type: "SELECT_SLIDE", id })}
        onDelete={(id) => dispatch({ type: "REMOVE_SLIDE", id })}
        onMove={(from, to) =>
          dispatch({ type: "REORDER_SLIDES", from, to })
        }
        onRename={(id, title) =>
          dispatch({ type: "RENAME_SLIDE", id, title })
        }
      />

      <Canvas
        figure={activeSlide?.figure}
        setFigure={(figure) =>
          dispatch({ type: "UPDATE_FIGURE", figure })
        }
        showRuler={showRuler}
        setShowRuler={setShowRuler}
      />
    </>
  );
}