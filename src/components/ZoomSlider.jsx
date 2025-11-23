import React, { useState, useMemo, useEffect, useRef, useCallback} from "react";
import { ZoomIn, ZoomOut } from "lucide-react";

/**
 * ZoomSlider - range input with dark-green knob and light-green track.
 * Puts a CSS variable --percent on the element so WebKit linear-gradient shows the filled part.
 */
export default function ZoomSlider({ zoom, setZoom, pivotPoint, setPivotPoint, containerRef }) {
    const min = 10;
    const max = 1000;
    const step = 3;
    const ref = useRef(null);
    const STAGE_WIDTH = 4800;
    const STAGE_HEIGHT = 3200;

    // compute percent for the fill (0%..100%)
    const percent = useMemo(() => {
        const p = ((zoom - min) / (max - min)) * 100;
        return `${p}%`;
    }, [zoom, min, max]);

    const setZoomAndPivot = useCallback((delta, pivot) => {
        setZoom((prevZoom) => {
            let newZoom = prevZoom + delta * (prevZoom * 0.025);
            newZoom = Math.min(max, Math.max(min, newZoom));
            return newZoom;
        });
        setPivotPoint(pivot);
    },[setZoom, setPivotPoint]);

    useEffect(() => {
        const container = containerRef && containerRef.current;
        if (!container) return;
        
        const handleWheel = (e) => {
            if (!e.ctrlKey && !e.metaKey) return; // Only zoom when ctrl/cmd is pressed (trackpad pinch)
            e.preventDefault(); // prevent browser zoom
            const delta = e.deltaY > 0 ? -1 : 1; // up(zoom in -> 1) or down(zoom out -> -1) scroll
            let pivotPoint = null;
            if (containerRef && containerRef.current) {
                const containerRect = containerRef.current.getBoundingClientRect();
                console.log("container left and top: ", containerRect.left, containerRect.top);
                console.log("mouse clientX and clientY: ", e.clientX, e.clientY);
                pivotPoint = {
                    x: e.clientX - containerRect.left, // Mouse X relative to container
                    y: e.clientY - containerRect.top,  // Mouse Y relative to container
                };
            } else {
                 // Fallback: If no ref is passed, use the center of the screen
                 pivotPoint = { 
                     x: STAGE_WIDTH / 2, 
                     y: STAGE_HEIGHT / 2 
                 };
            }
            setZoomAndPivot(delta, pivotPoint);
        };

        window.addEventListener("wheel", handleWheel, { passive: false });
        return () => window.removeEventListener("wheel", handleWheel);
    }, [setZoomAndPivot]);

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
