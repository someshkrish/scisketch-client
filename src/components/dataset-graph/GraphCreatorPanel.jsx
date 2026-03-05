import React, { useRef } from 'react';
import { FiChevronDown } from "react-icons/fi";
import CustomDropdown from "../../ui/CustomDropdown";
import MultiSelectDropdown from "../../ui/MultiSelectDropdown";
import { CHART_CATEGORIES, flattenChartTypes, getSelectedCategory } from "../../utils/chartConstants";
import { brand } from '../../theme/colors';

const GraphCreatorPanel = ({
    selectedGraphType,
    setSelectedGraphType,
    isGraphDropdownOpen,
    setIsGraphDropdownOpen,
    graphConfig,
    setGraphConfig,
    handleCreateGraph,
    getColumnsByType,
    activeDatasetIndex,
    datasets
}) => {
    
    // Helper to get columns for matrix chart options
    const getMainDatasetColumns = () => {
        return Object.keys(datasets[activeDatasetIndex]?.data[0] || {}).map(col => ({ value: col, label: col }));
    };

    return (
        <div className={`w-80 h-full bg-[${brand.secondary}] rounded-tl-[20px] shadow-sm border border-gray-200 p-4 flex flex-col overflow-y-auto`}>
          <div className={`text-[${brand.primary}] font-semibold text-lg text-center mb-4`}>Create Graph</div>
          
          <div className="relative mb-4">
            <button 
              onClick={(e) => { e.stopPropagation(); setIsGraphDropdownOpen(!isGraphDropdownOpen); }}
              className={`w-full bg-white border rounded-md pl-3 pr-10 py-2 text-sm text-left focus:outline-none focus:ring-1 focus:ring-[${brand.primary}] font-medium transition-colors ${selectedGraphType || isGraphDropdownOpen ? `border-[${brand.primary}]` : `border-[${brand.border}]`} ${selectedGraphType ? `text-[${brand.primary}]` : 'text-gray-400'}`}
            >
              {selectedGraphType ? flattenChartTypes().find(t => t.value === selectedGraphType)?.label : "Select Chart Type"}
            </button>
            <div className={`absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-[${brand.primary}]`}>
              <FiChevronDown size={16} className={`transition-transform duration-200 ${isGraphDropdownOpen ? 'rotate-180' : ''}`} />
            </div>
            
            {isGraphDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsGraphDropdownOpen(false)}></div>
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
                <div className={`absolute z-50 w-full mt-1 bg-white border border-[${brand.border}] rounded-md shadow-md overflow-hidden animate-fade-in-down max-h-60 overflow-y-auto custom-scrollbar`}>
                    {Object.entries(CHART_CATEGORIES).map(([key, category]) => (
                        <div key={key}>
                            <div className="px-3 py-1.5 text-xs font-semibold text-gray-400 bg-gray-50 uppercase tracking-wider">
                                {category.label}
                            </div>
                            {category.types.map((type) => (
                                <div
                                    key={type.value}
                                    onClick={() => {
                                        setSelectedGraphType(type.value);
                                        setGraphConfig({ xAxis: "", yAxis: "", grouping: "", sample: "", category: "", value: "" }); // Reset config
                                        setIsGraphDropdownOpen(false);
                                    }}
                                    className={`px-3 py-2 text-sm text-[${brand.primary}] hover:bg-[${brand.secondary}] cursor-pointer transition-colors pl-5`}
                                >
                                    {type.label}
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
              </>
            )}
          </div>

          {/* Graph Configuration Options */}
          {selectedGraphType && (
            <div className="flex flex-col gap-3 animate-fade-in-up">
                
                {getSelectedCategory(selectedGraphType) === 'categorical' && (
                    <>
                        <CustomDropdown
                            label="X-Axis (Category)"
                            value={graphConfig.xAxis}
                            onChange={(val) => setGraphConfig({...graphConfig, xAxis: val})}
                            placeholder="Select Category Column"
                            options={getColumnsByType('categorical').map(col => ({ value: col, label: col }))}
                        />
                        <CustomDropdown
                            label="Y-Axis (Continuous)"
                            value={graphConfig.yAxis}
                            onChange={(val) => setGraphConfig({...graphConfig, yAxis: val})}
                            placeholder="Select Value Column"
                            options={getColumnsByType('continuous').map(col => ({ value: col, label: col }))}
                        />
                        <CustomDropdown
                            label="Grouping (Optional)"
                            value={graphConfig.grouping}
                            onChange={(val) => setGraphConfig({...graphConfig, grouping: val})}
                            placeholder="None"
                            options={getColumnsByType('categorical').map(col => ({ value: col, label: col }))}
                        />
                        <CustomDropdown
                            label="Sample (Optional)"
                            value={graphConfig.sample}
                            onChange={(val) => setGraphConfig({...graphConfig, sample: val})}
                            placeholder="None"
                            options={getColumnsByType('categorical').map(col => ({ value: col, label: col }))}
                        />
                    </>
                )}

                {getSelectedCategory(selectedGraphType) === 'continuous' && (
                    <>
                        <CustomDropdown
                            label="X-Axis (Continuous)"
                            value={graphConfig.xAxis}
                            onChange={(val) => setGraphConfig({...graphConfig, xAxis: val})}
                            placeholder="Select Value Column"
                            options={getColumnsByType('continuous').map(col => ({ 
                                value: col, 
                                label: col + (col === graphConfig.yAxis ? ' (Selected in Y)' : ''),
                                disabled: col === graphConfig.yAxis 
                            }))}
                        />
                        <CustomDropdown
                            label="Y-Axis (Continuous)"
                            value={graphConfig.yAxis}
                            onChange={(val) => setGraphConfig({...graphConfig, yAxis: val})}
                            placeholder="Select Value Column"
                            options={getColumnsByType('continuous').map(col => ({ 
                                value: col, 
                                label: col + (col === graphConfig.xAxis ? ' (Selected in X)' : ''),
                                disabled: col === graphConfig.xAxis 
                            }))}
                        />
                        <CustomDropdown
                            label="Grouping (Optional)"
                            value={graphConfig.grouping}
                            onChange={(val) => setGraphConfig({...graphConfig, grouping: val})}
                            placeholder="None"
                            options={getColumnsByType('categorical').map(col => ({ value: col, label: col }))}
                        />
                        <CustomDropdown
                            label="Sample (Optional)"
                            value={graphConfig.sample}
                            onChange={(val) => setGraphConfig({...graphConfig, sample: val})}
                            placeholder="None"
                            options={getColumnsByType('categorical').map(col => ({ value: col, label: col }))}
                        />
                    </>
                )}
                
                {getSelectedCategory(selectedGraphType) === 'matrix' && (
                    <>
                        <div className="flex items-center gap-2 mb-2 bg-gray-50 p-2 rounded border border-gray-200">
                            <label className={`text-xs font-semibold text-[${brand.primary}]`}>Data Layout:</label>
                            <button
                                onClick={() => setGraphConfig({ ...graphConfig, dataLayout: 'long' })}
                                className={`px-2 py-1 text-xs rounded transition-colors ${graphConfig.dataLayout === 'long' ? `bg-[${brand.primary}] text-white` : 'bg-white text-gray-600 border'}`}
                            >
                                XYZ (Tidy)
                            </button>
                            <button
                                onClick={() => setGraphConfig({ ...graphConfig, dataLayout: 'wide' })}
                                className={`px-2 py-1 text-xs rounded transition-colors ${graphConfig.dataLayout === 'wide' ? `bg-[${brand.primary}] text-white` : 'bg-white text-gray-600 border'}`}
                            >
                                Matrix Table
                            </button>
                        </div>

                        {graphConfig.dataLayout === 'long' ? (
                            <>
                                <CustomDropdown
                                    label="X-Axis (Column)"
                                    value={graphConfig.xAxis}
                                    onChange={(val) => setGraphConfig({...graphConfig, xAxis: val})}
                                    placeholder="Select X Axis"
                                    options={getMainDatasetColumns()}
                                />
                                <CustomDropdown
                                    label="Y-Axis (Row)"
                                    value={graphConfig.yAxis}
                                    onChange={(val) => setGraphConfig({...graphConfig, yAxis: val})}
                                    placeholder="Select Y Axis"
                                    options={getMainDatasetColumns()}
                                />
                                <CustomDropdown
                                    label="Value (Intensity)"
                                    value={graphConfig.value}
                                    onChange={(val) => setGraphConfig({...graphConfig, value: val})}
                                    placeholder="Select Value"
                                    options={getColumnsByType('continuous').map(col => ({ value: col, label: col }))}
                                />
                            </>
                        ) : (
                            <>
                                <CustomDropdown
                                    label="Row Labels (Y-Axis)"
                                    value={graphConfig.rowLabel}
                                    onChange={(val) => setGraphConfig({...graphConfig, rowLabel: val})}
                                    placeholder="Select Row Names Column"
                                    options={getMainDatasetColumns()}
                                />
                                <MultiSelectDropdown
                                    label="Data Columns (X-Axis)"
                                    value={graphConfig.dataColumns}
                                    onChange={(val) => setGraphConfig({...graphConfig, dataColumns: val})}
                                    placeholder="Select Data Columns"
                                    options={getColumnsByType('continuous').map(col => ({ value: col, label: col }))}
                                />
                            </>
                        )}
                        
                        <CustomDropdown
                            label="Grouping (Optional)"
                            value={graphConfig.grouping}
                            onChange={(val) => setGraphConfig({...graphConfig, grouping: val})}
                            placeholder="None"
                            options={getColumnsByType('categorical').map(col => ({ value: col, label: col }))}
                        />
                    </>
                )}

                {getSelectedCategory(selectedGraphType) === 'other' && (
                    <>
                        <CustomDropdown
                            label="Category Field"
                            value={graphConfig.category}
                            onChange={(val) => setGraphConfig({...graphConfig, category: val})}
                            placeholder="Select Category"
                            options={getColumnsByType('categorical').map(col => ({ value: col, label: col }))}
                        />
                        <CustomDropdown
                            label="Value Field"
                            value={graphConfig.value}
                            onChange={(val) => setGraphConfig({...graphConfig, value: val})}
                            placeholder="Select Value"
                            options={getColumnsByType('continuous').map(col => ({ value: col, label: col }))}
                        />
                    </>
                )}

                <button 
                  onClick={handleCreateGraph}
                  className={`mt-4 w-full bg-[${brand.primary}] text-white rounded-md py-2 text-sm font-semibold shadow-md hover:bg-[${brand.primaryHover}] transition-colors`}
                >
                  Generate Graph
                </button>
            </div>
          )}
        </div>
    );
};

export default GraphCreatorPanel;
