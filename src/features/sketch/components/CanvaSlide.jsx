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

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Canvas from "./Canvas";
import SideBar from "./SideBar";
import { PosterSideBar } from "@/features/poster";
import SlidesConsole from "./slides/SlidesConsole";
import * as SketchActions from "../store/sketchActions";
import { insertPosterSection, healPosterLayout } from "@/services/posterApi";
import { getDefaultSectionInsertion } from "@/features/poster/store/posterReducer";

// Compute combined grid bounds of multiple layout entries (simple min/max — not IP).
// Used to determine the vacated area when an imageContainer + its captions are deleted together.
const computeCombinedLayoutBounds = (layouts) => {
  const valid = layouts.filter(Boolean);
  if (!valid.length) return null;
  const minCol = Math.min(...valid.map(l => l.col));
  const minRow = Math.min(...valid.map(l => l.row));
  const maxCol = Math.max(...valid.map(l => l.col + l.colSpan));
  const maxRow = Math.max(...valid.map(l => l.row + l.rowSpan));
  return { id: valid[0].id, col: minCol, row: minRow, colSpan: maxCol - minCol, rowSpan: maxRow - minRow };
};

export function CanvaSlide({
  showRuler,
  setShowRuler,
  mode = 'illustration', // 'illustration' | 'poster'
  state,
  dispatch,
  onRegisterCapture,
  illustrationId,
  stageRef,
  adminMode = false,
  editIconFileId = null,
  onPlay,
  onEditMasterChange,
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

  // The canvas registers a function that opens the poster Add-image menu for a frame; the side panel calls it.
  const imageImportRef = useRef(null);
  const registerImageImport = useCallback((fn) => { imageImportRef.current = fn; }, []);

  const [selectedBrush, setSelectedBrush] = useState(null);
  const [pinnedBrushIds, setPinnedBrushIds] = useState([]);

  // Pure UI state — not part of the reducer
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isAdjusting, setIsAdjusting]   = useState(false);
  const [selectedIds, setSelectedIds]   = useState([]);
  const [isEditorOpen, setIsEditorOpen] = useState(false);

  // ── Action handlers (thin wrappers around dispatch + action creators) ───────
  const handleAddShape = (shape) => {
    if (!activeSlide) return;
    dispatch(SketchActions.addShape(activeSlide.id, shape));
  };

  const handleAddSection = async (col, row, options = {}) => {
    if (mode !== 'poster') {
      dispatch(SketchActions.addSection(col, row, options));
      return;
    }
    const subType = options.subType || 'section';
    const newSectionId = `${subType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const insertion = getDefaultSectionInsertion(state);
    try {
      const layoutResult = await insertPosterSection({
        layoutState: activeSlide.layoutState,
        numCols: activeSlide.numCols,
        numRows: activeSlide.numRows,
        insertion,
        newSectionId,
        subType,
      });
      if (!layoutResult.allowed) { console.warn('addSection rejected:', layoutResult.reason); return; }
      dispatch(SketchActions.addSection(col, row, { ...options, newSectionId, layoutResult }));
    } catch (e) {
      console.error('addSection layout API failed:', e);
    }
  };

  const handleInsertSection = async (insertion, options = {}) => {
    if (mode !== 'poster') {
      dispatch(SketchActions.insertSection(insertion, options));
      return;
    }
    const subType = options.subType || 'section';
    const newSectionId = `${subType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      const layoutResult = await insertPosterSection({
        layoutState: activeSlide.layoutState,
        numCols: activeSlide.numCols,
        numRows: activeSlide.numRows,
        insertion,
        newSectionId,
        subType,
      });
      if (!layoutResult.allowed) { console.warn('insertSection rejected:', layoutResult.reason); return; }
      dispatch(SketchActions.insertSection(insertion, { ...options, newSectionId, layoutResult }));
    } catch (e) {
      console.error('insertSection layout API failed:', e);
    }
  };

  const handleResizeLayout = (layoutState) =>
    dispatch(SketchActions.resizeSections(layoutState));

  const handleInsertContent = async (parentId, contentType, insertion, options = {}) => {
    if (mode !== 'poster' || contentType === 'header') {
      // Header bypasses layout API — handled entirely in the reducer
      dispatch(SketchActions.insertContent(parentId, contentType, insertion, options));
      return;
    }
    const parent = state.sceneGraph?.nodes?.[parentId];
    if (!parent) return;
    const contentLayoutState = parent.properties?.contentLayoutState || {};
    const contentNumCols = parent.properties?.contentNumCols || 1;
    const contentNumRows = parent.properties?.contentNumRows || 1;
    const existingChildSubTypes = (parent.children || [])
      .map(id => state.sceneGraph.nodes[id]?.subType)
      .filter(Boolean);
    const newContentId = `${contentType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      const layoutResult = await insertPosterSection({
        layoutState: contentLayoutState,
        numCols: contentNumCols,
        numRows: contentNumRows,
        insertion: insertion || { type: 'empty' },
        newSectionId: newContentId,
        subType: contentType,
        parentSubType: parent.subType,
        existingChildSubTypes,
      });
      if (!layoutResult.allowed) { console.warn('insertContent rejected:', layoutResult.reason); return; }
      dispatch(SketchActions.insertContent(parentId, contentType, insertion, { ...options, newContentId, layoutResult }));
    } catch (e) {
      console.error('insertContent layout API failed:', e);
    }
  };

  const handleResizeContentLayout = (parentId, layoutState) =>
    dispatch(SketchActions.resizeContentLayout(parentId, layoutState));

  const handleAttachCaption = (imageId) =>
    dispatch(SketchActions.attachCaption(imageId));

  const handleDeleteNode = async (nodeId) => {
    if (mode !== 'poster') {
      dispatch(SketchActions.deleteNode(nodeId));
      return;
    }
    const node = state.sceneGraph?.nodes?.[nodeId];
    if (!node) return;

    const parent = state.sceneGraph?.nodes?.[node.parent];

    // Case 1: top-level section — heal the global layoutState
    if (node.parent === state.sceneGraph?.root) {
      const deletedNodeLayout = activeSlide?.layoutState?.[nodeId];
      if (deletedNodeLayout) {
        try {
          const result = await healPosterLayout(activeSlide.layoutState, deletedNodeLayout);
          dispatch(SketchActions.deleteNode(nodeId, { healedLayoutState: result.layoutState }));
        } catch (e) {
          console.error('heal-layout API failed:', e);
        }
      } else {
        dispatch(SketchActions.deleteNode(nodeId));
      }
      return;
    }

    // Case 2: content node (parent has a contentLayoutState grid)
    if (parent?.properties?.contentLayoutState) {
      const contentLayoutState = parent.properties.contentLayoutState;

      // Find captions attached to this image (only relevant for imageContainer)
      const captionIdsToDelete = node.subType === 'imageContainer'
        ? (parent.children || []).filter(childId => {
            const child = state.sceneGraph.nodes[childId];
            return child?.subType === 'caption' && child.properties?.imageId === nodeId;
          })
        : [];

      const deletedLayouts = [
        contentLayoutState[nodeId],
        ...captionIdsToDelete.map(id => contentLayoutState[id]),
      ];
      const deletedNodeLayout = computeCombinedLayoutBounds(deletedLayouts);

      if (deletedNodeLayout) {
        // Remove the deleted entries from the layout before asking the server to heal
        const layoutStateWithoutDeleted = { ...contentLayoutState };
        delete layoutStateWithoutDeleted[nodeId];
        captionIdsToDelete.forEach(id => delete layoutStateWithoutDeleted[id]);

        try {
          const result = await healPosterLayout(layoutStateWithoutDeleted, deletedNodeLayout);
          dispatch(SketchActions.deleteNode(nodeId, {
            healedContentLayoutState: result.layoutState,
            captionIdsToDelete,
            parentId: parent.id,
          }));
        } catch (e) {
          console.error('heal-layout API failed:', e);
        }
      } else {
        dispatch(SketchActions.deleteNode(nodeId, { captionIdsToDelete, parentId: parent.id }));
      }
      return;
    }

    // Case 3: header or any non-layout node — no layout healing needed
    dispatch(SketchActions.deleteNode(nodeId));
  };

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
          isHidden={isEditorOpen}
          onAdd={()              => dispatch(SketchActions.addSlide())}
          onSelect={(id)         => dispatch(SketchActions.selectSlide(id))}
          onDelete={(id)         => dispatch(SketchActions.removeSlide(id))}
          onMove={(from, to)     => dispatch(SketchActions.reorderSlides(from, to))}
          onRename={(id, title)  => dispatch(SketchActions.renameSlide(id, title))}
          onPlay={onPlay}
        />
      )}

      {/* Canvas — the shift is applied inside CanvasArea to the Stage container only */}
      <Canvas
        mode={mode}
        sketchId={illustrationId}
        onRegisterImageImport={registerImageImport}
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
        onEditorPanelChange={setIsEditorOpen}
        onEditMasterChange={onEditMasterChange}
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
        stageRef={stageRef}
        adminMode={adminMode}
        editIconFileId={editIconFileId}
      />

      {mode === 'poster' ? (
        <PosterSideBar
          showRuler={showRuler}
          onChangeImage={(nodeId, anchor) => imageImportRef.current?.(nodeId, anchor) ?? false}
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
          onDeleteNode={handleDeleteNode}
        />
      ) : (
        <SideBar
          showRuler={showRuler}
          sketchId={illustrationId}
          onAddShape={handleAddShape}
          selectedBrush={selectedBrush}
          onSelectBrush={setSelectedBrush}
          pinnedBrushIds={pinnedBrushIds}
          onTogglePinnedBrush={(brushId) => {
            setPinnedBrushIds(prev =>
              prev.includes(brushId)
                ? prev.filter(id => id !== brushId)
                : [brushId, ...prev]
            );
          }}
        />
      )}
    </>
  );
}

