import { useCallback } from 'react';

import {
  getGroupNodes,
  updateGroupTransform,
  updateNodeTransform,
} from '@/utils';

import { clearLiveSceneGraph } from '../../../store/liveSceneGraph';

import {
  collectAlignmentPositions,
  computeSnapOffset,
  createSnapContext,
  SNAP_CONFIG,
} from '../tools';

const useCanvasInteraction = ({
  activeSlide,
  selectedTopLevelIds,
  updateSelection,
  stageRef,
  latestSceneGraphRef,
  pushSceneGraphUpdate,
  setIsDragging,
  dragHistoryStartRef,
  dragChangedRef,
  snapContextRef,
  activeSnapTargets,
  setActiveSnapTargets,
  draggingTransformerRef,
  transformActiveRef,
  transformHistoryStartRef,
  transformChangedRef,
  enableSnapping,
  snapToGrid,
  showGrid,
  snapToRuler,
  showRuler,
  snapToGuidelines,
  showGuidelines,
  gridSize,
  guides,
  shapes,
  canvaDimensionsRef,
  offsetX,
  offsetY,
}) => {
  const getSelectedDragEntityIds = useCallback(() => (
    selectedTopLevelIds || []
  ), [selectedTopLevelIds]);

  const handleDragStart = useCallback((event, id, type = 'node') => {
    if (!(selectedTopLevelIds || []).includes(id)) {
      updateSelection((selectionState) => selectionState.set(id));
    }
    setIsDragging(true);
    dragHistoryStartRef.current = activeSlide?.sceneGraph ? JSON.parse(JSON.stringify(activeSlide.sceneGraph)) : null;
    dragChangedRef.current = false;

    const node = event.target;
    if (node) {
      const selectedEntityIds = type === 'group' ? [id] : getSelectedDragEntityIds();
      console.debug('[CanvasArea] handleDragStart', {
        id,
        type,
        selectedEntityIds,
        selectedTopLevelIds,
        nodePosition: { x: node.x(), y: node.y() },
      });
      snapContextRef.current = createSnapContext(selectedEntityIds, { x: node.x(), y: node.y() });
    }

    if (draggingTransformerRef.current && stageRef.current) {
      const selectedNodes = (type === 'group' ? [id] : getSelectedDragEntityIds())
        .map((nodeId) => stageRef.current.findOne(`#${nodeId}`))
        .filter(Boolean);
      if (selectedNodes.length > 0) {
        draggingTransformerRef.current.nodes(selectedNodes);
        draggingTransformerRef.current.getLayer().batchDraw();
      }
    }
  }, [selectedTopLevelIds, updateSelection, setIsDragging, dragHistoryStartRef, dragChangedRef, activeSlide?.sceneGraph, snapContextRef, draggingTransformerRef, stageRef, getSelectedDragEntityIds]);

  const handleDragMove = useCallback((event, id, type = 'node') => {
    const node = event.target;
    const dragEntityIds = type === 'group' ? [id] : getSelectedDragEntityIds();
    if (enableSnapping && node && snapContextRef.current) {
      const selectedNodes = dragEntityIds
        .map((nodeId) => stageRef.current.findOne(`#${nodeId}`))
        .filter(Boolean);

      if (selectedNodes.length > 0) {
        const stage = stageRef.current;
        const scale = stage.scaleX();
        const position = stage.position();
        const viewWidth = stage.width() / scale;
        const viewHeight = stage.height() / scale;
        const startX = -position.x / scale - viewWidth / 2;
        const startY = -position.y / scale - viewHeight / 2;

        const runtimeConfig = {
          ...SNAP_CONFIG,
          enableGridSnap: enableSnapping && snapToGrid && showGrid,
          enableRulerSnap: enableSnapping && snapToRuler && showRuler,
          enableAlignmentSnap: enableSnapping && snapToGuidelines, // not gated on showGuidelines -- AlignmentGuides draws regardless of that flag
          thresholdWorldPx: SNAP_CONFIG.THRESHOLD_SCREEN_PX / scale,
          gridConfig: (enableSnapping && snapToGrid && showGrid)
            ? {
              gridSize,
              canvasOffsetX: offsetX,
              canvasOffsetY: offsetY,
              viewport: { startX, startY, endX: startX + viewWidth * 2, endY: startY + viewHeight * 2 },
            }
            : null,
          rulerConfig: (enableSnapping && snapToRuler && showRuler) ? { guides } : null,
          alignmentPositions: (enableSnapping && snapToGuidelines && showGuidelines)
            ? (() => {
              const { canvasPositions, shapePositions } = collectAlignmentPositions(
                stage,
                dragEntityIds,
                shapes,
                canvaDimensionsRef?.current.width,
                canvaDimensionsRef?.current.height,
                offsetX,
                offsetY
              );
              return [...canvasPositions, ...shapePositions];
            })()
            : null,
        };

        const snapResult = computeSnapOffset(
          selectedNodes,
          { x: node.x(), y: node.y() },
          activeSlide.sceneGraph,
          snapContextRef.current,
          runtimeConfig,
          stage
        );
        if (snapResult.x !== 0 || snapResult.y !== 0) {
          selectedNodes.forEach((selectedNode) => {
            selectedNode.x(selectedNode.x() + snapResult.x);
            selectedNode.y(selectedNode.y() + snapResult.y);
          });
        }

        if (snapResult.snappedTargetX?.id !== activeSnapTargets.x?.id || snapResult.snappedTargetY?.id !== activeSnapTargets.y?.id) {
          setActiveSnapTargets({ x: snapResult.snappedTargetX, y: snapResult.snappedTargetY });
        }
      }
    }

    if (draggingTransformerRef.current) draggingTransformerRef.current.getLayer().batchDraw();

    let sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nodeIdsToUpdate = type === 'group' ? [id] : dragEntityIds;
    nodeIdsToUpdate.forEach((nodeId) => {
      const konvaNode = stageRef.current.findOne(`#${nodeId}`);
      if (!konvaNode) return;
      sceneGraph = type === 'group'
        ? updateGroupTransform(sceneGraph, nodeId, { x: konvaNode.x(), y: konvaNode.y() })
        : updateNodeTransform(sceneGraph, nodeId, { x: konvaNode.x(), y: konvaNode.y() });
    });
    dragChangedRef.current = true;
    // BF6 -- Konva has already moved the nodes visually by the time this
    // runs; the only thing this drag-move tick needs to do to the scene
    // graph is keep latestSceneGraphRef current for handleDragEnd's final
    // history-tracked push. Re-rendering the whole canvas subtree on every
    // pointer-move (the old unconditional pushSceneGraphUpdate) was the
    // actual cost, not Konva's own paint -- see handoff.md BF6.
    // (deferRender also feeds the thumbnail's live side channel -- see pushSceneGraphUpdate.)
    pushSceneGraphUpdate(sceneGraph, { trackHistory: false, deferRender: true });
  }, [enableSnapping, snapContextRef, stageRef, gridSize, offsetX, offsetY, guides, shapes, canvaDimensionsRef, activeSlide?.sceneGraph, activeSnapTargets, setActiveSnapTargets, draggingTransformerRef, latestSceneGraphRef, pushSceneGraphUpdate, getSelectedDragEntityIds, snapToGrid, showGrid, snapToRuler, showRuler, snapToGuidelines, showGuidelines, dragChangedRef, selectedTopLevelIds]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
    snapContextRef.current = null;
    setActiveSnapTargets({ x: null, y: null });
    if (draggingTransformerRef.current) draggingTransformerRef.current.nodes([]);

    if (dragChangedRef.current && dragHistoryStartRef.current && latestSceneGraphRef.current) {
      pushSceneGraphUpdate(latestSceneGraphRef.current, { trackHistory: true, historyBeforeSceneGraph: dragHistoryStartRef.current, historyLabel: 'move' });
    }
    dragHistoryStartRef.current = null;
    dragChangedRef.current = false;
    clearLiveSceneGraph(activeSlide?.id);
  }, [activeSlide?.id, setIsDragging, setActiveSnapTargets, draggingTransformerRef, dragChangedRef, dragHistoryStartRef, latestSceneGraphRef, pushSceneGraphUpdate, snapContextRef]);

  const handleTransformStart = useCallback(() => {
    if (transformActiveRef.current) return;
    transformActiveRef.current = true;
    transformHistoryStartRef.current = activeSlide?.sceneGraph ? JSON.parse(JSON.stringify(activeSlide.sceneGraph)) : null;
    transformChangedRef.current = false;
  }, [activeSlide?.sceneGraph, transformActiveRef, transformChangedRef, transformHistoryStartRef]);

  const handleTransformEnd = useCallback(() => {
    if (!transformActiveRef.current) return;
    transformActiveRef.current = false;
    if (transformChangedRef.current && transformHistoryStartRef.current && latestSceneGraphRef.current) {
      pushSceneGraphUpdate(latestSceneGraphRef.current, { trackHistory: true, historyBeforeSceneGraph: transformHistoryStartRef.current, historyLabel: 'transform' });
    }
    transformHistoryStartRef.current = null;
    transformChangedRef.current = false;
  }, [latestSceneGraphRef, pushSceneGraphUpdate, transformActiveRef, transformChangedRef, transformHistoryStartRef]);

  const handleTransform = useCallback((event, id, type = 'node') => {
    let sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nodeIdsToUpdate = type === 'group' ? [id] : (selectedTopLevelIds || []);
    nodeIdsToUpdate.forEach((nodeId) => {
      const konvaNode = stageRef.current.findOne(`#${nodeId}`);
      if (!konvaNode) return;
      const transform = {
        x: konvaNode.x(),
        y: konvaNode.y(),
        rotation: konvaNode.rotation(),
        scaleX: konvaNode.scaleX(),
        scaleY: konvaNode.scaleY(),
      };
      sceneGraph = type === 'group'
        ? updateGroupTransform(sceneGraph, nodeId, transform)
        : updateNodeTransform(sceneGraph, nodeId, transform);
    });
    transformChangedRef.current = true;
    pushSceneGraphUpdate(sceneGraph, { trackHistory: false });
  }, [latestSceneGraphRef, activeSlide?.sceneGraph, selectedTopLevelIds, stageRef, pushSceneGraphUpdate, transformChangedRef]);

  return { handleDragStart, handleDragMove, handleDragEnd, handleTransform, handleTransformStart, handleTransformEnd };
};

export default useCanvasInteraction;