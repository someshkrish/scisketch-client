import React, { useState, useRef, useLayoutEffect } from "react";
import CanvasArea from "./CanvasArea.jsx";
import ZoomSlider from "./ZoomSlider.jsx";

export default function CanvaAndZoom() {
  const CONTENT_WIDTH = 960;
  const CONTENT_HEIGHT = 672;
  const MIN_SCALE = 0.1;

  const [gridSize, setGridSize] = useState(50);
  const [zoom, setZoom] = useState(100);
  const [showGrid, setShowGrid] = useState(true);
  const [showRuler, setShowRuler] = useState(true);
  const [showGuidelines, setShowGuidelines] = useState(true);

  const containerRef = useRef(null);
  const scaleRef = useRef(1);
  const pivotWorldRef = useRef(null);

  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const viewportOffsetRef = useRef({ offsetX: 0, offsetY: 0 });

  /* -------------------------------
   * Track viewport size (Stage size)
   * ------------------------------- */
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const resize = () => {
      setViewport({
        w: el.clientWidth,
        h: el.clientHeight
      });
      viewportOffsetRef.current = {
        offsetX: ((el.clientWidth - (CONTENT_WIDTH * MIN_SCALE)) / 2) * 10,
        offsetY: ((el.clientHeight - (CONTENT_HEIGHT * MIN_SCALE)) / 2) * 10
      }
    };

    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const resetZoom = () => {
    setZoom(100);
    pivotWorldRef.current = null;
  };

  return (
    <>
      <CanvasArea
        viewport={viewport}
        viewportOffsetRef={viewportOffsetRef}
        zoom={zoom}
        setZoom={setZoom}
        containerRef={containerRef}
        scaleRef={scaleRef}
        pivotWorldRef={pivotWorldRef}
        showGrid={showGrid}
        showRuler={showRuler}
        showGuidelines={showGuidelines}
        gridSize={gridSize}
        CONTENT_WIDTH={CONTENT_WIDTH}
        CONTENT_HEIGHT={CONTENT_HEIGHT}
      />

      <ZoomSlider
        zoom={zoom}
        setZoom={setZoom}
        resetZoom={resetZoom}
        setShowGrid={setShowGrid}
        setShowRuler={setShowRuler}
        setShowGuidelines={setShowGuidelines}
        showGrid={showGrid}
        showRuler={showRuler}
        showGuidelines={showGuidelines}
        gridSize={gridSize}
        setGridSize={setGridSize}
      />
    </>
  );
}