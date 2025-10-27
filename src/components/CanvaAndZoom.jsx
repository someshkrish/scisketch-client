import React, { useState, useRef } from "react";
import CanvasArea from "./CanvasArea.jsx";
import ZoomSlider from "./ZoomSlider.jsx";

export default function CanvaAndZoom() {
  const [zoom, setZoom] = useState(100); // Zoom level in percentage (100% = 1:1 scale)
  const [pivotPoint, setPivotPoint] = useState({ x: window.innerWidth / 2, y: window.innerHeight / 2 }); // Pivot point for zooming
  const containerRef = useRef();
  const scaleRef = useRef(1);

  // zoom limits (scale values, where 1 === 100%)
  const MIN_SCALE = 0.1; // 10%
  const MAX_SCALE = 10; // 1000%

  // base canvas content size (used to decide when the canvas content is smaller than the container)
  const CONTENT_BASE_WIDTH = 960;
  const CONTENT_BASE_HEIGHT = 672;


  const clampStagePosition = (pos) => {
    const container = containerRef.current;
    const cw = container ? container.clientWidth : window.innerWidth;
    const ch = container ? container.clientHeight : window.innerHeight;

    const scale = scaleRef.current || 1;

    // Content size on screen
    const contentW = CONTENT_BASE_WIDTH * scale;
    const contentH = CONTENT_BASE_HEIGHT * scale;

    // Center of viewport
    const cx = cw / 2;
    const cy = ch / 2;

    // Compute the screen offset of the content center relative to stage.x
    // When stage.x is such that content is centered, the content center on screen is cx.
    // The expression below converts a desired content center into corresponding stage.x.
    const contentCenterOffsetX = ((cw - CONTENT_BASE_WIDTH) / 2) * scale + contentW / 2;
    const contentCenterOffsetY = ((ch - CONTENT_BASE_HEIGHT) / 2) * scale + contentH / 2;

    // Allowed extra envelope around the viewport center. At MIN_SCALE = 0 => extra=0.
    // At scale = 1 => extra = viewport dimension (so envelope becomes 2x viewport as requested).
    const extraX = Math.max(0, ((scale - MIN_SCALE) / (1 - MIN_SCALE)) * cw);
    const extraY = Math.max(0, ((scale - MIN_SCALE) / (1 - MIN_SCALE)) * ch);

    const minContentCenterX = cx - extraX;
    const maxContentCenterX = cx + extraX;

    const minContentCenterY = cy - extraY;
    const maxContentCenterY = cy + extraY;

    const minStageX = minContentCenterX - contentCenterOffsetX;
    const maxStageX = maxContentCenterX - contentCenterOffsetX;

    const minStageY = minContentCenterY - contentCenterOffsetY;
    const maxStageY = maxContentCenterY - contentCenterOffsetY;

    // If the min/max collapse (e.g., at MIN_SCALE extraX=0) this centers the content.
    const clampedX = Math.min(Math.max(pos.x, minStageX), maxStageX);
    const clampedY = Math.min(Math.max(pos.y, minStageY), maxStageY);

    scaleRef.current = scale;
    return { x: clampedX, y: clampedY};
  };


  return (
    <>
      <CanvasArea zoom={zoom} setZoom={setZoom} pivotPoint={pivotPoint} setPivotPoint={setPivotPoint} containerRef={containerRef} scaleRef={scaleRef}  clampStagePosition={clampStagePosition}/>
      <ZoomSlider zoom={zoom} setZoom={setZoom} pivotPoint={pivotPoint} setPivotPoint={setPivotPoint} containerRef={containerRef} clampStagePosition={clampStagePosition}/>
    </>
  );
}