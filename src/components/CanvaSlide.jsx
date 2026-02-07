import { useEffect, useReducer, useMemo } from "react";
import Canvas from "./Canvas";
import SideBar from "./SideBar";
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
  const BASE_SLIDE_WIDTH=960;
  const BASE_SLIDE_HEIGHT=672;
  const BASE_SLIDE_COLOUR="#FFFFFF";

  function createSlidesFromJson(jsonData) {
    if (!jsonData || !Array.isArray(jsonData.layers)) {
      return {
        slides: [{
          id: generateId(),
          order: 0,
          title: "Slide 1",
          active: true,
          colour: BASE_SLIDE_COLOUR,
          width: BASE_SLIDE_WIDTH,
          height: BASE_SLIDE_HEIGHT,
          figure: []
        }],
        colour: BASE_SLIDE_COLOUR,
        width: BASE_SLIDE_WIDTH,
        height: BASE_SLIDE_HEIGHT
      };
    }

    const slides = jsonData.layers.map((layer, index) => {
      return {
        id: layer.id ?? generateId(),
        order: index,
        title: layer.title ?? `Slide ${index + 1}`,
        active: index === 0,
        colour: layer.colour ?? BASE_SLIDE_COLOUR,
        width: jsonData.width ?? BASE_SLIDE_WIDTH,
        height: jsonData.height ?? BASE_SLIDE_HEIGHT,
        figure: JSON.parse(JSON.stringify(layer.figure ?? []))
      };
    });

    return {
      slides,
      colour: jsonData.colour ?? BASE_SLIDE_COLOUR,
      width: jsonData.width ?? BASE_SLIDE_WIDTH,
      height: jsonData.height ?? BASE_SLIDE_HEIGHT
    };
  }

  const initializer = () => {
    const saved = loadState();
    let localStorageDataAvailable = false;
    if (saved && saved.layers?.length) {
      localStorageDataAvailable = true;
    }
    // TODO: Api needs to be hit to fetch cutomer data from server
    const jsonData = JSON.parse(JSON.stringify(localStorageDataAvailable ? saved : initialFigure));

    const createdSlides = createSlidesFromJson(jsonData);
    return createdSlides;
  };

  const [state, dispatch] = useReducer(slidesReducer, null, initializer);
  
  const activeSlide = useMemo(() => {
    return state.slides.find(s => s.active);
  }, [state.slides]);

  const handleAddShape = (shape) => {
    if (!activeSlide) return;
    const currentFigure = activeSlide.figure || [];
    const updatedFigure = [...currentFigure, shape];
    dispatch({ type: "UPDATE_FIGURE", id: activeSlide.id, figure: updatedFigure });
  };

  useEffect(() => {
    const {slides, ...withOutLayers} = state;
    const convertedState = {
      ...withOutLayers,
      layers : slides
    }
    localStorage.setItem(LS_KEY, JSON.stringify(convertedState));
  }, [state]);

  return (
    <>
      <SlidesConsole
        slides={state.slides}
        activeSlideId={activeSlide.id}
        order={activeSlide.order}
        showRuler={showRuler}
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
        showRuler={showRuler}
        setShowRuler={setShowRuler}
        activeSlide={activeSlide}
        setFigure={(id, figure) =>
          dispatch({ type: "UPDATE_FIGURE", id, figure })
        }
        setColour={(id, colour) => 
          dispatch({ type: "CHANGE_SLIDE_COLOUR", id, colour})
        }
        setDimensions={(width, height) =>
          dispatch({ type: "UPDATE_CANVA_SIZE", width, height})
        }
        setFigurePositionsOnAllSlides={(width, height, activeAnchor) =>
          dispatch({ type: "UPDATE_FIGURE_POS_ON_ALL_SLIDES", width, height, activeAnchor})
        }
        createGroup={(itemIds, parentGroupId) =>
          dispatch({ type: "CREATE_GROUP", itemIds, parentGroupId })
        }
        updateGroupChildren={(groupId, children) =>
          dispatch({ type: "UPDATE_GROUP_CHILDREN", groupId, children })
        }
      />
      <SideBar showRuler={showRuler} onAddShape={handleAddShape} />
    </>
  );
}