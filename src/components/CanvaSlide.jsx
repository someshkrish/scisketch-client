import { useEffect, useReducer, useMemo, useCallback, useState } from "react";
import Canvas from "./Canvas";
import SideBar from "./SideBar";
import SlidesConsole from "./slides/SlidesConsole";
import initialFigure from "./shapes.json";
import { slidesReducer } from "./slides/slidesReducer";
import { brand } from '@/theme/colors';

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

export function CanvaSlide ({
  showRuler,
  setShowRuler,
  onUndoRedoStateChange,
  onRegisterUndoRedoHandlers,
  onFileNameStateChange,
  onRegisterFileNameHandler,
}) {
  const DEFAULT_ILLUSTRATION_NAME = "Untitled Illustration";
  const BASE_SLIDE_WIDTH = 960;
  const BASE_SLIDE_HEIGHT = 672;
  const BASE_SLIDE_COLOUR = brand.white;

  function createSlidesFromJson(jsonData) {
    if (!jsonData || !Array.isArray(jsonData.layers)) {
      const slideId = generateId();
      const rootId = `${slideId}-root`;
      
      return {
        name: jsonData?.name ?? DEFAULT_ILLUSTRATION_NAME,
        slides: [{
          id: slideId,
          order: 0,
          title: "Slide 1",
          active: true,
          colour: BASE_SLIDE_COLOUR,
          width: BASE_SLIDE_WIDTH,
          height: BASE_SLIDE_HEIGHT,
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
        history: {
          undoStack: [],
          redoStack: [],
          limit: 10,
        },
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
        // Keep sceneGraph if it exists
        ...(layer.sceneGraph && { sceneGraph: layer.sceneGraph })
      };
    });

    return {
      name: jsonData.name ?? DEFAULT_ILLUSTRATION_NAME,
      slides,
      colour: jsonData.colour ?? BASE_SLIDE_COLOUR,
      width: jsonData.width ?? BASE_SLIDE_WIDTH,
      height: jsonData.height ?? BASE_SLIDE_HEIGHT,
      history: {
        undoStack: [],
        redoStack: [],
        limit: 10,
      },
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
    
    return createdSlides;
  };

  const [state, dispatch] = useReducer(slidesReducer, null, initializer);
  const [selectedBrush, setSelectedBrush] = useState(null);
  
  const activeSlide = useMemo(() => {
    return state.slides.find(s => s.active);
  }, [state.slides]);

  const handleAddShape = (shape) => {
    if (!activeSlide) return;
    dispatch({ type: "ADD_SHAPE", id: activeSlide.id, shape });
  };

  const handleUndo = useCallback(() => {
    dispatch({ type: "UNDO" });
  }, []);

  const handleRedo = useCallback(() => {
    dispatch({ type: "REDO" });
  }, []);

  const handleFileNameUpdate = useCallback((name) => {
    dispatch({
      type: "UPDATE_ILLUSTRATION_NAME",
      name,
    });
  }, []);

  useEffect(() => {
    if (!onRegisterUndoRedoHandlers) return;
    onRegisterUndoRedoHandlers({ undo: handleUndo, redo: handleRedo });
  }, [handleRedo, handleUndo, onRegisterUndoRedoHandlers]);

  useEffect(() => {
    if (!onUndoRedoStateChange) return;

    const undoDepth = state.history?.undoStack?.length || 0;
    const redoDepth = state.history?.redoStack?.length || 0;

    onUndoRedoStateChange({
      canUndo: undoDepth > 0,
      canRedo: redoDepth > 0,
      undoDepth,
      redoDepth,
    });
  }, [onUndoRedoStateChange, state.history]);

  useEffect(() => {
    if (!onRegisterFileNameHandler) return;
    onRegisterFileNameHandler(handleFileNameUpdate);
  }, [handleFileNameUpdate, onRegisterFileNameHandler]);

  useEffect(() => {
    if (!onFileNameStateChange) return;

    const illustrationName = state.name || DEFAULT_ILLUSTRATION_NAME;
    onFileNameStateChange(illustrationName);
  }, [onFileNameStateChange, state.name]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const target = e.target;
      const isTypingTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (isTypingTarget) return;

      const isPrimaryModifierPressed = e.ctrlKey || e.metaKey;
      if (!isPrimaryModifierPressed) return;

      const key = (e.key || "").toLowerCase();

      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }

      if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRedo, handleUndo]);

  useEffect(() => {
    const { slides, history: _history, ...withOutLayers } = state;
    const convertedState = {
      ...withOutLayers,
      version: '2.0',
      layers: slides
    };
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(convertedState));
    } catch (e) {
      // QuotaExceededError — the state (with embedded base64 images) is too
      // large for localStorage.  Silently ignore so the app keeps working.
      console.warn('[CanvaSlide] localStorage save skipped — quota exceeded', e);
    }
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
        selectedBrush={selectedBrush}
        onBrushComplete={() => setSelectedBrush(null)}
        setSceneGraph={(id, sceneGraph, options = {}) =>
          dispatch({
            type: "UPDATE_SCENE_GRAPH",
            slideId: id,
            sceneGraph,
            ...options,
          })
        }
        setColour={(id, colour) => 
          dispatch({ type: "CHANGE_SLIDE_COLOUR", id, colour})
        }
        setDimensions={(width, height, syncAll = true, slideId = null) =>
          dispatch({ type: "UPDATE_CANVA_SIZE", width, height, syncAll, slideId })
        }
        setFigurePositionsOnAllSlides={(width, height, activeAnchor) =>
          dispatch({ type: "UPDATE_FIGURE_POS_ON_ALL_SLIDES", width, height, activeAnchor})
        }
      />
      <SideBar showRuler={showRuler} onAddShape={handleAddShape} selectedBrush={selectedBrush} onSelectBrush={setSelectedBrush} />
    </>
  );
}
