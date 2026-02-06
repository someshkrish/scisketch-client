import { useState, useEffect, useRef } from "react";
import { FiChevronDown } from "react-icons/fi";

const CustomDropdown = ({ label, options, value, onChange, placeholder = "Select..." }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="flex flex-col gap-1 w-full relative" ref={dropdownRef}>
      {label && <label className="text-xs font-semibold text-[#2D4A3E]">{label}</label>}
      <button
        onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }}
        className={`w-full bg-white border rounded text-xs px-2 py-1.5 text-left focus:outline-none focus:ring-1 focus:ring-[#2D4A3E] font-medium transition-colors flex justify-between items-center ${value || isOpen ? 'border-[#2D4A3E]' : 'border-[#D1D5D0]'} ${value ? 'text-[#2D4A3E]' : 'text-gray-400'}`}
      >
        <span className="truncate">{options.find(o => o.value === value)?.label || placeholder}</span>
        <FiChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      
      {isOpen && (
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
              background: #D1D5D0;
              border-radius: 4px;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb:hover {
              background: #2D4A3E;
            }
          `}</style>
          <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border border-[#D1D5D0] rounded shadow-md overflow-hidden animate-fade-in-down max-h-48 overflow-y-auto w-full custom-scrollbar">
            <div 
                onClick={() => { onChange(""); setIsOpen(false); }}
                className={`px-3 py-2 text-xs text-gray-400 hover:bg-[#EFF1E9] cursor-pointer transition-colors border-b border-gray-100 italic`}
            >
                {placeholder}
            </div>
            {options.map((option) => (
            <div
                key={option.value}
                onClick={(e) => {
                    e.stopPropagation();
                    if (!option.disabled) {
                        onChange(option.value);
                        setIsOpen(false);
                    }
                }}
                className={`px-3 py-2 text-xs text-[#2D4A3E] hover:bg-[#EFF1E9] cursor-pointer transition-colors flex justify-between items-center ${option.disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : ''} ${value === option.value ? 'bg-[#EFF1E9] font-medium' : ''}`}
            >
                {option.label}
                {option.subLabel && <span className="text-[10px] text-gray-500">{option.subLabel}</span>}
            </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default CustomDropdown;
