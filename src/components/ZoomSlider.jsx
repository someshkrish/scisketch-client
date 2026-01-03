import React, { useMemo, useRef } from "react";
import { ZoomIn, ZoomOut, Maximize } from "lucide-react";
import { Tooltip } from "./ToolTip";

/**
 * - 100% zoom is always at the center of the slider
 * - Left half: 10% → 100%
 * - Right half: 100% → 1000%
 * - Buttons use exponential zoom (not linear)
 */

export default function ZoomSlider({
  zoom,
  setZoom,
  pivotPoint,
  setPivotPoint,
  containerRef,
  resetZoom
}) {
  const MIN = 10;
  const MAX = 1000;
  const CENTER = 100;

  const ZOOM_FACTOR = 1.08; // exponential zoom factor
  const ref = useRef(null);

  /* -----------------------------
   * Zoom → Slider percent (0–100)
   * ----------------------------- */
  const percentValue = useMemo(() => {
    let p;
    if (zoom <= CENTER) {
      // [10 → 100] → [0 → 50]
      p = ((zoom - MIN) / (CENTER - MIN)) * 50;
    } else {
      // [100 → 1000] → [50 → 100]
      p = 50 + ((zoom - CENTER) / (MAX - CENTER)) * 50;
    }
    return Math.min(100, Math.max(0, p));
  }, [zoom]);

  const percentCSS = `${percentValue}%`;

  /* -----------------------------
   * Slider percent → Zoom
   * ----------------------------- */
  const percentToZoom = (percent) => {
    if (percent <= 50) {
      // [0 → 50] → [10 → 100]
      return MIN + (percent / 50) * (CENTER - MIN);
    } else {
      // [50 → 100] → [100 → 1000]
      return CENTER + ((percent - 50) / 50) * (MAX - CENTER);
    }
  };

  /* -----------------------------
   * Zoom buttons (exponential)
   * ----------------------------- */
  const zoomIn = () => {
    setZoom((prev) =>
      Math.min(MAX, Math.round(prev * ZOOM_FACTOR))
    );
  };

  const zoomOut = () => {
    setZoom((prev) =>
      Math.max(MIN, Math.round(prev / ZOOM_FACTOR))
    );
  };

  /* -----------------------------
   * Slider change handler
   * ----------------------------- */
  const handleSliderChange = (e) => {
    const percent = Number(e.target.value);
    const newZoom = percentToZoom(percent);
    setZoom(newZoom);
  };

  return (
    <div
      ref={ref}
      className="fixed bottom-4 right-6 flex items-center gap-2 bg-white/70 backdrop-blur-md shadow-[0_0_12px_0_rgba(0,0,0,0.15)] border border-gray-300 rounded-xl shadow-md px-3 py-1 z-40"
    >
      {/* Zoom Out */}
      <Tooltip label="Zoom Out">
        <button
            onClick={zoomOut}
            className="p-1 hover:bg-gray-100 rounded"
        >
            <ZoomOut size={16} />
        </button>
      </Tooltip>

      {/* Slider */}
      <input
        type="range"
        min={0}
        max={100}
        step={0.1}
        value={percentValue}
        onChange={handleSliderChange}
        className="range w-25"
        style={{
          "--percent": percentCSS,
          "--fill-color": "#2ACC8B",
          "--track-color": "#EBFFF7",
        }}
      />

      {/* Zoom In */}
      <Tooltip label="Zoom In">
        <button
            onClick={zoomIn}
            className="p-1 hover:bg-gray-100 rounded"
            aria-label="zoom in"
        >
            <ZoomIn size={16} />
        </button>
      </Tooltip>

      {/* Zoom label */}
      <span className="text-sm font-medium w-12 text-center">
        {Math.round(zoom)}%
      </span>

      {/* Reset Zoom */}
      <Tooltip label="Reset Zoom">
        <button
            onClick={resetZoom}
            className="p-1 hover:bg-gray-100 rounded"
            aria-label="reset zoom"
        >
            <Maximize size={16} />
        </button>
      </Tooltip>
    </div>
  );
}