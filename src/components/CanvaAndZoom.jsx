import React, { useState, useRef, useLayoutEffect, useEffect } from "react";
import CanvasArea from "./CanvasArea.jsx";
import ZoomSlider from "./ZoomSlider.jsx";

export default function CanvaAndZoom({figure, setFigure, showRuler, setShowRuler, canvasSize, setCanvasSize, isCanvasSizeEditing}) {
  const MIN_SCALE = 0.1;
  const [gridSize, setGridSize] = useState(50);
  const [zoom, setZoom] = useState(100);
  const [showGrid, setShowGrid] = useState(false);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [stagePosition, setStagePosition] = useState({ x: 0, y: 0 });
  const containerRef = useRef(null);
  const scaleRef = useRef(1);
  const pivotWorldRef = useRef(null);

  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const viewportOffsetRef = useRef({ offsetX: 0, offsetY: 0 });


  const resize = () => {
      console.log("Resizing metrics: ", containerRef.current.clientWidth, containerRef.current.clientHeight);
      setViewport({
        w: containerRef.current.clientWidth,
        h: containerRef.current.clientHeight
      });
      viewportOffsetRef.current = {
        offsetX: ((containerRef.current.clientWidth - (canvasSize.widthPx * MIN_SCALE)) / 2) * 10,
        offsetY: ((containerRef.current.clientHeight - (canvasSize.heightPx * MIN_SCALE)) / 2) * 10
      }
      console.log("viewportoffsets: ", viewportOffsetRef.current);
    };

   useEffect(() => {
    resize();
   }, [canvasSize]); 

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const resetZoom = () => {
    if(zoom == 100) {
      setStagePosition({
        x: viewport.w / 2 - (canvasSize.widthPx / 2) * (zoom/100),
        y: viewport.h / 2 - (canvasSize.heightPx / 2) * (zoom/100)
      })
    } else {
      setZoom(100);
    }
    pivotWorldRef.current = null;
  };

  return (
    <>
      <CanvasArea
        figure={figure}
        setFigure={setFigure}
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
        setCanvasSize={setCanvasSize}
        canvasSize={canvasSize}
        isCanvasSizeEditing={isCanvasSizeEditing}
        setStagePosition={setStagePosition}
        stagePosition={stagePosition}
        resetZoom={resetZoom}
        resize={resize}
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