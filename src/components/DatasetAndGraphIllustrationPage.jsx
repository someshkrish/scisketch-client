import { useState, useEffect, useRef } from "react";
import KebabMenu from "./KebabMenu";
import TopNav from "./TopBar";
import { HiDatabase } from "react-icons/hi";
import { MdOutlineAutoGraph, MdTableChart, MdContentCopy, MdEdit, MdDelete } from "react-icons/md";
import { BsFileEarmarkBarGraphFill } from "react-icons/bs";
import { FiChevronDown, FiChevronRight, FiChevronsLeft, FiChevronsRight, FiPlus } from "react-icons/fi";
import { useLocation } from "react-router-dom";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import Plot from 'react-plotly.js';

// Colors (Sage Green Theme)
const THEME = {
  panelBg: "bg-[#EFF1E9]",    // Sage Green Panel
  surface: "bg-white",        // White cards
  textMain: "text-[#2D4A3E]", // Lighter Dark Jungle Green
  textMuted: "text-[#2D4A3E]",// Lighter Dark Jungle Green (more visible)
  line: "border-[#D1D5D0]"    // Guide line color
};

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

const DatasetAndGraphIllustrationPage = () => {
  const location = useLocation();
  const [datasets, setDatasets] = useState(location.state?.datasets || []);
  const [viewMode, setViewMode] = useState('table'); // 'table' or 'graph'
  const [activeDatasetIndex, setActiveDatasetIndex] = useState(0);
  const [activeItem, setActiveItem] = useState(null);
  const [currentGraph, setCurrentGraph] = useState(null);
  const [isGraphDropdownOpen, setIsGraphDropdownOpen] = useState(false);
  const [selectedGraphType, setSelectedGraphType] = useState("");
  const [graphConfig, setGraphConfig] = useState({
      xAxis: "",
      yAxis: "",
      grouping: "",
      sample: "",
      category: "",
      value: "",
      dataLayout: "long", // 'long' (XYZ) or 'wide' (Matrix)
      rowLabel: "",
      dataColumns: []
  });

  const CHART_CATEGORIES = {
      categorical: {
          label: "Categorical Graph",
          types: [
              { value: "column", label: "Column Chart" },
              { value: "bar", label: "Bar Chart" },
              { value: "violin", label: "Violin Plot" },
              { value: "mean_point", label: "Mean/Median Point" },
              { value: "mean_line", label: "Mean/Median Line" }
          ],
          requires: ["xAxis", "yAxis"] // Basic requirements, grouping/sample optional
      },
      continuous: {
          label: "Continuous Graph",
          types: [
              { value: "scatter", label: "Scatter Plot" },
              { value: "dose_response", label: "Dose Response Curve" },
              { value: "line", label: "Line Plot" }
          ],
          requires: ["xAxis", "yAxis"]
      },
      matrix: {
          label: "Matrix (2D)",
          types: [
              { value: "heatmap", label: "Heat Map" },
              { value: "well_plate", label: "Well Plate Heatmap" }
          ],
          requires: ["xAxis", "yAxis", "value"]
      },
      other: {
          label: "Other",
          types: [
              { value: "pie", label: "Pie Chart" },
              { value: "donut", label: "Donut Chart" }
          ],
          requires: ["category", "value"]
      }
  };

  const flattenChartTypes = () => {
      const types = [];
      Object.keys(CHART_CATEGORIES).forEach(key => {
          types.push(...CHART_CATEGORIES[key].types.map(t => ({ ...t, category: key })));
      });
      return types;
  };

  const getSelectedCategory = () => {
      if (!selectedGraphType) return null;
      for (const [key, cat] of Object.entries(CHART_CATEGORIES)) {
          if (cat.types.find(t => t.value === selectedGraphType)) return key;
      }
      return null;
  };

  const getColumnsByType = (desiredType) => {
    if (!datasets[activeDatasetIndex]?.data) return [];
    
    // Get all headers
    const headers = Object.keys(datasets[activeDatasetIndex].data[0] || {});
    return headers.filter(header => {
        // Sample first 20 rows to detect type
        let numCount = 0;
        let totalCount = 0;
        const data = datasets[activeDatasetIndex].data;
        
        for (let i = 0; i < Math.min(data.length, 20); i++) {
            const val = data[i][header];
            if (val !== null && val !== undefined && val !== "") {
                totalCount++;
                if (!isNaN(Number(val))) numCount++;
            }
        }
        
        const isContinuous = totalCount > 0 && (numCount / totalCount) > 0.8;
        return desiredType === 'continuous' ? isContinuous : !isContinuous;
    });
  };

  const handleCreateGraph = () => {
    if (!selectedGraphType || !datasets[activeDatasetIndex]?.data) return;
    
    const activeDataset = datasets[activeDatasetIndex];
    const data = activeDataset.data;
    
    // 1. Identify filtered Columns
    let filteredColumns = [];
    if (graphConfig.dataLayout === 'wide' && ['heatmap', 'well_plate'].includes(selectedGraphType)) {
        if (graphConfig.rowLabel) filteredColumns.push(graphConfig.rowLabel);
        if (graphConfig.dataColumns) filteredColumns.push(...graphConfig.dataColumns);
    } else {
        if (graphConfig.xAxis) filteredColumns.push(graphConfig.xAxis);
        if (graphConfig.yAxis) filteredColumns.push(graphConfig.yAxis);
        if (graphConfig.grouping) filteredColumns.push(graphConfig.grouping);
        if (graphConfig.sample) filteredColumns.push(graphConfig.sample);
        if (graphConfig.category) filteredColumns.push(graphConfig.category);
        if (graphConfig.value) filteredColumns.push(graphConfig.value);
    }
    
    // Deduplicate
    filteredColumns = [...new Set(filteredColumns)];

    if (filteredColumns.length === 0) {
        setNotification("Please select variables for the graph");
        setTimeout(() => setNotification(null), 3000);
        return;
    }

    // 2. Create subdataset data (filtered rows with only selected columns)
    const subDatasetData = data.map(row => {
        const newRow = {};
        filteredColumns.forEach(col => newRow[col] = row[col]);
        return newRow;
    });

    // 3. Prepare Plotly Data
    let plotData = [];
    
    // Modern Palette (Scientific: Blue, Red, Green, Orange, Purple)
    const modernColors = ['#2563EB', '#DC2626', '#16A34A', '#D97706', '#9333EA', '#0891B2'];

    let layout = { 
        title: {
            text: `${selectedGraphType.charAt(0).toUpperCase() + selectedGraphType.slice(1)} Chart`,
            font: { family: 'Inter, system-ui, sans-serif', size: 20, color: '#1e293b' }, // Modern Title
            xref: 'paper', // Center relative to plot area (0-1)
            x: 0.5,
            xanchor: 'center',
            yanchor: 'bottom'
        },
        autosize: true,
        font: { family: 'Inter, system-ui, sans-serif', size: 12, color: '#475569' },
        plot_bgcolor: "white",
        paper_bgcolor: "white",
        margin: { t: 80, l: 80, r: 40, b: 80 },
        legend: {
            x: 1.02, // Just outside top-right
            y: 1,
            xanchor: 'left',
            yanchor: 'top',
            bgcolor: 'rgba(255,255,255,0.8)',
            bordercolor: '#E2E8F0',
            borderwidth: 1
        },
        colorway: modernColors, // Use modern palette
        hoverlabel: { bgcolor: "#FFF", bordercolor: "#E2E8F0", font: { family: 'Inter, system-ui, sans-serif' } },
        images: [], // Placeholder for user-added graphics/logos
        shapes: []  // Placeholder for user-added shapes
    };

    // Scientific Style Axes (Modernized)
    const scientificAxis = {
        showline: true,
        linewidth: 2,
        linecolor: '#334155', // Slate-700 (Softer than pure black)
        mirror: false,        // "L" axis style
        ticks: 'outside',
        tickwidth: 2,
        tickcolor: '#334155',
        showgrid: false,
        zeroline: false,
        title: { font: { size: 14, weight: 'bold' } },
        tickfont: { size: 12 }
    };

    try {
        const hasGrouping = !!graphConfig.grouping && data.length > 0 && (graphConfig.grouping in data[0]);
        // Get unique groups if grouping is enabled, otherwise use a single default group
        const uniqueGroups = hasGrouping 
            ? [...new Set(data.map(d => d[graphConfig.grouping]))].filter(g => g !== undefined && g !== null)
            : ["All Data"];
        
        // Define marker symbols for different groups
        const markerSymbols = ['circle', 'square', 'triangle-up', 'diamond', 'cross', 'x'];

        // Iterate through groups to create traces
        uniqueGroups.forEach((group, index) => {
            // Filter data for this group
            const groupData = hasGrouping 
                ? data.filter(d => d[graphConfig.grouping] === group)
                : data;

            // Common textual info from Sample column if selected
            const hoverText = graphConfig.sample 
                ? groupData.map(d => `${graphConfig.sample}: ${d[graphConfig.sample]}`)
                : undefined;
            
            const traceName = hasGrouping ? String(group) : undefined;
            const markerSymbol = markerSymbols[index % markerSymbols.length];

            if (['bar', 'column'].includes(selectedGraphType)) {
                 const xRaw = groupData.map(d => d[graphConfig.xAxis]);
                 const yRaw = groupData.map(d => d[graphConfig.yAxis]);
                 
                 let x, y, orientation;
                 
                 if (selectedGraphType === 'bar') {
                     // Horizontal Bar: Categories on Y, Values on X
                     x = yRaw;
                     y = xRaw;
                     orientation = 'h';
                 } else {
                     // Vertical Column: Categories on X, Values on Y
                     x = xRaw;
                     y = yRaw;
                     orientation = 'v';
                 }

                 plotData.push({
                     x, y, 
                     name: traceName,
                     type: 'bar',
                     orientation: orientation,
                     text: hoverText,
                 });
                 
                 if (hasGrouping) layout.barmode = 'group';

            } else if (['mean_point', 'mean_line'].includes(selectedGraphType)) {
                 // Scientific "Dot Plot" / "Line Plot" with manually grouped Stacking
                 const xVals = groupData.map(d => d[graphConfig.xAxis]);
                 const yVals = groupData.map(d => Number(d[graphConfig.yAxis]));
                 
                 // Get all unique X categories across ALL groups to normalize the axis
                 const allXCategories = [...new Set(data.map(d => d[graphConfig.xAxis]))].sort();
                 
                 // Calculate Group Offset (centering the groups around the category tick)
                 // e.g. 2 groups: offsets [-0.15, +0.15]
                 const groupWidth = 0.3;
                 const groupOffset = (index - (uniqueGroups.length - 1) / 2) * groupWidth;

                 // 1. Raw Data Trace (Manual Jitter Scatter)
                 const jitterAmount = 0.08;
                 const xNumericRaw = xVals.map(cat => {
                     const catIdx = allXCategories.indexOf(cat);
                     // Add Group Offset + Random Jitter
                     return catIdx + groupOffset + (Math.random() - 0.5) * jitterAmount; 
                 });

                 plotData.push({
                     type: 'scatter',
                     mode: 'markers',
                     x: xNumericRaw,
                     y: yVals,
                     name: traceName + ' (Raw)',
                     marker: { 
                         size: 7, 
                         opacity: 0.5,
                         symbol: 'circle',
                         color: modernColors[index % modernColors.length],
                         line: { width: 1, color: 'white' }
                     },
                     hoverinfo: 'y',
                     showlegend: false
                 });

                 // 2. Summary Trace (Mean calculation)
                 // Group by X-Category
                 const means = [];
                 const medians = [];
                 const errors = [];
                 const xNumericSummary = [];
                 const xNumericLines = []; // For drawing horizontal lines
                 
                 allXCategories.forEach((cat, catIdx) => {
                     // Filter values for this specific Category AND this specific Group
                     const catVals = groupData
                        .filter(d => d[graphConfig.xAxis] === cat)
                        .map(d => Number(d[graphConfig.yAxis]))
                        .filter(v => !isNaN(v));

                     if(catVals.length > 0) {
                         const mean = catVals.reduce((a, b) => a + b, 0) / catVals.length;
                         
                         // Standard Deviation
                         const variance = catVals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / catVals.length;
                         const sd = Math.sqrt(variance);
                         
                         means.push(mean);
                         errors.push(sd);
                         
                         // For Dot Plot: Center on calculated group position
                         xNumericSummary.push(catIdx + groupOffset);
                         // For Line Plot: Need arrays of [xStart, xEnd, null] to draw disconnected lines
                         const lineWidth = groupWidth * 0.3; // Shorter line width (match jitter spread)
                         xNumericLines.push([catIdx + groupOffset - lineWidth/2, catIdx + groupOffset + lineWidth/2]);
                     }
                 });

                 if (selectedGraphType === 'mean_line') {
                     // Draw Horizontal Lines manually using 'scatter' mode='lines'
                     // Construct flat arrays with null separators: [x1, x2, null, x3, x4, null]
                     const lineX = [];
                     const lineY = [];
                     
                     xNumericLines.forEach((range, i) => {
                         lineX.push(range[0], range[1], null);
                         lineY.push(means[i], means[i], null);
                     });

                     plotData.push({
                         type: 'scatter',
                         mode: 'lines',
                         x: lineX,
                         y: lineY,
                         name: traceName,
                         line: { 
                             width: 3, 
                             color: modernColors[index % modernColors.length] 
                         },
                         hoverinfo: 'y+name'
                     });
                 } else {
                     // Mean Point (Dot + Error Bars)
                     plotData.push({
                         type: 'scatter',
                         mode: 'markers',
                         x: xNumericSummary,
                         y: means,
                         name: traceName,
                         marker: { 
                             size: 14, 
                             symbol: 'circle',
                             color: modernColors[index % modernColors.length],
                             line: { width: 2, color: 'white' }
                         },
                         error_y: {
                             type: 'data',
                             array: errors,
                             visible: true,
                             color: modernColors[index % modernColors.length],
                             thickness: 2,
                             width: 4
                         }
                     });
                 }

                 // Apply Custom Axis Tick Mapping (Override default category mapping)
                 layout.xaxis = { 
                    ...scientificAxis, 
                    title: graphConfig.xAxis,
                    tickmode: 'array',
                    tickvals: allXCategories.map((_, i) => i),
                    ticktext: allXCategories
                 };
                 layout.yaxis = { ...scientificAxis, title: graphConfig.yAxis };

            } else if (selectedGraphType === 'line') {
                 const x = groupData.map(d => d[graphConfig.xAxis]);
                 const y = groupData.map(d => d[graphConfig.yAxis]);
                 
                 plotData.push({ 
                     x, y, 
                     name: traceName,
                     type: 'scatter', 
                     mode: 'lines+markers',
                     text: hoverText,
                     marker: { symbol: markerSymbol, size: 10, line: { width: 1.5, color: '#334155' } },
                     error_y: { visible: true, width: 4 }, // Add default error bars structure (data needed)
                     line: { width: 3 }
                 });

                 // Apply scientific layout
                 layout.xaxis = { ...scientificAxis, title: graphConfig.xAxis };
                 layout.yaxis = { ...scientificAxis, title: graphConfig.yAxis };

            } else if (selectedGraphType === 'scatter') {
                const x = groupData.map(d => d[graphConfig.xAxis]);
                const y = groupData.map(d => d[graphConfig.yAxis]);
                
                plotData.push({
                    x, y,
                    name: traceName,
                    mode: 'markers',
                    type: 'scatter',
                    text: hoverText,
                    marker: { symbol: markerSymbol, size: 10, line: { width: 1.5, color: '#334155' } }
                });
                // Apply scientific layout
                layout.xaxis = { ...scientificAxis, title: graphConfig.xAxis };
                layout.yaxis = { ...scientificAxis, title: graphConfig.yAxis };

            } else if (selectedGraphType === 'dose_response') {
                 const x = groupData.map(d => d[graphConfig.xAxis]);
                 const y = groupData.map(d => d[graphConfig.yAxis]);
                 plotData.push({ 
                     x, y, 
                     name: traceName,
                     type: 'scatter', 
                     mode: 'lines+markers',
                     line: { shape: 'spline' },
                     text: hoverText
                 });

            } else if (selectedGraphType === 'violin') {
                const x = groupData.map(d => d[graphConfig.xAxis]);
                const y = groupData.map(d => d[graphConfig.yAxis]);
                
                plotData.push({
                    type: 'violin',
                    x: x,
                    y: y,
                    name: traceName,
                    points: 'all',   
                    jitter: 0.5,     
                    pointpos: 0,     // Points inside the violin
                    box: { 
                        visible: true, 
                        width: 0.25, // Wider box for visibility
                        line: { color: '#334155', width: 2 }, // Dark border for the box (Median line is inside this box)
                        fillcolor: 'rgba(255,255,255,0.3)' // Semi-transparent white fill for the box to pop against the violin
                    },
                    meanline: { 
                        visible: true, 
                        color: '#000', // Black line for Mean
                        width: 2
                    },
                    text: hoverText,
                    marker: { 
                        size: 3,     
                        color: '#1e293b', // Dark Slate-800 for high contrast points
                        opacity: 0.8,
                        line: { width: 0 }
                    },
                    fillcolor: modernColors[index % modernColors.length],
                    line: { color: modernColors[index % modernColors.length], width: 1 }, 
                    opacity: 0.6
                });
                
                if (hasGrouping) layout.violinmode = 'group';
            } else if (['heatmap', 'well_plate'].includes(selectedGraphType)) {
                 const xVal = graphConfig.xAxis;
                 const yVal = graphConfig.yAxis;
                 const zVal = graphConfig.value;

                 let x = [], y = [], z = [], text = [];

                 if (graphConfig.dataLayout === 'wide') {
                    const rowLabelCol = graphConfig.rowLabel;
                    const dataCols = graphConfig.dataColumns || [];
                    if (dataCols.length > 0) {
                         const distinctY = rowLabelCol ? groupData.map(d => d[rowLabelCol]) : groupData.map((_, i) => `Row ${i + 1}`);
                         const distinctX = dataCols;

                         // Flatten data if Well Plate (for Scatter rendering)
                         if (selectedGraphType === 'well_plate') {
                            groupData.forEach((row, rIdx) => {
                                 dataCols.forEach((col, cIdx) => {
                                     x.push(col);
                                     y.push(distinctY[rIdx]);
                                     z.push(row[col]);
                                     const val = Number(row[col]);
                                     text.push(isNaN(val) ? row[col] : val.toFixed(1));
                                 });
                            });
                         } else {
                             // Standard Heatmap (Matrix 2D)
                             x = distinctX;
                             y = distinctY;
                             z = groupData.map(d => dataCols.map(c => d[c]));
                         }
                    }
                 } else if (xVal && yVal && zVal) {
                    const distinctX = [...new Set(groupData.map(d => d[xVal]))].sort((a,b) => {
                         const na = Number(a), nb = Number(b);
                         return (!isNaN(na) && !isNaN(nb)) ? na - nb : String(a).localeCompare(String(b));
                    });
                    const distinctY = [...new Set(groupData.map(d => d[yVal]))].sort((a,b) => {
                         const na = Number(a), nb = Number(b);
                         return (!isNaN(na) && !isNaN(nb)) ? na - nb : String(a).localeCompare(String(b));
                    });
                    
                    if (selectedGraphType === 'well_plate') {
                         groupData.forEach(d => {
                             x.push(d[xVal]);
                             y.push(d[yVal]);
                             z.push(d[zVal]);
                             const val = Number(d[zVal]);
                             text.push(isNaN(val) ? d[zVal] : val.toFixed(1));
                         });
                    } else {
                        // Matrix Logic
                        z = distinctY.map(() => distinctX.map(() => null));
                        groupData.forEach(d => {
                            const xIdx = distinctX.indexOf(d[xVal]);
                            const yIdx = distinctY.indexOf(d[yVal]);
                            if (xIdx !== -1 && yIdx !== -1) z[yIdx][xIdx] = d[zVal];
                        });
                        x = distinctX;
                        y = distinctY;
                    }
                 }
                 
                 if (selectedGraphType === 'well_plate') {
                      plotData.push({
                        type: 'scatter',
                        mode: 'markers+text',
                        x: x,
                        y: y,
                        text: text,
                        textfont: { family: 'Inter, sans-serif', size: 10, color: 'white' }, // Contrast text
                        marker: {
                             symbol: 'circle',
                             size: 28,
                             color: z,
                             colorscale: 'Blues',
                             showscale: false,
                             line: { width: 1.5, color: '#1e3a8a' }, // Dark Blue border
                             cmin: z.some(v => isNaN(Number(v))) ? undefined : Math.min(...z),
                             cmax: z.some(v => isNaN(Number(v))) ? undefined : Math.max(...z)
                        },
                        name: traceName
                      });
                      
                      layout.xaxis = { side: 'top', tickmode: 'linear', showgrid: false, zeroline: false };
                      layout.yaxis = { autorange: 'reversed', tickmode: 'linear', showgrid: false, zeroline: false };
                      // Add container shape
                      layout.shapes = [{
                          type: 'rect',
                          xref: 'paper', yref: 'paper',
                          x0: -0.05, y0: -0.05, x1: 1.05, y1: 1.05,
                          line: { color: '#e5e7eb', width: 4 },
                          fillcolor: 'rgba(0,0,0,0)',
                          layer: 'below'
                      }];

                 } else {
                     // Classic Heatmap
                     plotData.push({
                        type: 'heatmap',
                        x: x, y: y, z: z,
                        colorscale: 'Viridis',
                        xgap: 1, ygap: 1,
                        name: traceName,
                        showscale: true
                    });
                 }
            }
        });

        // Pie/Donut are usually not grouped by trace but by category slice
        if (['pie', 'donut'].includes(selectedGraphType)) {
            const labels = data.map(d => d[graphConfig.category]);
            const values = data.map(d => d[graphConfig.value]);
            
            plotData.push({
                labels, values,
                type: 'pie',
                hole: selectedGraphType === 'donut' ? 0.4 : 0,
                // Removed Theme colors to allow colorful default slices
            });
        }
        
        // Add axis titles (Merging with existing config to preserve styles)
        if (!['pie', 'donut'].includes(selectedGraphType)) {
            if (selectedGraphType === 'bar') {
                // For Horizontal Bar: Visual X-axis displays Values, Visual Y-axis displays Categories
                layout.xaxis = { ...(layout.xaxis || {}), title: graphConfig.yAxis };
                layout.yaxis = { ...(layout.yaxis || {}), title: graphConfig.xAxis };
            } else {
                // Standard Orientation (Column, Line, Scatter, etc.)
                layout.xaxis = { ...(layout.xaxis || {}), title: graphConfig.xAxis };
                layout.yaxis = { ...(layout.yaxis || {}), title: graphConfig.yAxis };
            }
            
            if (hasGrouping) {
                // Merge with existing legend styles defined in layout initialization
                layout.legend = { ...(layout.legend || {}), title: { text: graphConfig.grouping } };
                layout.showlegend = true;
            }
        }

    } catch (e) {
        console.error("Error creating graph data", e);
    }

    // 4. Create New Item (Subdataset) with Graph
    let count = (activeDataset.items ? activeDataset.items.length : 0) + 1;
    let newItemName = `SubData ${count}`;
    while (activeDataset.items && activeDataset.items.some(item => (item.name || item.subdatasetname) === newItemName)) {
        count++;
        newItemName = `SubData ${count}`;
    }

    const graphName = `Graph 1`;
    
    const newGraph = {
        name: graphName,
        plotData,
        layout,
        type: selectedGraphType,
        config: graphConfig
    };

    const newItem = {
        subdatasetname: newItemName,
        subdatasetcolumnname: filteredColumns,
        subdatasetdata: subDatasetData,
        expanded: true,
        graphs: [newGraph],
        analyses: []
    };

    // 5. Update Datasets State
    const updatedDatasets = [...datasets];
    // Add to items of active dataset
    if (!updatedDatasets[activeDatasetIndex].items) {
        updatedDatasets[activeDatasetIndex].items = [];
    }
    updatedDatasets[activeDatasetIndex].items.push(newItem);
    
    setDatasets(updatedDatasets);
    
    // 6. Switch filters/Active Item to new item
    setActiveItem(newItemName);
    
    // 7. Show Graph
    showGraph(newGraph, newItemName);
    
    setNotification("Graph created successfully!");
    setTimeout(() => setNotification(null), 3000);
  };
  
  // Helper to get active table data (Main or Sub)
  const getActiveTableData = () => {
       const activeDataset = datasets[activeDatasetIndex];
       if (!activeDataset) return { data: [], columns: [] };

       // Check if activeItem matches a subitem
       const subItem = activeDataset.items?.find(item => (item.name || item.subdatasetname) === activeItem);
       if (subItem && subItem.subdatasetdata) {
           return { 
               data: subItem.subdatasetdata, 
               columns: subItem.subdatasetcolumnname || Object.keys(subItem.subdatasetdata[0] || {}) 
           };
       }
       
       // Default to main dataset
       return { 
           data: activeDataset.data, 
           columns: activeDataset.columns && activeDataset.columns.length > 0 && typeof activeDataset.columns[0] === 'string' 
                ? activeDataset.columns 
                : Object.keys(activeDataset.data[0] || {}) 
       };
  };

  const { data: tableData, columns: tableColumns } = getActiveTableData();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState(1);
  const rowsPerPage = 50;
  const [editingCell, setEditingCell] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [notification, setNotification] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const fileInputRef = useRef(null);

  // Sync pageInput when currentPage changes (e.g. via Next/Prev buttons)
  useEffect(() => {
      setPageInput(currentPage);
  }, [currentPage]);
  const [contextMenu, setContextMenu] = useState({ show: false, x: 0, y: 0, type: null, datasetIndex: null, itemIndex: null });

  // Helper state to delay content rendering slightly for smoother effect
  const [showContent, setShowContent] = useState(true);

  // Sync content visibility with sidebar state with a slight delay
  useEffect(() => {
    if (isSidebarOpen) {
        // Show content immediately when opening
        const timer = setTimeout(() => setShowContent(true), 100);
        return () => clearTimeout(timer);
    } else {
        // Hide content immediately when closing
        setShowContent(false);
    }
  }, [isSidebarOpen]);

  const addDataset = (name, data) => {
    if (!data || data.length === 0) {
        setNotification("Dataset is empty");
        setTimeout(() => setNotification(null), 3000);
        return;
    }
    
    const newDataset = {
        name: name,
        data: data,
        columns: Object.keys(data[0] || {}), 
        items: [],
        expanded: true
    };

    setDatasets(prev => {
       // Handle name collision
       let finalName = name;
       let counter = 1;
       while(prev.some(d => d.name === finalName)) {
           finalName = `${name} (${counter})`;
           counter++;
       }
       newDataset.name = finalName;
       
       const nextIndex = prev.length;
       setTimeout(() => {
           setActiveDatasetIndex(nextIndex);
           setActiveItem(null);
           setViewMode('table');
       }, 0);
       return [...prev, newDataset];
    });

    setNotification(`Dataset "${newDataset.name}" uploaded successfully`);
    setTimeout(() => setNotification(null), 3000);
    if (!isSidebarOpen) setIsSidebarOpen(true);
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const fileName = file.name.split('.')[0];
    const fileExtension = file.name.split('.').pop().toLowerCase();

    if (fileExtension === 'csv') {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: true,
        complete: (results) => {
           addDataset(fileName, results.data);
        },
        error: (error) => {
          setNotification("Error parsing CSV: " + error.message);
          setTimeout(() => setNotification(null), 3000);
        }
      });
    } else if (['xlsx', 'xls'].includes(fileExtension)) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
          addDataset(fileName, jsonData);
        } catch (error) {
           setNotification("Error parsing Excel file");
           setTimeout(() => setNotification(null), 3000);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
        setNotification("Unsupported file type");
        setTimeout(() => setNotification(null), 3000);
    }
    
    // Reset input
    event.target.value = null;
  };

  // Handle incoming dataset from upload
  useEffect(() => {
    if (location.state?.newDataset) {
        setDatasets(prev => {
            if (prev.some(d => d.name === location.state.newDataset.name)) return prev;
             // Set the new dataset as active (since we are appending, it will be at the end)
            setTimeout(() => setActiveDatasetIndex(prev.length), 0);
            return [...prev, location.state.newDataset];
        });
    }
  }, [location.state]);
  const selectDataset = (datasetIndex) => {
      // Set active dataset for table view
      if (!isSidebarOpen) return;
      setActiveDatasetIndex(datasetIndex);
      setActiveItem(null); // Clear active sub-item to show full dataset
      setViewMode('table');
      setCurrentPage(1);
  };

  const toggleDatasetExpansion = (datasetIndex) => {
    // Prevent interaction when sidebar is closed
    if (!isSidebarOpen) return;
    setDatasets(prev => prev.map((dataset, index) =>
      index === datasetIndex ? { ...dataset, expanded: !dataset.expanded } : dataset
    ));
  };


  const toggleColumn = (datasetIndex, itemIndex, itemName) => {
    // Prevent interaction when sidebar is closed
    if (!isSidebarOpen) return;
    // Just select the item for Table View
    setActiveItem(itemName);
    setViewMode('table');
  };

  const toggleSubDatasetExpansion = (datasetIndex, itemIndex) => {
    if (!isSidebarOpen) return;
    setDatasets(prev => prev.map((dataset, dIndex) =>
      dIndex === datasetIndex
        ? {
            ...dataset,
            items: dataset.items.map((item, iIndex) =>
              iIndex === itemIndex ? { ...item, expanded: !item.expanded } : item
            )
          }
        : dataset
    ));
  };

  const showGraph = (graph, parentItemName = null) => {
      setViewMode('graph');
      setCurrentGraph(graph);
      if (parentItemName) {
          setActiveItem(parentItemName);
      }
  };

  const handleSaveCell = (rowIndex, colKey) => {
    if (!editingCell) return;
    
    // Check if value actually changed
    const dataset = datasets[activeDatasetIndex];
    
    // Determine target data source (Main dataset or Sub-dataset)
    const subItemIndex = activeItem && dataset.items
        ? dataset.items.findIndex(item => (item.name || item.subdatasetname) === activeItem)
        : -1;

    let originalValue;
    if (subItemIndex !== -1) {
        // We are in a sub-dataset
        const subData = dataset.items[subItemIndex].subdatasetdata;
        if (subData && subData[rowIndex]) {
            originalValue = subData[rowIndex][colKey];
        }
    } else {
        // We are in main dataset
        if (dataset.data && dataset.data[rowIndex]) {
             originalValue = dataset.data[rowIndex][colKey];
        }
    }
    
    if (originalValue !== undefined && String(originalValue) !== editValue) {
        // Save changes immediately without confirm
        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;

            if (subItemIndex !== -1) {
                // Update specific sub-dataset
                const newItems = [...d.items];
                const newSubData = [...newItems[subItemIndex].subdatasetdata];
                newSubData[rowIndex] = { ...newSubData[rowIndex], [colKey]: editValue };
                newItems[subItemIndex] = { ...newItems[subItemIndex], subdatasetdata: newSubData };
                return { ...d, items: newItems };
            } else {
                // Update main dataset
                const newData = [...d.data];
                newData[rowIndex] = { ...newData[rowIndex], [colKey]: editValue };
                return { ...d, data: newData };
            }
        }));

        // Show toast notification
        setNotification("Changes saved to local dataset");
        setTimeout(() => setNotification(null), 3000);
    }
    setEditingCell(null);
    setEditValue("");
  };

  const handlePageInputChange = (e) => {
    setPageInput(e.target.value);
  };

  const handlePageInputCommit = () => {
    const pageNumber = Number(pageInput);
    const totalPages = Math.ceil(tableData.length / rowsPerPage);
    
    if (pageNumber >= 1 && pageNumber <= totalPages) {
        setCurrentPage(pageNumber);
    } else {
        // Reset to current valid page if input is invalid
        setPageInput(currentPage);
    }
  };

  const handlePageInputKeyDown = (e) => {
      if (e.key === 'Enter') {
          handlePageInputCommit();
          e.target.blur(); // Remove focus
      }
  };

  const handleContextMenu = (e, type, datasetIndex, itemIndex = null) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      show: true,
      x: e.clientX,
      y: e.clientY,
      type,
      datasetIndex,
      itemIndex
    });
  };

  const closeContextMenu = () => {
    setContextMenu({ show: false, x: 0, y: 0, type: null, datasetIndex: null, itemIndex: null });
  };

  // Close context menu on click outside
  useEffect(() => {
    const handleClick = () => closeContextMenu();
    if (contextMenu.show) {
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
  }, [contextMenu.show]);

  return (
    <div className="relative w-screen h-screen bg-white overflow-hidden font-sans">
      <TopNav />
      
      {/* Sidebar Container */}
      <div 
        className={`
            absolute top-20 left-0 h-[calc(100vh-80px)] 
            ${THEME.panelBg} shadow-lg 
            rounded-tr-[20px] flex flex-col 
            transition-all duration-300 ease-in-out
            overflow-hidden
            ${isSidebarOpen ? 'w-56' : 'w-12'} 
        `}
      >
        
        {/* Header with Toggle Button */}
        <div className={`flex items-center px-4 py-4 min-w-[3rem] transition-all duration-300 ${isSidebarOpen ? 'justify-between' : 'justify-center'}`}>

             {isSidebarOpen && (
                 <>
                    <input 
                        type="file" 
                        ref={fileInputRef}
                        onChange={handleFileUpload} 
                        accept=".csv, .xlsx, .xls" 
                        className="hidden" 
                    />
                    <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[#2D4A3E] hover:bg-black/5 p-1.5 rounded-full transition-colors"
                        title="Add Another Dataset"
                    >
                        <FiPlus size={20}/>
                    </button>
                 </>
             )}

             <button 
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="text-gray-400 hover:text-gray-600 focus:outline-none transition-transform duration-300"
             >
                 {isSidebarOpen ? <FiChevronsLeft size={20}/> : <FiChevronsRight size={20}/>}
             </button>
        </div>

        {/* FIX: Removed "!isSidebarOpen && 'hidden'". 
            Added 'opacity' transition and 'whitespace-nowrap'.
            Added 'min-w-[14rem]' to force the inner content to stay wide even when parent shrinks.
        */}
        <div className={`
            flex-1 overflow-y-auto overflow-x-hidden pr-1 
            whitespace-nowrap 
            transition-opacity duration-200 scrollbar-hide
            ${showContent ? 'opacity-100' : 'opacity-0'}
        `} style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            {/* Inner Wrapper forces width to stay consistent so text doesn't wrap */}
            <div className="flex flex-col gap-1 px-2 min-w-[14rem]">
                
                {datasets.map((dataset, datasetIndex) => (
                <div key={datasetIndex} className="mb-2">
                    
                    {/* Level 1: Dataset Header */}
                    <div
                        className={`group flex justify-between items-center px-2 py-2 rounded-lg cursor-pointer transition-colors ${
                            !dataset.expanded ? 'hover:bg-black/5' : ''
                        }`}
                        onContextMenu={(e) => handleContextMenu(e, 'dataset', datasetIndex)}
                    >
                        {/* Dataset Name -> Select Data */}
                        <div 
                            className="flex items-center gap-2 overflow-hidden flex-1"
                            onClick={() => selectDataset(datasetIndex)}
                        >
                            <HiDatabase size={16} className={`flex-shrink-0 ${THEME.textMuted}`} />
                            <div className={`font-semibold text-sm truncate ${THEME.textMain}`} title={dataset.name}>
                                {dataset.name}
                            </div>
                        </div>

                        {/* Chevron -> Toggle Expansion */}
                        <div 
                            className={`text-xs ${THEME.textMuted} p-1 hover:bg-black/10 rounded-full transition-colors`}
                            onClick={(e) => { e.stopPropagation(); toggleDatasetExpansion(datasetIndex); }}
                        >
                            {dataset.expanded ? <FiChevronDown /> : <FiChevronRight />}
                        </div>
                    </div>

                    {/* Level 1 Content (Columns) */}
                    <div
                    className={`relative ml-3 pl-3 border-l ${THEME.line} overflow-hidden transition-all duration-300 ease-in-out ${
                        dataset.expanded ? 'max-h-[2000px] opacity-100 mt-1' : 'max-h-0 opacity-0'
                    }`}
                    >
                        {dataset.items.map((item, itemIndex) => {
                            const itemName = item.name || item.subdatasetname;
                            if (!itemName || itemName.trim() === '') return null;

                            const isActive = activeItem === itemName;
                            
                            return (
                            <div key={itemIndex} className="mb-2">
                                {/* Level 2: SubDataset Name */}
                                <div
                                    className={`
                                        flex justify-between items-center px-2 py-2.5 rounded-lg cursor-pointer text-sm transition-all
                                        ${isActive 
                                            ? `${THEME.surface} shadow-sm border border-black/5`
                                            : `hover:bg-black/5 text-[#555]`
                                        }
                                    `}
                                    onContextMenu={(e) => handleContextMenu(e, 'column', datasetIndex, itemIndex)}
                                >
                                    {/* Name Click -> Select Data */}
                                    <div 
                                        className="flex items-center gap-2 overflow-hidden flex-1"
                                        onClick={() => toggleColumn(datasetIndex, itemIndex, itemName)} 
                                    >
                                        <MdTableChart size={15} className={`flex-shrink-0 ${isActive ? THEME.textMain : THEME.textMuted}`} />
                                        <span className={`font-medium text-xs truncate ${isActive ? THEME.textMain : THEME.textMuted}`} title={itemName}>
                                            {itemName}
                                        </span>
                                    </div>

                                    {/* Chevron Click -> Toggle Expansion */}
                                    <div 
                                        className="p-1 hover:bg-black/10 rounded-full transition-colors"
                                        onClick={(e) => { e.stopPropagation(); toggleSubDatasetExpansion(datasetIndex, itemIndex); }}
                                    >
                                        {item.expanded ? <FiChevronDown size={14} className={THEME.textMuted}/> : <FiChevronRight size={14} className={THEME.textMuted}/>}
                                    </div>
                                </div>

                                {/* Level 3: Graphs & Analyses */}
                                <div
                                    className={`ml-3 pl-3 mt-1 border-l ${THEME.line} overflow-hidden transition-all duration-300 ${
                                        item.expanded ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'
                                    }`}
                                >
                                    {item.graphs.length > 0 && (
                                        <div className="pt-1 pb-1">
                                            {item.graphs.map((graph, gIndex) => {
                                                const isGraphActive = currentGraph?.name === graph.name && activeItem === itemName && viewMode === 'graph';
                                                
                                                return (
                                                <div 
                                                    key={gIndex} 
                                                    className={`
                                                        flex items-center justify-between px-2 py-1.5 rounded cursor-pointer group transition-colors mb-0.5
                                                        ${isGraphActive 
                                                            ? 'bg-white shadow-sm border border-black/5' 
                                                            : 'hover:bg-black/5'
                                                        }
                                                    `}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        showGraph(graph, itemName);
                                                    }}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <BsFileEarmarkBarGraphFill size={15} className={isGraphActive ? THEME.textMain : THEME.textMuted} />
                                                        <span className={`text-xs ${isGraphActive ? THEME.textMain + ' font-bold' : THEME.textMuted + ' font-medium'} group-hover:text-black`}>{graph.name}</span>
                                                    </div>
                                                    <KebabMenu type="graph" color="text-black" />
                                                </div>
                                                );
                                            })}

                                            {/* FIX: Added key to fragment */}
                                            <div className="h-1 w-full bg-gradient-to-b from-transparent to-[#EFF1E9]"></div>
                                        </div>
                                    )}

                                    {item.analyses.length > 0 && (
                                        <div className="pb-1">
                                            {item.analyses.map((analysis, aIndex) => (
                                                <div key={aIndex} className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-black/5 cursor-pointer group">
                                                    <div className="flex items-center gap-2">
                                                        <MdOutlineAutoGraph size={15} className={THEME.textMuted} />
                                                        <span className={`text-xs ${THEME.textMuted} group-hover:text-black font-medium`}>{analysis.name}</span>
                                                    </div>
                                                    <KebabMenu type="analyse" color="text-black" />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            );
                        })}
                    </div>
                </div>
                ))}

                {/* Spacer for last item in sidebar */}
                <div className="h-4"></div>
            </div>
        </div>
      </div>
      
      {/* Main Content Area - Table or Graph View */}
      <div className={`absolute top-20 right-0 bottom-0 transition-all duration-300 ${isSidebarOpen ? 'left-60' : 'left-20'} flex gap-4 overflow-hidden`}>
        {/* View Section */}
        <div className="flex-1 bg-white rounded-tl-lg rounded-tr-lg shadow-sm border border-gray-200 overflow-hidden flex flex-col">
        {viewMode === 'graph' && currentGraph ? (
             <div className="flex-1 bg-white relative p-4 flex flex-col items-center justify-center">
                 <div className="mb-4 text-center">
                     <h2 className="text-xl font-semibold text-[#2D4A3E]">{currentGraph.name}</h2>
                     <p className="text-sm text-gray-500">
                         Type: {currentGraph.type} | X: {currentGraph.config.xAxis} | Y: {currentGraph.config.yAxis}
                     </p>
                 </div>
                 <div className="w-full h-full flex items-center justify-center">
                    <Plot
                        data={currentGraph.plotData}
                        layout={{
                            ...currentGraph.layout,
                            width: undefined, 
                            height: undefined,
                            autosize: true,
                            dragmode: 'zoom'
                        }}
                        style={{ width: "100%", height: "100%" }}
                        useResizeHandler={true}
                        config={{ displayModeBar: 'hover', scrollZoom: true }}
                    />
                 </div>
             </div>
        ) : datasets[activeDatasetIndex]?.data ? (
            <div className="bg-white w-full flex flex-col h-full relative">
                {/* Pagination - Top */}
                <div className="p-1.5 border-b border-gray-200 flex justify-between items-center bg-gray-50 rounded-t-lg">
                    <button 
                        onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="px-3 py-1 bg-white border border-gray-300 rounded text-sm disabled:opacity-50 hover:bg-gray-100 transition-colors text-gray-700"
                    >
                        Previous
                    </button>
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-600 font-medium">Page</span>
                        <input 
                            type="number" 
                            value={pageInput} 
                            onChange={handlePageInputChange}
                            onBlur={handlePageInputCommit}
                            onKeyDown={handlePageInputKeyDown}
                            className="w-16 px-2 py-1 text-sm border border-gray-300 rounded text-center focus:outline-none focus:border-[#2D4A3E]"
                            min={1}
                            max={Math.ceil(datasets[activeDatasetIndex].data.length / rowsPerPage)}
                        />
                        <span className="text-sm text-gray-600 font-medium">
                            of {Math.ceil(tableData.length / rowsPerPage)}
                        </span>
                    </div>
                    <button 
                        onClick={() => setCurrentPage(Math.min(Math.ceil(tableData.length / rowsPerPage), currentPage + 1))}
                        disabled={currentPage === Math.ceil(tableData.length / rowsPerPage)}
                        className="px-3 py-1 bg-white border border-gray-300 rounded text-sm disabled:opacity-50 hover:bg-gray-100 transition-colors text-gray-700"
                    >
                        Next
                    </button>
                </div>

                <div 
                    className="overflow-auto flex-1 relative"
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                >
                    <style>{`
                        .overflow-auto::-webkit-scrollbar {
                            display: none;
                        }
                    `}</style>
                    <table className="min-w-full divide-y divide-gray-200 border-separate border-spacing-0">
                        <thead className="bg-[#EFF1E9] sticky top-0 z-10 shadow-sm">
                            <tr>
                                {tableColumns.map((header) => (
                                    <th key={header} className="px-3 py-2 text-left text-[10px] font-semibold text-[#2D4A3E] uppercase tracking-wider whitespace-nowrap border-b border-gray-300 border-r last:border-r-0 border-gray-300 bg-[#EFF1E9]">
                                        {header}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {tableData
                                .slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage)
                                .map((row, i) => {
                                    const rowIndex = (currentPage - 1) * rowsPerPage + i;
                                    
                                    return (
                                        <tr key={i} className="hover:bg-gray-50 transition-colors">
                                            {tableColumns.map((header, j) => {
                                                const isEditing = editingCell?.rowIndex === rowIndex && editingCell?.colKey === header;
                                                const value = row[header];
                                                

                                                return (
                                                    <td 
                                                        key={j} 
                                                        className="px-3 py-1.5 whitespace-nowrap text-xs text-gray-600 border-r border-gray-200 last:border-r-0 cursor-text"
                                                        onDoubleClick={() => {
                                                            setEditingCell({ rowIndex, colKey: header });
                                                            setEditValue(value !== null && value !== undefined ? String(value) : '');
                                                        }}
                                                    >
                                                        {isEditing ? (
                                                            <input
                                                                type="text"
                                                                value={editValue}
                                                                onChange={(e) => setEditValue(e.target.value)}
                                                                onBlur={() => handleSaveCell(rowIndex, header)}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === 'Enter') handleSaveCell(rowIndex, header);
                                                                    if (e.key === 'Escape') {
                                                                        setEditingCell(null);
                                                                        setEditValue("");
                                                                    }
                                                                }}
                                                                autoFocus
                                                                className="w-full h-full px-1 py-0.5 border-2 border-blue-500 rounded focus:outline-none text-xs"
                                                            />
                                                        ) : (
                                                            value !== null && value !== undefined ? String(value) : ''
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })}
                        </tbody>
                    </table>
                    {/* Spacer to prevent last row from being hidden by blur */}
                    <div className="h-8 w-full"></div>
                </div>                  
                
                {/* Bottom Blur Overlay */}
                <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-white to-transparent pointer-events-none"></div>
            </div>
        ) : (
            <div className="flex items-center justify-center h-full text-gray-400">
                <div className="text-center">
                    <MdTableChart size={48} className="mx-auto mb-2 opacity-20" />
                    <p>Select a dataset to view data</p>
                </div>
            </div>
        )}
        </div>

        {/* Right Panel - Add Graph */}
        {viewMode !== 'graph' && (
        <div className="w-80 bg-[#EFF1E9] rounded-tl-[20px] shadow-sm border border-gray-200 p-4 flex flex-col overflow-y-auto">
          <div className="text-[#2D4A3E] font-semibold text-lg text-center mb-4">Create Graph</div>
          
          <div className="relative mb-4">
            <button 
              onClick={(e) => { e.stopPropagation(); setIsGraphDropdownOpen(!isGraphDropdownOpen); }}
              className={`w-full bg-white border rounded-md pl-3 pr-10 py-2 text-sm text-left focus:outline-none focus:ring-1 focus:ring-[#2D4A3E] font-medium transition-colors ${selectedGraphType || isGraphDropdownOpen ? 'border-[#2D4A3E]' : 'border-[#D1D5D0]'} ${selectedGraphType ? 'text-[#2D4A3E]' : 'text-gray-400'}`}
            >
              {selectedGraphType ? flattenChartTypes().find(t => t.value === selectedGraphType)?.label : "Select Chart Type"}
            </button>
            <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-[#2D4A3E]">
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
                    background: #D1D5D0;
                    border-radius: 4px;
                  }
                  .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: #2D4A3E;
                  }
                `}</style>
                <div className="absolute z-50 w-full mt-1 bg-white border border-[#D1D5D0] rounded-md shadow-md overflow-hidden animate-fade-in-down max-h-60 overflow-y-auto custom-scrollbar">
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
                                    className="px-3 py-2 text-sm text-[#2D4A3E] hover:bg-[#EFF1E9] cursor-pointer transition-colors pl-5"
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
                
                {getSelectedCategory() === 'categorical' && (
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

                {getSelectedCategory() === 'continuous' && (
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
                
                {getSelectedCategory() === 'matrix' && (
                    <>
                        <div className="flex items-center gap-2 mb-2 bg-gray-50 p-2 rounded border border-gray-200">
                            <label className="text-xs font-semibold text-[#2D4A3E]">Data Layout:</label>
                            <button
                                onClick={() => setGraphConfig({ ...graphConfig, dataLayout: 'long' })}
                                className={`px-2 py-1 text-xs rounded transition-colors ${graphConfig.dataLayout === 'long' ? 'bg-[#2D4A3E] text-white' : 'bg-white text-gray-600 border'}`}
                            >
                                XYZ (Tidy)
                            </button>
                            <button
                                onClick={() => setGraphConfig({ ...graphConfig, dataLayout: 'wide' })}
                                className={`px-2 py-1 text-xs rounded transition-colors ${graphConfig.dataLayout === 'wide' ? 'bg-[#2D4A3E] text-white' : 'bg-white text-gray-600 border'}`}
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
                                    options={Object.keys(datasets[activeDatasetIndex]?.data[0] || {}).map(col => ({ value: col, label: col }))}
                                />
                                <CustomDropdown
                                    label="Y-Axis (Row)"
                                    value={graphConfig.yAxis}
                                    onChange={(val) => setGraphConfig({...graphConfig, yAxis: val})}
                                    placeholder="Select Y Axis"
                                    options={Object.keys(datasets[activeDatasetIndex]?.data[0] || {}).map(col => ({ value: col, label: col }))}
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
                                    options={Object.keys(datasets[activeDatasetIndex]?.data[0] || {}).map(col => ({ value: col, label: col }))}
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

                {getSelectedCategory() === 'other' && (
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
                  className="mt-4 w-full bg-[#2D4A3E] text-white rounded-md py-2 text-sm font-semibold shadow-md hover:bg-[#1f352c] transition-colors"
                >
                  Generate Graph
                </button>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu.show && (
        <div
          className="fixed bg-white rounded-lg shadow-lg z-50 min-w-[140px]"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm">
            <MdContentCopy size={14} />
            Duplicate
          </div>
          <div className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm">
            <MdEdit size={14} />
            Rename
          </div>
          <div className="flex items-center gap-2 px-3 py-2 hover:bg-red-100 text-red-600 cursor-pointer text-sm">
            <MdDelete size={14} />
            Delete
          </div>
          
              <hr className="border-gray-200" />
              <div className="px-3 py-2 hover:bg-green-100 text-green-700 cursor-pointer text-sm">
                + Add Graph
              </div>
              <div className="px-3 py-2 hover:bg-green-100 text-green-700 cursor-pointer text-sm">
                + Add Analysis
              </div>
        </div>
      )}

      {/* Notification Toast */}
      {notification && (
        <div className="fixed bottom-8 right-8 bg-[#EFF1E9] border border-[#2D4A3E] text-[#2D4A3E] px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 z-50 animate-fade-in-up">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <span className="font-medium">{notification}</span>
        </div>
      )}
    </div>
  );
};

export default DatasetAndGraphIllustrationPage;