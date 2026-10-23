import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { brand } from '@/theme/colors';

const CustomDropdown = ({ 
  label, 
  options, 
  value, 
  onChange, 
  placeholder = "Select...",
  horizontal = false,
  menuWidth = null,
  menuAlign = "start", // "start" | "end"
  itemClassName = "text-sm",
  icon: Icon,
  direction = "down", // "down" | "up"
  buttonClassName = "",
  buttonStyle = null,
  disabled = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: "240px", up: false });
  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const updatePosition = () => {
    const alignTarget = dropdownRef.current || buttonRef.current;
    if (alignTarget) {
      const rect = alignTarget.getBoundingClientRect();
      const finalWidth = menuWidth || rect.width;
      
      let left = rect.left + window.scrollX;
      if (menuAlign === "end") {
        left = rect.right + window.scrollX - finalWidth;
      }

      // Safety margin from viewport edges
      const safetyMargin = 20;
      const viewportHeight = window.innerHeight;
      
      let top = rect.bottom + window.scrollY + 4; // 4px gap below the field box
      let maxHeight = 240; // default max height

      // A "down" menu near the bottom of the window used to shrink to a sliver of the room left below the field and
      // look clipped. Open it upward instead when there is not room for the list below and there is more room above.
      const wanted = Math.min(240, (options?.length || 1) * 36 + 8);
      const roomBelow = viewportHeight - rect.bottom - safetyMargin - 4;
      const roomAbove = rect.top - safetyMargin;
      const up = direction === "up" || (roomBelow < wanted && roomAbove > roomBelow);

      if (up) {
          const availableAbove = rect.top - safetyMargin;
          maxHeight = Math.min(240, availableAbove);
          
          if (menuRef.current) {
              const menuRect = menuRef.current.getBoundingClientRect();
              top = rect.top + window.scrollY - Math.min(menuRect.height, maxHeight) - 8;
          } else {
              top = rect.top + window.scrollY - maxHeight - 8;
          }
      } else {
          const availableBelow = viewportHeight - rect.bottom - safetyMargin - 4;
          maxHeight = Math.min(240, availableBelow);
          top = rect.bottom + window.scrollY + 4; // 4px gap below the field box
      }

      setPosition({
        top: top,
        left: left,
        width: finalWidth,
        maxHeight: `${maxHeight}px`,
        up
      });
    }
  };

  useLayoutEffect(() => {
    if (isOpen) {
      updatePosition();
      // Re-run after a tiny delay to get actual menu height if direction is "up"
      const timeout = setTimeout(updatePosition, 0);
      return () => clearTimeout(timeout);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!(event.target instanceof Node)) return;
      if (dropdownRef.current && !dropdownRef.current.contains(event.target) && 
          buttonRef.current && !buttonRef.current.contains(event.target) &&
          menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    
    const handleScroll = (e) => {
        if (isOpen && menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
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

  const selectedOption = options.find(o => {
    if (typeof o.value === 'number' && typeof value === 'number') {
      return Math.abs(o.value - value) < 0.1;
    }
    return o.value === value;
  });

  return (
    <div className={`flex ${horizontal ? 'flex-row items-center gap-3' : 'flex-col gap-1'} w-full`} ref={dropdownRef}>
      {label && <label className={`text-[11px] font-medium text-gray-600 whitespace-nowrap ${horizontal ? 'w-[80px]' : ''}`}>{label}</label>}
      <button
        type="button"
        ref={buttonRef}
        style={{ width: horizontal ? 'calc(100% - 92px)' : '100%', ...buttonStyle }}
        disabled={disabled}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
        className={`
          flex items-center justify-between gap-1 px-2 py-1 text-sm
          text-gray-700 hover:bg-gray-100/50
          rounded transition-colors border border-transparent
          ${isOpen ? 'bg-gray-100/50' : ''}
          ${disabled ? 'opacity-60 cursor-not-allowed hover:bg-transparent' : ''}
          ${buttonClassName}
        `}
      >
        <div className="flex items-center gap-2 truncate">
            {Icon && <Icon size={14} className="text-gray-600 flex-shrink-0" />}
            {selectedOption ? (
              <>
                {selectedOption.color && <div className="w-3.5 h-3.5 rounded-sm border border-black/10 flex-shrink-0" style={{ backgroundColor: selectedOption.color }}></div>}
                {selectedOption.icon && <selectedOption.icon size={14} className="flex-shrink-0" />}
                <span className="truncate">{selectedOption.label}</span>
              </>
            ) : <span className="text-gray-400">{placeholder}</span>}
        </div>
        <ChevronDown 
          size={12} 
          className={`text-gray-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} 
        />
      </button>
      
      {isOpen && createPortal(
        <>
          <style>{`
            .animate-fade-in-down {
              animation: fadeInDown 0.15s ease-out;
            }
            .animate-fade-in-up {
              animation: fadeInUp 0.15s ease-out;
            }
            @keyframes fadeInDown {
              from { opacity: 0; transform: translateY(-4px); }
              to { opacity: 1; transform: translateY(0); }
            }
            @keyframes fadeInUp {
              from { opacity: 0; transform: translateY(4px); }
              to { opacity: 1; transform: translateY(0); }
            }
            .custom-dropdown-scrollbar::-webkit-scrollbar {
              width: 5px;
            }
            .custom-dropdown-scrollbar::-webkit-scrollbar-track {
              background: transparent;
            }
            .custom-dropdown-scrollbar::-webkit-scrollbar-thumb {
              background: #E5E7EB;
              border-radius: 10px;
            }
            .custom-dropdown-scrollbar::-webkit-scrollbar-thumb:hover {
              background: #D1D5DB;
            }
          `}</style>
          <div 
            ref={menuRef}
            onWheel={(e) => e.stopPropagation()}
            className={`fixed z-[10050] bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden ${position.up ? 'animate-fade-in-up mb-1' : 'animate-fade-in-down mt-1'} overflow-y-auto custom-dropdown-scrollbar py-1`}
            style={{ 
                top: `${position.top}px`, 
                left: `${position.left}px`, 
                width: `${position.width}px`,
                maxHeight: position.maxHeight
            }}
          >
          {options.map((option, index) => {
            const isChecked = (typeof option.value === 'number' && typeof value === 'number') 
              ? Math.abs(option.value - value) < 0.1
              : option.value === value;

            return (
              <button
                type="button"
                key={index}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!option.disabled) {
                    onChange(option.value);
                    setIsOpen(false);
                  }
                }}
                className={`
                  w-full px-3 py-2 text-left flex justify-between items-center transition-colors text-sm
                  ${isChecked ? 'font-medium' : 'text-gray-700 hover:bg-gray-100'}
                  ${itemClassName}
                `}
                style={isChecked ? { backgroundColor: `${brand.accent}1A`, color: brand.accent } : undefined}
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  {option.color ? (
                    <div className="w-3.5 h-3.5 rounded-sm border border-black/10" style={{ backgroundColor: option.color }}></div>
                  ) : option.icon ? (
                    <option.icon size={14} />
                  ) : null}
                  <span className="truncate">{option.label}</span>
                </div>
                {isChecked && <Check size={14} />}
              </button>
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
