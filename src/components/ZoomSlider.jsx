import React, { useMemo, useRef} from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

/**
 * ZoomSlider - range input with dark-green knob and light-green track.
 * Puts a CSS variable --percent on the element so WebKit linear-gradient shows the filled part.
 */
export default function ZoomSlider({ zoom, setZoom, setZoomAtPointer }) {
    const min = 10;
    const max = 1000;
    const step = 3;
    const ref = useRef(null);

    // compute percent for the fill (0%..100%)
    const percent = useMemo(() => {
        const p = ((zoom - min) / (max - min)) * 100;
        return `${p}%`;
    }, [zoom, min, max]);

    // Zoom is centralized in CanvasArea (ctrl+wheel handled there). ZoomSlider only updates zoom via props.

    return (
        <div ref={ref} className="absolute bottom-4 right-6 z-50 flex items-center space-x-2 bg-white border border-gray-300 rounded-full shadow-md px-3 py-1">
            <button
                onClick={() => {
                    const newZoom = Math.max(min, zoom - step);
                    if (typeof setZoomAtPointer === 'function') setZoomAtPointer(newZoom);
                    else setZoom((prevZoom) => Math.max(min, prevZoom - step));
                }}
                className="p-1 hover:bg-gray-100 rounded"
                aria-label="zoom out"
            >
                <ZoomOut size={16} />
            </button>

            <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={zoom}
                onChange={(e) => {
                    const newZoom = Number(e.target.value);
                    if (typeof setZoomAtPointer === 'function') setZoomAtPointer(newZoom);
                    else setZoom(newZoom);
                }}
                className="range w-40"
                /* set the colors and percent for CSS to consume */
                style={{
                    // percent used in the linear-gradient webkit track
                    "--percent": percent,
                    // fill color (thumb + filled-left part)
                    "--fill-color": "#2ACC8B",
                    // track remaining color
                    "--track-color": "#EBFFF7",
                }}
            />

            <button
                onClick={() => {
                    const newZoom = Math.min(max, zoom + step);
                    if (typeof setZoomAtPointer === 'function') setZoomAtPointer(newZoom);
                    else setZoom((prevZoom) => Math.min(max, prevZoom + step));
                }}
                className="p-1 hover:bg-gray-100 rounded"
                aria-label="zoom in"
            >
                <ZoomIn size={16} />
            </button>

            <span className="text-sm font-medium w-10 text-center">{Math.round(zoom)}%</span>
        </div>
    );
}
