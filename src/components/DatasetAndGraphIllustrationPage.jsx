import { useState, useEffect, useRef } from "react";
import TopNav from "./TopBar";
import { MdContentCopy, MdEdit, MdDelete } from "react-icons/md";
import { useLocation } from "react-router-dom";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import Sidebar from "./Analyze-graph/Sidebar";
import GraphCreatorPanel from "./Analyze-graph/GraphCreatorPanel";
import TableView from "./Analyze-graph/TableView";
import ReportTableView from "./Analyze-graph/ReportTableView";
import GraphView from "./Analyze-graph/GraphView";
import { tw, chart } from '../theme/colors';

const TABLE_DATASETS_STORAGE_KEY = 'scisketch.datasets.v1';

// Normalise a dataset's columns field to a plain string[].
// Handles: string[] (new), {name,type}[] (legacy), or falls back to Object.keys(fallbackRow).
const normCols = (cols, fallbackRow = {}) => {
    if (cols?.length) {
        if (typeof cols[0] === 'string') return cols;
        if (cols[0]?.name) return cols.map(x => x.name);
    }
    return Object.keys(fallbackRow);
};

const withDefaultTableFormat = (datasetsList = []) => {
    return datasetsList.map((dataset) => ({
        ...dataset,
        tableFormat: dataset?.tableFormat || 'xy',
        // Normalise columns to plain string[] so legacy {name,type}[] datasets work correctly
        columns: normCols(dataset?.columns, (dataset?.data || [])[0]),
        items: (dataset?.items || []).map((item) => ({
            ...item,
            tableFormat: item?.tableFormat || dataset?.tableFormat || 'xy',
            subdatasetcolumnname: item?.subdatasetcolumnname?.length
                ? (typeof item.subdatasetcolumnname[0] === 'string'
                    ? item.subdatasetcolumnname
                    : item.subdatasetcolumnname.map(x => x?.name ?? String(x)))
                : item?.subdatasetcolumnname,
        })),
    }));
};



