import { useState, useRef, useEffect } from 'react';
import { PiFrameCornersBold } from "react-icons/pi";
import { Lock, Unlock, ChevronDown, RotateCcw, Check, Eye, Image as ImageIcon, X } from "lucide-react";
import { Tooltip, NumericInput, ColorPickerMenu, CustomDropdown } from '@/components/ui';
import { tw, pickerPalette, brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

// Layout Presets: `label` is the stored id; `labelKey` (optional) is the display translation
export const CANVAS_PRESETS = [
  { label: "1-Column Figure", labelKey: "sketch.canvasSettings.preset.oneColumn", width: 340, height: 340 },
  { label: "2-Column Figure", labelKey: "sketch.canvasSettings.preset.twoColumn", width: 680, height: 500 },
  { label: "A4 Document", labelKey: "sketch.canvasSettings.preset.a4", width: 794, height: 1123 },
  { label: "Instagram Square", labelKey: "sketch.canvasSettings.preset.instagramSquare", width: 1080, height: 1080 },
  { label: "Presentation 16:9", labelKey: "sketch.canvasSettings.preset.presentation169", width: 1920, height: 1080 },
  { label: "Presentation 4:3", labelKey: "sketch.canvasSettings.preset.presentation43", width: 1024, height: 768 },
  { label: "Twitter/X Post", labelKey: "sketch.canvasSettings.preset.twitterPost", width: 1200, height: 675 },
  { label: "US Letter", labelKey: "sketch.canvasSettings.preset.usLetter", width: 816, height: 1056 },
];

export const POSTER_PRESETS = [
  {
    category: "Standard Portrait",
    presets: [
      { label: "24 × 36 in", width: 24, height: 36, unit: 'in' },
      { label: "36 × 48 in", width: 36, height: 48, unit: 'in' },
      { label: "A0 – 841 × 1189 mm", width: 841, height: 1189, unit: 'mm' },
      { label: "A1 – 594 × 841 mm", width: 594, height: 841, unit: 'mm' },
    ]
  },
  {
    category: "Standard Landscape",
    presets: [
      { label: "48 × 36 in", width: 48, height: 36, unit: 'in' },
      { label: "56 × 36 in", width: 56, height: 36, unit: 'in' },
      { label: "60 × 36 in", width: 60, height: 36, unit: 'in' },
      { label: "A0 Landscape – 1189 × 841 mm", labelKey: "sketch.canvasSettings.preset.a0Landscape", width: 1189, height: 841, unit: 'mm' },
    ]
  },
  {
    category: "Other Common Sizes",
    presets: [
      { label: "20 × 30 in", width: 20, height: 30, unit: 'in' },
      { label: "30 × 40 in", width: 30, height: 40, unit: 'in' },
      { label: "42 × 60 in", width: 42, height: 60, unit: 'in' },
      { label: "B0 – 1000 × 1414 mm", width: 1000, height: 1414, unit: 'mm' },
      { label: "B1 – 707 × 1000 mm", width: 707, height: 1000, unit: 'mm' },
    ]
  }
];

/* Unit helpers (keep DPI consistent across app) */
const DPI = 96;

export const toPx = (value, unit) => {
  if (unit === "px") return value;
  if (unit === "in") return value * DPI;
  if (unit === "cm") return (value / 2.54) * DPI;
  if (unit === "mm") return (value / 25.4) * DPI;
};

export const fromPx = (value, unit) => {
  if (unit === "px") return value;
  if (unit === "in") return value / DPI;
  if (unit === "cm") return (value / DPI) * 2.54;
  if (unit === "mm") return (value / DPI) * 25.4;
};

// Aspect ratio presets
export const ASPECT_PRESETS = [
  { label: "Custom", labelKey: "sketch.canvasSettings.aspect.custom", ratio: null },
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



export default function CanvasSettings({ 
  mode,
  canvasSize, 
  setCanvasSize, 
  isCanvasSizeEditing, 
  setIsCanvasSizeEditing,
  canvaSettingInputState,
  setDimensions,
  activeSlide,
  setColour,
  setBackgroundImage,
  setIsPreviewing
}) {
  const { t } = useI18n();
  const [showAspectMenu, setShowAspectMenu] = useState(false);
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [selectedAspect, setSelectedAspect] = useState("Custom");
  const [selectedPreset, setSelectedPreset] = useState(null); // NEW: Track preset
  const [isSyncAllEnabled, setIsSyncAllEnabled] = useState(true); // NEW: Sync toggle
  const [showUnitMenu, setShowUnitMenu] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const colorInputRef = useRef(null);
  const fileInputRef = useRef(null);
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
    if (preset.unit) {
      const pxWidth = toPx(preset.width, preset.unit);
      const pxHeight = toPx(preset.height, preset.unit);
      setCanvasSize(prev => ({ 
        ...prev, 
        widthPx: pxWidth, 
        heightPx: pxHeight, 
        unit: preset.unit === 'mm' ? 'cm' : preset.unit // mm not in dropdown, use cm if mm
      }));
      setDimensions(pxWidth, pxHeight, isSyncAllEnabled, activeSlide.id);
    } else {
      setShowPresetsMenu(false);
      
      // Set aspect ratio as Custom and clear any locks when a preset is selected
      setSelectedAspect("Custom");
      setSelectedPreset(preset.label);
      
      setCanvasSize(prev => ({
        ...prev,
        widthPx: preset.width,
        heightPx: preset.height,
        lockAspect: false
      }));

      setWidthInput(formatNumber(fromPx(preset.width, canvasSize.unit).toFixed(2)));
      setHeightInput(formatNumber(fromPx(preset.height, canvasSize.unit).toFixed(2)));
    }
    setSelectedPreset(preset.label);
    setShowPresetsMenu(false);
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
    if (mode === 'poster') {
      const pxWidth = toPx(48, "in");
      const pxHeight = toPx(36, "in");
      setCanvasSize({
        widthPx: pxWidth,
        heightPx: pxHeight,
        unit: "in",
        lockAspect: true
      });
      setWidthInput("48");
      setHeightInput("36");
      setSelectedAspect("Custom");
      setSelectedPreset("48 × 36 in");
      setIsCanvasSizeEditing(false);
      setDimensions(pxWidth, pxHeight, false, activeSlide.id);
    } else {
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
    }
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

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      setBackgroundImage(activeSlide.id, ev.target.result);
    };
    reader.readAsDataURL(file);
    // Reset input so the same file can be uploaded again if needed
    e.target.value = '';
  };

  const clearBackgroundImage = (e) => {
    e.stopPropagation();
    setBackgroundImage(activeSlide.id, null);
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
            <CustomDropdown
              options={mode === 'poster' 
                ? POSTER_PRESETS.flatMap(g => g.presets.map(p => ({ label: p.labelKey ? t(p.labelKey) : p.label, value: p.label })))
                : CANVAS_PRESETS.map(p => ({ label: p.labelKey ? t(p.labelKey) : p.label, value: p.label }))
              }
              value={selectedPreset}
              onChange={(v) => {
                const preset = (mode === 'poster' ? POSTER_PRESETS.flatMap(g => g.presets) : CANVAS_PRESETS).find(p => p.label === v);
                handlePresetClick(preset);
              }}
              placeholder={t('sketch.canvasSettings.presetsPlaceholder')}
              menuWidth={200}
              icon={PiFrameCornersBold}
              direction="up"
            />
          </div>
          
          <div className="h-5 border-l border-gray-300" />

          {/* Aspect Ratio Dropdown */}
          <div className="relative">
            <CustomDropdown
              options={ASPECT_PRESETS.map(p => ({ label: p.labelKey ? t(p.labelKey) : p.label, value: p.label }))}
              value={selectedAspect}
              onChange={(v) => {
                const preset = ASPECT_PRESETS.find(p => p.label === v);
                handleAspectPresetClick(preset);
              }}
              placeholder={t('sketch.canvasSettings.aspectPlaceholder')}
              menuWidth={120}
              icon={PiFrameCornersBold}
              direction="up"
            />
          </div>

          <div className="h-5 border-l border-gray-300" />

          {/* Width input */}
          <Tooltip label={t('sketch.canvasSettings.width')}>
            <NumericInput
              value={widthInput}
              onChange={handleWidthChange}
              min={90}
              step={0.01}
            />
          </Tooltip>

          <span className="text-gray-500 text-sm">×</span>

          {/* Height input */}
          <Tooltip label={t('sketch.canvasSettings.height')}>
            <NumericInput
              value={heightInput}
              onChange={handleHeightChange}
              min={90}
              step={0.01}
            />
          </Tooltip>
          
          <div className="h-5 border-l border-gray-300" />

          {/* Unit dropdown */}
          <div className="relative">
            <CustomDropdown
              options={[
                { label: 'px', value: 'px' },
                { label: 'in', value: 'in' },
                { label: 'cm', value: 'cm' }
              ]}
              value={unit}
              onChange={(u) => {
                setCanvasSize(s => ({ ...s, unit: u }));
                setWidthInput(fromPx(widthPx, u).toFixed(2));
                setHeightInput(fromPx(heightPx, u).toFixed(2));
              }}
              placeholder={t('sketch.canvasSettings.unitPlaceholder')}
              menuWidth={80}
              direction="up"
            />
          </div>

          <div className="h-5 border-l border-gray-300" />

          {/* Lock button */}
          <Tooltip label={lockAspect ? t('sketch.canvasSettings.aspectLocked', { ratio: aspect.toFixed(2) }) : t('sketch.canvasSettings.aspectUnlocked')}>
            <button
              onClick={() => {
                const newLock = !lockAspect;
                setCanvasSize(s => ({ ...s, lockAspect: newLock }));
                if (!newLock) setSelectedAspect("Custom");
              }}
              className={`transition-colors ${lockAspect ? "" : "text-gray-600 hover:text-gray-900"}`}
              style={lockAspect ? { color: brand.accent } : undefined}
            >
              {lockAspect ? <Lock size={16} /> : <Unlock size={16} />}
            </button>
          </Tooltip>
          <div className="h-5 border-l border-gray-300" />
          
          {/* Reset button */}
          <Tooltip label={t('sketch.canvasSettings.resetSize')}>
            <button
              onClick={handleReset}
              className={`text-gray-600 ${tw.hoverTextAccent} transition-colors`}
            >
              <RotateCcw size={16} />
            </button>
          </Tooltip>

          <div className="h-5 border-l border-gray-300" />

          {mode !== 'poster' && (
            <>

              {/* Sync All button */}
              <Tooltip label={t('sketch.canvasSettings.applyToAll')}>
                <button
                  onClick={handleSyncToAll}
                  className={`transition-colors ${isSyncAllEnabled ? "" : "text-gray-500 hover:text-gray-900"}`}
                  style={isSyncAllEnabled ? { color: brand.accent } : undefined}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-layers">
                    <polygon points="12 2 2 7 12 12 22 7 12 2"/>
                    <polyline points="2 12 12 17 22 12"/>
                    <polyline points="2 17 12 22 22 17"/>
                  </svg>
                </button>
              </Tooltip>

              <div className="h-5 border-l border-gray-300" />
            </>
          )}

          <button
            onClick={handleDone}
            className="flex items-center gap-1 px-3 py-1 text-white text-sm rounded-md transition-colors font-medium"
            style={{ background: brand.accent }}
          >
            <Check size={14} />
            <span>{t('sketch.canvasSettings.done')}</span>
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
          <div className="relative flex items-center">
            {/* Hidden Input Removed - using react-colorful */}
            
            <Tooltip label={t('sketch.canvasSettings.backgroundColour')}>
              <button
                ref={colorInputRef}
                onClick={handleButtonClick}
                className="w-6 h-6 rounded-full shadow-sm hover:scale-110 transition-transform relative"
                style={{ background: buttonBackground }}
              >
                  {/* Active Indicator Ring */}
                  <div className="absolute inset-0 rounded-full border border-black/10"></div>
              </button>
            </Tooltip>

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

          {/* Background Image (Poster Mode Only) */}
          {mode === 'poster' && (
            <>
              <div className="h-5 border-l border-gray-300" />
              <div className="relative flex items-center">
                <Tooltip label={activeSlide.backgroundImage ? t('sketch.canvasSettings.changeBackgroundImage') : t('sketch.canvasSettings.setBackgroundImage')}>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-7 h-7 flex items-center justify-center rounded-full transition-all border shadow-sm relative group
                      ${activeSlide.backgroundImage 
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-600' 
                        : 'bg-white border-gray-200 text-gray-400 hover:text-gray-700 hover:border-gray-300'}`}
                  >
                    <ImageIcon size={14} />
                    
                    {activeSlide.backgroundImage && (
                      <button
                        onClick={clearBackgroundImage}
                        className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-gray-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500"
                        title={t('sketch.canvasSettings.removeBackgroundImage')}
                      >
                        <X size={8} strokeWidth={3} />
                      </button>
                    )}
                  </button>
                </Tooltip>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleImageUpload}
                />
              </div>
              <div className="h-5 border-l border-gray-300 mx-1" />
            </>
          )}

          {/* Preview Button (Poster Mode Only) */}
          {mode === 'poster' && (
            <>
              <Tooltip label={t('sketch.canvasSettings.previewHold')}>
                <button 
                  onMouseDown={() => setIsPreviewing(true)}
                  onMouseUp={() => setIsPreviewing(false)}
                  onMouseLeave={() => setIsPreviewing(false)}
                  className="
                    flex items-center justify-center w-7 h-7
                    rounded-full 
                    bg-white 
                    text-[#1E3D2F] 
                    transition-all duration-200
                    border border-gray-100 
                    shadow-[0_2px_8px_rgba(0,0,0,0.05)]
                    hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)]
                    hover:border-emerald-100
                    active:scale-95 
                    active:bg-emerald-50/50 
                    active:text-emerald-700 
                    active:border-emerald-200
                    group
                  "
                >
                  <Eye size={14} strokeWidth={2.5} className="group-active:text-emerald-700 text-emerald-600 transition-colors" />
                </button>
              </Tooltip>
            </>
          )}
        </>
      )}
    </div>
  );
}