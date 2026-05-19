import { useState, useEffect, useRef } from "react";
import TopNav from "./TopBar";
import { MdContentCopy, MdEdit, MdDelete } from "react-icons/md";
import { useLocation } from "react-router-dom";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import Sidebar from "./dataset-graph/Sidebar";
import GraphCreatorPanel from "./dataset-graph/GraphCreatorPanel";
import TableView from "./dataset-graph/TableView";
import GraphView from "./dataset-graph/GraphView";
import { brand, tw, chart } from '../theme/colors';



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
    <div className={`relative w-screen h-screen bg-[${brand.surface}] overflow-hidden font-sans ${tw.textPrimary}`}>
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
          handleContextMenu={handleContextMenu}
          showContent={isSidebarOpen}
      />

      <div className={`absolute top-20 right-0 bottom-0 transition-all duration-300 ${isSidebarOpen ? 'left-[230px]' : 'left-12'} flex flex-row overflow-hidden`}>
        <div className="flex-1 p-4 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto relative bg-white rounded-lg shadow-sm border border-gray-200">
             {viewMode === 'table' ? (
                 <TableView 
                    datasets={datasets}
                    activeDatasetIndex={activeDatasetIndex}
                    tableData={tableData}
                    tableColumns={tableColumns}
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
                    datasets={datasets}
               />
            )}
           </div>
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