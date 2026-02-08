import { useState, useEffect, useRef } from "react";
import { FiChevronDown } from "react-icons/fi";

const MultiSelectDropdown = ({ label, options, value = [], onChange, placeholder = "Select..." }) => {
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

  const handleToggle = (optionValue) => {
    const newValue = value.includes(optionValue)
      ? value.filter(v => v !== optionValue)
      : [...value, optionValue];
    onChange(newValue);
  };

  const handleSelectAll = () => {
    if (value.length === options.length) {
      onChange([]);
    } else {
      onChange(options.map(o => o.value));
    }
  };

  return (
    <div className="flex flex-col gap-1 w-full relative" ref={dropdownRef}>
      {label && <label className="text-xs font-semibold text-[#2D4A3E]">{label}</label>}
      <button
        onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }}
        className={`w-full bg-white border rounded text-xs px-2 py-1.5 text-left focus:outline-none focus:ring-1 focus:ring-[#2D4A3E] font-medium transition-colors flex justify-between items-center ${value.length > 0 || isOpen ? 'border-[#2D4A3E]' : 'border-[#D1D5D0]'} ${value.length > 0 ? 'text-[#2D4A3E]' : 'text-gray-400'}`}
      >
        <span className="truncate">
          {value.length === 0 
            ? placeholder 
            : `${value.length} selected`}
        </span>
        <FiChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      
      {isOpen && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border border-[#D1D5D0] rounded shadow-md overflow-hidden animate-fade-in-down max-h-48 overflow-y-auto w-full custom-scrollbar">
            <div 
                onClick={handleSelectAll}
                className="px-3 py-2 text-xs font-semibold text-[#2D4A3E] hover:bg-[#EFF1E9] cursor-pointer border-b border-gray-100 flex items-center gap-2"
            >
                <div className={`w-3 h-3 border rounded flex items-center justify-center ${value.length === options.length ? 'bg-[#2D4A3E] border-[#2D4A3E]' : 'border-gray-300'}`}>
                    {value.length === options.length && <div className="w-1.5 h-1.5 bg-white rounded-sm" />}
                </div>
                Select All
            </div>
            {options.map((option) => {
              const isSelected = value.includes(option.value);
              return (
                <div
                    key={option.value}
                    onClick={(e) => {
                        e.stopPropagation();
                        handleToggle(option.value);
                    }}
                    className={`px-3 py-2 text-xs text-[#2D4A3E] hover:bg-[#EFF1E9] cursor-pointer transition-colors flex justify-between items-center ${isSelected ? 'bg-[#EFF1E9] font-medium' : ''}`}
                >
                    <span className="truncate flex-1">{option.label}</span>
                    {isSelected && <div className="w-1.5 h-1.5 bg-[#2D4A3E] rounded-full flex-shrink-0 ml-2" />}
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
};

export default MultiSelectDropdown;
