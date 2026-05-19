import React, { useMemo, useRef, useState, useEffect } from "react";
import { ZoomIn, ZoomOut, Maximize, MoreVertical } from "lucide-react";
import { Tooltip, MenuItem, RangeSlider } from '@/components/ui';
import { ui } from '@/theme/colors';

/**
 * - 100% zoom is always at the center of the slider
 * - Left half: 10% → 100%
 * - Right half: 100% → 1000%
 * - Buttons use exponential zoom (not linear)
 */

export default function ZoomSlider({
  mode = 'illustration',
  zoom,
  setZoom,
  resetZoom,
  setShowGrid,
  setShowRuler,
  setShowGuidelines,
  showGrid,
  showRuler,
  showGuidelines,
  gridSize,
  setGridSize,
  enableSnapping,
  setEnableSnapping,
  snapToGrid,
  setSnapToGrid,
  snapToRuler,
  setSnapToRuler,
  snapToGuidelines,
  setSnapToGuidelines
}) {
  const MIN = 10;
  const MAX = 1000;
  const CENTER = 100;

  const ZOOM_FACTOR = 1.08; // exponential zoom factor
  const ref = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [gridMenuOpen, setGridMenuOpen] = useState(false);
  const [snapMenuOpen, setSnapMenuOpen] = useState(false);
  
  useEffect(() => {
    const close = () => setMenuOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);
  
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
      className="fixed bottom-4 right-6 flex items-center gap-2 bg-white/60 backdrop-blur-2xl border border-gray-200 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] px-3 py-1 z-40"
    >
      {/* Zoom Out */}
      <Tooltip label="Zoom Out">
        <button
            onClick={zoomOut}
            className="p-1 rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
        >
            <ZoomOut size={16} />
        </button>
      </Tooltip>

      {/* Slider */}
      <RangeSlider
        value={percentValue}
        onChange={(v) => {
          const newZoom = percentToZoom(v);
          setZoom(newZoom);
        }}
        min={0}
        max={100}
        step={0.1}
        className="w-24"
      />

      {/* Zoom In */}
      <Tooltip label="Zoom In">
        <button
            onClick={zoomIn}
            className="p-1 rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
            aria-label="zoom in"
        >
            <ZoomIn size={16} />
        </button>
      </Tooltip>

      {/* Zoom label */}
      <span className="text-sm font-medium text-gray-600 w-12 text-center select-none">
        {Math.round(zoom)}%
      </span>

      {/* Fit to Screen */}
      <Tooltip label="Fit to Screen">
        <button
            onClick={resetZoom}
            className="p-1 rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
            aria-label="fit to screen"
        >
            <Maximize size={16} />
        </button>
      </Tooltip>

      <button
        onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((v) => !v);
        }}
        className="p-1 rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
        aria-label="View options"
        >
        <MoreVertical size={16} />
      </button>
      {menuOpen && (
        <div
            onClick={(e) => e.stopPropagation()}
            className="
            absolute bottom-full right-0 mb-2
            w-56
            bg-white border border-gray-200
            rounded-lg shadow-[0_8px_20px_rgba(0,0,0,0.12)]
            py-1 z-50
            "
        >
            <MenuItem
            label={showRuler ? "Hide ruler" : "Show ruler"}
            checked={showRuler}
            onClick={() => setShowRuler((v) => !v)}
            />

            <div
            className="relative"
            onMouseEnter={() => showGrid && setGridMenuOpen(true)}
            onMouseLeave={() => setGridMenuOpen(false)}
            >
                <MenuItem
                    label="Grid lines"
                    checked={showGrid}
                    onClick={() => setShowGrid((v) => !v)}
                    hasSubmenu={showGrid}
                />

                {/* Submenu only when grid is enabled */}
                {showGrid && gridMenuOpen && (
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="
                            absolute bottom-0 right-full mr-2
                            w-56
                            bg-white border border-gray-200
                            rounded-lg shadow-lg
                            py-1 z-50
                        "  
                    >
                        <MenuItem
                            label="Increase grid size"
                            onClick={() =>
                            setGridSize((s) => Math.min(s + 10, 200))
                            }
                        />

                        <MenuItem
                            label="Decrease grid size"
                            onClick={() =>
                            setGridSize((s) => Math.max(s - 10, 10))
                            }
                        />
                    </div>
                )}
            </div>

            {mode !== 'poster' && (
                <>
                    <MenuItem
                        label={showGuidelines ? "Hide guidelines" : "Show guidelines"}
                        checked={showGuidelines}
                        onClick={() => setShowGuidelines((v) => !v)}
                    />
                    <div
                        className="relative"
                        onMouseEnter={() => enableSnapping && setSnapMenuOpen(true)}
                        onMouseLeave={() => setSnapMenuOpen(false)}
                    >
                        <MenuItem
                            label="Snapping"
                            checked={enableSnapping}
                            onClick={() => setEnableSnapping((v) => !v)}
                            hasSubmenu={enableSnapping}
                        />

                        {/* Submenu only when snapping is enabled */}
                        {enableSnapping && snapMenuOpen && (
                            <div
                                onClick={(e) => e.stopPropagation()}
                                className="
                                    absolute bottom-0 right-full mr-2
                                    w-56
                                    bg-white border border-gray-200
                                    rounded-lg shadow-lg
                                    py-1 z-50
                                "  
                            >
                                <MenuItem
                                    label="Snap to grid lines"
                                    checked={snapToGrid}
                                    onClick={() => {
                                        const newVal = !snapToGrid;
                                        setSnapToGrid(newVal);
                                        if (!newVal && !snapToRuler && !snapToGuidelines) setEnableSnapping(false);
                                    }}
                                />

                                <MenuItem
                                    label="Snap to ruler lines"
                                    checked={snapToRuler}
                                    onClick={() => {
                                        const newVal = !snapToRuler;
                                        setSnapToRuler(newVal);
                                        if (!newVal && !snapToGrid && !snapToGuidelines) setEnableSnapping(false);
                                    }}
                                />

                                <MenuItem
                                    label="Snap to guidelines"
                                    checked={snapToGuidelines}
                                    onClick={() => {
                                        const newVal = !snapToGuidelines;
                                        setSnapToGuidelines(newVal);
                                        if (!newVal && !snapToGrid && !snapToRuler) setEnableSnapping(false);
                                    }}
                                />
                            </div>
                        )}
                    </div>
                </>
            )}

            
            {/* <MenuItem
            label="Reset zoom"
            onClick={() => {
                resetZoom();
                setMenuOpen(false);
            }}
            /> */}
        </div>
      )}
    </div>
  );
}