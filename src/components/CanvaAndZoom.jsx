import React, { useState, useRef } from "react";
import CanvasArea from "./CanvasArea.jsx";
import ZoomSlider from "./ZoomSlider.jsx";

export default function CanvaAndZoom() {
  const STAGE_WIDTH = 4800;
  const STAGE_HEIGHT = 3200;

  const [zoom, setZoom] = useState(100); // percent
  const [pivotPoint, setPivotPoint] = useState({ x: STAGE_WIDTH / 2, y: STAGE_HEIGHT / 2 });
  const containerRef = useRef(null);
  const scaleRef = useRef(1);

  const MIN_SCALE = 0.5;
  const MAX_SCALE = 10;

  const CONTENT_BASE_WIDTH = 960;
  const CONTENT_BASE_HEIGHT = 672;

  // clampStagePosition kept as you had it (unchanged)
  const clampStagePosition = (pos) => {
    const container = containerRef.current;
  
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
    // console.log("Scale: ", scale, " Min Scale: ", MIN_SCALE, " ExtraX: ", extraX, " ExtraY: ", extraY);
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
    // console.log("Clamped Position:", clampedX, clampedY, "pos:", pos.x, pos.y);
    return { x: clampedX, y: clampedY };
  };

  return (
    <>
      {/* Pass containerRef into CanvasArea; CanvasArea will attach it to its outer DOM node */}
      <CanvasArea
        zoom={zoom}
        setZoom={setZoom}
        pivotPoint={pivotPoint}
        setPivotPoint={setPivotPoint}
        containerRef={containerRef}
        scaleRef={scaleRef}
        clampStagePosition={clampStagePosition}
      />
      <ZoomSlider
        zoom={zoom}
        setZoom={setZoom}
        pivotPoint={pivotPoint}
        setPivotPoint={setPivotPoint}
        containerRef={containerRef}
      />
    </>
  );
}