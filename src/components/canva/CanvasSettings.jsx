import { useState, useRef, useEffect } from 'react';
import { PiFrameCornersBold } from "react-icons/pi";
import { Lock, Unlock, ChevronDown, RotateCcw, Check } from "lucide-react";
import { Tooltip } from '../ui/ToolTip';
import { NumericInput } from '../ui/NumericInput';

/* Unit helpers (keep DPI consistent across app) */
const DPI = 96;

export const toPx = (value, unit) => {
  if (unit === "px") return value;
  if (unit === "in") return value * DPI;
  if (unit === "cm") return (value / 2.54) * DPI;
};

export const fromPx = (value, unit) => {
  if (unit === "px") return value;
  if (unit === "in") return value / DPI;
  if (unit === "cm") return (value / DPI) * 2.54;
};

// Aspect ratio presets
export const ASPECT_PRESETS = [
  { label: "Custom", ratio: null },
  { label: "16:9", ratio: 16 / 9 },
  { label: "10:7", ratio: 10 / 7 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "1:1", ratio: 1 },
  { label: "2:3", ratio: 2 / 3 },
];

export const formatNumber = (value) => {
    if (parseFloat(value) % 1 === 0) {
      return parseFloat(value) / 1;
    } else {
      return value.toString();
    }
  }

