import { useState, useRef } from 'react';
import { PiFrameCornersBold } from "react-icons/pi";
import { Lock, Unlock } from "lucide-react";

/* Unit helpers (keep DPI consistent across app) */
const DPI = 96;

const toPx = (value, unit) => {
  if (unit === "px") return value;
  if (unit === "in") return value * DPI;
  if (unit === "cm") return (value / 2.54) * DPI;
};

const fromPx = (value, unit) => {
  if (unit === "px") return value;
  if (unit === "in") return value / DPI;
  if (unit === "cm") return (value / DPI) * 2.54;
};

export function CanvasSettings({ showRuler, canvasSize, setCanvasSize, isCanvasSizeEditing, setIsCanvasSizeEditing }) {
  const [selectedColor, setSelectedColor] = useState(null);
  const colorInputRef = useRef(null);

  const { widthPx, heightPx, unit, lockAspect } = canvasSize;
  const aspect = widthPx / heightPx;

  const widthUI = fromPx(widthPx, unit).toFixed(2);
  const heightUI = fromPx(heightPx, unit).toFixed(2);

  /* ---------- size handlers ---------- */

  const updateWidth = (val) => {
    const newWidthPx = toPx(Number(val), unit);
    setCanvasSize(prev => ({
      ...prev,
      widthPx: newWidthPx,
      heightPx: lockAspect ? newWidthPx / aspect : prev.heightPx
    }));
  };

  const updateHeight = (val) => {
    const newHeightPx = toPx(Number(val), unit);
    setCanvasSize(prev => ({
      ...prev,
      heightPx: newHeightPx,
      widthPx: lockAspect ? newHeightPx * aspect : prev.widthPx
    }));
  };

  /* ---------- color picker ---------- */

  const handleColorChange = (event) => {
    setSelectedColor(event.target.value);
  };

  const handleButtonClick = () => {
    colorInputRef.current.click();
    if (selectedColor) setSelectedColor(null);
  };

  const buttonBackground = selectedColor
    ? `radial-gradient(circle at center, white 0%, white 25%, rgba(255,255,255,.7) 30%, ${selectedColor} 35%),
       conic-gradient(#ff6f61,#e8932c,#fdfd96,#39e82c,#779ecb,#aa38e8,#ff6f61)`
    : `radial-gradient(circle at center, white 0%, white 25%, rgba(255,255,255,.7) 30%, transparent 35%),
       conic-gradient(#ff6f61,#e8932c,#fdfd96,#39e82c,#779ecb,#aa38e8,#ff6f61)`;

  return (
    <div
      className={`absolute ${showRuler ? "top-6" : "top-3"} left-1/2 -translate-x-1/2
      flex items-center bg-white/70 backdrop-blur-md
      shadow-[0_0_12px_0_rgba(0,0,0,0.15)]
      rounded-full px-4 py-1.5 space-x-4 z-40`}
    >
      {/* Canvas label */}
      <div className="flex items-center space-x-2">
        <PiFrameCornersBold size={18} className="text-gray-600" />
        <span className="text-sm font-medium text-gray-700">Canvas</span>
      </div>

      <div className="h-5 border-l border-gray-300" />

      {/* Width × Height */}
      <div
        className="text-sm text-gray-600 cursor-pointer hover:text-gray-900"
        onClick={() => setIsCanvasSizeEditing(true)}
        >
        {widthUI} × {heightUI} {unit}
      </div>

      {/* Unit selector */}
      {/* <select
        value={unit}
        onChange={e =>
          setCanvasSize(s => ({ ...s, unit: e.target.value }))
        }
        className="text-sm border border-gray-300 rounded px-1 py-0.5"
      >
        <option value="px">px</option>
        <option value="in">in</option>
        <option value="cm">cm</option>
      </select> */}

      {/* Aspect ratio lock */}
      <button
        onClick={() =>
            setCanvasSize(s => ({ ...s, lockAspect: !s.lockAspect }))
        }
        title={lockAspect ? `Aspect locked (${(widthPx / heightPx).toFixed(2)}:1)` : "Aspect unlocked"}
        className={`text-gray-600 hover:text-gray-900 ${lockAspect ? "text-blue-600" : ""}`}
        >
        {lockAspect ? <Lock size={16} /> : <Unlock size={16} />}
      </button>

      <div className="h-5 border-l border-gray-300" />

      {/* Color picker */}
      <div className="relative">
        <input
          type="color"
          value={selectedColor || '#ff6f61'}
          onChange={handleColorChange}
          ref={colorInputRef}
          className="absolute w-0 h-0 opacity-0"
        />
        <button
          onClick={handleButtonClick}
          className="w-6 h-6 rounded-full border border-gray-200 shadow-sm"
          style={{ background: buttonBackground }}
        />
      </div>
      {isCanvasSizeEditing && (
  <div className="absolute top-full mt-2 bg-white rounded-xl shadow-lg p-4 w-64 z-50">
    <div className="flex gap-2 mb-2">
      <input
        value={widthUI}
        onChange={e => updateWidth(e.target.value)}
        className="w-full border rounded px-2 py-1"
      />
      <input
        value={heightUI}
        onChange={e => updateHeight(e.target.value)}
        className="w-full border rounded px-2 py-1"
      />
    </div>

    <div className="flex justify-between items-center">
      <select
        value={unit}
        onChange={e =>
          setCanvasSize(s => ({ ...s, unit: e.target.value }))
        }
        className="border rounded px-2 py-1"
      >
        <option value="px">px</option>
        <option value="in">in</option>
        <option value="cm">cm</option>
      </select>

      <button
        onClick={() =>
          setCanvasSize(s => ({ ...s, lockAspect: !s.lockAspect }))
        }
      >
        {lockAspect ? <Lock size={16}/> : <Unlock size={16}/>}
      </button>
    </div>

    <div className="flex justify-between mt-3">
      <button
        className="text-sm text-blue-600"
        onClick={() =>
          setCanvasSize({
            widthPx: 960,
            heightPx: 672,
            unit: "px",
            lockAspect: true
          })
        }
      >
        Reset
      </button>

      <button
        className="text-sm text-gray-600"
        onClick={() => setIsCanvasSizeEditing(false)}
      >
        Done
      </button>
    </div>
  </div>
)}
    </div>
  );
}