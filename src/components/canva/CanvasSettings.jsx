import { useState, useRef, useEffect } from 'react';
import { PiFrameCornersBold } from "react-icons/pi";
import { Lock, Unlock, ChevronDown, RotateCcw, Check } from "lucide-react";
import { Tooltip, NumericInput, ColorPickerMenu } from '@/ui';
import { tw, pickerPalette, brand } from '@/theme/colors';

// Layout Presets
export const CANVAS_PRESETS = [
  { label: "A4 Document", width: 794, height: 1123 },
  { label: "US Letter", width: 816, height: 1056 },
  { label: "2-Column Figure", width: 680, height: 500 },
  { label: "1-Column Figure", width: 340, height: 340 },
  { label: "Presentation 16:9", width: 1920, height: 1080 },
  { label: "Presentation 4:3", width: 1024, height: 768 },
  { label: "Instagram Square", width: 1080, height: 1080 },
  { label: "Twitter/X Post", width: 1200, height: 675 },
];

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
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [selectedAspect, setSelectedAspect] = useState("Custom");
  const [selectedPreset, setSelectedPreset] = useState(null); // NEW: Track preset
  const [isSyncAllEnabled, setIsSyncAllEnabled] = useState(true); // NEW: Sync toggle
  const [showUnitMenu, setShowUnitMenu] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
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

  const handlePresetClick = (preset) => {
    setShowPresetsMenu(false);
    
    // Set aspect ratio as Custom and clear any locks when a preset is selected
    setSelectedAspect("Custom");
    setSelectedPreset(preset.label);
    
    // Convert preset from px to chosen unit
    const newWidth = toPx(fromPx(preset.width, 'px'), canvasSize.unit);
    const newHeight = toPx(fromPx(preset.height, 'px'), canvasSize.unit);

    setCanvasSize(prev => ({
      ...prev,
      widthPx: preset.width,
      heightPx: preset.height,
      lockAspect: false
    }));

    setWidthInput(formatNumber(fromPx(preset.width, canvasSize.unit).toFixed(2)));
    setHeightInput(formatNumber(fromPx(preset.height, canvasSize.unit).toFixed(2)));
  };

  /* ---------- aspect ratio handlers ---------- */
  const handleAspectPresetClick = (preset) => {
    setSelectedAspect(preset.label);
    setSelectedPreset(null); // Invalidate preset when aspect ratio is chosen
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
      setSelectedPreset(null); // Invalidate chosen preset if dimensions are manually changed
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
      setSelectedPreset(null); // Invalidate chosen preset if dimensions are manually changed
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
    setSelectedPreset(null);
    setIsCanvasSizeEditing(false);
    setDimensions(960, 672, isSyncAllEnabled, activeSlide.id);
  };

  const handleDone = () => {
    setIsCanvasSizeEditing(false);
    setShowAspectMenu(false);
    setShowPresetsMenu(false);
    setDimensions(parseFloat(canvasSize.widthPx.toFixed(2)), parseFloat(canvasSize.heightPx.toFixed(2)), isSyncAllEnabled, activeSlide.id);
  };

  const handleSyncToAll = () => {
    setIsSyncAllEnabled(prev => !prev);
  };

  const handleButtonClick = (e) => {
    e.stopPropagation();
    setShowColorPicker(!showColorPicker);
  };

  const handlePresetColorSelect = (color) => {
    setColour(activeSlide.id, color);
    setShowColorPicker(false);
  };

  // Close when clicking outside - Handled by the backdrop div but adding explicit logic if needed for complex interactions
  useEffect(() => {
    const handleClickOutside = () => {
        if (showColorPicker) setShowColorPicker(false);
    }
    if(showColorPicker) {
        window.addEventListener('click', handleClickOutside);
    }
    return () => window.removeEventListener('click', handleClickOutside);
  }, [showColorPicker]);



  const buttonBackground = activeSlide.colour
    ? `radial-gradient(circle at center, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0) 25%, ${activeSlide.colour} 35%)`
    : `radial-gradient(circle at center, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0) 25%, transparent 35%),
       conic-gradient(#ff6f61,#e8932c,#fdfd96,#39e82c,#779ecb,#aa38e8,#ff6f61)`;

  return (
    <div
      className={`absolute bottom-3 left-1/2 -translate-x-1/2
      flex items-center bg-white/60 backdrop-blur-2xl
      shadow-[0_0_12px_0_rgba(0,0,0,0.15)]
      rounded-full px-4 py-1.5 space-x-3 z-40`}
    >
      {/* Editable Dimensions */}
      {isCanvasSizeEditing ? (
        <>
          {/* Presets Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowPresetsMenu(!showPresetsMenu)}
              className="
                flex items-center gap-1 px-2 py-1 text-sm
                text-gray-700 hover:bg-gray-100/50
                rounded transition-colors
              "
            >
              <PiFrameCornersBold size={16} className="text-gray-600" />
              <span className="whitespace-nowrap">{selectedPreset || "Presets"}</span>
              <ChevronDown
                size={12}
                className={`text-gray-500 transition-transform ${
                  showPresetsMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Presets menu */}
            {showPresetsMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowPresetsMenu(false)}
                />

                <div
                  className="
                    absolute bottom-10 left-0 mt-2 w-48 z-50
                    bg-white rounded-lg shadow-xl
                    border border-gray-200 py-1 overflow-hidden
                  "
                >
                  <div className="px-3 py-1.5 text-xs font-semibold text-gray-500 bg-gray-50/50 border-b border-gray-100">
                    Scientific
                  </div>
                  {CANVAS_PRESETS.slice(0, 4).map((preset) => {
                    const isSelected = selectedPreset === preset.label;
                    return (
                      <button
                        key={preset.label}
                        onClick={() => handlePresetClick(preset)}
                        className={`
                          w-full px-3 py-2 text-left
                          flex justify-between items-center transition-colors
                          ${isSelected 
                            ? `bg-[${brand.accent}]/10 text-[${brand.accent}] font-medium` 
                            : 'text-gray-700 hover:bg-gray-100'
                          }
                        `}
                      >
                        <span className="text-sm">{preset.label}</span>
                      </button>
                    );
                  })}
                  
                  <div className="px-3 py-1.5 text-xs font-semibold text-gray-500 bg-gray-50/50 border-y border-gray-100 mt-1">
                    General
                  </div>
                  {CANVAS_PRESETS.slice(4).map((preset) => {
                    const isSelected = selectedPreset === preset.label;
                    return (
                      <button
                        key={preset.label}
                        onClick={() => handlePresetClick(preset)}
                        className={`
                          w-full px-3 py-2 text-left
                          flex justify-between items-center transition-colors
                          ${isSelected 
                            ? `bg-[${brand.accent}]/10 text-[${brand.accent}] font-medium` 
                            : 'text-gray-700 hover:bg-gray-100'
                          }
                        `}
                      >
                        <span className="text-sm">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          
          <div className="h-5 border-l border-gray-300" />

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
                    absolute bottom-10 left-0 mt-2 w-36 z-50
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
                              ? `bg-[${brand.accent}]/10 text-[${brand.accent}]`
                              : 'text-gray-700 hover:bg-gray-100'
                          }
                        `}
                      >
                        <PiFrameCornersBold
                          size={14}
                          className={selected ? `text-[${brand.accent}]` : 'text-gray-500'}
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
                              ? `bg-[${brand.accent}]/10 text-[${brand.accent}]`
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
                lockAspect ? `text-[${brand.accent}]` : "text-gray-600 hover:text-gray-900"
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
              className={`text-gray-600 ${tw.hoverTextAccent} transition-colors`}
            >
              <RotateCcw size={16} />
            </button>
          </Tooltip>

          <div className="h-5 border-l border-gray-300" />

          {/* Sync All button */}
          <Tooltip label="Apply to All Slides">
            <button
              onClick={handleSyncToAll}
              className={`transition-colors ${
                isSyncAllEnabled 
                  ? `text-[${brand.accent}]` 
                  : "text-gray-500 hover:text-gray-900"
              }`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-layers">
                 <polygon points="12 2 2 7 12 12 22 7 12 2"/>
                 <polyline points="2 12 12 17 22 12"/>
                 <polyline points="2 17 12 22 22 17"/>
              </svg>
            </button>
          </Tooltip>

          <div className="h-5 border-l border-gray-300" />

          <button
            onClick={handleDone}
            className={`flex items-center gap-1 px-3 py-1 bg-[${brand.accent}] text-white text-sm rounded-md transition-colors font-medium`}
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
            {/* Hidden Input Removed - using react-colorful */}
            
            <button
              ref={colorInputRef}
              onClick={handleButtonClick}
              className="w-6 h-6 rounded-full shadow-sm hover:scale-110 transition-transform relative"
              style={{ background: buttonBackground }}
              title="Change Background Color"
            >
                {/* Active Indicator Ring */}
                <div className="absolute inset-0 rounded-full border border-black/10"></div>
            </button>

             {showColorPicker && (
               <ColorPickerMenu 
                 triggerRef={colorInputRef}
                 color={activeSlide.colour}
                 onChange={(c) => setColour(activeSlide.id, c)}
                 onClose={() => setShowColorPicker(false)}
                 position="top"
               />
             )}
          </div>
        </>
      )}
    </div>
  );
}