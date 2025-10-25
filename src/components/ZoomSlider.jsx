import React, { useState, useMemo, useEffect, useRef} from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

/**
 * ZoomSlider - range input with dark-green knob and light-green track.
 * Puts a CSS variable --percent on the element so WebKit linear-gradient shows the filled part.
 */
export default function ZoomSlider({ zoom, setZoom }) {
    const min = 10;
    const max = 1000;
    const step = 3;
    const ref = useRef(null);

    // compute percent for the fill (0%..100%)
    const percent = useMemo(() => {
        const p = ((zoom - min) / (max - min)) * 100;
        return `${p}%`;
    }, [zoom, min, max]);

    //React’s official eslint plugin (eslint-plugin-react-hooks) recommends that all external variables used inside a hook be listed in the dependency array — even if they’re stable.
    //So stable function reference setZoom has been in dep array.
    useEffect(() => {
        const handleWheel = (e) => {
            if (!e.ctrlKey && !e.metaKey) return; // Only zoom when ctrl/cmd is pressed (trackpad pinch)
            e.preventDefault(); // prevent browser zoom
            const delta = e.deltaY > 0 ? -1 : 1; // up or down scroll
            setZoom((z) => {
                let newZoom = z + delta * (z * 0.1); // zoom in/out 10%
                return Math.min(max, Math.max(min, newZoom));
            });
        };

        // Attach to window (or container)
        window.addEventListener("wheel", handleWheel, { passive: false });
        return () => window.removeEventListener("wheel", handleWheel);
    }, [setZoom]);

    return (
        <div ref={ref} className="fixed bottom-4 right-6 flex items-center space-x-2 bg-white border border-gray-300 rounded-full shadow-md px-3 py-1 z-40">
            <button
                onClick={() => setZoom((prevZoom) => Math.max(min, prevZoom - step))}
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
                onChange={(e) => setZoom(Number(e.target.value))}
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
                onClick={() => setZoom((prevZoom) => Math.min(max, prevZoom + step))}
                className="p-1 hover:bg-gray-100 rounded"
                aria-label="zoom in"
            >
                <ZoomIn size={16} />
            </button>

            <span className="text-sm font-medium w-10 text-center">{Math.round(zoom)}%</span>
        </div>
    );
}
