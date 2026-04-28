import { useState, useEffect, useReducer, useMemo, useCallback, useRef } from "react";
import Canvas from "./Canvas";
import SideBar from "./SideBar";
import PosterSideBar from "./PosterSideBar";
import SlidesConsole from "./slides/SlidesConsole";
import { slidesReducer } from "./slides/slidesReducer";
import { posterReducer } from "./poster/posterReducer";
import { brand } from '@/theme/colors';
import { syncSceneGraph, uploadThumbnail } from '@/sketch';

// ──────────────────────────────────────────────────────────────────────────────
// LocalStorage helpers — keyed per illustration so multiple illustrations don't
// clobber each other.
// ──────────────────────────────────────────────────────────────────────────────

import { DPI } from '@/scisketch/engine/layoutEngine';


const lsKey = (illustrationId) =>
  illustrationId ? `slidesState_${illustrationId}` : 'slidesState';

const createInitialHistory = () => ({
  undoStack: [],
  redoStack: [],
  limit: 20
});

const loadState = (illustrationId) => {
  try {
    const raw = localStorage.getItem(lsKey(illustrationId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const saveState = (illustrationId, convertedState) => {
  try {
    localStorage.setItem(lsKey(illustrationId), JSON.stringify(convertedState));
  } catch (e) {
    console.warn('[CanvaSlide] localStorage save skipped — quota exceeded', e);
  }
};

// ──────────────────────────────────────────────────────────────────────────────

const generateId = () =>
  `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

export function CanvaSlide({
  showRuler,
  setShowRuler,
  onUndoRedoStateChange,
  onRegisterUndoRedoHandlers,
  onFileNameStateChange,
  onRegisterFileNameHandler,
  mode = 'illustration', // 'illustration' | 'poster'
  // Cloud sync props
  illustrationId,      // string | null — null means "new, still creating"
  onSyncStatusChange,  // (status: 'idle'|'syncing'|'error') => void
  onRegisterSyncHandler, // callback to expose manual sync trigger
}) {
  const DEFAULT_ILLUSTRATION_NAME = "Untitled Illustration";
  const BASE_SLIDE_WIDTH = 960;
  const BASE_SLIDE_HEIGHT = 672;
  const BASE_SLIDE_COLOUR = brand.white;

  // Keep a ref so the sync interval always sees the latest id
  const sketchIdRef = useRef(illustrationId);
  useEffect(() => { sketchIdRef.current = illustrationId; }, [illustrationId]);

  // Keep a ref to latest state so the interval can read it without stale closure
  const stateRef = useRef(null);

  // Capture callback from CanvasArea
  const captureRef = useRef(null);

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
        history: { undoStack: [], redoStack: [], limit: 10 },
      };
    }

    const slides = jsonData.layers.map((layer, index) => ({
      id: layer.id ?? generateId(),
      order: index,
      title: layer.title ?? `Slide ${index + 1}`,
      active: index === 0,
      colour: layer.colour ?? BASE_SLIDE_COLOUR,
      width: jsonData.width ?? BASE_SLIDE_WIDTH,
      height: jsonData.height ?? BASE_SLIDE_HEIGHT,
      ...(layer.sceneGraph && { sceneGraph: layer.sceneGraph })
    }));

    return {
      name: jsonData.name ?? DEFAULT_ILLUSTRATION_NAME,
      slides,
      colour: jsonData.colour ?? BASE_SLIDE_COLOUR,
      width: jsonData.width ?? BASE_SLIDE_WIDTH,
      height: jsonData.height ?? BASE_SLIDE_HEIGHT,
      history: { undoStack: [], redoStack: [], limit: 10 },
    };
  }

  const initializer = () => {
    const saved = loadState(illustrationId);
    if (mode === 'poster') {
      if (saved && saved.sceneGraph) {
        return {
          ...saved,
          layoutState: saved.layoutState || {},
          numCols: saved.numCols || 1,
          numRows: saved.numRows || 1,
          settings: saved.settings || {
            gap: 0.75 * DPI,
            headerHeight: 0.75 * DPI,
            contentMargin: 0.25 * DPI
          },
          history: createInitialHistory()
        };
      }
      return {
        id: illustrationId,
        name: DEFAULT_ILLUSTRATION_NAME,
        version: '2.0',
        colour: BASE_SLIDE_COLOUR,
        width: 48 * DPI,
        height: 36 * DPI,
        layoutState: {},
        numCols: 1,
        numRows: 1,
        settings: {
          gap: 0.75 * DPI,
          headerHeight: 0.75 * DPI,
          contentMargin: 0.25 * DPI
        },
        sceneGraph: {
          root: 'root',
          nodes: {
            'root': {
              id: 'root',
              type: 'root',
              parent: null,
              children: [],
              transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
              properties: {},
              metadata: { createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString() }
            }
          }
        },
        history: createInitialHistory()
      };
    }
    const jsonData = (saved && saved.layers?.length) ? saved : null;
    return createSlidesFromJson(jsonData);
  };

  const reducer = mode === 'poster' ? posterReducer : slidesReducer;
  const [state, dispatch] = useReducer(reducer, null, initializer);

  // Keep stateRef in sync
  useEffect(() => { stateRef.current = state; }, [state]);

  const activeSlide = useMemo(() => {
    if (mode === 'poster') {
      return {
        id: 'poster-root',
        sceneGraph: state.sceneGraph,
        layoutState: state.layoutState,
        numCols: state.numCols,
        numRows: state.numRows,
        width: state.width,
        height: state.height,
        colour: state.colour,
        backgroundImage: state.backgroundImage,
        settings: state.settings,
        active: true
      };
    }
    return state.slides.find(s => s.active);
  }, [mode, state]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleAddShape = (shape) => {
    if (!activeSlide) return;
    dispatch({ type: "ADD_SHAPE", id: activeSlide.id, shape });
  };

  const handleUndo = useCallback(() => dispatch({ type: "UNDO" }), []);
  const handleRedo = useCallback(() => dispatch({ type: "REDO" }), []);

  const handleAddSection = (col, row, options = {}) => {
    dispatch({ type: "ADD_SECTION", col, row, ...options });
  };

  const handleInsertSection = (insertion, options = {}) => {
    dispatch({ type: "INSERT_SECTION", insertion, ...options });
  };

  const handleResizeLayout = (layoutState) => {
    dispatch({ type: "RESIZE_SECTIONS", layoutState });
  };

  const handleInsertContent = (parentId, contentType, insertion, options = {}) => {
    dispatch({ type: "INSERT_CONTENT", parentId, contentType, insertion, ...options });
  };

  const handleResizeContentLayout = (parentId, layoutState) => {
    dispatch({ type: "RESIZE_CONTENT_LAYOUT", parentId, layoutState });
  };

  const handleAttachCaption = (imageId) => {
    dispatch({ type: "ATTACH_CAPTION", imageId });
  };

  const handleFileNameUpdate = useCallback((name) => {
    dispatch({ type: mode === 'poster' ? "UPDATE_POSTER_NAME" : "UPDATE_ILLUSTRATION_NAME", name });
  }, [mode]);

  const handleSetBackgroundImage = (id, imageUrl) => {
    dispatch({ type: mode === 'poster' ? "SET_BACKGROUND_IMAGE" : "SET_SLIDE_BACKGROUND_IMAGE", id, imageUrl });
  };

  // ── Register callbacks ────────────────────────────────────────────────────

  // ── Register callbacks ────────────────────────────────────────────────────

  useEffect(() => {
    onRegisterUndoRedoHandlers?.({ undo: handleUndo, redo: handleRedo });
  }, [handleRedo, handleUndo, onRegisterUndoRedoHandlers]);

  useEffect(() => {
    if (!onUndoRedoStateChange) return;
    const undoDepth = state.history?.undoStack?.length || 0;
    const redoDepth = state.history?.redoStack?.length || 0;
    onUndoRedoStateChange({ canUndo: undoDepth > 0, canRedo: redoDepth > 0, undoDepth, redoDepth });
  }, [onUndoRedoStateChange, state.history]);

  useEffect(() => {
    onRegisterFileNameHandler?.(handleFileNameUpdate);
  }, [handleFileNameUpdate, onRegisterFileNameHandler]);

  useEffect(() => {
    if (!onFileNameStateChange) return;
    onFileNameStateChange(state.name || DEFAULT_ILLUSTRATION_NAME);
  }, [onFileNameStateChange, state.name]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────

  useEffect(() => {
    const onKeyDown = (e) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = (e.key || "").toLowerCase();
      if (key === "z" && !e.shiftKey) { e.preventDefault(); handleUndo(); }
      else if ((key === "z" && e.shiftKey) || key === "y") { e.preventDefault(); handleRedo(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRedo, handleUndo]);

  // ── Local-storage persist ─────────────────────────────────────────────────

  useEffect(() => {
    if (mode === 'poster') {
      const { history: _history, ...rest } = state;
      saveState(sketchIdRef.current, { ...rest, version: '2.0' });
    } else {
      const { slides, history: _history, ...rest } = state;
      saveState(sketchIdRef.current, { ...rest, version: '2.0', layers: slides });
    }
  }, [mode, state]);

  // ── Cloud sync every 60 seconds ───────────────────────────────────────────

  const buildSyncPayload = useCallback((s) => {
    if (mode === 'poster') {
      const { history: _history, ...rest } = s;
      return { ...rest, version: '2.0' };
    }
    const { slides, history: _history, ...rest } = s;
    return { ...rest, version: '2.0', layers: slides };
  }, [mode]);

  const b64toBlob = (b64Data, contentType = '', sliceSize = 512) => {
    const byteCharacters = atob(b64Data.split(',')[1]);
    const byteArrays = [];
    for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
      const slice = byteCharacters.slice(offset, offset + sliceSize);
      const byteNumbers = new Array(slice.length);
      for (let i = 0; i < slice.length; i++) {
        byteNumbers[i] = slice.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      byteArrays.push(byteArray);
    }
    return new Blob(byteArrays, { type: contentType });
  };

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [gridSize, setGridSize] = useState(50);
  const [zoom, setZoom] = useState(mode === 'poster' ? 16 : 100);
  const [isAdjusting, setIsAdjusting] = useState(false);

  const isSyncingRef = useRef(false);

  const runSync = useCallback(async () => {
    if (isSyncingRef.current) return;
    
    const id = sketchIdRef.current;
    if (!id) return; // still creating — skip

    const currentState = stateRef.current;
    if (!currentState) return;

    isSyncingRef.current = true;
    onSyncStatusChange?.('syncing');
    try {
      const payload = buildSyncPayload(currentState);

      let uploadPromises = [
        syncSceneGraph(id, payload, currentState.name)
      ];

      // Also capture and upload thumbnail
      if (captureRef.current) {
        try {
          const dataUrl = await captureRef.current();
          if (dataUrl) {
            const blob = b64toBlob(dataUrl, 'image/png');
            uploadPromises.push(uploadThumbnail(id, blob));
          }
        } catch (e) {
          console.warn('[CanvaSlide] Thumbnail capture failed:', e);
        }
      }

      // Guarantee at least 1s of animation
      await Promise.all([
        Promise.all(uploadPromises),
        new Promise(r => setTimeout(r, 1000))
      ]);

      onSyncStatusChange?.('idle');
    } catch (err) {
      console.error('[CanvaSlide] sync failed:', err);
      onSyncStatusChange?.('error');
      // Reset to idle after 5 s so the icon doesn't stay red forever
      setTimeout(() => onSyncStatusChange?.('idle'), 5000);
    } finally {
      isSyncingRef.current = false;
    }
  }, [buildSyncPayload, onSyncStatusChange]);

  useEffect(() => {
    onRegisterSyncHandler?.(runSync);
  }, [onRegisterSyncHandler, runSync]);

  useEffect(() => {
    const intervalId = setInterval(runSync, 60_000);
    return () => clearInterval(intervalId);
  }, [runSync]);

  // ── Render ────────────────────────────────────────────────────────────────

  // ── Cloud sync every 60 seconds ───────────────────────────────────────────

  const buildSyncPayload = useCallback((s) => {
    const { slides, history: _history, ...rest } = s;
    return { ...rest, version: '2.0', layers: slides };
  }, []);

  const b64toBlob = (b64Data, contentType = '', sliceSize = 512) => {
    const byteCharacters = atob(b64Data.split(',')[1]);
    const byteArrays = [];
    for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
      const slice = byteCharacters.slice(offset, offset + sliceSize);
      const byteNumbers = new Array(slice.length);
      for (let i = 0; i < slice.length; i++) {
        byteNumbers[i] = slice.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      byteArrays.push(byteArray);
    }
    return new Blob(byteArrays, { type: contentType });
  };

  const isSyncingRef = useRef(false);

  const runSync = useCallback(async () => {
    if (isSyncingRef.current) return;
    
    const id = illustrationIdRef.current;
    if (!id) return; // still creating — skip

    const currentState = stateRef.current;
    if (!currentState) return;

    isSyncingRef.current = true;
    onSyncStatusChange?.('syncing');
    try {
      const payload = buildSyncPayload(currentState);

      let uploadPromises = [
        syncSceneGraph(id, payload, currentState.name)
      ];

      // Also capture and upload thumbnail
      if (captureRef.current) {
        try {
          const dataUrl = await captureRef.current();
          if (dataUrl) {
            const blob = b64toBlob(dataUrl, 'image/png');
            uploadPromises.push(uploadThumbnail(id, blob));
          }
        } catch (e) {
          console.warn('[CanvaSlide] Thumbnail capture failed:', e);
        }
      }

      // Guarantee at least 1s of animation
      await Promise.all([
        Promise.all(uploadPromises),
        new Promise(r => setTimeout(r, 1000))
      ]);

      onSyncStatusChange?.('idle');
    } catch (err) {
      console.error('[CanvaSlide] sync failed:', err);
      onSyncStatusChange?.('error');
      // Reset to idle after 5 s so the icon doesn't stay red forever
      setTimeout(() => onSyncStatusChange?.('idle'), 5000);
    } finally {
      isSyncingRef.current = false;
    }
  }, [buildSyncPayload, onSyncStatusChange]);

  useEffect(() => {
    onRegisterSyncHandler?.(runSync);
  }, [onRegisterSyncHandler, runSync]);

  useEffect(() => {
    const intervalId = setInterval(runSync, 60_000);
    return () => clearInterval(intervalId);
  }, [runSync]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      {mode !== 'poster' && (<SlidesConsole
        slides={state.slides}
        activeSlideId={activeSlide.id}
        order={activeSlide.order}
        showRuler={showRuler}
        onAdd={() => dispatch({ type: "ADD_SLIDE" })}
        onSelect={(id) => dispatch({ type: "SELECT_SLIDE", id })}
        onDelete={(id) => dispatch({ type: "REMOVE_SLIDE", id })}
        onMove={(from, to) => dispatch({ type: "REORDER_SLIDES", from, to })}
        onRename={(id, title) => dispatch({ type: "RENAME_SLIDE", id, title })}
      />)}



      <Canvas
        mode={mode}
        showRuler={showRuler}
        setShowRuler={setShowRuler}
        activeSlide={activeSlide}
        isPreviewing={isPreviewing}
        setIsPreviewing={setIsPreviewing}
        isAdjusting={isAdjusting}
        onAddSection={handleAddSection}
        onInsertSection={handleInsertSection}
        onResizeLayout={handleResizeLayout}
        onInsertContent={handleInsertContent}
        onResizeContentLayout={handleResizeContentLayout}
        onAttachCaption={handleAttachCaption}
        onSetBackgroundImage={handleSetBackgroundImage}
        onSelectionChange={setSelectedIds}
        onRegisterCapture={(fn) => { captureRef.current = fn; }}
        setSceneGraph={(id, sceneGraph, options = {}) =>
          dispatch({ type: "UPDATE_SCENE_GRAPH", slideId: id, sceneGraph, ...options })
        }
        setColour={(id, colour) => dispatch({ type: "CHANGE_SLIDE_COLOUR", id, colour })}
        setDimensions={(width, height, syncAll = true, slideId = null) =>
          dispatch({ type: "UPDATE_CANVA_SIZE", width, height, syncAll, slideId })
        }
        setFigurePositionsOnAllSlides={(width, height, activeAnchor) =>
          dispatch({ type: "UPDATE_FIGURE_POS_ON_ALL_SLIDES", width, height, activeAnchor })
        }
      />
      {mode === 'poster' ? (
        <PosterSideBar 
            showRuler={showRuler} 
            activeSlide={activeSlide}
            selectedIds={selectedIds}
            onAdjustingStateChange={setIsAdjusting}
            onUpdateNodeProperties={(nodeId, properties) =>
              dispatch({ type: "UPDATE_NODE_PROPERTIES", slideId: activeSlide.id, nodeId, properties })
            }
            onUpdatePosterSettings={(settings) => 
              dispatch({ type: "UPDATE_POSTER_SETTINGS", slideId: activeSlide.id, settings })
            }
            onBulkUpdateNodes={(subTypes, properties) => 
              dispatch({ type: "BULK_UPDATE_NODES", slideId: activeSlide.id, subTypes, properties })
            }
            onUpdatePosterTheme={(theme) => 
              dispatch({ type: "UPDATE_POSTER_THEME", slideId: activeSlide.id, theme })
            }
            onDeleteNode={(nodeId) => 
              dispatch({ type: "DELETE_NODE", nodeId })
            }
        />
      ) : (
        <SideBar showRuler={showRuler} onAddShape={handleAddShape} />
      )}
    </>
  );
}
