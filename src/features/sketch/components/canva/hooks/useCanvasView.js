import { useCallback, useEffect, useRef } from 'react';

const MIN_ZOOM = 10;
const MAX_ZOOM = 1000;

const useCanvasView = ({
  viewport,
  zoom,
  setZoom,
  containerRef,
  scaleRef,
  pivotWorldRef,
  viewportOffsetRef,
  canvaDimensionsRef,
  setStagePosition,
  stageRef,
  onCameraWheelActivityChange,
}) => {
  const viewportRef = useRef(viewport);
  const wheelFrameRef = useRef(null);
  const pendingPanDeltaRef = useRef({ x: 0, y: 0 });
  const pendingZoomFactorRef = useRef(1);
  const wheelIdleTimeoutRef = useRef(null);

  const clampStagePosition = useCallback((position) => {
    const scale = scaleRef.current || 1;
    const scaledOffsetX = viewportOffsetRef.current.offsetX * scale;
    const scaledOffsetY = viewportOffsetRef.current.offsetY * scale;
    const scaledCanvasWidth = canvaDimensionsRef?.current.width * scale;
    const scaledCanvasHeight = canvaDimensionsRef?.current.height * scale;

    const minXOffsetbound = viewportRef.current.w - scaledOffsetX - scaledCanvasWidth;
    const maxXOffsetbound = scaledOffsetX;
    const minYOffsetbound = viewportRef.current.h - scaledOffsetY - scaledCanvasHeight;
    const maxYOffsetbound = scaledOffsetY;

    return {
      x: Math.max(minXOffsetbound, Math.min(maxXOffsetbound, position.x)),
      y: Math.max(minYOffsetbound, Math.min(maxYOffsetbound, position.y)),
    };
  }, [viewportOffsetRef, canvaDimensionsRef, scaleRef]);

  useEffect(() => {
    if (!viewport.w || !viewport.h) return;
    const scale = scaleRef.current;
    viewportRef.current = viewport;
    setStagePosition({
      x: viewport.w / 2 - (canvaDimensionsRef?.current.width / 2) * scale,
      y: viewport.h / 2 - (canvaDimensionsRef?.current.height / 2) * scale,
    });
  }, [viewport, viewport.w, viewport.h, canvaDimensionsRef, scaleRef, setStagePosition]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const newScale = zoom / 100;
    scaleRef.current = newScale;

    setStagePosition(() => {
      const pivot = pivotWorldRef.current;
      if (!pivot) {
        return {
          x: viewport.w / 2 - (canvaDimensionsRef?.current.width / 2) * newScale,
          y: viewport.h / 2 - (canvaDimensionsRef?.current.height / 2) * newScale,
        };
      }

      return clampStagePosition({
        x: pivot.screenX - pivot.worldX * newScale,
        y: pivot.screenY - pivot.worldY * newScale,
      });
    });
  }, [zoom, clampStagePosition, viewport.w, viewport.h, canvaDimensionsRef, stageRef, pivotWorldRef, scaleRef, setStagePosition]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const markCameraWheelIdle = () => {
      onCameraWheelActivityChange?.(false);
      wheelIdleTimeoutRef.current = null;
    };

    const markCameraWheelActive = () => {
      onCameraWheelActivityChange?.(true);
      if (wheelIdleTimeoutRef.current) {
        clearTimeout(wheelIdleTimeoutRef.current);
      }
      wheelIdleTimeoutRef.current = setTimeout(markCameraWheelIdle, 80);
    };

    const flushWheelUpdates = () => {
      wheelFrameRef.current = null;

      const zoomFactor = pendingZoomFactorRef.current;
      if (zoomFactor !== 1) {
        pendingZoomFactorRef.current = 1;
        setZoom((currentZoom) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, currentZoom * zoomFactor)));
      }

      const panDelta = pendingPanDeltaRef.current;
      if (panDelta.x || panDelta.y) {
        pendingPanDeltaRef.current = { x: 0, y: 0 };
        setStagePosition((currentPosition) => clampStagePosition({
          x: currentPosition.x - panDelta.x,
          y: currentPosition.y - panDelta.y,
        }));
      }
    };

    const scheduleWheelFlush = () => {
      if (wheelFrameRef.current) return;
      wheelFrameRef.current = requestAnimationFrame(flushWheelUpdates);
    };

    const handleWheel = (event) => {
      event.preventDefault();
      markCameraWheelActive();
      const stage = stageRef.current;
      if (!stage) return;

      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const scale = scaleRef.current;
      pivotWorldRef.current = {
        worldX: (pointer.x - stage.x()) / scale,
        worldY: (pointer.y - stage.y()) / scale,
        screenX: pointer.x,
        screenY: pointer.y,
      };

      if (event.ctrlKey || event.metaKey) {
        pendingZoomFactorRef.current *= event.deltaY > 0 ? 0.92 : 1.08;
      } else {
        pendingPanDeltaRef.current = {
          x: pendingPanDeltaRef.current.x + event.deltaX,
          y: pendingPanDeltaRef.current.y + event.deltaY,
        };
      }

      scheduleWheelFlush();
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
      if (wheelFrameRef.current) {
        cancelAnimationFrame(wheelFrameRef.current);
        wheelFrameRef.current = null;
      }
      if (wheelIdleTimeoutRef.current) {
        clearTimeout(wheelIdleTimeoutRef.current);
        wheelIdleTimeoutRef.current = null;
      }
      onCameraWheelActivityChange?.(false);
    };
  }, [containerRef, stageRef, scaleRef, pivotWorldRef, setZoom, setStagePosition, clampStagePosition, onCameraWheelActivityChange]);

  return { clampStagePosition };
};

export default useCanvasView;