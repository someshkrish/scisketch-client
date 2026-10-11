import React, { useMemo, useRef, useState, useEffect } from "react";
import { ZoomIn, ZoomOut, Maximize, MoreVertical } from "lucide-react";
import { Tooltip, MenuItem, RangeSlider } from '@/components/ui';
import { ui } from '@/theme/colors';
import { useI18n } from '@/features/i18n';
import { COLOUR_VISION_MODES } from './ColourVisionFilters';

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
  setSnapToGuidelines,
  colourVision = 'off',
  setColourVision
}) {
  const { t } = useI18n();
  const MIN = 10;
  const MAX = 1000;
  const CENTER = 100;

  const ZOOM_FACTOR = 1.08; // exponential zoom factor
  const ref = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [gridMenuOpen, setGridMenuOpen] = useState(false);
  const [snapMenuOpen, setSnapMenuOpen] = useState(false);
  const [cvdMenuOpen, setCvdMenuOpen] = useState(false);
  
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
      <Tooltip label={t('sketch.zoom.zoomOut')}>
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
      <Tooltip label={t('sketch.zoom.zoomIn')}>
        <button
            onClick={zoomIn}
            className="p-1 rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
            aria-label={t('sketch.zoom.zoomIn')}
        >
            <ZoomIn size={16} />
        </button>
      </Tooltip>

      {/* Zoom label */}
      <span className="text-sm font-medium text-gray-600 w-12 text-center select-none">
        {Math.round(zoom)}%
      </span>

      {/* Fit to Screen */}
      <Tooltip label={t('sketch.zoom.fitToScreen')}>
        <button
            onClick={resetZoom}
            className="p-1 rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
            aria-label={t('sketch.zoom.fitToScreen')}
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
        aria-label={t('sketch.zoom.viewOptions')}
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
            label={showRuler ? t('sketch.zoom.hideRuler') : t('sketch.zoom.showRuler')}
            checked={showRuler}
            onClick={() => setShowRuler((v) => !v)}
            />

            <div
            className="relative"
            onMouseEnter={() => showGrid && setGridMenuOpen(true)}
            onMouseLeave={() => setGridMenuOpen(false)}
            >
                <MenuItem
                    label={t('sketch.zoom.gridLines')}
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
                            label={t('sketch.zoom.increaseGrid')}
                            onClick={() =>
                            setGridSize((s) => Math.min(s + 10, 200))
                            }
                        />

                        <MenuItem
                            label={t('sketch.zoom.decreaseGrid')}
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
                        label={showGuidelines ? t('sketch.zoom.hideGuidelines') : t('sketch.zoom.showGuidelines')}
                        checked={showGuidelines}
                        onClick={() => setShowGuidelines((v) => !v)}
                    />
                    <div
                        className="relative"
                        onMouseEnter={() => enableSnapping && setSnapMenuOpen(true)}
                        onMouseLeave={() => setSnapMenuOpen(false)}
                    >
                        <MenuItem
                            label={t('sketch.zoom.snapping')}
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
                                    label={t('sketch.zoom.snapToGrid')}
                                    checked={snapToGrid}
                                    onClick={() => {
                                        const newVal = !snapToGrid;
                                        setSnapToGrid(newVal);
                                        if (!newVal && !snapToRuler && !snapToGuidelines) setEnableSnapping(false);
                                    }}
                                />

                                <MenuItem
                                    label={t('sketch.zoom.snapToRuler')}
                                    checked={snapToRuler}
                                    onClick={() => {
                                        const newVal = !snapToRuler;
                                        setSnapToRuler(newVal);
                                        if (!newVal && !snapToGrid && !snapToGuidelines) setEnableSnapping(false);
                                    }}
                                />

                                <MenuItem
                                    label={t('sketch.zoom.snapToGuidelines')}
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


            {setColourVision && (
                <div
                    className="relative"
                    onMouseEnter={() => setCvdMenuOpen(true)}
                    onMouseLeave={() => setCvdMenuOpen(false)}
                >
                    <MenuItem
                        label={t('colourVision.menu')}
                        checked={colourVision !== 'off'}
                        onClick={() => setCvdMenuOpen((v) => !v)}
                        hasSubmenu
                    />
                    {cvdMenuOpen && (
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className="
                                absolute bottom-0 right-full mr-2
                                w-96
                                bg-white border border-gray-200
                                rounded-lg shadow-lg
                                py-1 z-50
                            "
                        >
                            <MenuItem
                                label={t('colourVision.off')}
                                checked={colourVision === 'off'}
                                onClick={() => { setColourVision('off'); setMenuOpen(false); }}
                            />
                            {COLOUR_VISION_MODES.map((m, i) => (
                                <React.Fragment key={m.key}>
                                    {m.kind === 'correct' && COLOUR_VISION_MODES[i - 1]?.kind !== 'correct' && (
                                        <div className="my-1 border-t border-gray-200" />
                                    )}
                                    <MenuItem
                                        label={t(m.labelKey)}
                                        checked={colourVision === m.key}
                                        onClick={() => { setColourVision(m.key); setMenuOpen(false); }}
                                    />
                                </React.Fragment>
                            ))}
                        </div>
                    )}
                </div>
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