export function CanvasSettings({ 
  canvasSize, 
  setCanvasSize, 
  isCanvasSizeEditing, 
  setIsCanvasSizeEditing,
  canvaSettingInputState,
  setDimensions,
  activeSlide,
  setColour
}) {
  const [showAspectMenu, setShowAspectMenu] = useState(false);
  const [selectedAspect, setSelectedAspect] = useState("Custom");
  const [showUnitMenu, setShowUnitMenu] = useState(false);
  const colorInputRef = useRef(null);
  const widthInputRef = useRef(null);

  const { widthPx, heightPx, unit, lockAspect } = canvasSize;
  const aspect = widthPx / heightPx;

  const widthUI = fromPx(widthPx, unit).toFixed(2);
  const heightUI = fromPx(heightPx, unit).toFixed(2);

  // Local state for input values (allows free typing)
  const [widthInput, setWidthInput] = useState(widthPx);
  const [heightInput, setHeightInput] = useState(heightPx);
  
  useEffect(() => {
    setHeightInput(formatNumber(fromPx(canvaSettingInputState?.heightPx, canvasSize.unit).toFixed(2)));
    setWidthInput(formatNumber(fromPx(canvaSettingInputState?.widthPx, canvasSize.unit).toFixed(2)));
  }, [canvaSettingInputState]);

  useEffect(() => {
    const newWidth = formatNumber(fromPx(canvasSize.widthPx, canvasSize.unit).toFixed(2));
    const newHeight = formatNumber(fromPx(canvasSize.heightPx, canvasSize.unit).toFixed(2));
    setWidthInput(newWidth);
    setHeightInput(newHeight);
  }, [canvasSize]);

  // Debounce timers
  const widthTimerRef = useRef(null);
  const heightTimerRef = useRef(null);

  /* ---------- aspect ratio handlers ---------- */
  const handleAspectPresetClick = (preset) => {
    setSelectedAspect(preset.label);
    setShowAspectMenu(false);

    if (preset.ratio === null) {
      setCanvasSize(prev => ({ ...prev, lockAspect: false }));
    } else {
      const newHeightPx = widthPx / preset.ratio;
      setCanvasSize(prev => ({
        ...prev,
        heightPx: newHeightPx,
        lockAspect: true
      }));
    }
  };

  /* ---------- debounced size handlers ---------- */
  const updateWidth = (val, immediate = false) => {
    const delay = immediate ? 0 : 1000; // 500ms delay
    
    // Clear existing timer
    if (widthTimerRef.current) {
      clearTimeout(widthTimerRef.current);
    }

    // Set new timer
    widthTimerRef.current = setTimeout(() => {
      let newWidthPx = toPx(Number(val), unit);
      newWidthPx = Math.max(newWidthPx, 90); // Apply min constraint
      
      setCanvasSize(prev => {{
        let newHeightPx = lockAspect ? newWidthPx / aspect : prev.heightPx;
        if(newWidthPx == 90 || newHeightPx < 90) {
          newHeightPx = 90;
          newWidthPx = lockAspect ? newHeightPx * aspect : prev.widthPx;
        }

        setWidthInput(formatNumber(fromPx(newWidthPx, unit).toFixed(2)));
        setHeightInput(formatNumber(fromPx(newHeightPx, unit).toFixed(2))); 

        return {
          ...prev,
          widthPx: newWidthPx,
          heightPx: newHeightPx
        };
      }});

      if (lockAspect && selectedAspect !== "Custom") {
        setSelectedAspect("Custom");
      }
    }, delay);
  };

  const updateHeight = (val, immediate = false) => {
    const delay = immediate ? 0 : 1000; // 500ms delay
    
    // Clear existing timer
    if (heightTimerRef.current) {
      clearTimeout(heightTimerRef.current);
    }

    // Set new timer
    heightTimerRef.current = setTimeout(() => {
      let newHeightPx = toPx(Number(val), unit);
      newHeightPx = Math.max(newHeightPx, 90); // Apply min constraint
      
      setCanvasSize(prev => {
        const newWidthPx = lockAspect ? newHeightPx * aspect : prev.widthPx;

        setHeightInput(formatNumber(fromPx(newHeightPx, unit).toFixed(2)));
        setWidthInput(formatNumber(fromPx(newWidthPx, unit).toFixed(2)));
        
        return {
          ...prev,
          heightPx: newHeightPx,
          widthPx: newWidthPx
        };
      });
      
      if (lockAspect && selectedAspect !== "Custom") {
        setSelectedAspect("Custom");
      }
    }, delay);
  };

  const handleWidthChange = (val) => {
    setWidthInput(val); // Update local state immediately
    updateWidth(val);    // Debounced update to canvas size
  };

  const handleHeightChange = (val) => {
    setHeightInput(val); // Update local state immediately
    updateHeight(val);   // Debounced update to canvas size
  };

  const handleReset = () => {
    setCanvasSize({
      widthPx: 960,
      heightPx: 672,
      unit: "px",
      lockAspect: true
    });
    setWidthInput("960");
    setHeightInput("672");
    setSelectedAspect("Custom");
    setIsCanvasSizeEditing(false);
    setDimensions(960, 672);
  };

  const handleDone = () => {
    setIsCanvasSizeEditing(false);
    setShowAspectMenu(false);
    setDimensions(parseFloat(canvasSize.widthPx.toFixed(2)), parseFloat(canvasSize.heightPx.toFixed(2)));
  };

  const handleButtonClick = () => {
    colorInputRef.current.click();
  };

  const buttonBackground = activeSlide.colour
    ? `radial-gradient(circle at center, white 0%, white 25%, rgba(255,255,255,.7) 30%, ${activeSlide.colour} 35%),
       conic-gradient(#ff6f61,#e8932c,#fdfd96,#39e82c,#779ecb,#aa38e8,#ff6f61)`
    : `radial-gradient(circle at center, white 0%, white 25%, rgba(255,255,255,.7) 30%, transparent 35%),
       conic-gradient(#ff6f61,#e8932c,#fdfd96,#39e82c,#779ecb,#aa38e8,#ff6f61)`;

  return (
    <div
      className={`absolute bottom-3 left-1/2 -translate-x-1/2
      flex items-center bg-white/70 backdrop-blur-md
      shadow-[0_0_12px_0_rgba(0,0,0,0.15)]
      rounded-full px-4 py-1.5 space-x-3 z-40`}
    >
      {/* Editable Dimensions */}
      {isCanvasSizeEditing ? (
        <>
          {/* Aspect Ratio Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowAspectMenu(!showAspectMenu)}
              className="
                flex items-center gap-1 px-2 py-1 text-sm
                text-gray-700 hover:bg-gray-100/50
                rounded transition-colors
              "
            >
              <PiFrameCornersBold size={14} className="text-gray-600" />
              <span>{selectedAspect}</span>
              <ChevronDown
                size={12}
                className={`text-gray-500 transition-transform ${
                  showAspectMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Aspect ratio menu */}
            {showAspectMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowAspectMenu(false)}
                />

                <div
                  className="
                    absolute bottom-10 right-0 mt-2 w-36 z-50
                    bg-white rounded-lg shadow-xl
                    border border-gray-200 py-1
                  "
                >
                  {ASPECT_PRESETS.map((preset) => {
                    const selected = selectedAspect === preset.label;

                    return (
                      <button
                        key={preset.label}
                        onClick={() => handleAspectPresetClick(preset)}
                        className={`
                          w-full px-3 py-2 text-left text-sm
                          flex items-center gap-2 transition-colors
                          ${
                            selected
                              ? 'bg-[#2F8F6A]/10 text-[#2F8F6A]'
                              : 'text-gray-700 hover:bg-gray-100'
                          }
                        `}
                      >
                        <PiFrameCornersBold
                          size={14}
                          className={selected ? 'text-[#2F8F6A]' : 'text-gray-500'}
                        />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="h-5 border-l border-gray-300" />

          {/* Width input */}
          <NumericInput
            value={widthInput}
            onChange={handleWidthChange}
            min={90}
            step={0.01}
          />

          <span className="text-gray-500 text-sm">×</span>

          {/* Height input */}
          <NumericInput
            value={heightInput}
            onChange={handleHeightChange}
            min={90}
            step={0.01}
          />
          
          <div className="h-5 border-l border-gray-300" />

          {/* Unit dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowUnitMenu(v => !v)}
              className="
                flex items-center gap-1 px-2 py-1 text-sm
                text-gray-700 hover:bg-gray-100/50
                rounded transition-colors
              "
            >
              <span>{unit}</span>
              <ChevronDown
                size={12}
                className={`text-gray-500 transition-transform ${
                  showUnitMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showUnitMenu && (
              <>
                {/* click outside */}
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowUnitMenu(false)}
                />

                <div
                  className="
                    absolute bottom-10 right-0 z-50 w-24
                    bg-white rounded-lg shadow-xl
                    border border-gray-200 py-1
                  "
                >
                  {['px', 'in', 'cm'].map((u) => {
                    const selected = unit === u;

                    return (
                      <button
                        key={u}
                        onClick={() => {
                          setCanvasSize(s => ({ ...s, unit: u }));
                          setWidthInput(fromPx(widthPx, u).toFixed(2));
                          setHeightInput(fromPx(heightPx, u).toFixed(2));
                          setShowUnitMenu(false);
                        }}
                        className={`
                          w-full px-3 py-2 text-left text-sm
                          transition-colors
                          ${
                            selected
                              ? 'bg-[#2F8F6A]/10 text-[#2F8F6A]'
                              : 'text-gray-700 hover:bg-gray-100'
                          }
                        `}
                      >
                        {u}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="h-5 border-l border-gray-300" />

          {/* Lock button */}
          <Tooltip label={lockAspect ? `Aspect locked (${aspect.toFixed(2)}:1)` : "Aspect unlocked"}>
            <button
              onClick={() => {
                const newLock = !lockAspect;
                setCanvasSize(s => ({ ...s, lockAspect: newLock }));
                if (!newLock) setSelectedAspect("Custom");
              }}
              // title={lockAspect ? `Aspect locked (${aspect.toFixed(2)}:1)` : "Aspect unlocked"}
              className={`transition-colors ${
                lockAspect ? "text-[#2F8F6A]" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {lockAspect ? <Lock size={16} /> : <Unlock size={16} />}
            </button>
          </Tooltip>
          <div className="h-5 border-l border-gray-300" />
          
          {/* Reset button */}
          <Tooltip label="Reset to default size">
            <button
              onClick={handleReset}
              className="text-gray-600 hover:text-[#2F8F6A] transition-colors"
            >
              <RotateCcw size={16} />
            </button>
          </Tooltip>

          <div className="h-5 border-l border-gray-300" />

          {/* Done button */}
          <button
            onClick={handleDone}
            className="flex items-center gap-1 px-3 py-1 bg-[#2F8F6A] text-white text-sm rounded-md hover:bg-blue-700 transition-colors font-medium"
          >
            <Check size={14} />
            <span>Done</span>
          </button>
        </>
      ) : (
        /* Display mode */
        <>
          <div
            className="text-sm text-gray-600 cursor-pointer hover:text-gray-900 hover:bg-gray-100/50 px-2 py-1 rounded transition-colors flex items-center space-x-2"
            onClick={() => {
              setIsCanvasSizeEditing(true);
              setTimeout(() => widthInputRef.current?.select(), 0);
            }}
          >
            <PiFrameCornersBold size={18} className="text-gray-600" />
            <span className="text-sm font-medium text-gray-700 inline-block">
              {Math.round(parseFloat(widthUI))} × {Math.round(parseFloat(heightUI))} {unit}
            </span> 
          </div>

          <div className="h-5 border-l border-gray-300" />

          {/* Color picker */}
          <div className="relative">
            <input
              type="color"
              value={activeSlide.colour}
              onChange={(e) => {
                e.stopPropagation();
                setColour(activeSlide.id, e.target.value); 
              }}
              ref={colorInputRef}
              className="absolute w-0 h-0 opacity-0"
            />
            <button
              onClick={handleButtonClick}
              className="w-6 h-6 rounded-full border border-gray-200 shadow-sm hover:scale-110 transition-transform"
              style={{ background: buttonBackground }}
            />
          </div>
        </>
      )}
    </div>
  );
}