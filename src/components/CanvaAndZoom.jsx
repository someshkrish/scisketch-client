import React, { useState, useRef, use } from "react";
import CanvasArea from "./CanvasArea.jsx";
import ZoomSlider from "./ZoomSlider.jsx";

export default function CanvaAndZoom({figure, setFigure}) {
  const STAGE_WIDTH = 4800;
  const STAGE_HEIGHT = 3200;
  const [gridSize, setGridSize] = useState(50);
  const [zoom, setZoom] = useState(100); // percent
  const [pivotPoint, setPivotPoint] = useState({ x: STAGE_WIDTH / 2, y: STAGE_HEIGHT / 2 });
  const [showGrid, setShowGrid] = useState(true);
  const [showRuler, setShowRuler] = useState(true);
  const [showGuidelines, setShowGuidelines] = useState(true);
  const containerRef = useRef(null);
  const scaleRef = useRef(1);
  const pivotParamsRef = useRef(null);

  const MIN_SCALE = 0.5;
  const MAX_SCALE = 10;

  const CONTENT_BASE_WIDTH = 960;
  const CONTENT_BASE_HEIGHT = 672;

  const setPivotPointState = (pivotPt, params = null) => {
    pivotParamsRef.current = params;
    setPivotPoint(pivotPt);
  }

  const resetZoom = () => {
    const container = containerRef.current;
    if (!container) return;
    setZoom(100);
    setPivotPointState({ x: STAGE_WIDTH / 2, y: STAGE_HEIGHT / 2 }, {"reset": true});
  };

  // clampStagePosition kept as you had it (unchanged)
  const clampStagePosition = (pos) => {
    const cw = STAGE_WIDTH;
    const ch = STAGE_HEIGHT;

    const scale = scaleRef.current || 1;

    const contentW = CONTENT_BASE_WIDTH * scale;
    const contentH = CONTENT_BASE_HEIGHT * scale;

    const cx = cw / 2;
    const cy = ch / 2;

    const PAN_START_SCALE = 0.1;
    const contentCenterOffsetX = ((cw - CONTENT_BASE_WIDTH) / 2) * scale + contentW / 2;
    const contentCenterOffsetY = ((ch - CONTENT_BASE_HEIGHT) / 2) * scale + contentH / 2;

    const effectiveScale = Math.max(scale, PAN_START_SCALE);

    const panFactor =
      (effectiveScale - PAN_START_SCALE) /
      (2.5 - PAN_START_SCALE);

    const extraX = Math.max(0, panFactor * cw);
    const extraY = Math.max(0, panFactor * ch);
  
    const minContentCenterX = cx - extraX;
    const maxContentCenterX = cx + extraX;

    const minContentCenterY = cy - extraY;
    const maxContentCenterY = cy + extraY;

    const minStageX = minContentCenterX - contentCenterOffsetX;
    const maxStageX = maxContentCenterX - contentCenterOffsetX;

    const minStageY = minContentCenterY - contentCenterOffsetY;
    const maxStageY = maxContentCenterY - contentCenterOffsetY;

    const clampedX = Math.min(Math.max(pos.x, minStageX), maxStageX);
    const clampedY = Math.min(Math.max(pos.y, minStageY), maxStageY);

    scaleRef.current = scale;
    console.log("Scale: ", scale, " Min Scale: ", MIN_SCALE, " ExtraX: ", extraX, " ExtraY: ", extraY, " Clamped Position:", clampedX, clampedY, "pos:", pos.x, pos.y);
    return { x: clampedX, y: clampedY };
  };

  return (
    <>
      {/* Pass containerRef into CanvasArea; CanvasArea will attach it to its outer DOM node */}
      <CanvasArea
        figure={figure}
        setFigure={setFigure}
        zoom={zoom}
        setZoom={setZoom}
        pivotPoint={pivotPoint}
        setPivotPoint={setPivotPointState}
        containerRef={containerRef}
        scaleRef={scaleRef}
        clampStagePosition={clampStagePosition}
        pivotParamsRef={pivotParamsRef}
        showGrid={showGrid}
        showRuler={showRuler}
        showGuidelines={showGuidelines}
        STAGE_WIDTH={STAGE_WIDTH}
        STAGE_HEIGHT={STAGE_HEIGHT}
        gridSize={gridSize}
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