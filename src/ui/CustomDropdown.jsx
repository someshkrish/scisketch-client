import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FiChevronDown } from "react-icons/fi";
import { brand } from '@/theme/colors';
import { MenuItem } from './MenuItem';

const CustomDropdown = ({ 
  label, 
  options, 
  value, 
  onChange, 
  placeholder = "Select...",
  horizontal = false,
  menuWidth = null,
  menuAlign = "start", // "start" | "end"
  itemClassName = "text-xs"
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const updatePosition = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const finalWidth = menuWidth || rect.width;
      
      let left = rect.left + window.scrollX;
      if (menuAlign === "end") {
        left = rect.right + window.scrollX - finalWidth;
      }

      setPosition({
        top: rect.bottom + window.scrollY,
        left: left,
        width: finalWidth
      });
    }
  };

  useLayoutEffect(() => {
    if (isOpen) {
      updatePosition();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target) && 
          buttonRef.current && !buttonRef.current.contains(event.target) &&
          menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    
    const handleScroll = (e) => {
        // Don't close if we're scrolling inside the menu itself
        if (isOpen && menuRef.current && menuRef.current.contains(e.target)) {
            return;
        }
        if (isOpen) setIsOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [isOpen]);

  return (
    <div className={`flex ${horizontal ? 'flex-row items-center gap-3' : 'flex-col gap-1'} w-full`} ref={dropdownRef}>
      {label && <label className={`text-[11px] font-medium text-gray-600 whitespace-nowrap ${horizontal ? 'w-[80px]' : ''}`}>{label}</label>}
      <button
        ref={buttonRef}
        style={{ width: horizontal ? 'calc(100% - 92px)' : '100%' }}
        onClick={(e) => {
          if (isOpen) buttonRef.current?.blur();
          setIsOpen(!isOpen); 
        }}
        className={`bg-white border rounded text-xs px-2 py-1.5 text-left focus:outline-none font-medium transition-colors flex justify-between items-center ${value || isOpen ? `border-[${brand.accent}]` : `border-[${brand.border}]`} ${value ? `text-[${brand.primary}]` : 'text-gray-400'}`}
      >
        <span className="truncate">
          {options.find(o => {
            if (typeof o.value === 'number' && typeof value === 'number') {
              return Math.abs(o.value - value) < 0.1;
            }
            return o.value === value;
          })?.label || placeholder}
        </span>
        <FiChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      
      {isOpen && createPortal(
        <>
          <style>{`
            .custom-scrollbar::-webkit-scrollbar {
              width: 4px;
            }
            .custom-scrollbar::-webkit-scrollbar-track {
              background: transparent;
              margin: 4px 0;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb {
              background: ${brand.border};
              border-radius: 4px;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb:hover {
              background: ${brand.primary};
            }
          `}</style>
          <div 
            ref={menuRef}
            onWheel={(e) => e.stopPropagation()}
            className={`fixed z-[9999] mt-1 bg-white border border-[${brand.border}] rounded shadow-xl overflow-hidden animate-fade-in-down max-h-48 overflow-y-auto custom-scrollbar`}
            style={{ 
                top: `${position.top}px`, 
                left: `${position.left}px`, 
                width: `${position.width}px` 
            }}
          >
            {/* <div 
                onClick={() => { onChange(""); setIsOpen(false); }}
                className={`px-3 py-2 text-xs text-gray-400 hover:bg-[${brand.secondary}] cursor-pointer transition-colors border-b border-gray-100 italic`}
            >
                {placeholder}
            </div> */}
            {options.map((option, index) => {
              const isChecked = (typeof option.value === 'number' && typeof value === 'number') 
                ? Math.abs(option.value - value) < 0.1
                : option.value === value;

              return (
                <MenuItem
                  key={index}
                  label={option.label}
                  checked={isChecked}
                  className={itemClassName}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!option.disabled) {
                      onChange(option.value);
                      setIsOpen(false);
                      buttonRef.current?.blur();
                    }
                  }}
                />
              );
            })}
          </div>
        </>,
        document.body
      )}
    </div>
  );
};

export default CustomDropdown;
