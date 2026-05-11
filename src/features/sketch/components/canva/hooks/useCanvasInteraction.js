import { useCallback } from 'react';

import {
  getGroupNodes,
  updateGroupTransform,
  updateNodeTransform,
} from '@/utils';

import {
  collectAlignmentPositions,
  computeSnapOffset,
  createSnapContext,
  SNAP_CONFIG,
} from '../tools';

const useCanvasInteraction = ({
  activeSlide,
  selection,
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
  const getSelectedDragEntityIds = useCallback(() => {
    const selectedGroupIds = selection.getGroupIds();
    const groupedLeafIds = new Set(
      selectedGroupIds.flatMap((groupId) => getGroupNodes(activeSlide.sceneGraph, groupId))
    );
    const individualNodeIds = selection
      .getNodeIds()
      .filter((nodeId) => !groupedLeafIds.has(nodeId));

    const entityIds = [...selectedGroupIds, ...individualNodeIds];
    console.debug('[CanvasArea] getSelectedDragEntityIds', {
      selectedGroupIds,
      groupedLeafIds: Array.from(groupedLeafIds),
      individualNodeIds,
      entityIds,
    });
    return entityIds;
  }, [selection, activeSlide.sceneGraph]);

  const handleDragStart = useCallback((event, id, type = 'node') => {
    if (!selection.hasNode(id)) updateSelection((selectionState) => selectionState.set(id));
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
        selectionNodeIds: selection.getNodeIds(),
        selectionGroupIds: selection.getGroupIds(),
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
  }, [selection, updateSelection, setIsDragging, dragHistoryStartRef, dragChangedRef, activeSlide?.sceneGraph, snapContextRef, draggingTransformerRef, stageRef, getSelectedDragEntityIds]);

  const handleDragMove = useCallback((event, id, type = 'node') => {
    const node = event.target;
    const dragEntityIds = type === 'group' ? [id] : getSelectedDragEntityIds();
    console.debug('[CanvasArea] handleDragMove:start', {
      id,
      type,
      dragEntityIds,
      selectionNodeIds: selection.getNodeIds(),
      selectionGroupIds: selection.getGroupIds(),
      nodePosition: { x: node.x(), y: node.y() },
    });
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
          enableAlignmentSnap: enableSnapping && snapToGuidelines && showGuidelines,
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
        console.debug('[CanvasArea] handleDragMove:snap', {
          id,
          type,
          dragEntityIds,
          selectedNodeIds: selectedNodes.map((selectedNode) => selectedNode.id()),
          snapResult,
        });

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
    const nodeIdsToUpdate = type === 'group' ? [id] : selection.getNodeIds();
    console.debug('[CanvasArea] handleDragMove:update-scene-graph', {
      id,
      type,
      nodeIdsToUpdate,
    });
    nodeIdsToUpdate.forEach((nodeId) => {
      const konvaNode = stageRef.current.findOne(`#${nodeId}`);
      if (!konvaNode) return;
      sceneGraph = type === 'group'
        ? updateGroupTransform(sceneGraph, nodeId, { x: konvaNode.x(), y: konvaNode.y() })
        : updateNodeTransform(sceneGraph, nodeId, { x: konvaNode.x(), y: konvaNode.y() });
    });
    dragChangedRef.current = true;
    pushSceneGraphUpdate(sceneGraph, { trackHistory: false });
  }, [enableSnapping, snapContextRef, selection, stageRef, gridSize, offsetX, offsetY, guides, shapes, canvaDimensionsRef, activeSlide?.sceneGraph, activeSnapTargets, setActiveSnapTargets, draggingTransformerRef, latestSceneGraphRef, pushSceneGraphUpdate, getSelectedDragEntityIds, snapToGrid, showGrid, snapToRuler, showRuler, snapToGuidelines, showGuidelines, dragChangedRef]);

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
  }, [setIsDragging, setActiveSnapTargets, draggingTransformerRef, dragChangedRef, dragHistoryStartRef, latestSceneGraphRef, pushSceneGraphUpdate, snapContextRef]);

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
    const nodeIdsToUpdate = type === 'group' ? [id] : selection.getNodeIds();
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
  }, [latestSceneGraphRef, activeSlide?.sceneGraph, selection, stageRef, pushSceneGraphUpdate, transformChangedRef]);

  return { handleDragStart, handleDragMove, handleDragEnd, handleTransform, handleTransformStart, handleTransformEnd };
};

export default useCanvasInteraction;