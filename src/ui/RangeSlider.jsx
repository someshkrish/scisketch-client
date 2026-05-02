import React from "react";
import { ui } from "@/theme/colors";

/**
 * A reusable range slider component that follows the project's custom theme.
 * Uses the .range class from index.css and supports custom colors.
 */
const RangeSlider = ({ 
    value, 
    onChange, 
    onStart,
    onEnd,
    min = 0, 
    max = 100, 
    step = 1,
    className = "",
    fillColor,
    trackColor,
    thumbColor,
    height = "4px",
    thumbSize = "14px",
    style = {}
}) => {
    const pct = ((value - min) / (max - min)) * 100;
    
    return (
        <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            onMouseDown={onStart}
            onMouseUp={onEnd}
            onTouchStart={onStart}
            onTouchEnd={onEnd}
            className={`range ${className}`}
            style={{
                "--percent": `${pct}%`,
                "--range-fill": fillColor || ui.rangeFill,
                "--range-track": trackColor || ui.rangeTrack,
                "--range-thumb-color": thumbColor || fillColor || ui.rangeFill,
                "--range-height": height,
                "--range-thumb": thumbSize,
                ...style
            }}
        />
    );
};

export default RangeSlider;
