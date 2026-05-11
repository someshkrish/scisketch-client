import { useCallback, useEffect, useRef } from 'react';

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
}) => {
  const viewportRef = useRef(viewport);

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

    const handleWheel = (event) => {
      event.preventDefault();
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
        setZoom((currentZoom) => Math.min(1000, Math.max(10, currentZoom * (event.deltaY > 0 ? 0.92 : 1.08))));
      } else {
        setStagePosition((currentPosition) => clampStagePosition({
          x: currentPosition.x - event.deltaX,
          y: currentPosition.y - event.deltaY,
        }));
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [containerRef, stageRef, scaleRef, pivotWorldRef, setZoom, setStagePosition, clampStagePosition]);

  return { clampStagePosition };
};

export default useCanvasView;