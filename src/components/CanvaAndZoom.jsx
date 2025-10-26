import React, { useState, useRef } from "react";
import CanvasArea from "./CanvasArea.jsx";
import ZoomSlider from "./ZoomSlider.jsx";

export default function CanvaAndZoom() {
  const [zoom, setZoom] = useState(100); // Zoom level in percentage (100% = 1:1 scale)
  const [pivotPoint, setPivotPoint] = useState({ x: window.innerWidth / 2, y: window.innerHeight / 2 }); // Pivot point for zooming
  const containerRef = useRef();
  const scaleRef = useRef(1);

  return (
    <>
      <CanvasArea zoom={zoom} setZoom={setZoom} pivotPoint={pivotPoint} setPivotPoint={setPivotPoint} containerRef={containerRef} scaleRef={scaleRef} />
      <ZoomSlider zoom={zoom} setZoom={setZoom} pivotPoint={pivotPoint} setPivotPoint={setPivotPoint} containerRef={containerRef} />
    </>
  );
}