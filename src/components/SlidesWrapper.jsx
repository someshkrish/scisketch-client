import { useEffect, useReducer } from "react";
import Canvas from "./Canvas";
import SlidesConsole from "./slides/SlidesConsole";
import initialFigure from "./shapes.json";
import { slidesReducer } from "./slides/slidesReducer";

const LS_KEY = "slidesState";

const createInitialSlide = (id) => ({
  id,
  title: `Slide ${id}`,
  figure: JSON.parse(JSON.stringify(initialFigure))
});

const loadState = () => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function SlidesWrapper({ showRuler, setShowRuler }) {
  const saved = loadState();
  const [state, dispatch] = useReducer(
    slidesReducer,
    saved ?? {
      slides: [createInitialSlide(1)],
      activeSlideId: 1
    }
  );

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
        onAdd={() => dispatch({ type: "ADD_SLIDE" })}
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