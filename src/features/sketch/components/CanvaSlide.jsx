/**
 * CanvaSlide.jsx
 *
 * Pure canvas orchestration component.
 *
 * Responsibilities:
 *  - Receive reducer `state` and `dispatch` from SketchPage (no local reducer).
 *  - Derive `activeSlide` from state.
 *  - Create handler functions that wrap dispatch calls via action creators.
 *  - Wire keyboard shortcuts for undo/redo.
 *  - Render Canvas + SideBar/PosterSideBar + SlidesConsole.
 *
 * Does NOT:
 *  - Own a useReducer.
 *  - Touch localStorage.
 *  - Run cloud sync or periodic intervals.
 */

import { useState, useEffect, useMemo, useCallback } from "react";
import Canvas from "./Canvas";
import SideBar from "./SideBar";
import { PosterSideBar } from "@/features/poster";
import SlidesConsole from "./slides/SlidesConsole";
import * as SketchActions from "../store/sketchActions";

export function CanvaSlide({
  showRuler,
  setShowRuler,
  mode = 'illustration', // 'illustration' | 'poster'
  state,
  dispatch,
  onRegisterCapture,
  illustrationId,
}) {

  // ── Derived state ───────────────────────────────────────────────────────────

  const activeSlide = useMemo(() => {
    if (mode === 'poster') {
      return {
        id:             'poster-root',
        sceneGraph:     state.sceneGraph,
        layoutState:    state.layoutState,
        numCols:        state.numCols,
        numRows:        state.numRows,
        width:          state.width,
        height:         state.height,
        colour:         state.colour,
        backgroundImage: state.backgroundImage,
        settings:       state.settings,
        active:         true,
      };
    }
    return state.slides?.find(s => s.active);
  }, [mode, state]);
  console.log('[CanvaSlide] activeSlide:', { id: activeSlide?.id, width: activeSlide?.width, height: activeSlide?.height, mode, stateWidth: state.width, stateHeight: state.height });

  const [selectedBrush, setSelectedBrush] = useState(null);

  // Pure UI state — not part of the reducer
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isAdjusting, setIsAdjusting]   = useState(false);
  const [selectedIds, setSelectedIds]   = useState([]);

  // ── Action handlers (thin wrappers around dispatch + action creators) ───────
  const handleAddShape = (shape) => {
    if (!activeSlide) return;
    dispatch(SketchActions.addShape(activeSlide.id, shape));
  };

  const handleAddSection = (col, row, options = {}) =>
    dispatch(SketchActions.addSection(col, row, options));

  const handleInsertSection = (insertion, options = {}) =>
    dispatch(SketchActions.insertSection(insertion, options));

  const handleResizeLayout = (layoutState) =>
    dispatch(SketchActions.resizeSections(layoutState));

  const handleInsertContent = (parentId, contentType, insertion, options = {}) =>
    dispatch(SketchActions.insertContent(parentId, contentType, insertion, options));

  const handleResizeContentLayout = (parentId, layoutState) =>
    dispatch(SketchActions.resizeContentLayout(parentId, layoutState));

  const handleAttachCaption = (imageId) =>
    dispatch(SketchActions.attachCaption(imageId));

  const handleSetBackgroundImage = useCallback((id, imageUrl) => {
    dispatch(mode === 'poster'
      ? SketchActions.setPosterBackgroundImage(id, imageUrl)
      : SketchActions.setSlideBackgroundImage(id, imageUrl)
    );
  }, [dispatch, mode]);

  // ── Keyboard shortcuts ──────────────────────────────────────────────────────

  useEffect(() => {
    const onKeyDown = (e) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable
      ) return;

      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = (e.key || "").toLowerCase();
      if (key === 'z' && !e.shiftKey)             { e.preventDefault(); dispatch(SketchActions.undo()); }
      else if ((key === 'z' && e.shiftKey) || key === 'y') { e.preventDefault(); dispatch(SketchActions.redo()); }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatch]);

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <>
      {mode !== 'poster' && (
        <SlidesConsole
          slides={state.slides}
          activeSlideId={activeSlide?.id}
          order={activeSlide?.order}
          showRuler={showRuler}
          onAdd={()              => dispatch(SketchActions.addSlide())}
          onSelect={(id)         => dispatch(SketchActions.selectSlide(id))}
          onDelete={(id)         => dispatch(SketchActions.removeSlide(id))}
          onMove={(from, to)     => dispatch(SketchActions.reorderSlides(from, to))}
          onRename={(id, title)  => dispatch(SketchActions.renameSlide(id, title))}
        />
      )}

      <Canvas
        mode={mode}
        showRuler={showRuler}
        setShowRuler={setShowRuler}
        activeSlide={activeSlide}
        selectedBrush={selectedBrush}
        onBrushComplete={() => setSelectedBrush(null)}
        isAdjusting={isAdjusting}
        onAddSection={handleAddSection}
        onInsertSection={handleInsertSection}
        onResizeLayout={handleResizeLayout}
        onInsertContent={handleInsertContent}
        onResizeContentLayout={handleResizeContentLayout}
        onAttachCaption={handleAttachCaption}
        onSetBackgroundImage={handleSetBackgroundImage}
        onRegisterCapture={onRegisterCapture}
        isPreviewing={isPreviewing}
        setIsPreviewing={setIsPreviewing}
        onSelectionChange={setSelectedIds}
        setSceneGraph={(id, sceneGraph, options = {}) =>
          dispatch(SketchActions.updateSceneGraph(id, sceneGraph, options))
        }
        setColour={(id, colour) =>
          dispatch(SketchActions.changeSlideColour(id, colour))
        }
        setDimensions={(width, height, syncAll = true, slideId = null) =>
          dispatch(SketchActions.updateCanvaSize(width, height, syncAll, slideId))
        }
        setFigurePositionsOnAllSlides={(width, height, activeAnchor) =>
          dispatch(SketchActions.updateFigurePosOnAllSlides(width, height, activeAnchor))
        }
      />

      {mode === 'poster' ? (
        <PosterSideBar
          showRuler={showRuler}
          activeSlide={activeSlide}
          selectedIds={selectedIds}
          onAdjustingStateChange={setIsAdjusting}
          onUpdateNodeProperties={(nodeId, properties) =>
            dispatch(SketchActions.updateNodeProperties(activeSlide.id, nodeId, properties))
          }
          onUpdatePosterSettings={(settings) =>
            dispatch(SketchActions.updatePosterSettings(activeSlide.id, settings))
          }
          onBulkUpdateNodes={(subTypes, properties) =>
            dispatch(SketchActions.bulkUpdateNodes(activeSlide.id, subTypes, properties))
          }
          onUpdatePosterTheme={(theme) =>
            dispatch(SketchActions.updatePosterTheme(activeSlide.id, theme))
          }
          onDeleteNode={(nodeId) =>
            dispatch(SketchActions.deleteNode(nodeId))
          }
        />
      ) : (
        <SideBar
          showRuler={showRuler}
          onAddShape={handleAddShape}
          selectedBrush={selectedBrush}
          onSelectBrush={setSelectedBrush}
        />
      )}
    </>
  );
}

