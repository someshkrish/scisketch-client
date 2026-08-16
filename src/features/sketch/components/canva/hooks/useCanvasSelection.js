import { useCallback } from 'react';
import Konva from 'konva';

import { getTopLevelGroup } from '@/utils';

import { getRootGroup, pointerToWorld } from '../canvasAreaUtils';

// Phase 8b -- clicking within this many *screen* pixels of the pen path's
// first anchor closes the path instead of placing a new one, converted to
// world units per-call since the canvas can be zoomed.
const PEN_CLOSE_THRESHOLD_SCREEN_PX = 8;
// Drags shorter than this (world units) are corner clicks, not a deliberate
// handle pull -- avoids every click producing a near-zero-length handle from
// mouse jitter.
const PEN_DRAG_THRESHOLD = 3;

const useCanvasSelection = ({
  activeSlide,
  stageRef,
  selectionRectRef,
  selectionAreaRef,
  selectedBrush,
  isDrawingBrush,
  isCanvasSizeEditing,
  mode,
  updateSelection,
  setShowTransformPanel,
  setContextMenu,
  setIsSelecting,
  setDrawingPoints,
  drawingPoints,
  setPreviewPoint,
  groupIdVsParentMap,
  setIsDrawingBrush,
  finalizeBrushDrawing,
  isDrawingPen,
  penAnchors,
  setIsDrawingPen,
  setPenAnchors,
  setPenPreviewPoint,
  setPenDraftHandle,
  penAnchorDragRef,
  finalizePenDrawing,
  isolationRootId = null,
  onExitIsolation,
}) => {
  const handleMouseDown = useCallback((event) => {
    setContextMenu(null);
    const stage = stageRef.current;
    if (!stage) return;
    const clickedOnEmpty = event.target === stage || event.target.name() === 'canvas-background';
    if (!clickedOnEmpty && event.target !== stage) return;

    if (!(event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey)) {
      updateSelection((selectionState) => selectionState.clear());
      setShowTransformPanel(false);
      onExitIsolation?.();
    }

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    if (selectedBrush?.variant === 'pen') {
      if (isDrawingPen && penAnchors.length >= 2) {
        const scale = stage.scaleX() || 1;
        const threshold = PEN_CLOSE_THRESHOLD_SCREEN_PX / scale;
        const first = penAnchors[0];
        const dist = Math.hypot(world.x - first.x, world.y - first.y);
        if (dist <= threshold) {
          finalizePenDrawing(true);
          return;
        }
      }
      penAnchorDragRef.current = { startX: world.x, startY: world.y };
      if (!isDrawingPen) setIsDrawingPen(true);
      setPenPreviewPoint({ x: world.x, y: world.y });
      return;
    }

    if (selectedBrush) {
      if (isDrawingBrush) {
        setDrawingPoints([...drawingPoints, world.x, world.y]);
      } else {
        setIsDrawingBrush(true);
        setDrawingPoints([world.x, world.y]);
        setPreviewPoint({ x: world.x, y: world.y });
      }
      return;
    }

    if (isDrawingBrush) {
      setDrawingPoints([...drawingPoints, world.x, world.y]);
      return;
    }

    if (isCanvasSizeEditing) return;
    if (mode === 'poster') return;

    selectionAreaRef.current = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
    setIsSelecting(true);

    const rect = selectionRectRef.current;
    if (rect) {
      rect.visible(false);
      rect.setAttrs({ x: world.x, y: world.y, width: 0, height: 0 });
      rect.getLayer()?.batchDraw();
    }
  }, [stageRef, selectedBrush, isDrawingBrush, drawingPoints, isCanvasSizeEditing, mode, updateSelection, setShowTransformPanel, setContextMenu, setIsSelecting, setDrawingPoints, selectionAreaRef, selectionRectRef, setIsDrawingBrush, setPreviewPoint, isDrawingPen, penAnchors, setIsDrawingPen, setPenPreviewPoint, penAnchorDragRef, finalizePenDrawing, onExitIsolation]);

  const handleMouseMove = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;
    if (isDrawingBrush) setPreviewPoint({ x: world.x, y: world.y });
    if (isDrawingPen) {
      setPenPreviewPoint({ x: world.x, y: world.y });
      if (penAnchorDragRef.current) setPenDraftHandle({ x: world.x, y: world.y });
    }
  }, [stageRef, isDrawingBrush, setPreviewPoint, isDrawingPen, setPenPreviewPoint, penAnchorDragRef, setPenDraftHandle]);

  const handleMouseUp = useCallback((event, isSelectingLocal) => {
    if (isDrawingPen) {
      const penStage = stageRef.current;
      const pointer = penStage?.getPointerPosition();
      const world = pointerToWorld(penStage, pointer);
      if (world && penAnchorDragRef.current) {
        const { startX, startY } = penAnchorDragRef.current;
        const dx = world.x - startX;
        const dy = world.y - startY;
        const dragDist = Math.hypot(dx, dy);
        const anchor = dragDist > PEN_DRAG_THRESHOLD
          ? { x: startX, y: startY, outX: dx, outY: dy, inX: -dx, inY: -dy }
          : { x: startX, y: startY, inX: 0, inY: 0, outX: 0, outY: 0 };
        setPenAnchors((prev) => [...prev, anchor]);
      }
      penAnchorDragRef.current = null;
      setPenDraftHandle(null);
      return;
    }
    if (isDrawingBrush) return;
    if (!isSelectingLocal) return;

    const rect = selectionRectRef.current;
    if (!rect || !rect.visible()) return;

    const selectionBox = rect.getClientRect();
    const stage = stageRef.current;

    const selected = stage.find('.selectable').filter((node) => {
      const box = node.getClientRect();
      return Konva.Util.haveIntersection(selectionBox, box);
    });

    const intersectedNodeIds = selected.map((node) => node.id());
    const rootGroupsToSelect = new Set();
    const individualNodesToSelect = new Set();

    intersectedNodeIds.forEach((nodeId) => {
      const rootId = getRootGroup(nodeId, groupIdVsParentMap, isolationRootId);
      if (rootId !== nodeId) {
        rootGroupsToSelect.add(rootId);
      } else {
        const topLevel = getTopLevelGroup(activeSlide.sceneGraph, nodeId, isolationRootId);
        if (topLevel) rootGroupsToSelect.add(topLevel);
        else individualNodesToSelect.add(nodeId);
      }
    });

    updateSelection((selectionState) => selectionState.set([
      ...Array.from(rootGroupsToSelect),
      ...Array.from(individualNodesToSelect),
    ]));

    rect.visible(false);
    rect.setAttrs({ x: 0, y: 0, width: 0, height: 0 });
    rect.getLayer()?.batchDraw();
  }, [isDrawingBrush, selectionRectRef, stageRef, groupIdVsParentMap, activeSlide?.sceneGraph, updateSelection, isDrawingPen, penAnchorDragRef, setPenAnchors, setPenDraftHandle, isolationRootId]);

  const handleDoubleClick = useCallback(() => {
    if (isDrawingBrush) {
      finalizeBrushDrawing?.();
    }
  }, [finalizeBrushDrawing, isDrawingBrush]);

  return { handleMouseDown, handleMouseMove, handleMouseUp, handleDoubleClick };
};

export default useCanvasSelection;