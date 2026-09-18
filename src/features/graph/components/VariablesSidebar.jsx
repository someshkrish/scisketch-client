import React from 'react';
import { MdOutlineRemoveRedEye, MdAdd } from 'react-icons/md';
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

const VariablesSidebar = ({
  columns = [],
  onRedetect,
  onAddVariable,
  showVariables = true,
  onHide,
}) => {
  const { t } = useI18n();
  // Simple deterministic color map for variables
  const colors = [
    '#3B82F6', // blue
    '#EF4444', // red
    '#10B981', // green
    '#8B5CF6', // purple
    '#F59E0B', // orange
    '#06B6D4', // cyan
  ];

  return (
    <div className={`absolute top-0 bottom-0 w-[240px] bg-white rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.04)] border border-gray-100 flex flex-col overflow-hidden z-10 transition-all duration-300 ease-in-out ${showVariables ? 'left-0 opacity-100' : '-left-[260px] opacity-0 pointer-events-none'}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-3">
        <h2 className="text-base font-bold text-gray-800">{t('graph.variables.title')}</h2>
        <button
          onClick={onHide}
          className="text-gray-400 hover:text-gray-600 transition-colors"
          title={t('graph.variables.hideTooltip')}
        >
          <MdOutlineRemoveRedEye size={18} />
        </button>
      </div>

      {/* Actions */}
      <div className="px-4 pb-4 flex items-center gap-2">
        <button 
          onClick={onAddVariable}
          className="w-8 h-8 rounded-lg flex items-center justify-center border border-gray-200 hover:bg-gray-50 text-gray-600 transition-colors"
        >
          <MdAdd size={18} />
        </button>
        <button 
          onClick={onRedetect}
          className="flex-1 h-8 rounded-lg text-sm font-semibold text-white transition-colors flex items-center justify-center"
          style={{ background: brand.primary }}
          onMouseEnter={(e) => e.currentTarget.style.background = '#1f352c'}
          onMouseLeave={(e) => e.currentTarget.style.background = brand.primary}
        >
          {t('graph.variables.redetect')}
        </button>
      </div>

      {/* Variables List */}
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {columns.map((col, idx) => (
          <div 
            key={idx}
            className="flex items-center justify-between p-3 mb-1 rounded-xl hover:bg-gray-50 cursor-pointer border border-transparent hover:border-gray-100 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div 
                className="w-2.5 h-2.5 rounded-full" 
                style={{ backgroundColor: colors[idx % colors.length] }}
              />
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-gray-700">{col}</span>
                {/* Placeholder for variable type/range */}
                <span className="text-[10px] text-gray-400 mt-0.5">{t('graph.variables.numericText')}</span>
              </div>
            </div>
            <div className="text-gray-300 group-hover:text-gray-500 transition-colors">
              <svg width="12" height="8" viewBox="0 0 12 8" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M1 1.5L6 6.5L11 1.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          </div>
        ))}
        {columns.length === 0 && (
          <div className="text-center text-gray-400 text-sm mt-8 px-4">
            {t('graph.variables.empty')}
          </div>
        )}
      </div>
    </div>
  );
};

export default VariablesSidebar;
