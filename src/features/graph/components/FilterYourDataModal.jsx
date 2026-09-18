import React, { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, Check, ChevronDown, Search } from 'lucide-react';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { useI18n } from '@/features/i18n';

// SciSketch design tokens (matching GraphEditPanel styling)
const T = {
  bg: '#FFFFFF',
  primary: '#2D4A3E',
  primaryHover: '#1f352c',
  accent: '#2F8F6A',
  border: '#E5E7EB',
  textMain: '#1F2937',
  textMuted: '#4B5563',
  textHint: '#9CA3AF',
  surface: '#E8F5EF',
  inputBg: '#F9FAFB',
  font: "'Inter', system-ui, -apple-system, sans-serif",
};

/**
 * Custom MultiSelectDropdown using react-dom portal for viewport-relative rendering.
 * Avoids any z-index/overflow clipping issues inside the modal.
 */
const MultiSelectDropdown = ({
  column,
  parentData,
  selectedValues,
  onChange,
}) => {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: "240px" });
  
  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  // Compute unique values for this column from the parent sheet data
  const uniqueValues = useMemo(() => {
    if (!column || !parentData) return [];
    const vals = parentData
      .map(row => row[column])
      .filter(v => v !== undefined && v !== null);
    return Array.from(new Set(vals.map(String))).sort();
  }, [column, parentData]);

  // Filter unique values based on search query
  const filteredUniqueValues = useMemo(() => {
    if (!searchQuery) return uniqueValues;
    const query = searchQuery.toLowerCase();
    return uniqueValues.filter(val => val.toLowerCase().includes(query));
  }, [uniqueValues, searchQuery]);

  const isAllSelected = selectedValues.length === 0 || selectedValues.length === uniqueValues.length;

  const updatePosition = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const safetyMargin = 20;
      
      const availableBelow = viewportHeight - rect.bottom - safetyMargin;
      const maxHeight = Math.min(240, availableBelow);
      const top = rect.bottom + window.scrollY;
      const left = rect.left + window.scrollX;

      setPosition({
        top,
        left,
        width: rect.width,
        maxHeight: `${maxHeight}px`
      });
    }
  };

  useLayoutEffect(() => {
    if (isOpen) {
      updatePosition();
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

  const handleToggleValue = (val) => {
    if (isAllSelected) {
      // If currently all selected, unchecking this value leaves everything else selected
      const nextSelected = uniqueValues.filter(v => v !== val);
      onChange(nextSelected);
    } else {
      if (selectedValues.includes(val)) {
        // Prevent unchecking the last item to avoid 0 selected rows if they want to filter
        if (selectedValues.length === 1) {
          return;
        }
        const nextSelected = selectedValues.filter(v => v !== val);
        onChange(nextSelected.length === uniqueValues.length ? [] : nextSelected);
      } else {
        const nextSelected = [...selectedValues, val];
        onChange(nextSelected.length === uniqueValues.length ? [] : nextSelected);
      }
    }
  };

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      // Toggle to only the first value (so selection doesn't revert to All)
      if (uniqueValues.length > 0) {
        onChange([uniqueValues[0]]);
      }
    } else {
      // Toggle to All
      onChange([]);
    }
  };

  const displayLabel = useMemo(() => {
    if (!column) return t('graph.filterModal.selectColumnFirst');
    if (isAllSelected) return t('graph.filterModal.allValues');
    if (selectedValues.length === 1) return selectedValues[0];
    return t('graph.filterModal.countSelected', { count: selectedValues.length });
  }, [column, selectedValues, isAllSelected, t]);

  return (
    <div className="w-full flex flex-col gap-1" ref={dropdownRef}>
      <button
        ref={buttonRef}
        disabled={!column}
        onClick={() => setIsOpen(!isOpen)}
        className={`
          w-full flex items-center justify-between gap-1 px-3 py-1.5 text-sm
          text-gray-700 hover:bg-gray-100/50 bg-[#F9FAFB]
          rounded-lg transition-colors border border-gray-200
          disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent
          ${isOpen ? 'border-[#2F8F6A] ring-2 ring-[#2F8F6A]/10' : ''}
        `}
      >
        <span className={`truncate ${!column ? 'text-gray-400' : 'text-gray-700 font-medium'}`}>
          {displayLabel}
        </span>
        <ChevronDown 
          size={14} 
          className={`text-gray-500 transition-transform duration-200 flex-shrink-0 ${isOpen ? 'rotate-180' : ''}`} 
        />
      </button>

      {isOpen && createPortal(
        <>
          <style>{`
            .custom-multiselect-scrollbar::-webkit-scrollbar {
              width: 5px;
            }
            .custom-multiselect-scrollbar::-webkit-scrollbar-track {
              background: transparent;
            }
            .custom-multiselect-scrollbar::-webkit-scrollbar-thumb {
              background: #E5E7EB;
              border-radius: 10px;
            }
            .custom-multiselect-scrollbar::-webkit-scrollbar-thumb:hover {
              background: #D1D5DB;
            }
          `}</style>
          <div 
            ref={menuRef}
            onWheel={(e) => e.stopPropagation()}
            className="fixed z-[9999] bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden mt-1 flex flex-col"
            style={{ 
              top: `${position.top}px`, 
              left: `${position.left}px`, 
              width: `${position.width}px`,
              maxHeight: position.maxHeight
            }}
          >
            {/* Search input (if there are more than 5 unique values) */}
            {uniqueValues.length > 5 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 border-b border-gray-100 bg-[#F9FAFB] shrink-0">
                <Search size={12} className="text-gray-400" />
                <input
                  type="text"
                  placeholder={t('graph.filterModal.searchValuesPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs bg-transparent border-none outline-none text-gray-700 placeholder-gray-400 py-0.5"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="text-gray-400 hover:text-gray-600">
                    <X size={12} />
                  </button>
                )}
              </div>
            )}

            {/* Dropdown Options List */}
            <div className="overflow-y-auto custom-multiselect-scrollbar py-1 flex-1">
              {/* Select All Toggle */}
              {uniqueValues.length > 0 && !searchQuery && (
                <button
                  onClick={handleToggleSelectAll}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-gray-50 transition-colors text-xs font-semibold text-gray-600 border-b border-gray-100"
                >
                  <div className={`w-3.5 h-3.5 border rounded flex items-center justify-center transition-all ${isAllSelected ? 'bg-[#2F8F6A] border-[#2F8F6A]' : 'border-gray-300 bg-white'}`}>
                    {isAllSelected && <Check size={10} className="text-white stroke-[3px]" />}
                  </div>
                  <span>{t('graph.filterModal.selectAll')}</span>
                </button>
              )}

              {/* Unique Values */}
              {filteredUniqueValues.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-gray-400">
                  {t('graph.filterModal.noValuesFound')}
                </div>
              ) : (
                filteredUniqueValues.map((val, index) => {
                  const isChecked = isAllSelected || selectedValues.includes(val);
                  return (
                    <button
                      key={index}
                      onClick={() => handleToggleValue(val)}
                      className={`
                        w-full px-3 py-1.5 text-left flex items-center gap-2 transition-colors text-xs
                        ${isChecked ? 'bg-[#E8F5EF]/40 text-[#2D4A3E] font-medium' : 'text-gray-700 hover:bg-gray-50'}
                      `}
                    >
                      <div className={`w-3.5 h-3.5 border rounded flex items-center justify-center transition-all ${isChecked ? 'bg-[#2F8F6A] border-[#2F8F6A]' : 'border-gray-300 bg-white'}`}>
                        {isChecked && <Check size={10} className="text-white stroke-[3px]" />}
                      </div>
                      <span className="truncate">{val === "" ? t('graph.filterModal.blankValue') : val}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
};

export default function FilterYourDataModal({
  isOpen,
  onClose,
  columns,
  parentData,
  initialFilters = [],
  onApply
}) {
  const { t } = useI18n();
  const [filters, setFilters] = useState([]);

  // Load initial filters when modal opens
  useEffect(() => {
    if (isOpen) {
      setFilters(JSON.parse(JSON.stringify(initialFilters)));
    }
  }, [isOpen, initialFilters]);

  if (!isOpen) return null;

  const handleAddFilter = () => {
    setFilters([
      ...filters,
      {
        id: `filter_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        column: columns[0] || '',
        selectedValues: []
      }
    ]);
  };

  const handleDeleteFilter = (id) => {
    setFilters(filters.filter(f => f.id !== id));
  };

  const handleColumnChange = (id, column) => {
    setFilters(filters.map(f => f.id === id ? { ...f, column, selectedValues: [] } : f));
  };

  const handleValuesChange = (id, selectedValues) => {
    setFilters(filters.map(f => f.id === id ? { ...f, selectedValues } : f));
  };

  const handleClearAll = () => {
    setFilters([]);
  };

  const handleApply = () => {
    // Filter out rows that have empty columns
    const activeFilters = filters.filter(f => f.column);
    onApply(activeFilters);
  };

  return createPortal(
    <div className="fixed inset-0 z-[999] flex items-center justify-center">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-300"
        onClick={onClose}
      />
      
      {/* Modal Content */}
      <div 
        className="relative bg-white rounded-2xl shadow-2xl border border-gray-100 flex flex-col w-[540px] max-h-[85vh] overflow-hidden transition-all duration-300 transform scale-100 font-sans"
        style={{ fontFamily: T.font }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-gray-800 tracking-wide">{t('graph.filterModal.title')}</h2>
            {filters.length > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-bold bg-[#E8F5EF] text-[#2F8F6A] rounded-full">
                {t('graph.filterModal.filterCount', { count: filters.length })}
              </span>
            )}
          </div>

          <div className="flex items-center gap-4">
            {filters.length > 0 && (
              <button
                onClick={handleClearAll}
                className="text-xs font-semibold text-red-500 hover:text-red-700 transition-colors"
              >
                {t('graph.filterModal.clearAll')}
              </button>
            )}
            <button 
              onClick={onClose}
              className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-all"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Filters Rows Container */}
        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-4 min-h-[160px]">
          {filters.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-gray-400">
              <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center mb-3 border border-gray-100">
                <svg className="w-5 h-5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
                </svg>
              </div>
              <p className="text-sm font-medium text-gray-500">{t('graph.filterModal.noFiltersYet')}</p>
              <p className="text-xs text-gray-400 mt-1">{t('graph.filterModal.addFiltersHint')}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              {filters.map((filter, index) => (
                <div key={filter.id} className="flex items-center gap-3.5">
                  {/* Column Dropdown */}
                  <div className="w-[180px] shrink-0">
                    <CustomDropdown
                      options={columns.map(c => ({ label: c, value: c }))}
                      value={filter.column}
                      onChange={(val) => handleColumnChange(filter.id, val)}
                      placeholder={t('graph.filterModal.selectVariablePlaceholder')}
                    />
                  </div>

                  {/* "is" label */}
                  <span className="text-xs text-gray-400 font-semibold uppercase tracking-wider select-none shrink-0 w-4 text-center">
                    {t('graph.filterModal.isLabel')}
                  </span>

                  {/* MultiSelect Dropdown */}
                  <div className="flex-1 min-w-0">
                    <MultiSelectDropdown
                      column={filter.column}
                      parentData={parentData}
                      selectedValues={filter.selectedValues}
                      onChange={(vals) => handleValuesChange(filter.id, vals)}
                    />
                  </div>

                  {/* Delete Button */}
                  <button
                    onClick={() => handleDeleteFilter(filter.id)}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                    title={t('graph.filterModal.removeFilter')}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-[#FAFAFA] flex items-center justify-between shrink-0">
          <button
            onClick={handleAddFilter}
            className="flex items-center gap-1.5 text-xs font-bold text-[#2D4A3E] hover:text-[#1f352c] px-3 py-1.5 rounded-lg border border-gray-200 bg-white shadow-sm hover:bg-gray-50 transition-all"
          >
            <Plus size={14} className="stroke-[3px]" />
            <span>{t('graph.filterModal.addFilter')}</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:text-gray-800 transition-colors"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleApply}
              className="px-5 py-2 text-xs font-bold text-white bg-[#2D4A3E] hover:bg-[#1f352c] rounded-xl shadow-[0_4px_12px_rgba(45,74,62,0.15)] hover:translate-y-[-1px] transition-all"
            >
              {t('graph.filterModal.applyFilters')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
