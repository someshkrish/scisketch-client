import React, { useState, useEffect, useLayoutEffect } from 'react';
import { createPortal } from "react-dom";
import { HexColorPicker, RgbaColorPicker, HslaColorPicker } from "react-colorful";
import { Palette } from 'lucide-react';
import { pickerPalette, brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';
import { PaletteSwatches } from './PaletteSwatches';

const PRESET_COLORS = [
  // Row 1 (lightest/white tones)
  { color: "#FFFFFF", nameKey: "colorPicker.preset.white" },
  { color: "#F9FBFE", nameKey: "colorPicker.preset.lightBlue" },
  { color: "#FEF9FB", nameKey: "colorPicker.preset.lightPink" },
  { color: "#FEFEF9", nameKey: "colorPicker.preset.lightYellow" },
  { color: "#F9FEF9", nameKey: "colorPicker.preset.lightGreen" },
  { color: "#F9FEFE", nameKey: "colorPicker.preset.lightCyan" },
  { color: "#FEF9FE", nameKey: "colorPicker.preset.lightLavender" },
  
  // Row 2 (soft pastels)
  { color: "#EFF4FC", nameKey: "colorPicker.preset.softBlue" },
  { color: "#FCF0F4", nameKey: "colorPicker.preset.softPink" },
  { color: "#FDFCE8", nameKey: "colorPicker.preset.softYellow" },
  { color: "#EDFCEE", nameKey: "colorPicker.preset.softMint" },
  { color: "#EDFCFC", nameKey: "colorPicker.preset.softCyan" },
  { color: "#F3EDFC", nameKey: "colorPicker.preset.softLavender" },
  
  // Row 3 (medium pastels)
  { color: "#D6E4F7", nameKey: "colorPicker.preset.mediumBlue" },
  { color: "#F7D6E4", nameKey: "colorPicker.preset.mediumPink" },
  { color: "#F7F4D6", nameKey: "colorPicker.preset.mediumYellow" },
  { color: "#D6F7DA", nameKey: "colorPicker.preset.mediumGreen" },
  { color: "#D6F4F7", nameKey: "colorPicker.preset.mediumTeal" },
  { color: "#E4D6F7", nameKey: "colorPicker.preset.mediumPurple" },
  
  // Row 4 (deeper pastels)
  { color: "#BBCFEE", nameKey: "colorPicker.preset.dustyBlue" },
  { color: "#EEBBCF", nameKey: "colorPicker.preset.dustyPink" },
  { color: "#EEEABB", nameKey: "colorPicker.preset.dustyYellow" },
  { color: "#BBEECC", nameKey: "colorPicker.preset.dustyGreen" },
  { color: "#BBEAEE", nameKey: "colorPicker.preset.dustyTeal" },
  { color: "#CFBBEE", nameKey: "colorPicker.preset.dustyPurple" }
];

// position: "top", "bottom", "left", "right"
// align: "start", "center", "end"
export function ColorPickerMenu({
  color,
  onChange,
  onClose,
  position = "top",
  align = "center",
  showTransparentOption = false,
  triggerRef
}) {
  const { t } = useI18n();
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [colorMode, setColorMode] = useState("hex"); // hex, rgba, hsla
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const updatePosition = () => {
    if (!triggerRef?.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = 288; // w-72 = 18rem = 288px
    // Approximate height: Presets view is ~300px, Custom view is ~350px
    const menuHeight = showCustomPicker ? 350 : showPalette ? 400 : 300; 

    let top = 0;
    let left = 0;

    if (position === "top") {
        top = rect.top - menuHeight - 8;
    } else if (position === "bottom") {
        top = rect.bottom + 8;
    } else if (position === "left") {
        left = rect.left - menuWidth - 8;
    } else if (position === "right") {
        left = rect.right + 8;
    }

    if (position === "top" || position === "bottom") {
        if (align === "center") left = rect.left + rect.width / 2 - menuWidth / 2;
        else if (align === "start") left = rect.left;
        else if (align === "end") left = rect.right - menuWidth;
    } else {
        if (align === "center") top = rect.top + rect.height / 2 - menuHeight / 2;
        else if (align === "start") top = rect.top;
        else if (align === "end") top = rect.bottom - menuHeight;
    }

    // Keep within viewport
    const margin = 12;
    left = Math.max(margin, Math.min(left, window.innerWidth - menuWidth - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - menuHeight - margin));

    setCoords({ top, left });
  };

  useLayoutEffect(() => {
    updatePosition();
  }, [position, align, showCustomPicker, showPalette, triggerRef]);

  useEffect(() => {
    const handleScroll = () => onClose();
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [onClose]);

  const handleCustomColorChange = (newColor) => {
    let colorString = newColor;
    if (typeof newColor === 'object') {
        if ('r' in newColor) {
             colorString = `rgba(${newColor.r}, ${newColor.g}, ${newColor.b}, ${newColor.a})`;
        } else if ('h' in newColor) {
             colorString = `hsla(${newColor.h}, ${newColor.s}%, ${newColor.l}%, ${newColor.a})`;
        }
    }
    onChange(colorString);
  };

  const getPickerColor = (colorStr, mode) => {
     if (!colorStr || colorStr === 'transparent') return mode === 'hex' ? "#ffffff" : { r: 255, g: 255, b: 255, a: 1 };
     if (mode === 'rgba') {
         if (colorStr.startsWith('rgba')) {
             const [r,g,b,a] = colorStr.match(/[\d.]+/g).map(Number);
             return { r, g, b, a };
         } else if (colorStr.startsWith('rgb')) {
             const [r,g,b] = colorStr.match(/[\d.]+/g).map(Number);
             return { r, g, b, a: 1 };
         }
         return { r: 255, g: 255, b: 255, a: 1 };
     }
     if (mode === 'hsla') {
         if (colorStr.startsWith('hsla')) {
             const [h,s,l,a] = colorStr.match(/[\d.]+/g).map(Number);
             return { h, s, l, a };
         } else if (colorStr.startsWith('hsl')) {
             const [h,s,l] = colorStr.match(/[\d.]+/g).map(Number);
             return { h, s, l, a: 1 };
         }
         return { h: 0, s: 0, l: 100, a: 1 };
     }
     return colorStr; // Hex
  };

  return createPortal(
    <div 
      className={`fixed w-72 bg-white rounded-xl shadow-[0_0_30px_rgba(0,0,0,0.2)] border border-gray-100 p-4 z-[9999] animate-fade-in-up color-picker-menu-container`}
      style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
      onClick={(e) => e.stopPropagation()}
    >
      {showPalette ? (
          <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-gray-500">{t('palette.title')}</div>
                  <button onClick={() => setShowPalette(false)} className="text-xs text-blue-600 hover:text-blue-800 font-medium">
                      {t('colorPicker.backToPresets')}
                  </button>
              </div>
              <PaletteSwatches value={color} onPick={(hex) => { onChange(hex); onClose(); }} />
          </div>
      ) : !showCustomPicker ? (
        <>
            <div className="text-xs font-semibold text-gray-500 mb-2 px-1">{t('colorPicker.presets')}</div>
            
            <div className="grid grid-cols-7 gap-2 mb-3">
                {PRESET_COLORS.map((item) => (
                    <button
                        key={item.color}
                        onClick={() => { onChange(item.color); onClose(); }}
                        className={`
                            w-full aspect-square rounded-full border border-black/5 hover:scale-110 transition-transform relative
                            ${color === item.color ? 'ring-2 ring-offset-1 ring-blue-500' : ''}
                        `}
                        style={{ backgroundColor: item.color }}
                        title={t(item.nameKey)}
                        aria-label={t(item.nameKey)}
                    />
                ))}
            </div>

            <div className="h-px bg-gray-100 mb-3 mx-1"></div>

            <div className="flex gap-2">
              <button 
                  onClick={() => setShowCustomPicker(true)}
                  className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg bg-gray-50 hover:bg-gray-100 text-xs font-medium text-gray-700 transition-colors border border-gray-200"
              >
                  <div className="w-4 h-4 rounded-full bg-gradient-to-br from-red-400 via-green-400 to-blue-400 border border-gray-300"></div>
                  {t('colorPicker.custom')}
              </button>
              <button
                  type="button"
                  onClick={() => setShowPalette(true)}
                  title={t('palette.toggle')}
                  aria-label={t('palette.toggle')}
                  className="shrink-0 w-9 flex items-center justify-center rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-700 transition-colors border border-gray-200"
              >
                  <Palette size={14} />
              </button>
              {showTransparentOption && (
                <button
                  onClick={() => { onChange('transparent'); onClose(); }}
                  className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg bg-gray-50 hover:bg-gray-100 text-xs font-medium text-gray-700 transition-colors border border-gray-200"
                  title={t('colorPicker.transparent')}
                >
                  <div className="w-4 h-4 rounded-full border-2 border-red-500 relative overflow-hidden" style={{ background: 'url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAIklEQVQIW2NkQAKrVq36zwjjgzhhYWGMYAEYB8RmROaABADeOQ8CXl/xfgAAAABJRU5ErkJggg==) repeat' }}>
                    <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-red-500 -rotate-45 -translate-y-1/2"></div>
                  </div>
                  {t('colorPicker.none')}
                </button>
              )}
            </div>
        </>
      ) : (
          <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-gray-500">{t('colorPicker.customColor')}</div>
                  <button onClick={() => setShowCustomPicker(false)} className="text-xs text-blue-600 hover:text-blue-800 font-medium">
                      {t('colorPicker.backToPresets')}
                  </button>
              </div>

              <div className="flex bg-gray-100 p-1 rounded-lg">
                 {['hex', 'rgba', 'hsla'].map(mode => (
                     <button
                        key={mode}
                        onClick={() => setColorMode(mode)}
                        className={`flex-1 text-[10px] uppercase font-bold py-1 rounded-md transition-all ${
                            colorMode === mode ? 'bg-white shadow text-black' : 'text-gray-500 hover:text-gray-700'
                        }`}
                     >
                        {mode}
                     </button>
                 ))}
              </div>
              
              <div className="flex justify-center custom-picker-wrapper">
                {colorMode === 'hex' && <HexColorPicker color={getPickerColor(color, 'hex')} onChange={handleCustomColorChange} />}
                {colorMode === 'rgba' && <RgbaColorPicker color={getPickerColor(color, 'rgba')} onChange={handleCustomColorChange} />}
                {colorMode === 'hsla' && <HslaColorPicker color={getPickerColor(color, 'hsla')} onChange={handleCustomColorChange} />}
              </div>
              
              <style>{`
                .custom-picker-wrapper .react-colorful {
                    width: 100%;
                    height: 160px;
                }
              `}</style>
              
              <div className="flex items-center gap-2 mt-1">
                  <div className="text-xs text-gray-400 w-8 uppercase">{colorMode.replace('a','')}</div>
                  <input 
                    type="text" 
                    value={color || ""}
                    onChange={(e) => handleCustomColorChange(e.target.value)}
                    className="flex-1 bg-gray-50 border border-gray-200 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-blue-400"
                  />
              </div>
          </div>
      )}
    </div>,
    document.body
  );
}
