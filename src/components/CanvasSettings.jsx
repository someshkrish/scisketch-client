import { useState, useRef } from 'react';
import { PiFrameCornersBold } from "react-icons/pi";

export function CanvasSettings({ onColorChange }) {
    const [selectedColor, setSelectedColor] = useState(null);
    const colorInputRef = useRef(null);

    const handleColorChange = (event) => {
        setSelectedColor(event.target.value);
        if (typeof onColorChange === 'function') onColorChange(event.target.value);
    };

    const handleButtonClick = () => {
        colorInputRef.current.click(); // Programmatically trigger the color input
        if (selectedColor) {
            setSelectedColor(null); // Revert to gradient if a color is selected
            if (typeof onColorChange === 'function') onColorChange(null);
        }
    };

    // Combine selected color with gradient, keeping the inner circle
    const buttonBackground = selectedColor
        ? `radial-gradient(circle at center, white 0%, white 25%, rgba(255, 255, 255, 0.7) 30%, ${selectedColor} 35%), conic-gradient(#ff6f61, #e8932c, #fdfd96, #39e82c, #779ecb, #aa38e8, #ff6f61)`
        : 'radial-gradient(circle at center, white 0%, white 25%, rgba(255, 255, 255, 0.7) 30%, transparent 35%), conic-gradient(#ff6f61, #e8932c, #fdfd96, #39e82c, #779ecb, #aa38e8, #ff6f61)';

    return (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center
                    bg-white/70 backdrop-blur-md shadow-[0_0_12px_0_rgba(0,0,0,0.15)]
                    rounded-full px-4 py-1.5 space-x-4 z-40">
            {/* Canvas icon + label */}
            <div className="flex items-center space-x-2">
                <PiFrameCornersBold size={18} className="text-gray-600"/>
                <span className="text-sm font-medium text-gray-700">Canvas</span>
            </div>

            {/* Separator */}
            <div className="h-5 border-l border-gray-300"></div>

            {/* Dimensions */}
            <span className="text-sm text-gray-600">10.00 x 15.00 in</span>

            {/* Separator */}
            <div className="h-5 border-l border-gray-300"></div>

            {/* Color picker (hidden input + visible button) */}
            <div className="relative">
                <input
                    type="color"
                    value={selectedColor || '#ff6f61'} // Default to first gradient color if no selection
                    onChange={handleColorChange}
                    ref={colorInputRef}
                    className="absolute w-0 h-0 opacity-0"
                />
                <button
                    onClick={handleButtonClick}
                    className="w-6 h-6 rounded-full border border-gray-200 shadow-sm"
                    style={{
                        background: buttonBackground
                    }}
                ></button>
            </div>
        </div>
    );
}