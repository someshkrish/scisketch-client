import { useEffect, useReducer, useMemo, useState } from "react";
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

// Utility function to generate consistent IDs
const generateId = () => {
  return `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

export function CanvaSlide ({ showRuler, setShowRuler }) {
  const initializer = () => {
    const saved = loadState();
    if (saved && saved.slides?.length) {
      return saved;
    }
    const id = generateId();
    return {
      slides: [
        {
          id,
          order: 0,
          title: "Slide 1",
          figure: JSON.parse(JSON.stringify(initialFigure)),
          active: true
        }
      ]
    };
  };

  const [state, dispatch] = useReducer(slidesReducer, null, initializer);
  
  const activeSlide = useMemo(() => {
    return state.slides.find(s => s.active);
  }, [state.slides]);

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  }, [state]);

  return (
    <>
      <SlidesConsole
        slides={state.slides}
        activeSlideId={activeSlide.id}
        order={activeSlide.order}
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