const DatasetAndGraphIllustrationPage = () => {
  const location = useLocation();
    const [datasets, setDatasets] = useState(() => {
        const routeDatasets = location.state?.datasets;
        if (routeDatasets && routeDatasets.length > 0) {
            return withDefaultTableFormat(routeDatasets);
        }
        try {
            const saved = localStorage.getItem(TABLE_DATASETS_STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && parsed.length > 0) return withDefaultTableFormat(parsed);
            }
        } catch { /* ignore */ }
        // Default: one empty editable sheet
        return [{ name: 'Sheet 1', data: [], columns: [], items: [], expanded: true, tableFormat: 'xy' }];
    });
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



  const getColumnsByType = (desiredType) => {
    if (!datasets[activeDatasetIndex]?.data) return [];
    
    // Derive headers using the same normalisation as getActiveTableData
    const rawCols = datasets[activeDatasetIndex].columns;
    let headers;
    if (rawCols?.length) {
        if (typeof rawCols[0] === 'string') headers = rawCols;
        else if (rawCols[0]?.name)          headers = rawCols.map(x => x.name);
    }
    if (!headers) headers = Object.keys(datasets[activeDatasetIndex].data[0] || {});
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

  // ── Save analysis result to backend after a curve fit ───────────────────
  const handleFitSaved = async (fitData) => {
      const activeDs = datasets[activeDatasetIndex];
      if (!activeDs?.backendId) return; // dataset not yet synced to backend
      try {
          await fetch(
              `http://127.0.0.1:5000/api/datasets/${activeDs.backendId}/analyses/`,
              {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(fitData),
              }
          );
      } catch (e) {
          console.error('Failed to persist analysis:', e);
      }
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
    const modernColors = chart.modernPalette;

    let layout = { 
        title: {
            text: `${selectedGraphType.charAt(0).toUpperCase() + selectedGraphType.slice(1)} Chart`,
            font: { family: 'Inter, system-ui, sans-serif', size: 20, color: chart.titleText }, // Modern Title
            xref: 'paper', // Center relative to plot area (0-1)
            x: 0.5,
            xanchor: 'center',
            yanchor: 'bottom'
        },
        autosize: true,
        font: { family: 'Inter, system-ui, sans-serif', size: 12, color: chart.axisText },
        plot_bgcolor: chart.plotBg,
        paper_bgcolor: chart.paperBg,
        margin: { t: 80, l: 80, r: 40, b: 80 },
        legend: {
            x: 1.02, // Just outside top-right
            y: 1,
            xanchor: 'left',
            yanchor: 'top',
            bgcolor: chart.legendBg,
            bordercolor: chart.legendBorder,
            borderwidth: 1
        },
        colorway: modernColors, // Use modern palette
        hoverlabel: { bgcolor: chart.hoverLabelBg, bordercolor: chart.hoverLabelBorder, font: { family: 'Inter, system-ui, sans-serif' } },
        images: [], // Placeholder for user-added graphics/logos
        shapes: []  // Placeholder for user-added shapes
    };

    // Scientific Style Axes (Modernized)
    const scientificAxis = {
        showline: true,
        linewidth: 2,
        linecolor: chart.axisLine, // Slate-700 (Softer than pure black)
        mirror: false,        // "L" axis style
        ticks: 'outside',
        tickwidth: 2,
        tickcolor: chart.tickColor,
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
                     marker: { symbol: markerSymbol, size: 10, line: { width: 1.5, color: chart.markerBorder } },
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
                    marker: { symbol: markerSymbol, size: 10, line: { width: 1.5, color: chart.markerBorder } }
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
                        line: { color: chart.boxLine, width: 2 }, // Dark border for the box (Median line is inside this box)
                        fillcolor: chart.boxFill // Semi-transparent white fill for the box to pop against the violin
                    },
                    meanline: { 
                        visible: true, 
                        color: chart.meanLine, // Black line for Mean
                        width: 2
                    },
                    text: hoverText,
                    marker: { 
                        size: 3,     
                        color: chart.outlierPoint, // Dark Slate-800 for high contrast points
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
                                 dataCols.forEach((col) => {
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
                             line: { width: 1.5, color: chart.darkBlueBorder }, // Dark Blue border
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
                          line: { color: chart.gridLine, width: 4 },
                          fillcolor: chart.gridFill,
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
        tableFormat: activeDataset.tableFormat || 'xy',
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
      if (!activeDataset) return { data: [], columns: [], tableFormat: 'xy', isReport: false };

       // Check if activeItem matches a subitem
       const subItem = activeDataset.items?.find(item => (item.name || item.subdatasetname) === activeItem);
       
       // Report item
       if (subItem && subItem.isReport) {
           return {
               data: subItem.reportData || [],
               columns: [],
               tableFormat: 'xy',
               isReport: true
           };
       }
       
       if (subItem && subItem.subdatasetdata) {
           return { 
               data: subItem.subdatasetdata, 
              columns: subItem.subdatasetcolumnname || Object.keys(subItem.subdatasetdata[0] || {}),
              tableFormat: subItem.tableFormat || activeDataset.tableFormat || 'xy',
              isReport: false
           };
       }
       
       // Default to main dataset
       const normalisedCols = (() => {
           const c = activeDataset.columns;
           if (c && c.length > 0) {
               if (typeof c[0] === 'string') return c;          // plain string array (new format)
               if (c[0]?.name)             return c.map(x => x.name); // legacy {name,type} array
           }
           return Object.keys(activeDataset.data[0] || {});           // last-resort fallback
       })();
       return { 
           data: activeDataset.data, 
           columns: normalisedCols,
           tableFormat: activeDataset.tableFormat || 'xy',
           isReport: false
       };
  };

  const { data: tableData, columns: tableColumns, tableFormat, isReport } = getActiveTableData();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState(1);
  const rowsPerPage = 50;
  const [editingCell, setEditingCell] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [notification, setNotification] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Sync pageInput when currentPage changes (e.g. via Next/Prev buttons)
  useEffect(() => {
      setPageInput(currentPage);
  }, [currentPage]);
  const [contextMenu, setContextMenu] = useState({ show: false, x: 0, y: 0, type: null, datasetIndex: null, itemIndex: null, graphIndex: null });
  const [renamePopover, setRenamePopover] = useState(null); // { target: 'dataset'|'column'|'graph', datasetIndex, itemIndex, graphIndex, value, x, y }
  const renameInputRef = useRef(null);

    // ── Debounced localStorage save (write-behind cache; backend is primary) ─
    const lsDebounceRef = useRef(null);
    useEffect(() => {
        if (lsDebounceRef.current) clearTimeout(lsDebounceRef.current);
        lsDebounceRef.current = setTimeout(() => {
            try {
                localStorage.setItem(TABLE_DATASETS_STORAGE_KEY, JSON.stringify(datasets));
            } catch {
                // ignore persistence failures (quota exceeded, private mode, etc.)
            }
        }, 1500);
        return () => clearTimeout(lsDebounceRef.current);
    }, [datasets]);

    // ── Load datasets from backend on mount; fall back to localStorage ────────
    useEffect(() => {
        fetch('http://127.0.0.1:5000/api/datasets/')
            .then(r => r.ok ? r.json() : Promise.reject(r.status))
            .then(serverDatasets => {
                if (!serverDatasets || serverDatasets.length === 0) return;
                setDatasets(prev => {
                    // Merge: keep any local-only items data but attach backendId
                    const byName = new Map(prev.map(d => [d.name, d]));
                    return serverDatasets.map(sd => {
                        const local = byName.get(sd.name) || {};
                        const mergedData = local.data?.length ? local.data : (sd.data || []);
                        const rawLocalCols = local.columns;
                        const mergedCols = (() => {
                            if (rawLocalCols?.length) {
                                if (typeof rawLocalCols[0] === 'string') return rawLocalCols;
                                if (rawLocalCols[0]?.name) return rawLocalCols.map(x => x.name); // legacy {name,type}
                            }
                            return Object.keys((mergedData[0]) || {});
                        })();
                        return {
                            ...local,
                            backendId: sd.id,
                            name: sd.name,
                            data: mergedData,
                            columns: mergedCols,
                            items: local.items || [],
                            expanded: local.expanded ?? true,
                            tableFormat: local.tableFormat || 'xy',
                        };
                    });
                });
            })
            .catch(() => { /* backend offline – keep localStorage state */ });
    }, []);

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

  const addDataset = async (name, data, colOrder = null) => {
    if (!data || data.length === 0) {
        setNotification("Dataset is empty");
        setTimeout(() => setNotification(null), 3000);
        return;
    }

    // Handle name collision locally first
    let finalName = name;
    let counter = 1;
    while(datasets.some(d => d.name === finalName)) {
        finalName = `${name} (${counter})`;
        counter++;
    }

    // 1. Send to Backend — capture backendId for analysis persistence
    let backendId = null;
    try {
        const response = await fetch('http://127.0.0.1:5000/api/datasets/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: finalName, data: data })
        });
        
        if (!response.ok) throw new Error('Failed to save to backend');
        const json = await response.json();
        backendId = json.dataset?.id ?? null;
    } catch (error) {
        console.error("Error saving dataset to backend:", error);
    }

    const newDataset = {
        name: finalName,
        data: data,
        columns: colOrder && colOrder.length > 0 ? colOrder : Object.keys(data[0] || {}),
        items: [],
        expanded: true,
        tableFormat: 'xy',
        ...(backendId != null && { backendId }),
    };

    setDatasets(prev => {
       const nextIndex = prev.length;
       setTimeout(() => {
           setActiveDatasetIndex(nextIndex);
           setActiveItem(null);
           setViewMode('table');
       }, 0);
       return [...prev, newDataset];
    });

    setNotification(`Dataset "${finalName}" uploaded successfully`);
    setTimeout(() => setNotification(null), 3000);
    if (!isSidebarOpen) setIsSidebarOpen(true);
  };

  const handleCreateEmptySheet = async () => {
    let name = 'Sheet';
    let counter = datasets.length + 1;
    let finalName = `${name} ${counter}`;
    while (datasets.some(d => d.name === finalName)) {
        counter++;
        finalName = `${name} ${counter}`;
    }

    // 1. Send to Backend — capture backendId
    let emptyBackendId = null;
    try {
        const response = await fetch('http://127.0.0.1:5000/api/datasets/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: finalName, data: [] })
        });
        if (!response.ok) throw new Error('Failed to save to backend');
        const json = await response.json();
        emptyBackendId = json.dataset?.id ?? null;
    } catch (error) {
        console.error("Error saving empty sheet to backend:", error);
    }

    setDatasets(prev => {
        const nextIndex = prev.length;
        setTimeout(() => {
            setActiveDatasetIndex(nextIndex);
            setActiveItem(null);
            setViewMode('table');
        }, 0);
        return [...prev, {
            name: finalName, data: [], columns: [], items: [],
            expanded: true, tableFormat: 'xy',
            ...(emptyBackendId != null && { backendId: emptyBackendId }),
        }];
    });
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
           addDataset(fileName, results.data, results.meta.fields);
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
          // Use { header: 1 } to get array-of-arrays; then build row objects manually
          // so insertion order matches sheet column order (avoids JS integer-key resorting).
          const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
          if (rawRows.length === 0) { addDataset(fileName, [], []); return; }
          const headers = rawRows[0].map(String);
          const jsonData = rawRows.slice(1).map(rowArr => {
            const obj = {};
            headers.forEach((h, i) => { obj[h] = rowArr[i] ?? ''; });
            return obj;
          });
          addDataset(fileName, jsonData, headers);
        } catch {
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
        const incoming = location.state.newDataset;
        // Save to backend
        fetch('http://127.0.0.1:5000/api/datasets/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: incoming.name, data: incoming.data })
        }).catch(err => console.error('Error saving uploaded dataset to backend:', err));

        setDatasets(prev => {
            if (prev.some(d => d.name === incoming.name)) return prev;
            setTimeout(() => setActiveDatasetIndex(prev.length), 0);
            return [...prev, incoming];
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
    
    // Switch to the selected dataset and item
    setActiveDatasetIndex(datasetIndex);
    setActiveItem(itemName);
    setViewMode('table');
    setCurrentPage(1);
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

  const showGraph = (graph, parentItemName = null, datasetIndex = null) => {
      setViewMode('graph');
      setCurrentGraph(graph);
      
      if (datasetIndex !== null) {
          setActiveDatasetIndex(datasetIndex);
      }
      
      if (parentItemName) {
          setActiveItem(parentItemName);
      }
  };

    const handleSaveCell = (rowIndex, colKey, saveType = 'data', directValue) => {
        if (!editingCell && directValue === undefined) return;

        const dataset = datasets[activeDatasetIndex];
        if (!dataset) {
            setEditingCell(null);
            setEditValue("");
            return;
        }

        const nextValue = String(directValue ?? editValue ?? "");
        const subItemIndex = dataset.items?.findIndex(
            item => (item.name || item.subdatasetname) === activeItem
        ) ?? -1;

        const renameColumnInRows = (rows, oldKey, newKey) => {
            return (rows || []).map((row) => {
                const baseRow = row || {};
                if (oldKey === newKey) return baseRow;
                if (!(oldKey in baseRow)) return baseRow;
                const { [oldKey]: oldValue, ...rest } = baseRow;
                return { ...rest, [newKey]: oldValue };
            });
        };

        const setValueInRows = (rows, targetRowIndex, key, value) => {
            const nextRows = [...(rows || [])];
            while (nextRows.length <= targetRowIndex) {
                nextRows.push({});
            }
            const existingRow = nextRows[targetRowIndex] || {};
            nextRows[targetRowIndex] = { ...existingRow, [key]: value };
            return nextRows;
        };

        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;

            if (subItemIndex !== -1) {
                const newItems = [...(d.items || [])];
                const currentItem = newItems[subItemIndex];
                const currentRows = currentItem?.subdatasetdata || [];
                const currentColumns = currentItem?.subdatasetcolumnname || Object.keys(currentRows[0] || {});

                if (saveType === 'sub') {
                    const renamedKey = nextValue.trim();
                    if (!renamedKey || renamedKey === colKey) return d;
                    const nextColumns = currentColumns.includes(colKey)
                        ? currentColumns.map((column) => column === colKey ? renamedKey : column)
                        : [...currentColumns, renamedKey];
                    const nextRows = renameColumnInRows(currentRows, colKey, renamedKey);
                    newItems[subItemIndex] = {
                        ...currentItem,
                        subdatasetcolumnname: nextColumns,
                        subdatasetdata: nextRows,
                    };
                    return { ...d, items: newItems };
                }

                const currentValue = String((currentRows[rowIndex] || {})[colKey] ?? "");
                if (currentValue === nextValue) return d;
                const nextRows = setValueInRows(currentRows, rowIndex, colKey, nextValue);
                const nextColumns = currentColumns.includes(colKey)
                    ? currentColumns
                    : [...currentColumns, colKey];
                newItems[subItemIndex] = {
                    ...currentItem,
                    subdatasetcolumnname: nextColumns,
                    subdatasetdata: nextRows,
                };
                return { ...d, items: newItems };
            }

            const currentRows = d.data || [];
            const currentColumns = normCols(d.columns, currentRows[0]);

            if (saveType === 'sub') {
                const renamedKey = nextValue.trim();
                if (!renamedKey || renamedKey === colKey) return d;
                const nextColumns = currentColumns.includes(colKey)
                    ? currentColumns.map((column) => column === colKey ? renamedKey : column)
                    : [...currentColumns, renamedKey];
                const nextRows = renameColumnInRows(currentRows, colKey, renamedKey);
                return {
                    ...d,
                    columns: nextColumns,
                    data: nextRows,
                };
            }

            const currentValue = String((currentRows[rowIndex] || {})[colKey] ?? "");
            if (currentValue === nextValue) return d;
            const nextRows = setValueInRows(currentRows, rowIndex, colKey, nextValue);
            const nextColumns = currentColumns.includes(colKey)
                ? currentColumns
                : [...currentColumns, colKey];
            return {
                ...d,
                columns: nextColumns,
                data: nextRows,
            };
        }));

        setEditingCell(null);
        setEditValue("");
    };

    // Batch version of handleSaveCell — applies many {rowIndex, colKey, value} changes
    // in a single setDatasets call, avoiding O(N²) functional-update chaining.
    const handleBatchSaveCells = (cells) => {
        if (!cells || cells.length === 0) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;

        const subItemIndex = dataset.items?.findIndex(
            item => (item.name || item.subdatasetname) === activeItem
        ) ?? -1;

        const setValueInRows = (rows, targetRowIndex, key, value) => {
            const nextRows = [...(rows || [])];
            while (nextRows.length <= targetRowIndex) nextRows.push({});
            const existingRow = nextRows[targetRowIndex] || {};
            nextRows[targetRowIndex] = { ...existingRow, [key]: value };
            return nextRows;
        };

        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;

            if (subItemIndex !== -1) {
                const newItems = [...(d.items || [])];
                const currentItem = newItems[subItemIndex];
                let currentRows = [...(currentItem?.subdatasetdata || [])];
                let currentColumns = [...(currentItem?.subdatasetcolumnname || Object.keys(currentRows[0] || {}))];
                for (const { rowIndex, colKey, value } of cells) {
                    currentRows = setValueInRows(currentRows, rowIndex, colKey, value);
                    if (!currentColumns.includes(colKey)) currentColumns.push(colKey);
                }
                newItems[subItemIndex] = { ...currentItem, subdatasetcolumnname: currentColumns, subdatasetdata: currentRows };
                return { ...d, items: newItems };
            }

            let currentRows = [...(d.data || [])];
            let currentColumns = [...normCols(d.columns, currentRows[0])];
            for (const { rowIndex, colKey, value } of cells) {
                currentRows = setValueInRows(currentRows, rowIndex, colKey, value);
                if (!currentColumns.includes(colKey)) currentColumns.push(colKey);
            }
            return { ...d, columns: currentColumns, data: currentRows };
        }));

    };

    const handleDeleteRows = (rowIndices) => {
        if (!rowIndices || rowIndices.length === 0) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        const indexSet = new Set(rowIndices);
        const subItemIndex = dataset.items?.findIndex(
            item => (item.name || item.subdatasetname) === activeItem
        ) ?? -1;
        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;
            if (subItemIndex !== -1) {
                const newItems = [...(d.items || [])];
                const cur = newItems[subItemIndex];
                newItems[subItemIndex] = { ...cur, subdatasetdata: (cur?.subdatasetdata || []).filter((_, ri) => !indexSet.has(ri)) };
                return { ...d, items: newItems };
            }
            return { ...d, data: (d.data || []).filter((_, ri) => !indexSet.has(ri)) };
        }));
        setNotification('Row(s) deleted'); setTimeout(() => setNotification(null), 3000);
    };

    const handleDeleteCols = (colKeys) => {
        if (!colKeys || colKeys.length === 0) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        const keySet = new Set(colKeys);
        const subItemIndex = dataset.items?.findIndex(
            item => (item.name || item.subdatasetname) === activeItem
        ) ?? -1;
        const stripRow = (row) => { const r = { ...row }; for (const k of keySet) delete r[k]; return r; };
        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;
            if (subItemIndex !== -1) {
                const newItems = [...(d.items || [])];
                const cur = newItems[subItemIndex];
                newItems[subItemIndex] = {
                    ...cur,
                    subdatasetcolumnname: (cur?.subdatasetcolumnname || []).filter(c => !keySet.has(c)),
                    subdatasetdata: (cur?.subdatasetdata || []).map(stripRow),
                };
                return { ...d, items: newItems };
            }
            const rawCols = d.columns;
            const currentColumns = (rawCols && rawCols.length > 0)
                ? (typeof rawCols[0] === 'string' ? rawCols : rawCols[0]?.name ? rawCols.map(x => x.name) : Object.keys((d.data || [])[0] || {}))
                : Object.keys((d.data || [])[0] || {});
            return {
                ...d,
                columns: currentColumns.filter(c => !keySet.has(c)),
                data: (d.data || []).map(stripRow),
            };
        }));
        setNotification('Column(s) deleted'); setTimeout(() => setNotification(null), 3000);
    };

    // Insert empty row(s) above or below the reference row index
    const handleInsertRows = (rowIndex, position) => {
        if (rowIndex == null) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        const insertAt = position === 'below' ? rowIndex + 1 : rowIndex;
        const subItemIndex = dataset.items?.findIndex(
            item => (item.name || item.subdatasetname) === activeItem
        ) ?? -1;
        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;
            if (subItemIndex !== -1) {
                const newItems = [...(d.items || [])];
                const cur = newItems[subItemIndex];
                const rows = [...(cur?.subdatasetdata || [])];
                rows.splice(insertAt, 0, {}); 
                newItems[subItemIndex] = { ...cur, subdatasetdata: rows };
                return { ...d, items: newItems };
            }
            const rows = [...(d.data || [])];
            rows.splice(insertAt, 0, {});
            return { ...d, data: rows };
        }));
        setNotification('Row inserted'); setTimeout(() => setNotification(null), 3000);
    };

    // Insert an empty column before or after the reference column key
    const handleInsertCols = (colKey, position) => {
        if (!colKey) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        const subItemIndex = dataset.items?.findIndex(
            item => (item.name || item.subdatasetname) === activeItem
        ) ?? -1;
        // Generate a unique column name
        const genName = (cols) => {
            let n = 1;
            while (cols.includes(`New Column ${n}`)) n++;
            return `New Column ${n}`;
        };
        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;
            if (subItemIndex !== -1) {
                const newItems = [...(d.items || [])];
                const cur = newItems[subItemIndex];
                const cols = [...(cur?.subdatasetcolumnname || Object.keys((cur?.subdatasetdata || [])[0] || {}))];
                const idx = cols.indexOf(colKey);
                const insertAt = idx === -1 ? cols.length : (position === 'after' ? idx + 1 : idx);
                const newName = genName(cols);
                cols.splice(insertAt, 0, newName);
                newItems[subItemIndex] = { ...cur, subdatasetcolumnname: cols };
                return { ...d, items: newItems };
            }
            const currentCols = [...normCols(d.columns, (d.data || [])[0])];
            const idx = currentCols.indexOf(colKey);
            const insertAt = idx === -1 ? currentCols.length : (position === 'after' ? idx + 1 : idx);
            const newName = genName(currentCols);
            currentCols.splice(insertAt, 0, newName);
            return { ...d, columns: currentCols };
        }));
        setNotification('Column inserted'); setTimeout(() => setNotification(null), 3000);
    };

    // Insert blank cells (shift existing cells down or right)
    const handleInsertCells = (rowIndices, colKeys, direction) => {
        if (!rowIndices?.length || !colKeys?.length) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        const subItemIndex = dataset.items?.findIndex(
            item => (item.name || item.subdatasetname) === activeItem
        ) ?? -1;
        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;
            const srcRows = subItemIndex !== -1
                ? (d.items[subItemIndex]?.subdatasetdata || []) : (d.data || []);
            const allCols = subItemIndex !== -1
                ? (d.items[subItemIndex]?.subdatasetcolumnname || Object.keys(srcRows[0] || {}))
                : normCols(d.columns, srcRows[0]);
            let newRows = srcRows.map(r => ({ ...r }));
            if (direction === 'down') {
                // For each col, shift values at/below selected rows downward and insert empty
                const minRow = Math.min(...rowIndices);
                for (const ck of colKeys) {
                    const vals = newRows.map(r => r[ck] ?? '');
                    const before = vals.slice(0, minRow);
                    const after  = vals.slice(minRow);
                    const inserted = [...before, ...Array(rowIndices.length).fill(''), ...after].slice(0, vals.length);
                    newRows = newRows.map((r, ri) => ({ ...r, [ck]: inserted[ri] }));
                }
            } else {
                // For each row, shift values at/right of selected cols rightward and insert empty
                const colSet = new Set(colKeys);
                const firstColIdx = allCols.findIndex(c => colSet.has(c));
                for (const ri of rowIndices) {
                    if (!newRows[ri]) continue;
                    const before = allCols.slice(0, firstColIdx).map(c => newRows[ri][c] ?? '');
                    const after  = allCols.slice(firstColIdx).map(c => newRows[ri][c] ?? '');
                    const inserted = [...before, ...Array(colKeys.length).fill(''), ...after].slice(0, allCols.length);
                    const newRow = {};
                    allCols.forEach((c, ci) => { newRow[c] = inserted[ci] ?? ''; });
                    newRows[ri] = newRow;
                }
            }
            if (subItemIndex !== -1) {
                const newItems = [...d.items];
                newItems[subItemIndex] = { ...newItems[subItemIndex], subdatasetdata: newRows };
                return { ...d, items: newItems };
            }
            return { ...d, data: newRows };
        }));
        setNotification('Cell(s) inserted'); setTimeout(() => setNotification(null), 3000);
    };

    // direction: 'up' — shift cells up in column | 'left' — shift cells left in row
    const handleDeleteCells = (rowIndices, colKeys, direction) => {
        if (!rowIndices?.length || !colKeys?.length) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        const subItemIndex = dataset.items?.findIndex(
            item => (item.name || item.subdatasetname) === activeItem
        ) ?? -1;
        setDatasets(prev => prev.map((d, i) => {
            if (i !== activeDatasetIndex) return d;
            const srcRows = subItemIndex !== -1
                ? (d.items[subItemIndex]?.subdatasetdata || []) : (d.data || []);
            const allCols = subItemIndex !== -1
                ? (d.items[subItemIndex]?.subdatasetcolumnname || Object.keys(srcRows[0] || {}))
                : normCols(d.columns, srcRows[0]);
            let newRows = srcRows.map(r => ({ ...r }));
            if (direction === 'up') {
                const rowSet = new Set(rowIndices);
                for (const ck of colKeys) {
                    const vals = newRows.map(r => r[ck] ?? '');
                    const kept = vals.filter((_, ri) => !rowSet.has(ri));
                    while (kept.length < vals.length) kept.push('');
                    newRows = newRows.map((r, ri) => ({ ...r, [ck]: kept[ri] }));
                }
            } else {
                const colSet = new Set(colKeys);
                for (const ri of rowIndices) {
                    if (!newRows[ri]) continue;
                    const kept = allCols.filter(c => !colSet.has(c)).map(c => newRows[ri][c] ?? '');
                    while (kept.length < allCols.length) kept.push('');
                    const newRow = {};
                    allCols.forEach((c, ci) => { newRow[c] = kept[ci] ?? ''; });
                    newRows[ri] = newRow;
                }
            }
            if (subItemIndex !== -1) {
                const newItems = [...d.items];
                newItems[subItemIndex] = { ...newItems[subItemIndex], subdatasetdata: newRows };
                return { ...d, items: newItems };
            }
            return { ...d, data: newRows };
        }));
        setNotification('Cells deleted'); setTimeout(() => setNotification(null), 3000);
    };

    const handleTableFormatChange = (nextFormat) => {
        if (!nextFormat) return;

        setDatasets(prev => prev.map((dataset, datasetIndex) => {
            if (datasetIndex !== activeDatasetIndex) return dataset;

            const activeSubItemIndex = dataset.items?.findIndex(
                item => (item.name || item.subdatasetname) === activeItem
            ) ?? -1;

            if (activeSubItemIndex !== -1) {
                const newItems = [...(dataset.items || [])];
                newItems[activeSubItemIndex] = {
                    ...newItems[activeSubItemIndex],
                    tableFormat: nextFormat,
                };
                return {
                    ...dataset,
                    items: newItems,
                };
            }

            return {
                ...dataset,
                tableFormat: nextFormat,
            };
        }));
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

  const handleOpenRename = () => {
    const { type, datasetIndex, itemIndex, graphIndex, x, y } = contextMenu;
    closeContextMenu();
    if (type === 'dataset') {
      if (datasetIndex === null || datasetIndex === undefined) return;
      setRenamePopover({ target: 'dataset', datasetIndex, itemIndex: null, graphIndex: null, value: datasets[datasetIndex]?.name ?? '', x, y });
    } else if (type === 'column') {
      const item = datasets[datasetIndex]?.items?.[itemIndex];
      if (!item) return;
      const currentName = item.name || item.subdatasetname || '';
      setRenamePopover({ target: 'column', datasetIndex, itemIndex, graphIndex: null, value: currentName, x, y });
    } else if (type === 'graph') {
      const graph = datasets[datasetIndex]?.items?.[itemIndex]?.graphs?.[graphIndex];
      if (!graph) return;
      setRenamePopover({ target: 'graph', datasetIndex, itemIndex, graphIndex, value: graph.name || '', x, y });
    }
    setTimeout(() => renameInputRef.current?.select(), 0);
  };

  const handleCommitRename = async () => {
    if (!renamePopover) return;
    const { target, datasetIndex, itemIndex, graphIndex, value } = renamePopover;
    const trimmed = value.trim();
    setRenamePopover(null);
    if (!trimmed) return;

    if (target === 'dataset') {
      const current = datasets[datasetIndex]?.name;
      if (trimmed === current) return;
      if (datasets.some((d, i) => i !== datasetIndex && d.name === trimmed)) {
        setNotification(`Name "${trimmed}" is already taken`);
        setTimeout(() => setNotification(null), 3000);
        return;
      }
      setDatasets(prev => prev.map((d, i) => i === datasetIndex ? { ...d, name: trimmed } : d));
      const bId = datasets[datasetIndex]?.backendId;
      if (bId) {
        fetch(`http://127.0.0.1:5000/api/datasets/${bId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmed }),
        }).catch(err => console.error('Error renaming dataset on backend:', err));
      }
    } else if (target === 'column') {
      const item = datasets[datasetIndex]?.items?.[itemIndex];
      if (!item) return;
      const oldName = item.name || item.subdatasetname || '';
      if (trimmed === oldName) return;
      setDatasets(prev => prev.map((d, di) => {
        if (di !== datasetIndex) return d;
        const newItems = [...d.items];
        newItems[itemIndex] = { ...newItems[itemIndex], name: trimmed, subdatasetname: trimmed };
        return { ...d, items: newItems };
      }));
      if (activeDatasetIndex === datasetIndex && activeItem === oldName) {
        setActiveItem(trimmed);
      }
    } else if (target === 'graph') {
      const graph = datasets[datasetIndex]?.items?.[itemIndex]?.graphs?.[graphIndex];
      if (!graph) return;
      if (trimmed === graph.name) return;
      const wasActive = currentGraph?.name === graph.name && activeDatasetIndex === datasetIndex;
      setDatasets(prev => prev.map((d, di) => {
        if (di !== datasetIndex) return d;
        const newItems = [...d.items];
        const newGraphs = [...(newItems[itemIndex].graphs || [])];
        newGraphs[graphIndex] = { ...newGraphs[graphIndex], name: trimmed };
        newItems[itemIndex] = { ...newItems[itemIndex], graphs: newGraphs };
        return { ...d, items: newItems };
      }));
      if (wasActive) {
        setCurrentGraph(prev => prev ? { ...prev, name: trimmed } : prev);
      }
    }

    setNotification(`Renamed to "${trimmed}"`);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleDeleteDataset = () => {
    const idx = contextMenu.datasetIndex;
    closeContextMenu();
    if (idx === null || idx === undefined) return;

    const target = datasets[idx];
    // Fire-and-forget backend delete
    if (target?.backendId) {
      fetch(`http://127.0.0.1:5000/api/datasets/${target.backendId}`, { method: 'DELETE' })
        .catch(err => console.error('Error deleting dataset from backend:', err));
    }

    const wasActive = activeDatasetIndex === idx;
    const wasAfter  = activeDatasetIndex > idx;

    setDatasets(prev => prev.filter((_, i) => i !== idx));

    if (wasActive) {
      setActiveDatasetIndex(Math.max(0, idx - 1));
      setActiveItem(null);
      setViewMode('table');
    } else if (wasAfter) {
      setActiveDatasetIndex(prev => prev - 1);
    }

    setNotification(`Dataset "${target?.name}" deleted`);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleDuplicateDataset = async () => {
    const idx = contextMenu.datasetIndex;
    closeContextMenu();
    if (idx === null || idx === undefined) return;

    const source = datasets[idx];
    if (!source) return;

    // Build a unique name
    const baseName = `${source.name} (Copy)`;
    let finalName  = baseName;
    let counter    = 1;
    while (datasets.some(d => d.name === finalName)) {
      finalName = `${baseName} (${counter++})`;
    }

    // Save duplicate to backend
    let backendId = null;
    try {
      const response = await fetch('http://127.0.0.1:5000/api/datasets/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: finalName, data: source.data })
      });
      if (response.ok) {
        const json = await response.json();
        backendId = json.dataset?.id ?? null;
      }
    } catch (err) {
      console.error('Error duplicating dataset to backend:', err);
    }

    // Deep-clone so items/graphs are truly independent
    const duplicate = {
      ...JSON.parse(JSON.stringify(source)),
      name: finalName,
      expanded: true,
    };
    if (backendId != null) duplicate.backendId = backendId;
    else delete duplicate.backendId;

    setDatasets(prev => {
      const next = [...prev];
      next.splice(idx + 1, 0, duplicate);
      setTimeout(() => {
        setActiveDatasetIndex(idx + 1);
        setActiveItem(null);
        setViewMode('table');
      }, 0);
      return next;
    });

    setNotification(`Dataset "${finalName}" created`);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleDeleteColumn = () => {
    const { datasetIndex, itemIndex } = contextMenu;
    closeContextMenu();
    if (datasetIndex === null || itemIndex === null) return;
    const item = datasets[datasetIndex]?.items?.[itemIndex];
    if (!item) return;
    const itemName = item.name || item.subdatasetname;
    // Clear active state if this item or its graphs were active
    if (activeDatasetIndex === datasetIndex && activeItem === itemName) {
      setActiveItem(null);
      setViewMode('table');
      setCurrentGraph(null);
    }
    if (currentGraph && (item.graphs || []).some(g => g.name === currentGraph.name) && activeDatasetIndex === datasetIndex) {
      setCurrentGraph(null);
      setViewMode('table');
    }
    setDatasets(prev => prev.map((d, di) => {
      if (di !== datasetIndex) return d;
      return { ...d, items: d.items.filter((_, ii) => ii !== itemIndex) };
    }));
    setNotification('Report deleted');
    setTimeout(() => setNotification(null), 3000);
  };

  const handleDeleteGraph = () => {
    const { datasetIndex, itemIndex, graphIndex } = contextMenu;
    closeContextMenu();
    if (datasetIndex === null || itemIndex === null || graphIndex === null) return;
    const item = datasets[datasetIndex]?.items?.[itemIndex];
    const graph = item?.graphs?.[graphIndex];
    if (!graph) return;
    const itemName = item.name || item.subdatasetname;
    if (currentGraph?.name === graph.name && activeDatasetIndex === datasetIndex && activeItem === itemName) {
      setCurrentGraph(null);
      setViewMode('table');
    }
    setDatasets(prev => prev.map((d, di) => {
      if (di !== datasetIndex) return d;
      const newItems = [...d.items];
      newItems[itemIndex] = { ...newItems[itemIndex], graphs: newItems[itemIndex].graphs.filter((_, gi) => gi !== graphIndex) };
      return { ...d, items: newItems };
    }));
    setNotification('Graph deleted');
    setTimeout(() => setNotification(null), 3000);
  };

  const handleContextMenu = (e, type, datasetIndex, itemIndex = null, graphIndex = null) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      show: true,
      x: e.clientX,
      y: e.clientY,
      type,
      datasetIndex,
      itemIndex,
      graphIndex
    });
  };

  const closeContextMenu = () => {
    setContextMenu({ show: false, x: 0, y: 0, type: null, datasetIndex: null, itemIndex: null, graphIndex: null });
  };

  // Close context menu on click outside
  useEffect(() => {
    const handleClick = () => closeContextMenu();
    if (contextMenu.show) {
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
  }, [contextMenu.show]);

  // Close rename popover on click outside (Escape is handled by the input)
  useEffect(() => {
    const handleClick = () => setRenamePopover(null);
    if (renamePopover) {
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
  }, [renamePopover]);

  return (
    <div className={`relative w-screen h-screen bg-[#F3F4F6] overflow-hidden font-sans ${tw.textPrimary}`} style={{ width: '100vw', height: '100vh' }}>
      <TopNav />

      <Sidebar 
          isSidebarOpen={isSidebarOpen} 
          setIsSidebarOpen={setIsSidebarOpen} 
          datasets={datasets} 
          setDatasets={setDatasets} 
          activeDatasetIndex={activeDatasetIndex} 
          selectDataset={selectDataset} 
          activeItem={activeItem} 
          toggleDatasetExpansion={toggleDatasetExpansion} 
          toggleSubDatasetExpansion={toggleSubDatasetExpansion}
          toggleColumn={toggleColumn}
          currentGraph={currentGraph} 
          viewMode={viewMode} 
          showGraph={showGraph} 
          handleFileUpload={handleFileUpload}
          handleCreateEmptySheet={handleCreateEmptySheet}
          handleContextMenu={handleContextMenu}
          showContent={showContent}
      />

      <div className={`absolute top-20 right-0 bottom-0 transition-all duration-300 ${isSidebarOpen ? 'left-[230px]' : 'left-12'} flex flex-row overflow-hidden`}>
        <div className="flex-1 px-4 pt-4 flex flex-col overflow-hidden min-w-0 h-full">
            <div className="flex-1 overflow-hidden relative bg-white rounded-t-lg shadow-sm border border-gray-200 min-w-0 flex flex-col h-full">
             {viewMode === 'table' && isReport ? (
                 <ReportTableView data={tableData} />
             ) : viewMode === 'table' ? (
                 <TableView 
                    datasets={datasets}
                    activeDatasetIndex={activeDatasetIndex}
                    tableData={tableData}
                    tableColumns={tableColumns}
                         tableFormat={tableFormat}
                         onTableFormatChange={handleTableFormatChange}
                    currentPage={currentPage}
                    setCurrentPage={setCurrentPage}
                    pageInput={pageInput}
                    handlePageInputChange={(e) => setPageInput(e.target.value)}
                    handlePageInputCommit={handlePageInputCommit}
                    handlePageInputKeyDown={handlePageInputKeyDown}
                    rowsPerPage={rowsPerPage}
                    editingCell={editingCell}
                    setEditingCell={setEditingCell}
                    editValue={editValue}
                    setEditValue={setEditValue}
                    handleSaveCell={handleSaveCell}
                    handleBatchSaveCells={handleBatchSaveCells}
                    handleDeleteRows={handleDeleteRows}
                    handleDeleteCols={handleDeleteCols}
                    handleDeleteCells={handleDeleteCells}
                    handleInsertRows={handleInsertRows}
                    handleInsertCols={handleInsertCols}
                    handleInsertCells={handleInsertCells}
                 />
             ) : (
                 <GraphView currentGraph={currentGraph} />
             )}
            </div>
        </div>

           <div className="flex flex-col h-full">
            {/* Show Create Panel only when not in Graph View, or if user desires always visible. 
                Preserving original logic: Only in Table View (since Graph View takes full focus usually) */}
            {viewMode !== 'graph' && (
               <GraphCreatorPanel 
                    selectedGraphType={selectedGraphType}
                    setSelectedGraphType={setSelectedGraphType}
                    isGraphDropdownOpen={isGraphDropdownOpen}
                    setIsGraphDropdownOpen={setIsGraphDropdownOpen}
                    graphConfig={graphConfig}
                    setGraphConfig={setGraphConfig}
                    handleCreateGraph={handleCreateGraph}
                    getColumnsByType={getColumnsByType}
                    activeDatasetIndex={activeDatasetIndex}
                    setActiveDatasetIndex={setActiveDatasetIndex}
                    setActiveItem={setActiveItem}
                    datasets={datasets}
                    setDatasets={setDatasets}
                    onFitSaved={handleFitSaved}
               />
            )}
           </div>
      </div>

      {/* Context Menu */}
      {contextMenu.show && (() => {
        // Estimated menu dimensions — used to flip before overflowing the viewport
        const menuW = 180;
        const menuH = contextMenu.type === 'dataset' ? 156 : contextMenu.type === 'graph' ? 96 : 156;
        const top  = contextMenu.y + menuH > window.innerHeight - 8
          ? Math.max(4, contextMenu.y - menuH)
          : contextMenu.y;
        const left = contextMenu.x + menuW > window.innerWidth - 8
          ? Math.max(4, contextMenu.x - menuW)
          : contextMenu.x;
        return (
        <div
          className="fixed bg-white rounded-lg shadow-lg z-50 min-w-[160px] py-1 border border-gray-200"
          style={{ top, left }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.type === 'dataset' && (
            <>
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={handleDuplicateDataset}
              >
                <MdContentCopy size={14} />
                Duplicate
              </div>
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={handleOpenRename}
              >
                <MdEdit size={14} />
                Rename
              </div>
              <hr className="border-gray-200 my-1" />
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-red-50 text-red-600 cursor-pointer text-sm"
                onClick={handleDeleteDataset}
              >
                <MdDelete size={14} />
                Delete
              </div>
            </>
          )}
          {contextMenu.type === 'column' && (
            <>
              <div className="px-3 py-2 hover:bg-green-100 text-green-700 cursor-pointer text-sm">
                + Add Graph
              </div>
              <div className="px-3 py-2 hover:bg-green-100 text-green-700 cursor-pointer text-sm">
                + Add Analysis
              </div>
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={handleOpenRename}
              >
                <MdEdit size={14} />
                Rename
              </div>
              <hr className="border-gray-200 my-1" />
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-red-50 text-red-600 cursor-pointer text-sm"
                onClick={handleDeleteColumn}
              >
                <MdDelete size={14} />
                Delete
              </div>
            </>
          )}
          {contextMenu.type === 'graph' && (
            <>
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={handleOpenRename}
              >
                <MdEdit size={14} />
                Rename
              </div>
              <hr className="border-gray-200 my-1" />
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-red-50 text-red-600 cursor-pointer text-sm"
                onClick={handleDeleteGraph}
              >
                <MdDelete size={14} />
                Delete
              </div>
            </>
          )}
        </div>
        );
      })()}

      {/* Rename Popover */}
      {renamePopover && (() => {
        const popW = 280;
        const popH = 160;
        const top  = renamePopover.y + popH > window.innerHeight - 8
          ? Math.max(4, renamePopover.y - popH)
          : renamePopover.y;
        const left = renamePopover.x + popW > window.innerWidth - 8
          ? Math.max(4, renamePopover.x - popW)
          : renamePopover.x;
        return (
          <div
            className="fixed z-50 flex flex-col rounded-2xl overflow-hidden"
            style={{
              top, left, width: popW,
              background: 'rgba(255,255,255,0.85)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              boxShadow: '0 8px 32px rgba(45,74,62,0.18), 0 1.5px 6px rgba(45,74,62,0.10)',
              border: '1px solid rgba(209,213,208,0.7)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header bar */}
            <div className="flex items-center gap-2 px-4 pt-4 pb-2">
              <div className="flex items-center justify-center w-7 h-7 rounded-full" style={{ background: '#2D4A3E' }}>
                <MdEdit size={14} color="#EFF1E9" />
              </div>
              <span className="text-sm font-bold tracking-tight" style={{ color: '#2D4A3E' }}>
                {renamePopover?.target === 'graph' ? 'Rename graph' : renamePopover?.target === 'column' ? 'Rename report' : 'Rename dataset'}
              </span>
            </div>

            {/* Input */}
            <div className="px-4 pb-3">
              <input
                ref={renameInputRef}
                className="w-full bg-transparent text-sm font-medium outline-none border-0 border-b-2 py-1.5 transition-colors duration-150"
                style={{
                  color: '#2D4A3E',
                  borderColor: '#2F8F6A',
                  caretColor: '#2F8F6A',
                }}
                value={renamePopover.value}
                autoFocus
                placeholder="Enter new name…"
                onChange={(e) => setRenamePopover(r => ({ ...r, value: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter')  { e.preventDefault(); handleCommitRename(); }
                  if (e.key === 'Escape') { e.preventDefault(); setRenamePopover(null); }
                }}
              />
            </div>

            {/* Footer */}
            <div className="flex gap-2 px-4 pb-4 justify-end">
              <button
                className="px-4 py-1.5 text-xs font-semibold rounded-full transition-all duration-150"
                style={{ background: '#EFF1E9', color: '#2D4A3E' }}
                onMouseEnter={e => e.currentTarget.style.background = '#D1D5D0'}
                onMouseLeave={e => e.currentTarget.style.background = '#EFF1E9'}
                onClick={() => setRenamePopover(null)}
              >Cancel</button>
              <button
                className="px-4 py-1.5 text-xs font-semibold rounded-full transition-all duration-150"
                style={{ background: '#2D4A3E', color: '#EFF1E9' }}
                onMouseEnter={e => e.currentTarget.style.background = '#1f352c'}
                onMouseLeave={e => e.currentTarget.style.background = '#2D4A3E'}
                onClick={handleCommitRename}
              >Rename</button>
            </div>
          </div>
        );
      })()}

      {/* Notification Toast */}
      {notification && (
        <div className={`fixed bottom-8 right-8 ${tw.bgSecondary} border ${tw.borderPrimary} ${tw.textPrimary} px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 z-50 animate-fade-in-up`}>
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