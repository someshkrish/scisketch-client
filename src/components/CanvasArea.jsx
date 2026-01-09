import React, { useEffect, useRef, useState } from "react";
import Konva from "konva";
import { Stage, Layer, Rect, Circle, Text, Transformer } from "react-konva";
import Grid from "./Grid";
import initialShapes from "./shapes.json";

export default function CanvasArea({
  viewport,
  viewportOffsetRef,
  zoom,
  setZoom,
  containerRef,
  scaleRef,
  pivotWorldRef,
  showGrid,
  gridSize,
  CONTENT_WIDTH,
  CONTENT_HEIGHT,
}) {
  const stageRef = useRef();
  const transformerRef = useRef();
  const selectionRectRef = useRef();

  const [stagePosition, setStagePosition] = useState({ x: 0, y: 0 });
  const [selectedIds, setSelectedIds] = useState([]);
  const viewportRef = useRef(viewport);

  const clampStagePosition = (pos) => {
    const scale = scaleRef.current || 1;
    const scaledOffsetX = viewportOffsetRef.current.offsetX * scale;
    const scaledOffsetY = viewportOffsetRef.current.offsetY * scale;
    const scaledCanvasWidth = CONTENT_WIDTH * scale;
    const scaledCanvasHeight = CONTENT_HEIGHT * scale;

    const minXOffsetbound = viewportRef.current.w - scaledOffsetX - scaledCanvasWidth;
    const maxXOffsetbound = scaledOffsetX;

    const minYOffsetbound = viewportRef.current.h - scaledOffsetY - scaledCanvasHeight;
    const maxYOffsetbound = scaledOffsetY;

    return {
      x: Math.max(minXOffsetbound, Math.min(maxXOffsetbound, pos.x)),
      y: Math.max(minYOffsetbound, Math.min(maxYOffsetbound, pos.y))
    };
  }
  /* -------------------------------
   * Center world initially
   * ------------------------------- */
  useEffect(() => {
    if (!viewport.w || !viewport.h) return;

    const scale = scaleRef.current;
    viewportRef.current = viewport;
    setStagePosition({
      x: viewport.w / 2 - (CONTENT_WIDTH / 2) * scale,
      y: viewport.h / 2 - (CONTENT_HEIGHT / 2) * scale,
    });
  }, [viewport.w, viewport.h]);

  /* -------------------------------
   * Zoom logic (world-accurate)
   * ------------------------------- */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const oldScale = scaleRef.current;
    const newScale = zoom / 100;
    scaleRef.current = newScale;

    setStagePosition((prev) => {
      const pivot = pivotWorldRef.current;
      if (!pivot) {
        return {
          x: viewport.w / 2 - (CONTENT_WIDTH / 2) * newScale,
          y: viewport.h / 2 - (CONTENT_HEIGHT / 2) * newScale,
        };
      }

      return clampStagePosition({
          x: pivot.screenX - pivot.worldX * newScale,
          y: pivot.screenY - pivot.worldY * newScale
        });
    
    });
  }, [zoom]);

  /* -------------------------------
   * Wheel: zoom + pan
   * ------------------------------- */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e) => {
      e.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;

      if (e.ctrlKey || e.metaKey) {
        const pointer = stage.getPointerPosition();
        if (!pointer) return;

        const scale = scaleRef.current;
        pivotWorldRef.current = {
          worldX: (pointer.x - stage.x()) / scale,
          worldY: (pointer.y - stage.y()) / scale,
          screenX: pointer.x,
          screenY: pointer.y,
        };

        setZoom((z) =>
          Math.min(1000, Math.max(10, z * (e.deltaY > 0 ? 0.92 : 1.08)))
        );
      } else {
        setStagePosition((p) => clampStagePosition({
          x: p.x - e.deltaX,
          y: p.y - e.deltaY
        }));
      }
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, []);

  /* -------------------------------
   * Shapes
   * ------------------------------- */
  const [shapes, setShapes] = useState(initialShapes.shapes);

  const renderShape = (shape) => {
    const common = {
      key: shape.id,
      id: shape.id,
      draggable: true,
    };

    switch (shape.type) {
      case "rect":
        return <Rect {...common} {...shape} />;
      case "circle":
        return <Circle {...common} {...shape} />;
      case "text":
        return <Text {...common} {...shape} />;
      default:
        return null;
    }
  };

  /* -------------------------------
   * Canvas offset (world space)
   * ------------------------------- */
  const offsetX = 0;
  const offsetY = 0;
  return (
    <div
      ref={containerRef}
      className="flex-1 h-screen relative"
      style={{ overflow: "hidden" }}
    >
      <Stage
        ref={stageRef}
        width={viewport.w}
        height={viewport.h}
        scaleX={scaleRef.current}
        scaleY={scaleRef.current}
        x={stagePosition.x}
        y={stagePosition.y}
      >
        <Layer>
          <Rect
            x={offsetX}
            y={offsetY}
            width={CONTENT_WIDTH}
            height={CONTENT_HEIGHT}
            fill="white"
          />
        </Layer>

        <Layer>
          {shapes.map(renderShape)}
          <Transformer ref={transformerRef} />
        </Layer>

        {showGrid && (
          <Layer listening={false}>
            <Grid
              stageRef={stageRef}
              gridSize={gridSize}
              canvasOffsetX={offsetX}
              canvasOffsetY={offsetY}
            />
          </Layer>
        )}

        <Layer>
          <Rect
            ref={selectionRectRef}
            visible={false}
            fill="rgba(0,161,255,0.2)"
            stroke="#00A1FF"
          />
        </Layer>
      </Stage>
    </div>
  );
}