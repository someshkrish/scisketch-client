import { useCallback } from 'react';
import Konva from 'konva';

import { getTopLevelGroup } from '@/utils';

import { getRootGroup, pointerToWorld } from '../canvasAreaUtils';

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
    }

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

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
  }, [stageRef, selectedBrush, isDrawingBrush, drawingPoints, isCanvasSizeEditing, mode, updateSelection, setShowTransformPanel, setContextMenu, setIsSelecting, setDrawingPoints, selectionAreaRef, selectionRectRef, setIsDrawingBrush, setPreviewPoint]);

  const handleMouseMove = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;
    if (isDrawingBrush) setPreviewPoint({ x: world.x, y: world.y });
  }, [stageRef, isDrawingBrush, setPreviewPoint]);

  const handleMouseUp = useCallback((event, isSelectingLocal) => {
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
      const rootId = getRootGroup(nodeId, groupIdVsParentMap);
      if (rootId !== nodeId) {
        rootGroupsToSelect.add(rootId);
      } else {
        const topLevel = getTopLevelGroup(activeSlide.sceneGraph, nodeId);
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
  }, [isDrawingBrush, selectionRectRef, stageRef, groupIdVsParentMap, activeSlide?.sceneGraph, updateSelection]);

  const handleDoubleClick = useCallback(() => {
    if (isDrawingBrush) {
      finalizeBrushDrawing?.();
    }
  }, [finalizeBrushDrawing, isDrawingBrush]);

  return { handleMouseDown, handleMouseMove, handleMouseUp, handleDoubleClick };
};

export default useCanvasSelection;