import { useEffect, useReducer, useMemo } from "react";
import Canvas from "./Canvas";
import SideBar from "./SideBar";
import SlidesConsole from "./slides/SlidesConsole";
import initialFigure from "./shapes.json";
import { slidesReducer } from "./slides/slidesReducer";
import { migrateStateToSceneGraph } from "./utils/migration";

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
  const BASE_SLIDE_WIDTH = 960;
  const BASE_SLIDE_HEIGHT = 672;
  const BASE_SLIDE_COLOUR = "#FFFFFF";

  function createSlidesFromJson(jsonData) {
    if (!jsonData || !Array.isArray(jsonData.layers)) {
      const slideId = generateId();
      const rootId = `${slideId}-root`;
      
      return {
        slides: [{
          id: slideId,
          order: 0,
          title: "Slide 1",
          active: true,
          colour: BASE_SLIDE_COLOUR,
          width: BASE_SLIDE_WIDTH,
          height: BASE_SLIDE_HEIGHT,
          figure: [],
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
        }],
        colour: BASE_SLIDE_COLOUR,
        width: BASE_SLIDE_WIDTH,
        height: BASE_SLIDE_HEIGHT,
        version: '2.0'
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
        figure: JSON.parse(JSON.stringify(layer.figure ?? [])),
        // Keep sceneGraph if it exists
        ...(layer.sceneGraph && { sceneGraph: layer.sceneGraph })
      };
    });

    return {
      slides,
      colour: jsonData.colour ?? BASE_SLIDE_COLOUR,
      width: jsonData.width ?? BASE_SLIDE_WIDTH,
      height: jsonData.height ?? BASE_SLIDE_HEIGHT,
      version: jsonData.version
    };
  }

  const initializer = () => {
    const saved = loadState();
    let localStorageDataAvailable = false;
    
    if (saved && saved.layers?.length) {
      localStorageDataAvailable = true;
    }
    
    const jsonData = JSON.parse(JSON.stringify(
      localStorageDataAvailable ? saved : initialFigure
    ));

    const createdSlides = createSlidesFromJson(jsonData);
    
    // Auto-migrate if version is not 2.0
    if (!createdSlides.version || createdSlides.version !== '2.0') {
      console.log('Migrating to scene graph format v2.0...');
      return migrateStateToSceneGraph(createdSlides);
    }
    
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
    const { slides, ...withOutLayers } = state;
    const convertedState = {
      ...withOutLayers,
      version: '2.0',
      layers: slides
    };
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
      />
      <SideBar showRuler={showRuler} onAddShape={handleAddShape} />
    </>
  );
}