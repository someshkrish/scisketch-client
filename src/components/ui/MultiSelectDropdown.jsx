import { useState, useEffect, useRef } from "react";
import { FiChevronDown } from "react-icons/fi";
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

const MultiSelectDropdown = ({ label, options, value = [], onChange, placeholder }) => {
  const { t } = useI18n();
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
    <div className="flex flex-col gap-1 w-full relative" ref={dropdownRef} style={{ "--ms-primary": brand.primary, "--ms-secondary": brand.secondary, "--ms-border": brand.border }}>
      {label && <label className={`text-xs font-semibold text-[color:var(--ms-primary)]`}>{label}</label>}
      <button
        onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }}
        className={`w-full bg-white border rounded text-xs px-2 py-1.5 text-left focus:outline-none focus:ring-1 focus:ring-[color:var(--ms-primary)] font-medium transition-colors flex justify-between items-center ${value.length > 0 || isOpen ? `border-[color:var(--ms-primary)]` : `border-[color:var(--ms-border)]`} ${value.length > 0 ? `text-[color:var(--ms-primary)]` : 'text-gray-400'}`}
      >
        <span className="truncate">
          {value.length === 0 
            ? (placeholder ?? t('graph.editPanel.selectPlaceholder'))
            : t('graph.filterModal.countSelected', { count: value.length })}
        </span>
        <FiChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      
      {isOpen && (
        <div className={`absolute top-full left-0 right-0 z-50 mt-1 bg-white border border-[color:var(--ms-border)] rounded shadow-md overflow-hidden animate-fade-in-down max-h-48 overflow-y-auto w-full custom-scrollbar`}>
            <div 
                onClick={handleSelectAll}
                className={`px-3 py-2 text-xs font-semibold text-[color:var(--ms-primary)] hover:bg-[color:var(--ms-secondary)] cursor-pointer border-b border-gray-100 flex items-center gap-2`}
            >
                <div className={`w-3 h-3 border rounded flex items-center justify-center ${value.length === options.length ? `bg-[color:var(--ms-primary)] border-[color:var(--ms-primary)]` : 'border-gray-300'}`}>
                    {value.length === options.length && <div className="w-1.5 h-1.5 bg-white rounded-sm" />}
                </div>
                {t('graph.filterModal.selectAll')}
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
                    className={`px-3 py-2 text-xs text-[color:var(--ms-primary)] hover:bg-[color:var(--ms-secondary)] cursor-pointer transition-colors flex justify-between items-center ${isSelected ? `bg-[color:var(--ms-secondary)] font-medium` : ''}`}
                >
                    <span className="truncate flex-1">{option.label}</span>
                    {isSelected && <div className={`w-1.5 h-1.5 bg-[color:var(--ms-primary)] rounded-full flex-shrink-0 ml-2`} />}
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
};

export default MultiSelectDropdown;
