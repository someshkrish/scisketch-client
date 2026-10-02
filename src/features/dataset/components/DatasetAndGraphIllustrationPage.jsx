import { useState, useEffect, useRef, useMemo, useLayoutEffect, useReducer, useCallback, lazy } from "react";
import { createPortal } from "react-dom";
import TopNav from '@/features/sketch/components/TopBar';
import { MdContentCopy, MdEdit, MdDelete, MdAdd, MdMenu, MdKeyboardArrowDown, MdSettings, MdHistory, MdTableChart, MdArrowBack, MdArrowForward, MdOutlineRemoveRedEye, MdBarChart } from "react-icons/md";
import { useLocation, useNavigate } from "react-router-dom";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import VariablesSidebar from '@/features/graph/components/VariablesSidebar';
import RightGraphSidebar from '@/features/graph/components/RightGraphSidebar';
import GraphCreatorPanel from '@/features/graph/components/GraphCreatorPanel';
import TableView from '@/features/graph/components/TableView';
import ReportTableView from '@/features/graph/components/ReportTableView';
import GraphView from '@/features/graph/components/GraphView';
import GraphEditPanel from '@/features/graph/components/GraphEditPanel';
import FilterYourDataModal from '@/features/graph/components/FilterYourDataModal';
import { tw, chart } from '@/theme/colors';
import CustomDropdown from '@/components/ui/CustomDropdown';
import MessageBox from '@/components/ui/MessageBox';
import { useI18n } from '@/features/i18n';
import MountOnFirstOpen from '@/utils/MountOnFirstOpen';

const AnalysisExportModal = lazy(() => import('@/features/export/components/AnalysisExportModal'));
import { fetchProjectDatasets, createDataset, updateDataset, deleteDataset, saveAnalysis, generateChart, renameSketch, fetchGraphEditContext, fetchGraphs, updateGraphConfig, getSketch } from '@/services';
import { graphSheetsReducer, initialGraphSheetsState } from '@/features/graph';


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



// Helper: calculate mean/median group statistics and standard deviations
const aggregateMeanMedian = (data, xCol, yCols, groupCol) => {
  if (!data || data.length === 0) return [];
  if (!xCol) return data;
  if (!yCols || yCols.length === 0) return data;

  const groups = {};
  data.forEach(row => {
    const xVal = row[xCol] !== undefined && row[xCol] !== null ? String(row[xCol]) : 'Unknown';
    const groupVal = groupCol && row[groupCol] !== undefined && row[groupCol] !== null ? String(row[groupCol]) : '';
    const key = groupCol ? `${xVal}||${groupVal}` : xVal;

    if (!groups[key]) {
      groups[key] = {
        xVal,
        groupVal,
        yVals: {}
      };
      yCols.forEach(col => {
        groups[key].yVals[col] = [];
      });
    }

    yCols.forEach(col => {
      if (row[col] !== undefined && row[col] !== null && row[col] !== '') {
        const val = Number(row[col]);
        if (!isNaN(val)) {
          groups[key].yVals[col].push(val);
        }
      }
    });
  });

  return Object.values(groups).map(g => {
    const row = {
      [xCol]: g.xVal
    };
    if (groupCol) {
      row[groupCol] = g.groupVal;
    }
    yCols.forEach(col => {
      const vals = g.yVals[col];
      if (vals.length === 0) {
        row[col] = 0;
        row[`${col}_sd`] = 0;
      } else {
        const sum = vals.reduce((sumVal, val) => sumVal + val, 0);
        const mean = sum / vals.length;
        row[col] = mean;

        let sd = 0;
        if (vals.length > 1) {
          const sumOfSquares = vals.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0);
          sd = Math.sqrt(sumOfSquares / (vals.length - 1));
        }
        row[`${col}_sd`] = sd;
      }
    });
    return row;
  });
};

// Helper: sanitize input data by removing rows with undefined/null/empty/none values in selected columns
const sanitizeGraphData = (data, config) => {
  if (!data || data.length === 0) return [];
  
  const datasetColumns = Object.keys(data[0] || {});
  const configColumns = [];
  Object.keys(config || {}).forEach(key => {
    const val = config[key];
    if (typeof val === 'string' && val.trim() !== '') {
      if (datasetColumns.includes(val)) {
        configColumns.push(val);
      }
    } else if (Array.isArray(val)) {
      val.forEach(v => {
        if (typeof v === 'string' && v.trim() !== '' && datasetColumns.includes(v)) {
          configColumns.push(v);
        }
      });
    }
  });

  const activeCols = [...new Set(configColumns)];

  return data.filter(row => {
    if (!row || Object.keys(row).length === 0) return false;
    
    let isValid = true;
    for (const col of activeCols) {
      if (col in row) {
        const val = row[col];
        if (val === undefined || val === null || String(val).trim() === '' || String(val).toLowerCase() === 'undefined' || String(val).toLowerCase() === 'none' || String(val).toLowerCase() === 'unknown') {
          isValid = false;
          break;
        }
      } else {
        isValid = false;
        break;
      }
    }
    return isValid;
  });
};

// Helper: unified robust payload generator
const buildGraphPayload = (graphType, data, config, chartTitle, xLabel, yLabel, style) => {
  const sanitizedData = sanitizeGraphData(data, config);
  const x = config.xAxis;
  const yAxes = (config.yAxes && config.yAxes.length > 0) ? config.yAxes : (config.yAxis ? [config.yAxis] : []);
  const y = yAxes[0] || '';
  const groupCol = config.grouping;
  const category = config.category;
  const value = config.value;

  let processedData = sanitizedData;
  if (['mean_point', 'line'].includes(graphType)) {
    processedData = aggregateMeanMedian(sanitizedData, x, yAxes, groupCol);
  }

  const buildSeriesPayload = (endpoint, ptMapper) => {
    if (yAxes.length === 0) return null;
    if (yAxes.length > 1) {
      const series = yAxes.map(yName => ({ name: yName, points: processedData.map(d => ptMapper(d, yName)) }));
      return { endpoint, body: { data: series, title: chartTitle, x_label: xLabel || x, y_label: yLabel || yAxes.join(', '), style, graphType } };
    }
    if (groupCol && processedData.length > 0 && groupCol in processedData[0]) {
      const groups = [...new Set(processedData.map(d => d[groupCol]))].filter(v => v != null && v !== '');
      const series = groups.map(g => ({
        name: String(g),
        points: processedData.filter(d => d[groupCol] === g).map(d => ptMapper(d, y)),
      }));
      return { endpoint, body: { data: series, title: chartTitle, x_label: xLabel || x, y_label: yLabel || y, style, graphType } };
    }
    return { endpoint, body: { data: processedData.map(d => ptMapper(d, y)), title: chartTitle, x_label: xLabel || x, y_label: yLabel || y, style, graphType } };
  };

  if (['bar', 'column'].includes(graphType)) {
    return buildSeriesPayload('/api/chart/bar/base64', (d, yCol) => ({ label: String(d[x]), value: Number(d[yCol]) }));
  } else if (graphType === 'barh') {
    return buildSeriesPayload('/api/chart/barh/base64', (d, yCol) => ({ label: String(d[x]), value: Number(d[yCol]) }));
  } else if (['line', 'dose_response', 'mean_line'].includes(graphType)) {
    return buildSeriesPayload('/api/chart/line/base64', (d, yCol) => ({
      x: isNaN(Number(d[x])) ? String(d[x]) : Number(d[x]),
      y: Number(d[yCol]),
      yerr: d[`${yCol}_sd`]
    }));
  } else if (graphType === 'scatter') {
    return buildSeriesPayload('/api/chart/scatter/base64', (d, yCol) => ({ x: Number(d[x]), y: Number(d[yCol]) }));
  } else if (graphType === 'mean_point') {
    return buildSeriesPayload('/api/chart/scatter/base64', (d, yCol) => ({ x: String(d[x]), y: Number(d[yCol]), yerr: d[`${yCol}_sd`] }));
  } else if (graphType === 'box') {
    if (yAxes.length > 1) {
      const boxData = yAxes.map(yName => ({ label: yName, values: sanitizedData.map(d => Number(d[yName])).filter(v => !isNaN(v)) }));
      return { endpoint: '/api/chart/box/base64', body: { data: boxData, title: chartTitle, x_label: xLabel || 'Column', y_label: yLabel || yAxes.join(', '), style } };
    } else {
      if (x) {
        return {
          endpoint: '/api/chart/box/base64',
          body: {
            data: sanitizedData,
            x_col: x,
            y_col: y,
            group_col: groupCol || null,
            title: chartTitle,
            x_label: xLabel || x,
            y_label: yLabel || y,
            style
          }
        };
      } else {
        const activeGroupCol = groupCol;
        const groups = activeGroupCol ? [...new Set(sanitizedData.map(d => d[activeGroupCol]))].filter(Boolean) : [y];
        const boxData = activeGroupCol
          ? groups.map(g => ({ label: String(g), values: sanitizedData.filter(d => d[activeGroupCol] === g).map(d => Number(d[y])).filter(v => !isNaN(v)) }))
          : [{ label: y, values: sanitizedData.map(d => Number(d[y])).filter(v => !isNaN(v)) }];
        return { endpoint: '/api/chart/box/base64', body: { data: boxData, title: chartTitle, x_label: xLabel || activeGroupCol || 'Group', y_label: yLabel || y, style } };
      }
    }
  } else if (graphType === 'violin') {
    if (yAxes.length > 1) {
      const violinData = yAxes.map(yName => ({ label: yName, values: sanitizedData.map(d => Number(d[yName])).filter(v => !isNaN(v)) }));
      return { endpoint: '/api/chart/violin/base64', body: { data: violinData, title: chartTitle, x_label: xLabel || 'Column', y_label: yLabel || yAxes.join(', '), style } };
    } else {
      if (x) {
        return {
          endpoint: '/api/chart/violin/base64',
          body: {
            data: sanitizedData,
            x_col: x,
            y_col: y,
            group_col: groupCol || null,
            title: chartTitle,
            x_label: xLabel || x,
            y_label: yLabel || y,
            style
          }
        };
      } else {
        const activeGroupCol = groupCol;
        const groups = activeGroupCol ? [...new Set(sanitizedData.map(d => d[activeGroupCol]))].filter(Boolean) : ['All Data'];
        const violinData = activeGroupCol
          ? groups.map(g => ({ label: String(g), values: sanitizedData.filter(d => d[activeGroupCol] === g).map(d => Number(d[y])).filter(v => !isNaN(v)) }))
          : [{ label: y, values: sanitizedData.map(d => Number(d[y])).filter(v => !isNaN(v)) }];
        return { endpoint: '/api/chart/violin/base64', body: { data: violinData, title: chartTitle, x_label: xLabel || activeGroupCol || 'Group', y_label: yLabel || y, style } };
      }
    }
  } else if (['pie', 'donut'].includes(graphType)) {
    const pieData = sanitizedData.map(d => ({ label: String(d[category]), value: Number(d[value]) }));
    return { endpoint: '/api/chart/pie/base64', body: { data: pieData, title: chartTitle, style, graphType } };
  } else if (graphType === 'heatmap') {
    const hx = config.xAxis; const hy = config.yAxis;
    const valCol = config.value || (sanitizedData.length > 0 ? Object.keys(sanitizedData[0]).find(k => k !== hx && k !== hy && !isNaN(Number(sanitizedData[0][k]))) : null);
    const xVals = [...new Set(sanitizedData.map(d => String(d[hx])))].sort();
    const yVals = [...new Set(sanitizedData.map(d => String(d[hy])))].sort();
    const matrix = yVals.map(() => xVals.map(() => 0));
    sanitizedData.forEach(d => {
      const xi = xVals.indexOf(String(d[hx])); const yi = yVals.indexOf(String(d[hy]));
      if (xi !== -1 && yi !== -1) matrix[yi][xi] = Number(d[valCol]) || 0;
    });
    return { endpoint: '/api/chart/heatmap/base64', body: { matrix, x_labels: xVals, y_labels: yVals, title: chartTitle, style } };
  } else if (graphType === 'well_plate') {
    const hx = config.xAxis; const hy = config.yAxis;
    const valCol = config.value || (sanitizedData.length > 0 ? Object.keys(sanitizedData[0]).find(k => k !== hx && k !== hy && !isNaN(Number(sanitizedData[0][k]))) : null);
    
    const points = sanitizedData.map(d => ({
      row: d[hy],
      col: d[hx],
      value: Number(d[valCol]) || 0
    }));
    
    return {
      endpoint: '/api/chart/well_plate/base64',
      body: {
        data: points,
        x_label: xLabel || hx,
        y_label: yLabel || hy,
        title: chartTitle,
        style
      }
    };
  } else if (graphType === 'histogram') {
    return { endpoint: '/api/chart/histogram/base64', body: { data: sanitizedData, title: chartTitle, x_label: xLabel || config.column || 'Values', column: config.column, style } };
  } else if (graphType === 'bubble') {
    const bubbleData = sanitizedData.map(d => ({ x: Number(d[config.xAxis]), y: Number(d[config.yAxis]), z: Number(d[config.zAxis]) }));
    return { endpoint: '/api/chart/bubble/base64', body: { data: bubbleData, title: chartTitle, x_label: xLabel || config.xAxis, y_label: yLabel || config.yAxis, style } };
  } else if (graphType === 'radar') {
    const labels = sanitizedData.map(d => String(d[config.xAxis]));
    const series = yAxes.map(yName => {
      const s = { name: yName };
      labels.forEach((l, i) => { s[l] = Number(sanitizedData[i][yName]); });
      return s;
    });
    return { endpoint: '/api/chart/radar/base64', body: { data: series, labels, title: chartTitle, style } };
  } else if (graphType === 'volcano') {
    return { endpoint: '/api/chart/volcano/base64', body: { data: sanitizedData, title: chartTitle, fc_col: config.fc_col, p_col: config.p_col, style } };
  } else if (graphType === 'swarm') {
    return { endpoint: '/api/chart/swarm/base64', body: { data: sanitizedData, title: chartTitle, x_col: config.xAxis, y_col: config.yAxis, x_label: xLabel || config.xAxis, y_label: yLabel || config.yAxis, style } };
  } else if (graphType === 'survival') {
    return { endpoint: '/api/chart/survival/base64', body: { data: sanitizedData, title: chartTitle, time_col: config.time_col, event_col: config.event_col, group_col: config.group_col, style } };
  } else if (graphType === 'ternary') {
    return { endpoint: '/api/chart/ternary/base64', body: { data: sanitizedData, title: chartTitle, top_col: config.top_col, left_col: config.left_col, right_col: config.right_col, style } };
  } else if (graphType === 'doseresponse') {
    return { endpoint: '/api/chart/doseresponse/base64', body: { data: sanitizedData, title: chartTitle, x_col: config.xAxis, y_col: config.yAxis, group_col: config.grouping, style } };
  } else if (graphType === 'enzymekinetics') {
    return { endpoint: '/api/chart/enzymekinetics/base64', body: { data: sanitizedData, title: chartTitle, x_col: config.xAxis, y_col: config.yAxis, show_lineweaver_burk: config.show_lineweaver_burk, style } };
  } else if (graphType === 'clusteredheatmap') {
    return { endpoint: '/api/chart/clusteredheatmap/base64', body: { data: sanitizedData, title: chartTitle, columns: config.columns, metric: config.metric, style } };
  } else if (graphType === 'pcabiplot') {
    return { endpoint: '/api/chart/pcabiplot/base64', body: { data: sanitizedData, title: chartTitle, columns: config.columns, group_col: config.group_col, style } };
  } else if (graphType === 'circos') {
    return { endpoint: '/api/chart/circos/base64', body: { data: sanitizedData, title: chartTitle, source_col: config.source_col, target_col: config.target_col, weight_col: config.weight_col, style } };
  } else if (graphType === 'sequencelogo') {
    return { endpoint: '/api/chart/sequencelogo/base64', body: { data: sanitizedData, title: chartTitle, sequence_col: config.sequence_col, style } };
  } else if (graphType === 'violinjitter') {
    return { endpoint: '/api/chart/violinjitter/base64', body: { data: sanitizedData, title: chartTitle, x_col: config.xAxis, y_col: config.yAxis, show_jitter: config.show_jitter, style } };
  } else if (graphType === 'dendrogram') {
    return { endpoint: '/api/chart/dendrogram/base64', body: { data: sanitizedData, title: chartTitle, columns: config.columns, label_col: config.label_col, style } };
  } else {
    // fallback to bar
    const barData = sanitizedData.filter(d => d[x] !== undefined && d[y] !== undefined).map(d => ({ label: String(d[x]), value: Number(d[y]) }));
    return { endpoint: '/api/chart/bar/base64', body: { data: barData, title: chartTitle, x_label: xLabel || x, y_label: yLabel || y, style } };
  }
};

const base64ToBlob = (base64, mime) => {
  const byteString = atob(base64.split(',')[1]);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new Blob([ab], { type: mime });
};

const applyDataFilters = (data, filters) => {
  if (!filters || filters.length === 0) return data;
  return data.filter(row =>
    filters.every(f => {
      if (!f.column || !f.selectedValues || f.selectedValues.length === 0) return true;
      return f.selectedValues.includes(String(row[f.column]));
    })
  );
};

// Premium classified SVGs for Graph Type catalog
const ColumnIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <rect x="5" y="11" width="3" height="9" fill="#F48FB1" stroke="#F48FB1" />
    <line x1="6.5" y1="8" x2="6.5" y2="11" stroke="#C2185B" />
    <line x1="5.5" y1="8" x2="7.5" y2="8" stroke="#C2185B" />
    <rect x="11" y="7" width="3" height="13" fill="#A5D6A7" stroke="#A5D6A7" />
    <line x1="12.5" y1="4" x2="12.5" y2="7" stroke="#2E7D32" />
    <line x1="11.5" y1="4" x2="13.5" y2="4" stroke="#2E7D32" />
    <rect x="17" y="14" width="3" height="6" fill="#90CAF9" stroke="#90CAF9" />
    <line x1="18.5" y1="11" x2="18.5" y2="14" stroke="#1565C0" />
    <line x1="17.5" y1="11" x2="19.5" y2="11" stroke="#1565C0" />
  </svg>
);

const HorizontalBarIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <rect x="4" y="5" width="9" height="3" fill="#F48FB1" stroke="#F48FB1" />
    <rect x="4" y="11" width="13" height="3" fill="#A5D6A7" stroke="#A5D6A7" />
    <rect x="4" y="17" width="6" height="3" fill="#90CAF9" stroke="#90CAF9" />
  </svg>
);

const BoxPlotIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <line x1="6" y1="6" x2="6" y2="18" stroke="#C2185B" strokeDasharray="2 2" />
    <rect x="4.5" y="9" width="3" height="6" fill="#F48FB1" stroke="#C2185B" />
    <line x1="4.5" y1="12" x2="7.5" y2="12" stroke="#C2185B" strokeWidth="1.5" />
    <line x1="12" y1="4" x2="12" y2="16" stroke="#2E7D32" strokeDasharray="2 2" />
    <rect x="10.5" y="7" width="3" height="6" fill="#A5D6A7" stroke="#2E7D32" />
    <line x1="10.5" y1="10" x2="13.5" y2="10" stroke="#2E7D32" strokeWidth="1.5" />
    <line x1="18" y1="8" x2="18" y2="20" stroke="#1565C0" strokeDasharray="2 2" />
    <rect x="16.5" y="11" width="3" height="6" fill="#90CAF9" stroke="#1565C0" />
    <line x1="16.5" y1="14" x2="19.5" y2="14" stroke="#1565C0" strokeWidth="1.5" />
  </svg>
);

const ViolinIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <ellipse cx="8" cy="12" rx="2.5" ry="7" fill="#F48FB1" stroke="#C2185B" />
    <ellipse cx="16" cy="12" rx="2.5" ry="7" fill="#A5D6A7" stroke="#2E7D32" />
  </svg>
);

const SwarmIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <circle cx="8" cy="8" r="1.2" fill="#C2185B" />
    <circle cx="8" cy="12" r="1.2" fill="#C2185B" />
    <circle cx="6" cy="10" r="1.2" fill="#C2185B" />
    <circle cx="10" cy="10" r="1.2" fill="#C2185B" />
    <circle cx="16" cy="14" r="1.2" fill="#2E7D32" />
    <circle cx="16" cy="10" r="1.2" fill="#2E7D32" />
    <circle cx="14" cy="12" r="1.2" fill="#2E7D32" />
    <circle cx="18" cy="12" r="1.2" fill="#2E7D32" />
  </svg>
);

const ViolinJitterIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <ellipse cx="12" cy="12" rx="3" ry="7" fill="#F48FB1" opacity="0.6" stroke="#C2185B" />
    <circle cx="12" cy="8" r="1" fill="#000" />
    <circle cx="11" cy="12" r="1" fill="#000" />
    <circle cx="13" cy="15" r="1" fill="#000" />
  </svg>
);

const MeanPointIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <circle cx="6" cy="12" r="2" fill="#C2185B" stroke="#C2185B" />
    <line x1="6" y1="8" x2="6" y2="16" stroke="#C2185B" />
    <line x1="5" y1="8" x2="7" y2="8" stroke="#C2185B" />
    <line x1="5" y1="16" x2="7" y2="16" stroke="#C2185B" />
    <circle cx="12" cy="10" r="2" fill="#2E7D32" stroke="#2E7D32" />
    <line x1="12" y1="6" x2="12" y2="14" stroke="#2E7D32" />
    <line x1="11" y1="6" x2="13" y2="6" stroke="#2E7D32" />
    <line x1="11" y1="14" x2="13" y2="14" stroke="#2E7D32" />
    <circle cx="18" cy="14" r="2" fill="#1565C0" stroke="#1565C0" />
    <line x1="18" y1="10" x2="18" y2="18" stroke="#1565C0" />
    <line x1="17" y1="10" x2="19" y2="10" stroke="#1565C0" />
    <line x1="17" y1="18" x2="19" y2="18" stroke="#1565C0" />
  </svg>
);

const MeanLineIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <circle cx="6" cy="14" r="1.5" fill="#C2185B" stroke="#C2185B" />
    <circle cx="12" cy="9" r="1.5" fill="#C2185B" stroke="#C2185B" />
    <circle cx="18" cy="11" r="1.5" fill="#C2185B" stroke="#C2185B" />
    <path d="M 6 14 L 12 9 L 18 11" stroke="#C2185B" strokeWidth="1.5" fill="none" />
    <line x1="6" y1="10" x2="6" y2="18" stroke="#C2185B" strokeWidth="0.8" />
    <line x1="12" y1="5" x2="12" y2="13" stroke="#C2185B" strokeWidth="0.8" />
    <line x1="18" y1="7" x2="18" y2="15" stroke="#C2185B" strokeWidth="0.8" />
  </svg>
);

const ScatterIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <circle cx="6" cy="16" r="1.5" fill="#C2185B" stroke="#C2185B" />
    <circle cx="9" cy="11" r="1.5" fill="#2E7D32" stroke="#2E7D32" />
    <circle cx="12" cy="14" r="1.5" fill="#C2185B" stroke="#C2185B" />
    <circle cx="15" cy="8" r="1.5" fill="#2E7D32" stroke="#2E7D32" />
    <circle cx="18" cy="10" r="1.5" fill="#1565C0" stroke="#1565C0" />
  </svg>
);

const DoseResponseIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <path d="M 5 18 Q 11 18 13 10 T 19 4" stroke="#C2185B" strokeWidth="2" fill="none" />
  </svg>
);

const LinePlotIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <path d="M 5 16 L 10 11 L 14 13 L 19 6" stroke="#C2185B" strokeWidth="1.8" fill="none" />
    <circle cx="5" cy="16" r="1.5" fill="#C2185B" stroke="#C2185B" />
    <circle cx="10" cy="11" r="1.5" fill="#C2185B" stroke="#C2185B" />
    <circle cx="14" cy="13" r="1.5" fill="#C2185B" stroke="#C2185B" />
    <circle cx="19" cy="6" r="1.5" fill="#C2185B" stroke="#C2185B" />
  </svg>
);

const SurvivalIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <path d="M 5 5 H 9 V 10 H 14 V 15 H 19" stroke="#C2185B" strokeWidth="2" fill="none" />
  </svg>
);

const EnzymeIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <path d="M 4 18 Q 8 6 19 6" stroke="#C2185B" strokeWidth="2" fill="none" />
    <line x1="4" y1="18" x2="19" y2="18" stroke="#8D988F" />
  </svg>
);

const PieIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="w-5 h-5 flex-shrink-0">
    <circle cx="12" cy="12" r="8" fill="#F48FB1" />
    <path d="M 12 12 L 12 4 A 8 8 0 0 1 20 12 Z" fill="#A5D6A7" />
    <path d="M 12 12 L 20 12 A 8 8 0 0 1 12 20 Z" fill="#90CAF9" />
  </svg>
);

const DonutIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="w-5 h-5 flex-shrink-0">
    <circle cx="12" cy="12" r="8" fill="#F48FB1" />
    <path d="M 12 12 L 12 4 A 8 8 0 0 1 20 12 Z" fill="#A5D6A7" />
    <path d="M 12 12 L 20 12 A 8 8 0 0 1 12 20 Z" fill="#90CAF9" />
    <circle cx="12" cy="12" r="4.5" fill="#FFFFFF" />
  </svg>
);

const HeatmapIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="w-5 h-5 flex-shrink-0">
    <rect x="4" y="4" width="4" height="4" fill="#C2185B" />
    <rect x="9" y="4" width="4" height="4" fill="#F48FB1" />
    <rect x="14" y="4" width="4" height="4" fill="#A5D6A7" />
    <rect x="4" y="9" width="4" height="4" fill="#F48FB1" />
    <rect x="9" y="9" width="4" height="4" fill="#A5D6A7" />
    <rect x="14" y="9" width="4" height="4" fill="#2E7D32" />
    <rect x="4" y="14" width="4" height="4" fill="#A5D6A7" />
    <rect x="9" y="14" width="4" height="4" fill="#2E7D32" />
    <rect x="14" y="14" width="4" height="4" fill="#1565C0" />
  </svg>
);

const HistogramIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <rect x="4" y="12" width="3" height="8" fill="#F48FB1" stroke="#C2185B" />
    <rect x="7" y="7" width="3" height="13" fill="#A5D6A7" stroke="#2E7D32" />
    <rect x="10" y="9" width="3" height="11" fill="#90CAF9" stroke="#1565C0" />
    <rect x="13" y="14" width="3" height="6" fill="#F48FB1" stroke="#C2185B" />
  </svg>
);

const BubbleIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <circle cx="8" cy="15" r="3" fill="#F48FB1" stroke="#C2185B" />
    <circle cx="15" cy="8" r="5" fill="#A5D6A7" stroke="#2E7D32" />
    <circle cx="16" cy="16" r="2.5" fill="#90CAF9" stroke="#1565C0" />
  </svg>
);

const RadarIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <polygon points="12,4 19,9 16,18 8,18 5,9" fill="#F48FB1" opacity="0.3" stroke="#C2185B" />
    <polygon points="12,7 17,11 15,16 9,16 7,11" fill="#A5D6A7" opacity="0.3" stroke="#2E7D32" />
  </svg>
);

const VolcanoIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <circle cx="7" cy="7" r="1.5" fill="#C2185B" />
    <circle cx="17" cy="7" r="1.5" fill="#2E7D32" />
    <circle cx="12" cy="16" r="1.2" fill="#8D988F" />
    <circle cx="11" cy="13" r="1.2" fill="#8D988F" />
    <circle cx="13" cy="13" r="1.2" fill="#8D988F" />
  </svg>
);

const TernaryIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <polygon points="12,4 20,18 4,18" stroke="#8D988F" />
    <circle cx="12" cy="13" r="2" fill="#C2185B" />
  </svg>
);

const ClusteredHeatmapIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="w-5 h-5 flex-shrink-0">
    <rect x="7" y="7" width="12" height="12" fill="#A5D6A7" stroke="#2E7D32" />
    <polyline points="2,9 5,9 5,15 2,15" stroke="#C2185B" strokeWidth="1.2" fill="none" />
    <line x1="5" y1="12" x2="7" y2="12" stroke="#C2185B" strokeWidth="1.2" />
  </svg>
);

const PCABiplotIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <circle cx="8" cy="14" r="1.5" fill="#8D988F" />
    <circle cx="16" cy="10" r="1.5" fill="#8D988F" />
    <line x1="12" y1="12" x2="17" y2="7" stroke="#C2185B" strokeWidth="1.5" />
    <polygon points="17,7 14,8 16,10" fill="#C2185B" />
  </svg>
);

const CircosIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <circle cx="12" cy="12" r="8" stroke="#8D988F" strokeDasharray="3 1" />
    <path d="M 6 10 Q 12 12 18 10" stroke="#C2185B" fill="none" />
    <path d="M 6 14 Q 12 12 18 14" stroke="#2E7D32" fill="none" />
  </svg>
);

const SequenceLogoIcon = (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 flex-shrink-0">
    <text x="5" y="18" fontFamily="Arial, sans-serif" fontWeight="bold" fontSize="18" fill="#C2185B">A</text>
  </svg>
);

const DendrogramIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="w-5 h-5 flex-shrink-0">
    <polyline points="4,6 12,6 12,18 4,18" stroke="#C2185B" fill="none" />
    <line x1="12" y1="12" x2="20" y2="12" stroke="#2E7D32" />
  </svg>
);

const GRAPH_CATEGORIES = [
  {
    title: 'Categorical',
    types: [
      { id: 'column', label: 'Column chart', icon: ColumnIcon },
      { id: 'box', label: 'Box plot', icon: BoxPlotIcon },
      { id: 'violin', label: 'Violin plot', icon: ViolinIcon },
      { id: 'mean_point', label: 'Mean/median point plot', icon: MeanPointIcon },
      { id: 'mean_line', label: 'Mean/median line', icon: MeanLineIcon },
    ]
  },
  {
    title: 'Continuous',
    types: [
      { id: 'scatter', label: 'Scatter plot', icon: ScatterIcon },
      { id: 'doseresponse', label: 'Dose response curve', icon: DoseResponseIcon },
      { id: 'line', label: 'Line plot', icon: LinePlotIcon },
    ]
  },
  {
    title: 'Other',
    types: [
      { id: 'pie', label: 'Pie chart', icon: PieIcon },
      { id: 'donut', label: 'Donut chart', icon: DonutIcon },
      { id: 'heatmap', label: 'Heatmap', icon: HeatmapIcon },
      { id: 'well_plate', label: 'Well plate heat map', icon: HeatmapIcon },
    ]
  }
];

const DisplayedDataPanel = ({ currentGraph, datasets, activeDatasetIndex, graphConfig = null, activeSheetData = null }) => {
  const [isExpanded, setIsExpanded] = useState(true);

  const activeDataset = datasets[activeDatasetIndex];
  const matchingItem = activeDataset?.items?.find(
    item => (item.name || item.subdatasetname) === (currentGraph?.parentItemName || currentGraph?.subsheetName)
  );

  const activeFilters = currentGraph?.filters || [];

  let finalColumns = [];
  const subData = matchingItem?.subdatasetdata || [];

  if (subData.length > 0) {
    // If we have the saved subdataset, just use its columns
    finalColumns = Object.keys(subData[0] || {});
  } else {
    // Fallback: derive used columns from graph config
    const cfg = graphConfig || currentGraph?.config || {};
    const columnsSet = new Set();
    
    if (cfg.xAxis) columnsSet.add(cfg.xAxis);
    if (cfg.yAxis) columnsSet.add(cfg.yAxis);
    if (cfg.yAxes && cfg.yAxes.length > 0) {
      cfg.yAxes.forEach(col => { if (col) columnsSet.add(col); });
    }
    if (cfg.grouping) columnsSet.add(cfg.grouping);
    if (cfg.category) columnsSet.add(cfg.category);
    if (cfg.value) columnsSet.add(cfg.value);
    if (cfg.zAxis) columnsSet.add(cfg.zAxis);

    finalColumns = Array.from(columnsSet).filter(Boolean);
  }

  const displayData = useMemo(() => {
    const rawData = subData.length > 0 ? subData : applyDataFilters(activeSheetData?.data || [], activeFilters);
    const isEmptyValue = (val) => {
      if (val === undefined || val === null) return true;
      const str = String(val).trim().toLowerCase();
      return str === '' || str === 'none' || str === 'undefined' || str === 'null';
    };
    return (rawData || []).filter(row => {
      if (!row) return false;
      return finalColumns.some(col => !isEmptyValue(row[col]));
    });
  }, [subData, activeSheetData, activeFilters, finalColumns]);

  if (finalColumns.length === 0 || displayData.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-[0_2px_8px_rgba(0,0,0,0.02)] overflow-hidden flex flex-col shrink-0 transition-all duration-300">
      {/* Header */}
      <button 
         onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50/50 transition-colors"
      >
        <span className="text-sm font-bold text-gray-800 tracking-wide">Displayed data</span>
        <span className="text-gray-500 hover:text-gray-700 transition-colors">
          {isExpanded ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="18 15 12 9 6 15"></polyline>
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          )}
        </span>
      </button>

      {/* Expanded Table content */}
      {isExpanded && (
        <div className="border-t border-gray-100 flex flex-col">
          {activeFilters.length > 0 && (
            <div className="bg-[#E8F5EF] text-[#2D4A3E] px-5 py-2 text-xs font-semibold flex items-center justify-between border-b border-[#2F8F6A]/20">
              <div className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-[#2F8F6A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
                </svg>
                <span>
                  Filters applied: {activeFilters.map(f => `${f.column} (${f.selectedValues.length || 'All'})`).join(', ')}
                </span>
              </div>
              <span className="text-[10px] font-bold bg-[#2F8F6A] text-white px-2 py-0.5 rounded-full">
                {activeFilters.length} active
              </span>
            </div>
          )}
          <div className="overflow-x-auto max-h-[250px] overflow-y-auto no-scrollbar">
            <table className="w-full text-left border-collapse font-sans text-xs">
              <thead>
                <tr className="bg-[#F8FAFC]">
                  {/* Row Index header */}
                  <th className="py-2.5 px-4 text-[#64748B] font-semibold border-b border-r border-gray-100 w-12 text-center select-none bg-[#F8FAFC]"></th>
                  {finalColumns.map((col, idx) => (
                    <th key={idx} className="py-2.5 px-4 text-[#475569] font-bold border-b border-r border-gray-100 last:border-r-0 text-center select-none bg-[#F8FAFC]">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayData.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/40 transition-colors border-b border-gray-100 last:border-b-0">
                    {/* Row index cell */}
                    <td className="py-2 px-4 text-[#94A3B8] border-r border-gray-100 text-center bg-[#F8FAFC] font-medium select-none w-12">
                      {rIdx + 1}
                    </td>
                    {finalColumns.map((col, cIdx) => (
                      <td key={cIdx} className="py-2 px-4 text-[#334155] border-r border-gray-100 last:border-r-0 font-medium">
                        {row[col] !== undefined ? String(row[col]) : ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const isItemInternal = (item) => {
  if (!item) return false;
  return item.isInternal === true || (item.subdatasetname || item.name || '').toLowerCase().includes('subdata');
};

const mapGraphFromEditContext = (editContext) => {
  const { graph, config, sub_dataset } = editContext;
  
  const parsedStyle = config.style_overrides 
      ? (typeof config.style_overrides === 'string' ? JSON.parse(config.style_overrides) : config.style_overrides) 
      : {};
      
  const mappedConfig = {
      xAxis: config.x_axis || '',
      yAxis: config.y_axes?.[0] || '',
      grouping: config.grouping || '',
      category: config.category || '',
      value: config.value || '',
      dataLayout: config.data_layout || 'long',
      yAxes: config.y_axes 
          ? (typeof config.y_axes === 'string' ? JSON.parse(config.y_axes) : config.y_axes) 
          : []
  };

  return {
      id: graph.id,
      name: graph.name,
      type: graph.type,
      image: graph.image_url,
      datasetId: graph.dataset_id,
      subdatasetId: sub_dataset?.id || null,
      subsheetName: sub_dataset?.name || null,
      parentItemName: sub_dataset?.name || null,
      config: mappedConfig,
      styleOverrides: parsedStyle,
      filters: graph.filters || []
  };
};

const DatasetAndGraphIllustrationPage = () => {
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  
  // Extract project ID and handle any potential malformed query parameters
  const rawProjectId = params.get('projectId') || params.get('id') || '';
  let cleanProjectId = rawProjectId;
  let queryView = params.get('view') || '';
  
  if (rawProjectId.includes('?')) {
    const parts = rawProjectId.split('?');
    cleanProjectId = parts[0];
    const subParams = new URLSearchParams(parts[1]);
    if (subParams.has('view')) {
      queryView = subParams.get('view');
    }
  }
  
  const projectId = cleanProjectId;
  const isGraphCreationView = queryView === 'graphcreation' || location.search.includes('view=graphcreation');

  // States for dashboard search, filtering, and sorting
  const [dashboardSearch, setDashboardSearch] = useState('');
  const [debouncedDashboardSearch, setDebouncedDashboardSearch] = useState('');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedDashboardSearch(dashboardSearch);
    }, 300);
    return () => clearTimeout(handler);
  }, [dashboardSearch]);

  const [dashboardSheetFilter, setDashboardSheetFilter] = useState(params.get('sheetFilter') || 'all');
  const [dashboardSortBy, setDashboardSortBy] = useState('createdAt');
  const [dashboardSortOrder, setDashboardSortOrder] = useState('desc');
  const [sketchName, setSketchName] = useState("Graph Workspace");

  const [workspaceGraphCount, setWorkspaceGraphCount] = useState(0);

  // States for paginated Graph Overview (view=graph page)
  const [overviewGraphs, setOverviewGraphs] = useState([]);
  const [overviewPage, setOverviewPage] = useState(0);
  const [overviewHasMore, setOverviewHasMore] = useState(true);
  const [overviewIsFetching, setOverviewIsFetching] = useState(false);
  const [overviewTotalCount, setOverviewTotalCount] = useState(0);
  const overviewIsFetchingRef = useRef(false);
  const overviewSentinelRef = useRef(null);
  const [isWorkspaceLoaded, setIsWorkspaceLoaded] = useState(false);

  const handleDashboardSheetFilterChange = (val) => {
    setDashboardSheetFilter(val);
    const nextParams = new URLSearchParams(window.location.search);
    if (val && val !== 'all') {
      nextParams.set('sheetFilter', val);
    } else {
      nextParams.delete('sheetFilter');
    }
    navigate(`${location.pathname}?${nextParams.toString()}`, { replace: true });
  };

  const urlSheetFilter = params.get('sheetFilter') || 'all';
  useEffect(() => {
    setDashboardSheetFilter(urlSheetFilter);
  }, [urlSheetFilter]);

  const [datasetsState, rawDispatch] = useReducer(graphSheetsReducer, initialGraphSheetsState);

  // ── Shared-access permission (VIEW-only shared users can't edit) ──────────
  // Owner or no permission fetched yet both default to 'EDIT' -- only a
  // successfully-fetched VIEW permission ever turns this on.
  const [permission, setPermission] = useState('EDIT');
  const readOnly = permission === 'VIEW';
  const lastReadOnlyAlertRef = useRef(0);
  const showReadOnlyNotice = useCallback(() => {
    const now = Date.now();
    if (now - lastReadOnlyAlertRef.current < 2000) return; // don't spam on rapid repeated attempts
    lastReadOnlyAlertRef.current = now;
    setNotification("You have view-only access — your changes can't be saved.");
    setTimeout(() => setNotification(null), 3000);
  }, []);
  // Load/reset actions the page dispatches itself (never a user edit) always pass
  // through; every other action type is a genuine content edit and gets blocked.
  const BOOTSTRAP_ACTION_TYPES = useRef(new Set(['INIT_SHEETS', 'SET_SHEETS_DIRECT', 'CLEAR_DIRTY', 'RESET'])).current;
  const dispatch = useCallback((action) => {
    if (readOnly && !BOOTSTRAP_ACTION_TYPES.has(action?.type)) { showReadOnlyNotice(); return; }
    rawDispatch(action);
  }, [readOnly, showReadOnlyNotice, BOOTSTRAP_ACTION_TYPES]);

  const datasets = datasetsState.sheets;
  const datasetsRef = useRef([]);
  useEffect(() => {
      datasetsRef.current = datasetsState.sheets;
  }, [datasetsState.sheets]);

  const setDatasets = (actionOrValue) => {
      const getNextSheets = () => {
          if (typeof actionOrValue === 'function') {
              return actionOrValue(datasetsRef.current);
          }
          return actionOrValue;
      };
      
      const nextSheets = getNextSheets();
      if (!Array.isArray(nextSheets)) {
          dispatch({ type: 'SET_SHEETS_DIRECT', payload: nextSheets });
          return;
      }
      
      const current = datasetsRef.current || [];
      const processedSheets = nextSheets.map((sheet) => {
          const oldSheet = current.find(s => s.id === sheet.id);
          if (sheet.dirty) {
              return sheet;
          }
          if (oldSheet && (
              sheet.name !== oldSheet.name ||
              sheet.data !== oldSheet.data ||
              sheet.columns !== oldSheet.columns ||
              sheet.columnTypes !== oldSheet.columnTypes ||
              sheet.tableFormat !== oldSheet.tableFormat ||
              sheet.items !== oldSheet.items
          )) {
              return { ...sheet, dirty: true };
          }
          return sheet;
      });
      
      dispatch({ type: 'SET_SHEETS_DIRECT', payload: processedSheets });
  };

  const [viewMode, setViewMode] = useState('table'); // 'table' or 'graph'
  const [middleTab, setMiddleTab] = useState('data'); // 'data', 'graph', 'analysis'
  const [activeDatasetIndex, setActiveDatasetIndex] = useState(0);
  const [activeItem, setActiveItem] = useState(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [headerDropdown, setHeaderDropdown] = useState(false);
  const headerDropdownRef = useRef(null);

  const [currentGraph, setCurrentGraph] = useState(null);
  const [dataFilters, setDataFilters] = useState([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isGraphDropdownOpen, setIsGraphDropdownOpen] = useState(false);
  const [selectedGraphType, setSelectedGraphType] = useState("column");
  const [graphConfig, setGraphConfig] = useState({
      xAxis: "",
      yAxis: "",
      grouping: "",
      category: "",
      value: "",
      dataLayout: "long",
      yAxes: []
  });

  const [selectedSubsheetIndex, setSelectedSubsheetIndex] = useState('main'); // 'main' or a number representing index in items
  const [showVariables, setShowVariables] = useState(true);
  const [columnsMetadata, setColumnsMetadata] = useState([]);

  const activeSheetId = useMemo(() => {
    const activeDs = datasets[activeDatasetIndex];
    if (!activeDs) return null;
    if (selectedSubsheetIndex === 'main') {
      return activeDs.backendId || activeDs.id;
    } else {
      return activeDs.items?.[selectedSubsheetIndex]?.id || null;
    }
  }, [datasets, activeDatasetIndex, selectedSubsheetIndex]);

  useEffect(() => {
    if (queryView !== 'graphedit' && queryView !== 'graphcreation') {
      setColumnsMetadata([]);
      return;
    }

    if (!activeSheetId || (typeof activeSheetId === 'string' && activeSheetId.startsWith('temp-'))) {
      setColumnsMetadata([]);
      return;
    }

    fetch(`/api/datasets/${activeSheetId}/columns-metadata`)
      .then(res => {
        if (!res.ok) throw new Error("Failed to fetch column metadata");
        return res.json();
      })
      .then(data => {
        setColumnsMetadata(data || []);
      })
      .catch(err => {
        console.error("Failed to load columns metadata:", err);
        setColumnsMetadata([]);
      });
  }, [activeSheetId, queryView]);

  useEffect(() => {
    setSelectedSubsheetIndex('main');
  }, [activeDatasetIndex]);

  useEffect(() => {
    if (currentGraph?.filters) {
      setDataFilters(currentGraph.filters);
    } else {
      setDataFilters([]);
    }
  }, [currentGraph?.id]);

  const activeDataset = datasets?.[activeDatasetIndex];

  // Flatten all graphs from all items across all datasets in the workspace
  const allGraphsInWorkspace = useMemo(() => {
    const graphs = [];
    if (datasets) {
      datasets.forEach((ds, dsIdx) => {
        if (ds.items) {
          ds.items.forEach(item => {
            if (item.graphs) {
              item.graphs.forEach(g => {
                graphs.push({
                  ...g,
                  datasetId: ds.id,
                  datasetName: ds.name,
                  datasetIndex: dsIdx,
                  parentItemName: item.name || item.subdatasetname,
                  sourceSheetName: item.sourceSheetName || 'main'
                });
              });
            }
          });
        }
      });
    }
    return graphs;
  }, [datasets]);

  const sheetFilterOptions = useMemo(() => {
    const options = [{ label: 'All sheets', value: 'all' }];
    if (datasets) {
      datasets.forEach(ds => {
        options.push({ label: ds.name || 'Untitled Sheet', value: ds.id });
      });
    }
    return options;
  }, [datasets]);

  const filteredAndSortedGraphs = useMemo(() => {
    let list = [...allGraphsInWorkspace];

    // Filter by search query
    if (dashboardSearch.trim()) {
      const q = dashboardSearch.toLowerCase().trim();
      list = list.filter(g => {
        const nameMatch = g.name?.toLowerCase().includes(q);
        const typeMatch = g.type?.toLowerCase().includes(q);
        const subsheetMatch = g.subsheetName?.toLowerCase().includes(q);
        const sourceMatch = g.sourceSheetName?.toLowerCase().includes(q);
        const xMatch = g.config?.xAxis?.toLowerCase().includes(q);
        const yMatch = g.config?.yAxis?.toLowerCase().includes(q);
        const yAxesMatch = g.config?.yAxes?.some(y => y.toLowerCase().includes(q));
        const datasetNameMatch = g.datasetName?.toLowerCase().includes(q);
        return nameMatch || typeMatch || subsheetMatch || sourceMatch || xMatch || yMatch || yAxesMatch || datasetNameMatch;
      });
    }

    // Filter by sheet (dataset)
    if (dashboardSheetFilter !== 'all') {
      list = list.filter(g => g.datasetId === dashboardSheetFilter);
    }

    // Sort
    list.sort((a, b) => {
      let valA, valB;
      if (dashboardSortBy === 'name') {
        valA = a.name || '';
        valB = b.name || '';
        return dashboardSortOrder === 'asc' 
          ? valA.localeCompare(valB) 
          : valB.localeCompare(valA);
      } else {
        // Default: createdAt
        valA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        valB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dashboardSortOrder === 'asc' 
          ? valA - valB 
          : valB - valA;
      }
    });

    return list;
  }, [allGraphsInWorkspace, dashboardSearch, dashboardSheetFilter, dashboardSortBy, dashboardSortOrder]);

  const fetchOverviewGraphs = useCallback(async (pageToFetch, isReset = false) => {
    if (overviewIsFetchingRef.current) return;
    overviewIsFetchingRef.current = true;
    setOverviewIsFetching(true);
    try {
      const mappedSort = dashboardSortBy === 'name' ? 'name' : 'createdAt';
      const data = await fetchGraphs({
        projectId,
        datasetId: dashboardSheetFilter === 'all' ? '' : dashboardSheetFilter,
        search: debouncedDashboardSearch,
        page: pageToFetch,
        size: 12,
        sortBy: mappedSort,
        sortDir: dashboardSortOrder
      });

      if (isReset) {
        setOverviewGraphs(data.content || []);
      } else {
        setOverviewGraphs(prev => [...prev, ...(data.content || [])]);
      }
      setOverviewPage(data.number);
      setOverviewHasMore(!data.last);
      setOverviewTotalCount(data.totalElements || 0);
    } catch (err) {
      console.error("Failed to fetch overview graphs:", err);
    } finally {
      overviewIsFetchingRef.current = false;
      setOverviewIsFetching(false);
    }
  }, [projectId, dashboardSheetFilter, debouncedDashboardSearch, dashboardSortBy, dashboardSortOrder]);

  // Reset and load first page on filter/search change
  useEffect(() => {
    if (queryView === 'graph') {
      setOverviewGraphs([]);
      setOverviewPage(0);
      setOverviewHasMore(true);
      overviewIsFetchingRef.current = false;
      fetchOverviewGraphs(0, true);
    }
  }, [queryView, projectId, dashboardSheetFilter, debouncedDashboardSearch, dashboardSortBy, dashboardSortOrder, fetchOverviewGraphs]);

  // Intersection Observer for scroll-to-bottom infinite scrolling
  useEffect(() => {
    if (queryView !== 'graph') return;
    const observer = new IntersectionObserver((entries) => {
      const first = entries[0];
      if (first.isIntersecting) {
        if (overviewHasMore && !overviewIsFetchingRef.current) {
          fetchOverviewGraphs(overviewPage + 1, false);
        }
      }
    }, { threshold: 0.1 });

    const currentSentinel = overviewSentinelRef.current;
    if (currentSentinel) {
      observer.observe(currentSentinel);
    }
    return () => {
      if (currentSentinel) {
        observer.unobserve(currentSentinel);
      }
    };
  }, [queryView, overviewHasMore, overviewPage, fetchOverviewGraphs]);

  // Auto-redirect from overview to creator if all graphs are deleted
  useEffect(() => {
    if (isWorkspaceLoaded && queryView === 'graph' && workspaceGraphCount === 0) {
      navigate(`/analysis?projectId=${projectId}&view=graphcreation`, { replace: true });
    }
  }, [isWorkspaceLoaded, workspaceGraphCount, queryView, projectId, navigate]);

  // Sheet-native undo/redo shortcuts (the top-bar buttons already do the same). Skipped while a
  // text field is focused so the browser's own text undo keeps working inside inputs.
  useEffect(() => {
    if (viewMode !== 'table') return undefined;
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); dispatch({ type: 'UNDO' }); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); dispatch({ type: 'REDO' }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode]);

  const handleCreateNewGraphClick = () => {
    setCurrentGraph(null);
    setSelectedGraphType('column');
    setGraphConfig({
      xAxis: '',
      yAxis: '',
      grouping: '',
      category: '',
      value: '',
      dataLayout: 'long',
      yAxes: []
    });
    
    // Resolve activeItem to its parent user-facing sheet if it's internal
    let resolvedActiveItem = activeItem;
    const activeDs = datasets[activeDatasetIndex];
    if (activeDs && resolvedActiveItem) {
      let currentItem = activeDs.items?.find(
        item => (item.name || item.subdatasetname) === resolvedActiveItem
      );
      while (currentItem && isItemInternal(currentItem)) {
        const sourceName = currentItem.sourceSheetName || 'main';
        if (sourceName === 'main' || sourceName === 'main-sheet') {
          resolvedActiveItem = null;
          currentItem = null;
        } else {
          resolvedActiveItem = sourceName;
          currentItem = activeDs.items?.find(
            item => (item.name || item.subdatasetname) === sourceName
          );
        }
      }
    }

    if (resolvedActiveItem && activeDs) {
      const idx = activeDs.items?.findIndex(
        item => (item.name || item.subdatasetname) === resolvedActiveItem
      );
      if (idx !== -1 && idx !== undefined) {
        setSelectedSubsheetIndex(idx);
        setActiveItem(resolvedActiveItem);
      } else {
        setSelectedSubsheetIndex('main');
        setActiveItem(null);
      }
    } else {
      setSelectedSubsheetIndex('main');
      setActiveItem(null);
    }

    setViewMode('graph');
    navigate(`/analysis?projectId=${projectId}&view=graphcreation`);
  };

  const handleEditGraphClick = async (graph) => {
    try {
      const editContext = await fetchGraphEditContext(graph.id);
      const mappedGraph = mapGraphFromEditContext(editContext);

      const subDataset = editContext.sub_dataset;
      let s3Data = { columns: [], rows: [] };
      if (subDataset && subDataset.file_path) {
        try {
          const s3Res = await fetch(`/api/s3/download/${subDataset.file_path}`);
          if (s3Res.ok) {
            s3Data = await s3Res.json();
          }
        } catch (s3Err) {
          console.error("Failed to download sub-dataset from S3:", s3Err);
        }
      }

      const subDataRows = s3Data.rows || s3Data.data || [];
      const subDataCols = s3Data.columns || s3Data.subdatasetcolumnname || [];
      const newItem = {
        subdatasetname: subDataset?.name || `SubData`,
        subdatasetcolumnname: subDataCols,
        subdatasetdata: subDataRows,
        tableFormat: subDataset?.table_format || 'xy',
        expanded: true,
        isInternal: true,
        graphs: [mappedGraph],
        analyses: [],
        sourceSheetName: 'main'
      };

      const dsIdx = datasets.findIndex(ds => ds.id === editContext.graph.dataset_id);
      const targetDsIdx = dsIdx !== -1 ? dsIdx : activeDatasetIndex;

      const nextSheets = datasets.map((ds, idx) => {
        if (idx !== targetDsIdx) return ds;
        const currentItems = ds.items || [];
        const itemIdx = currentItems.findIndex(
          item => (item.name || item.subdatasetname) === subDataset?.name
        );
        const nextItems = [...currentItems];
        if (itemIdx !== -1) {
          nextItems[itemIdx] = {
            ...nextItems[itemIdx],
            ...newItem,
            graphs: [mappedGraph]
          };
        } else {
          nextItems.push(newItem);
        }
        return {
          ...ds,
          items: nextItems
        };
      });

      dispatch({ type: 'SET_SHEETS_DIRECT', payload: nextSheets });

      setCurrentGraph(mappedGraph);
      setSelectedGraphType(mappedGraph.type || 'column');
      setGraphConfig(mappedGraph.config);

      openingSavedGraphRef.current = targetDsIdx !== activeDatasetIndex || selectedSubsheetIndex !== 'main';
      setActiveDatasetIndex(targetDsIdx);
      setSelectedSubsheetIndex('main');
      setActiveItem(null);

      setViewMode('graph');
      navigate(`/analysis?projectId=${projectId}&view=graphedit&graphId=${mappedGraph.id}`);
    } catch (err) {
      console.error("Failed to load graph context:", err);
      setNotification("Failed to load graph configuration.", 'error');
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const activeSheetData = useMemo(() => {
    const activeDs = datasets[activeDatasetIndex];
    if (!activeDs) return { data: [], columns: [] };
    if (selectedSubsheetIndex === 'main') {
      const normalizedCols = (() => {
          const c = activeDs.columns;
          if (c && c.length > 0) {
              if (typeof c[0] === 'string') return c;
              if (c[0]?.name) return c.map(x => x.name);
          }
          return Object.keys(activeDs.data?.[0] || {});
      })();
      return { data: activeDs.data || [], columns: normalizedCols };
    } else {
      const item = activeDs.items?.[selectedSubsheetIndex];
      if (!item) return { data: [], columns: [] };
      return { 
        data: item.subdatasetdata || item.data || [], 
        columns: item.subdatasetcolumnname || item.columns || Object.keys((item.subdatasetdata || item.data || [])[0] || {}) 
      };
    }
  }, [datasets, activeDatasetIndex, selectedSubsheetIndex]);

  const parentSheetData = useMemo(() => {
    const activeDs = datasets[activeDatasetIndex];
    if (!activeDs) return [];

    if (selectedSubsheetIndex === 'main') {
      return activeDs.data || [];
    }

    const item = activeDs.items?.[selectedSubsheetIndex];
    if (!item) return activeDs.data || [];

    const isInternal = item.isInternal === true || (item.subdatasetname || item.name || '').toLowerCase().includes('subdata');
    if (!isInternal) {
      return item.subdatasetdata || item.data || [];
    }

    const sourceName = item.sourceSheetName || 'main';
    if (sourceName === 'main' || sourceName === 'main-sheet') {
      return activeDs.data || [];
    }

    const parentItem = activeDs.items?.find(it => (it.subdatasetname || it.name) === sourceName);
    if (parentItem) {
      return parentItem.subdatasetdata || parentItem.data || [];
    }

    return activeDs.data || [];
  }, [datasets, activeDatasetIndex, selectedSubsheetIndex]);

  const parentSheetColumns = useMemo(() => {
    if (columnsMetadata && columnsMetadata.length > 0) {
      return columnsMetadata.map(c => c.name);
    }

    const activeDs = datasets[activeDatasetIndex];
    if (!activeDs) return [];
    
    const getMainColumns = () => {
      const c = activeDs.columns;
      if (c && c.length > 0) {
        if (typeof c[0] === 'string') return c;
        if (c[0]?.name) return c.map(x => x.name);
      }
      return Object.keys(activeDs.data?.[0] || {});
    };

    let rawCols = [];
    if (selectedSubsheetIndex === 'main') {
      rawCols = getMainColumns();
    } else {
      const item = activeDs.items?.[selectedSubsheetIndex];
      if (!item) {
        rawCols = getMainColumns();
      } else {
        const isInternal = item.isInternal === true || (item.subdatasetname || item.name || '').toLowerCase().includes('subdata');
        if (!isInternal) {
          rawCols = item.subdatasetcolumnname || item.columns || Object.keys((item.subdatasetdata || item.data || [])[0] || {});
        } else {
          const sourceName = item.sourceSheetName || 'main';
          if (sourceName === 'main' || sourceName === 'main-sheet') {
            rawCols = getMainColumns();
          } else {
            const parentItem = activeDs.items?.find(it => (it.subdatasetname || it.name) === sourceName);
            if (parentItem) {
              rawCols = parentItem.subdatasetcolumnname || parentItem.columns || Object.keys((parentItem.subdatasetdata || parentItem.data || [])[0] || {});
            } else {
              rawCols = getMainColumns();
            }
          }
        }
      }
    }

    const isEmptyValue = (val) => {
      if (val === undefined || val === null) return true;
      const str = String(val).trim().toLowerCase();
      return str === '' || str === 'none' || str === 'undefined' || str === 'null';
    };

    if (!parentSheetData || parentSheetData.length === 0) {
      console.log("[parentSheetColumns] parentSheetData is empty, returning rawCols unfiltered:", rawCols);
      return rawCols;
    }

    const filteredCols = rawCols.filter(col => {
      return parentSheetData.some(row => {
        return !isEmptyValue(row[col]);
      });
    });


    return filteredCols;
  }, [columnsMetadata, datasets, activeDatasetIndex, selectedSubsheetIndex, parentSheetData]);

  // Set right before programmatically opening a saved graph so the index change that follows
  // doesn't wipe the mapping we just restored (see openingSavedGraphRef usages).
  const openingSavedGraphRef = useRef(false);

  useEffect(() => {
    if (openingSavedGraphRef.current) {
      openingSavedGraphRef.current = false;
      return;
    }
    setGraphConfig({
      xAxis: "",
      yAxis: "",
      grouping: "",
      category: "",
      value: "",
      dataLayout: "long",
      yAxes: []
    });
    setDataFilters([]);
  }, [activeDatasetIndex, selectedSubsheetIndex]);

  const [graphDropdownPos, setGraphDropdownPos] = useState({ top: 0, left: 0, width: 0 });
  const graphTypeBtnRef = useRef(null);
  const graphTypeMenuRef = useRef(null);

  const updateGraphDropdownPos = () => {
    if (graphTypeBtnRef.current) {
      const rect = graphTypeBtnRef.current.getBoundingClientRect();
      setGraphDropdownPos({
        top: rect.bottom + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width
      });
    }
  };

  useLayoutEffect(() => {
    if (isGraphDropdownOpen) {
      updateGraphDropdownPos();
      const timer = setTimeout(updateGraphDropdownPos, 0);
      return () => clearTimeout(timer);
    }
  }, [isGraphDropdownOpen]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (graphTypeBtnRef.current && !graphTypeBtnRef.current.contains(e.target) &&
          graphTypeMenuRef.current && !graphTypeMenuRef.current.contains(e.target)) {
        setIsGraphDropdownOpen(false);
      }
    };
    if (isGraphDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isGraphDropdownOpen]);



  const filterOptions = useMemo(() => {
    const activeDs = datasets[activeDatasetIndex];
    if (!activeDs) return [{ label: 'All subsheets', value: 'all' }];
    const options = [{ label: 'All subsheets', value: 'all' }];
    if (activeDs.items) {
      activeDs.items.forEach(item => {
        if (!isItemInternal(item)) {
          const name = item.subdatasetname || item.name;
          options.push({ label: name, value: name });
        }
      });
    }
    return options;
  }, [datasets, activeDatasetIndex]);

  const sortOptions = useMemo(() => [
    { label: 'Created date', value: 'createdAt' },
    { label: 'Name', value: 'name' }
  ], []);

  const selectedGraphObj = useMemo(() => {
    for (const cat of GRAPH_CATEGORIES) {
      const match = cat.types.find(t => t.id === selectedGraphType);
      if (match) return match;
    }
    return null;
  }, [selectedGraphType]);

  const getColumnsByType = useCallback((desiredType) => {
    if (columnsMetadata && columnsMetadata.length > 0) {
      return columnsMetadata
        .filter(c => c.type === desiredType)
        .map(c => c.name);
    }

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
  }, [columnsMetadata, datasets, activeDatasetIndex]);

  // ── Save analysis result to backend after a curve fit ───────────────────
  const handleFitSaved = async (fitData) => {
      const activeDs = datasets[activeDatasetIndex];
      if (!activeDs?.backendId) return; // dataset not yet synced to backend
      try {
          await saveAnalysis(activeDs.backendId, fitData);
      } catch (e) {
          console.error('Failed to persist analysis:', e);
      }
  };

  // A value column feeds sums/colour scales, so only offer numeric columns (falls back to all
  // columns when type metadata isn't available yet).
  const valueColumnOptions = useMemo(() => {
    const numeric = new Set(getColumnsByType('continuous'));
    const picked = parentSheetColumns.filter(c => numeric.has(c));
    return picked.length > 0 ? picked : parentSheetColumns;
  }, [parentSheetColumns, getColumnsByType]);

  const handleCreateGraph = async () => {
    if (!selectedGraphType || !parentSheetData?.length) return;

    const filteredData = applyDataFilters(parentSheetData, dataFilters);
    if (filteredData.length === 0) {
      setNotification("No rows match the selected filters. Please adjust filters.");
      setTimeout(() => setNotification(null), 3000);
      return;
    }
    const data = filteredData;
    const x = graphConfig.xAxis || '';
    const yAxes = (graphConfig.yAxes && graphConfig.yAxes.length > 0)
      ? graphConfig.yAxes
      : (graphConfig.yAxis ? [graphConfig.yAxis] : []);
    
    const filteredColumns = [];
    if (['pie', 'donut'].includes(selectedGraphType)) {
      if (graphConfig.category) filteredColumns.push(graphConfig.category);
      if (graphConfig.value) filteredColumns.push(graphConfig.value);
    } else {
      if (x) filteredColumns.push(x);
      if (yAxes && yAxes.length > 0) filteredColumns.push(...yAxes);
      if (graphConfig.grouping) filteredColumns.push(graphConfig.grouping);
      if (graphConfig.value) filteredColumns.push(graphConfig.value);
    }

    let subDatasetData = data;
    if (filteredColumns.length > 0) {
      subDatasetData = data.map(row => {
        const newRow = {};
        filteredColumns.forEach(col => {
          if (row[col] !== undefined) newRow[col] = row[col];
        });
        return newRow;
      });
    }

    // Editing an open graph updates that graph (and its own sub-sheet) in place; only the
    // "Create new graph" entry point makes a new one.
    const isEditing = queryView === 'graphedit' && !!currentGraph?.id;
    let editOverrides = null;
    if (isEditing) {
      const prevCfg = currentGraph.config || {};
      editOverrides = { ...(currentGraph.styleOverrides || {}) };
      // A label tied to a column the user just swapped would be stale; drop it so it re-derives.
      if ((graphConfig.xAxis || '') !== (prevCfg.xAxis || '')) delete editOverrides.xLabel;
      if ((graphConfig.yAxis || graphConfig.yAxes?.[0] || '') !== (prevCfg.yAxis || prevCfg.yAxes?.[0] || '')) delete editOverrides.yLabel;
      if ((graphConfig.category || '') !== (prevCfg.category || '')) delete editOverrides.categoryLabel;
      if ((graphConfig.value || '') !== (prevCfg.value || '')) delete editOverrides.valueLabel;
    }

    // After a reload the in-memory item list only holds some of the dataset's sub-sheets, so
    // numbering from it alone reused names like "SubData 1" that already belong to another
    // graph and merged the two. Also reserve every name the server already has.
    const reservedSubNames = new Set();
    try {
      const existing = await fetchGraphs({
        projectId,
        datasetId: datasets[activeDatasetIndex]?.id || '',
        page: 0,
        size: 1000,
        sortBy: 'createdAt',
        sortDir: 'asc',
      });
      (existing?.content || []).forEach(g => g.sub_dataset_name && reservedSubNames.add(g.sub_dataset_name));
    } catch (e) {
      console.error('Could not read existing sub-sheet names:', e);
    }
    const isSubNameTaken = (items, name) =>
      reservedSubNames.has(name) || (items || []).some(item => (item.name || item.subdatasetname) === name);

    // Same numbering the new graph gets below, so the title baked into the image matches the
    // "Chart Title" field instead of a hardcoded placeholder.
    const chartTitle = isEditing ? (editOverrides.title || currentGraph.name) : (() => {
      const items = datasets[activeDatasetIndex]?.items || [];
      let count = items.length + 1;
      while (isSubNameTaken(items, `SubData ${count}`)) count++;
      return `Graph ${count}`;
    })();

    // Default style with colorless/transparent background (an edited graph keeps its own style)
    const eo = editOverrides || {};
    const defaultColors = ['#2D4A3E', '#2F8F6A', '#4CAF8E', '#2ACC8B', '#5A6B63'];
    const style = {
      title_fontsize: eo.titleFontSize ?? 14,
      title_fontweight: eo.titleFontWeight ?? 'bold',
      axis_fontsize: eo.axisFontSize ?? 12,
      axis_fontweight: eo.axisFontWeight ?? 'normal',
      tick_fontsize: eo.tickFontSize ?? 10,
      bg_color: eo.bgColor ?? 'transparent',
      grid_color: eo.gridColor ?? '#dddddd',
      show_grid: eo.showGrid ?? true,
      colors: eo.colors?.length ? eo.colors : defaultColors,
      legendPosition: eo.legendPosition ?? ((selectedGraphType === 'pie' || selectedGraphType === 'donut') ? 'none' : 'best'),
      text_color: eo.textColor ?? '#222222',
      font_family: eo.fontFamily ?? 'sans-serif',
      font_style: eo.fontStyle ?? 'normal',
    };

    const payload = buildGraphPayload(selectedGraphType, data, graphConfig, chartTitle, eo.xLabel, eo.yLabel, style);

    if (!payload) {
      setNotification("Could not build chart payload. Check column selections.");
      setTimeout(() => setNotification(null), 3000);
      return;
    }

    setNotification("Generating graph...");
    try {
      const json = await generateChart(`${payload.endpoint}?projectId=${projectId}`, payload.body);

      const activeDataset = datasets[activeDatasetIndex];
      let newGraphName = `Graph 1`;
      
      const finalConfig = { ...graphConfig };
      if (['pie', 'donut'].includes(selectedGraphType)) {
        finalConfig.xAxis = '';
        finalConfig.yAxis = '';
        finalConfig.yAxes = [];
        finalConfig.grouping = '';
      }

      if (isEditing) {
        const items = datasets[activeDatasetIndex]?.items || [];
        // The graph's sub-sheet is addressed by id, never by name.
        let ownSubId = currentGraph.subdatasetId || null;
        let itemIdx = ownSubId
          ? items.findIndex(it => (it.subdatasetId || it.id) === ownSubId)
          : -1;
        let serverSub = null;
        if (itemIdx === -1) {
          // Not in memory (e.g. after a reload): load it from the server, then update it.
          try {
            const ctx = await fetchGraphEditContext(currentGraph.id);
            serverSub = ctx?.sub_dataset || null;
          } catch (loadErr) {
            console.error('Could not load the graph\'s sub-sheet:', loadErr);
          }
          if (!serverSub?.id) {
            setNotification(t('graph.notify.updateFailed'), 'error');
            setTimeout(() => setNotification(null), 4000);
            return;
          }
          ownSubId = serverSub.id;
        }
        const updatedGraph = {
          ...currentGraph,
          subdatasetId: ownSubId,
          image: json.image,
          type: selectedGraphType,
          config: finalConfig,
          styleOverrides: editOverrides,
          filters: dataFilters,
        };
        const targetDataset = { ...datasets[activeDatasetIndex] };
        let nextItems = [...items];
        const ownItem = itemIdx === -1
          ? {
              subdatasetname: serverSub.name,
              tableFormat: serverSub.table_format || targetDataset.tableFormat || 'xy',
              expanded: true,
              isInternal: true,
              analyses: [],
              sourceSheetName: currentGraph.sourceSheetName || 'main',
            }
          : items[itemIdx];
        const updatedItem = {
          ...ownItem,
          subdatasetId: ownSubId,
          subdatasetcolumnname: filteredColumns,
          subdatasetdata: subDatasetData,
          graphs: [updatedGraph],
        };
        if (itemIdx === -1) {
          // Drop any id-less in-memory copy of the same sheet so it isn't sent twice.
          nextItems = nextItems.filter(it => (it.subdatasetId || it.id) || (it.name || it.subdatasetname) !== serverSub.name);
          nextItems.push(updatedItem);
        } else {
          nextItems[itemIdx] = updatedItem;
        }
        targetDataset.items = nextItems;
        targetDataset.dirty = true;
        const nextDatasets = [...datasets];
        nextDatasets[activeDatasetIndex] = targetDataset;
        setDatasets(nextDatasets);
        try {
          await updateDataset(targetDataset.id, {
            name: targetDataset.name,
            project_metadata: {
              columns: targetDataset.columns,
              columnTypes: targetDataset.columnTypes || [],
              tableFormat: targetDataset.tableFormat || 'xy',
              items: nextItems,
            },
            data: targetDataset.data,
          });
        } catch (saveErr) {
          console.error('Failed to save graph update:', saveErr);
          setNotification(t('graph.notify.updateFailed'), 'error');
          setTimeout(() => setNotification(null), 4000);
          return;
        }
        setCurrentGraph(updatedGraph);
        setNotification(t('graph.notify.graphUpdated'));
        setTimeout(() => setNotification(null), 3000);
        return;
      }

      const newGraph = {
        id: `graph_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        createdAt: new Date().toISOString(),
        name: newGraphName,
        image: json.image,
        type: selectedGraphType,
        config: finalConfig,
        styleOverrides: style,
        filters: dataFilters,
      };

      const updatedDatasets = [...datasets];
      const targetDataset = { ...activeDataset };
      
      if (selectedSubsheetIndex === 'main') {
        let count = (targetDataset.items ? targetDataset.items.length : 0) + 1;
        let newItemName = `SubData ${count}`;
        while (isSubNameTaken(targetDataset.items, newItemName)) {
          count++;
          newItemName = `SubData ${count}`;
        }
        
        newGraph.name = `Graph ${count}`;
        newGraph.subsheetName = newItemName;
        newGraph.sourceSheetName = 'main';

        const newItem = {
          subdatasetname: newItemName,
          subdatasetcolumnname: filteredColumns,
          subdatasetdata: subDatasetData,
          tableFormat: targetDataset.tableFormat || 'xy',
          expanded: true,
          isInternal: true,
          graphs: [newGraph],
          analyses: [],
          sourceSheetName: 'main'
        };

        targetDataset.items = [...(targetDataset.items || []), newItem];
        setActiveItem(null);
        setSelectedSubsheetIndex('main');
      } else {
        const items = [...(targetDataset.items || [])];
        const itemIdx = Number(selectedSubsheetIndex);
        const sourceItem = items[itemIdx];
        const sourceName = sourceItem.subdatasetname || sourceItem.name;

        let count = (targetDataset.items ? targetDataset.items.length : 0) + 1;
        let newItemName = `SubData ${count}`;
        while (isSubNameTaken(targetDataset.items, newItemName)) {
          count++;
          newItemName = `SubData ${count}`;
        }

        newGraph.name = `Graph ${count}`;
        newGraph.subsheetName = newItemName;
        newGraph.sourceSheetName = sourceName;

        const newItem = {
          subdatasetname: newItemName,
          subdatasetcolumnname: filteredColumns,
          subdatasetdata: subDatasetData,
          tableFormat: sourceItem.tableFormat || 'xy',
          expanded: true,
          isInternal: true,
          graphs: [newGraph],
          analyses: [],
          sourceSheetName: sourceName
        };

        targetDataset.items = [...(targetDataset.items || []), newItem];
        setActiveItem(null);
        setSelectedSubsheetIndex('main');
      }

      targetDataset.dirty = true;
      updatedDatasets[activeDatasetIndex] = targetDataset;
      setDatasets(updatedDatasets);

      setNotification("Saving graph configuration...");
      try {
        await updateDataset(targetDataset.id, {
          name: targetDataset.name,
          project_metadata: {
            columns: targetDataset.columns,
            columnTypes: targetDataset.columnTypes || [],
            tableFormat: targetDataset.tableFormat || 'xy',
            items: targetDataset.items || []
          },
          data: targetDataset.data
        });
      } catch (saveErr) {
        console.error("Immediate sync failed during graph creation:", saveErr);
      }

      setWorkspaceGraphCount(prev => prev + 1);
      setCurrentGraph(newGraph);
      setViewMode('graph');
      navigate(`/analysis?projectId=${projectId}&view=graphedit&graphId=${newGraph.id}`);

      setNotification("Graph created successfully!");
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      console.error('Chart generation failed:', err);
      setNotification("Failed to generate graph.", 'error');
      setTimeout(() => setNotification(null), 4000);
    }
  };

  const handleRegenerateGraph = async (styleOverrides) => {
    if (!currentGraph) return;

    const filteredData = applyDataFilters(activeSheetData.data, currentGraph?.filters || []);
    if (filteredData.length === 0) {
      setNotification("No rows match the selected filters. Please adjust filters.");
      setTimeout(() => setNotification(null), 3000);
      return;
    }
    const data = filteredData;
    if (!data?.length) return;

    const graphType = currentGraph.type;
    const cfg = currentGraph.config || {};
    const chartTitle = styleOverrides.title || currentGraph.name || 'Chart';
    const xLabel = styleOverrides.xLabel || cfg.xAxis || 'X';
    const yLabel = styleOverrides.yLabel || cfg.yAxis || 'Y';

    const style = {
      title_fontsize: styleOverrides.titleFontSize ?? 14,
      title_fontweight: styleOverrides.titleFontWeight ?? 'bold',
      axis_fontsize: styleOverrides.axisFontSize ?? 12,
      axis_fontweight: styleOverrides.axisFontWeight ?? 'normal',
      tick_fontsize: styleOverrides.tickFontSize ?? 10,
      bg_color: styleOverrides.bgColor ?? 'transparent',
      grid_color: styleOverrides.gridColor ?? '#dddddd',
      show_grid: styleOverrides.showGrid ?? true,
      colors: styleOverrides.colors ?? [],
      legendPosition: styleOverrides.legendPosition ?? ((graphType === 'pie' || graphType === 'donut') ? 'none' : 'best'),
      text_color: styleOverrides.textColor ?? '#222222',
      font_family: styleOverrides.fontFamily ?? 'sans-serif',
      font_style: styleOverrides.fontStyle ?? 'normal',
    };

    const configToUse = { ...cfg };
    if (['pie', 'donut'].includes(graphType)) {
      configToUse.xAxis = '';
      configToUse.yAxis = '';
      configToUse.yAxes = [];
      configToUse.grouping = '';
    }
    const payload = buildGraphPayload(graphType, data, configToUse, chartTitle, xLabel, yLabel, style);

    if (!payload) return;

    try {
      const json = await generateChart(`${payload.endpoint}?projectId=${projectId}`, payload.body);
      
      const newGraph = {
        ...currentGraph,
        name: chartTitle,
        image: json.image,
        config: configToUse,
        styleOverrides: styleOverrides,
        filters: currentGraph?.filters || [],
      };

      // Instantly save graph edits directly to the database via graph edit API
      setNotification("Saving graph style...");
      try {
        await updateGraphConfig(currentGraph.id, {
          name: newGraph.name,
          type: newGraph.type,
          image: newGraph.image,
          config: newGraph.config,
          styleOverrides: newGraph.styleOverrides,
          filters: newGraph.filters
        });
      } catch (saveErr) {
        console.error("Immediate graph config update failed:", saveErr);
      }

      const updatedDatasets = [...datasets];
      const activeDs = updatedDatasets[activeDatasetIndex];
      const items = [...(activeDs.items || [])];
      const itemIndex = items.findIndex(i => i.subdatasetname === activeItem || i.graphs?.some(g => g.id === currentGraph.id));
      if (itemIndex !== -1) {
        const graphs = [...(items[itemIndex].graphs || [])];
        const graphIndex = graphs.findIndex(g => g.id === currentGraph.id || g.name === currentGraph.name);
        if (graphIndex !== -1) {
          graphs[graphIndex] = newGraph;
          items[itemIndex] = { ...items[itemIndex], graphs };
          updatedDatasets[activeDatasetIndex] = { ...activeDs, items, dirty: true };
        }
      }
      setDatasets(updatedDatasets);
      showGraph(newGraph, null);
      setNotification("Graph updated successfully!");
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      console.error('Chart regeneration failed:', err);
      setNotification("Failed to regenerate graph.");
      setTimeout(() => setNotification(null), 4000);
    }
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
           return Object.keys((activeDataset.data || [])[0] || {});           // last-resort fallback
       })();
       return { 
           data: activeDataset.data || [], 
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
  const [notification, setNotificationRaw] = useState(null);
  const [notificationType, setNotificationType] = useState('success');
  // Errors used to render with the success toast's green check; callers pass 'error' explicitly.
  const setNotification = useCallback((message, type = 'success') => {
    setNotificationType(type);
    setNotificationRaw(message);
  }, []);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [showRightSidebar, setShowRightSidebar] = useState(false);

  // Sync pageInput when currentPage changes (e.g. via Next/Prev buttons)
  useEffect(() => {
      setPageInput(currentPage);
  }, [currentPage]);
  const [contextMenu, setContextMenu] = useState({ show: false, x: 0, y: 0, type: null, datasetIndex: null, itemIndex: null, graphIndex: null });
  const [renamePopover, setRenamePopover] = useState(null); // { target: 'dataset'|'column'|'graph', datasetIndex, itemIndex, graphIndex, value, x, y }
  const renameInputRef = useRef(null);
  const [editingTab, setEditingTab] = useState(null); // { type: 'dataset'|'item', dsIndex, itemIndex }
  const [editingValue, setEditingValue] = useState("");


    const [dismissedOverlays, setDismissedOverlays] = useState({});
    const [syncStatus, setSyncStatus] = useState('idle');

    const isSheetEmpty = datasets.length === 0 || !activeSheetData || !activeSheetData.data || activeSheetData.data.length === 0;
    const isSheetLoading = datasets.length > 0 && datasets[activeDatasetIndex]?.data === null;
    const shouldShowOverlay = isSheetEmpty && !isSheetLoading && !dismissedOverlays[activeDatasetIndex];

    const handleBlankSpreadsheetClick = () => {
        if (datasets.length === 0) {
            handleCreateEmptySheet();
            setDismissedOverlays(prev => ({ ...prev, [0]: true }));
        } else {
            setDismissedOverlays(prev => ({ ...prev, [activeDatasetIndex]: true }));
        }
    };

    const loadSheetDataFromS3 = async (sheetIndex, fileId) => {
        if (!fileId) return;
        try {
            const res = await fetch(`/api/s3/download/${fileId}`);
            if (!res.ok) throw new Error(`Download failed: ${res.status}`);
            const sheetContent = await res.json();
            dispatch({
                type: 'SET_SHEET_DATA',
                payload: {
                    sheetIndex,
                    data: sheetContent.data || sheetContent.subdatasetdata || [],
                    columns: sheetContent.columns || sheetContent.subdatasetcolumnname || [],
                    columnTypes: sheetContent.columnTypes || [],
                    tableFormat: sheetContent.tableFormat || 'xy'
                }
            });
        } catch (err) {
            console.error("Failed to load sheet data from S3:", err);
            // Reset data from null to [] so isSheetLoading becomes false
            // and the "Import Your Data" overlay can render.
            dispatch({
                type: 'SET_SHEET_DATA',
                payload: {
                    sheetIndex,
                    data: [],
                    columns: [],
                    columnTypes: [],
                    tableFormat: 'xy'
                }
            });
        }
    };

    const reloadWorkspaceDatasets = useCallback(() => {
        if (!projectId) return;
        fetchProjectDatasets(projectId)
            .then(data => {
                if (data?.workspaceName) {
                    setSketchName(data.workspaceName);
                }
                if (data?.graphCount !== undefined) {
                    setWorkspaceGraphCount(data.graphCount);
                }
                if (!data || !data.sheets || data.sheets.length === 0) {
                    setIsWorkspaceLoaded(true);
                    return;
                }
                dispatch({ type: 'INIT_SHEETS', payload: data.sheets });
                loadSheetDataFromS3(0, data.sheets[0].fileId);
                setIsWorkspaceLoaded(true);
            })
            .catch(err => {
                console.error("Failed to reload project datasets:", err);
                setIsWorkspaceLoaded(true);
            });
    }, [projectId]);

    // ── Load datasets from backend on mount; clear state on exit ────────
    useEffect(() => {
        if (!projectId) return;
        reloadWorkspaceDatasets();

        return () => {
            localStorage.removeItem(TABLE_DATASETS_STORAGE_KEY);
            localStorage.removeItem('scisketch.groupnames.v1');
            dispatch({ type: 'RESET' });
        };
    }, [projectId, reloadWorkspaceDatasets]);

    // ── Learn the caller's permission on this project (owner/EDIT/VIEW share) ──
    useEffect(() => {
        if (!projectId) return;
        getSketch(projectId)
            .then((meta) => { if (meta?.permission) setPermission(meta.permission); })
            .catch(() => {}); // permission is a nice-to-have; don't block the workspace on it
    }, [projectId]);

    const hasLoadedFromUrl = useRef(false);
    const [isUrlChecked, setIsUrlChecked] = useState(false);

    useEffect(() => {
      if (!isWorkspaceLoaded) return;

      const viewParam = params.get('view') || '';
      const graphIdParam = params.get('graphId') || '';

      if (viewParam === 'graphedit' && graphIdParam) {
        if (datasets.length === 0) {
          setIsUrlChecked(true);
          return;
        }

        if (hasLoadedFromUrl.current) return;
        hasLoadedFromUrl.current = true;

        (async () => {
          try {
            const editContext = await fetchGraphEditContext(graphIdParam);
            const mappedGraph = mapGraphFromEditContext(editContext);

            const subDataset = editContext.sub_dataset;
            let s3Data = { columns: [], rows: [] };
            if (subDataset && subDataset.file_path) {
              try {
                const s3Res = await fetch(`/api/s3/download/${subDataset.file_path}`);
                if (s3Res.ok) {
                  s3Data = await s3Res.json();
                }
              } catch (s3Err) {
                console.error("Failed to download sub-dataset from S3:", s3Err);
              }
            }

            const subDataRows = s3Data.rows || s3Data.data || [];
            const subDataCols = s3Data.columns || s3Data.subdatasetcolumnname || [];
            const newItem = {
              subdatasetname: subDataset?.name || `SubData`,
              subdatasetcolumnname: subDataCols,
              subdatasetdata: subDataRows,
              tableFormat: subDataset?.table_format || 'xy',
              expanded: true,
              isInternal: true,
              graphs: [mappedGraph],
              analyses: [],
              sourceSheetName: 'main'
            };

            const dsIdx = datasets.findIndex(ds => ds.id === editContext.graph.dataset_id);
            const targetDsIdx = dsIdx !== -1 ? dsIdx : activeDatasetIndex;

            const nextSheets = datasets.map((ds, idx) => {
              if (idx !== targetDsIdx) return ds;
              const currentItems = ds.items || [];
              const itemIdx = currentItems.findIndex(
                item => (item.name || item.subdatasetname) === subDataset?.name
              );
              const nextItems = [...currentItems];
              if (itemIdx !== -1) {
                nextItems[itemIdx] = {
                  ...nextItems[itemIdx],
                  ...newItem,
                  graphs: [mappedGraph]
                };
              } else {
                nextItems.push(newItem);
              }
              return {
                ...ds,
                items: nextItems
              };
            });

            dispatch({ type: 'SET_SHEETS_DIRECT', payload: nextSheets });

            setCurrentGraph(mappedGraph);
            setSelectedGraphType(mappedGraph.type || 'column');
            setGraphConfig(mappedGraph.config);
            openingSavedGraphRef.current = targetDsIdx !== activeDatasetIndex || selectedSubsheetIndex !== 'main';
            setActiveDatasetIndex(targetDsIdx);

            setSelectedSubsheetIndex('main');
            setActiveItem(null);

            setViewMode('graph');
            setShowRightSidebar(true);
          } catch (err) {
            console.error("Failed to lazy load graph from URL:", err);
          } finally {
            setIsUrlChecked(true);
          }
        })();
      } else {
        setIsUrlChecked(true);
      }
    }, [isWorkspaceLoaded, datasets, location.search]);

    useEffect(() => {
      if (isUrlChecked && queryView === 'graphedit' && viewMode === 'table') {
        navigate(`/analysis?projectId=${projectId}&view=graph`);
      }
    }, [isUrlChecked, queryView, viewMode, projectId, navigate]);

    // ── Load sheets data on demand when active sheet index changes ────────
    useEffect(() => {
        if (datasets.length > 0 && activeDatasetIndex < datasets.length) {
            const ds = datasets[activeDatasetIndex];
            if (ds && ds.data === null && ds.fileId) {
                loadSheetDataFromS3(activeDatasetIndex, ds.fileId);
            }
        }
    }, [activeDatasetIndex, datasets]);

    // ── Periodic auto-sync every 60 s ────────
    const runSync = useCallback(async () => {
        const dirtySheets = datasetsRef.current.filter(s => s.dirty && s.id);
        if (dirtySheets.length === 0) return true;

        setSyncStatus('syncing');
        try {
            await Promise.all(dirtySheets.map(sheet => {
                return updateDataset(sheet.id, {
                    name: sheet.name,
                    project_metadata: {
                        columns: sheet.columns,
                        columnTypes: sheet.columnTypes || [],
                        tableFormat: sheet.tableFormat || 'xy'
                        // items is NOT included in auto-sync to avoid massive payloads
                    },
                    data: sheet.data
                });
            }));
            dispatch({ type: 'CLEAR_DIRTY' });
            setSyncStatus('idle');
            return true;
        } catch (err) {
            console.error("Auto-sync failed:", err);
            setSyncStatus('error');
            setTimeout(() => setSyncStatus('idle'), 5000);
            return false;
        }
    }, []);

    useEffect(() => {
        const timerId = setInterval(runSync, 60_000);
        return () => clearInterval(timerId);
    }, [runSync]);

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

  const addDataset = async (name, data, colOrder = null, items = []) => {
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
        const json = await createDataset({ 
            name: finalName, 
            data: data, 
            project_id: projectId,
            project_metadata: {
                items: items,
                columns: colOrder && colOrder.length > 0 ? colOrder : Object.keys(data[0] || {}),
                tableFormat: 'xy'
            }
        });
        backendId = json.id ?? json.dataset?.id ?? null;
    } catch (error) {
        console.error("Error saving dataset to backend:", error);
    }

    const tempId = backendId || `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const newDataset = {
        id: tempId,
        backendId: backendId,
        name: finalName,
        data: data,
        columns: colOrder && colOrder.length > 0 ? colOrder : Object.keys(data[0] || {}),
        items: items,
        expanded: true,
        tableFormat: 'xy'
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

    try {
        const json = await createDataset({ 
            name: finalName, 
            data: [],
            project_id: projectId,
            project_metadata: {
                items: [],
                columns: [],
                tableFormat: 'xy'
            }
        });
        const backendId = json.id ?? json.dataset?.id ?? null;
        const fileId = json.data;
        const tempId = backendId || `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        dispatch({
            type: 'ADD_SHEET',
            payload: {
                id: tempId,
                name: finalName,
                fileId: fileId,
                data: [],
                columns: [],
                columnTypes: [],
                tableFormat: 'xy'
            }
        });
        
        const nextIndex = datasets.length;
        setActiveDatasetIndex(nextIndex);
        setActiveItem(null);
        setViewMode('table');
        if (!isSidebarOpen) setIsSidebarOpen(true);
    } catch (error) {
        console.error("Error saving empty sheet to backend:", error);
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    // Without a project the server can't attach the dataset anywhere and answers 200 anyway,
    // which used to look like a silent no-op.
    if (!projectId) {
        setNotification(t('graph.notify.uploadNoProject'), 'error');
        setTimeout(() => setNotification(null), 3000);
        event.target.value = null;
        return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setSyncStatus('syncing');
    try {
        const res = await fetch(`/api/datasets/upload?project_id=${projectId}`, {
            method: 'POST',
            body: formData,
        });
        if (!res.ok) {
            throw new Error(`Upload failed (${res.status})`);
        }
        setNotification(t('graph.notify.uploadSuccess'));
        setTimeout(() => setNotification(null), 3000);
        setActiveDatasetIndex(0);
        reloadWorkspaceDatasets();
    } catch (err) {
        console.error("File upload failed:", err);
        setNotification(t('graph.notify.uploadFailed', { message: err.message }), 'error');
        setTimeout(() => setNotification(null), 3000);
    } finally {
        setSyncStatus('idle');
        event.target.value = null;
    }
  };

  // Handle incoming dataset from upload
  useEffect(() => {
    if (location.state?.newDataset) {
        const incoming = location.state.newDataset;
        
        (async () => {
            let backendId = null;
            try {
                const json = await createDataset({ 
                    name: incoming.name, 
                    data: incoming.data, 
                    project_id: projectId 
                });
                backendId = json.id ?? json.dataset?.id ?? null;
            } catch (err) {
                console.error('Error saving uploaded dataset to backend:', err);
            }
            
            const tempId = backendId || `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            const sheetWithId = {
                ...incoming,
                id: tempId,
                backendId: backendId
            };
            
            setDatasets(prev => {
                if (prev.some(d => d.name === incoming.name)) return prev;
                setTimeout(() => setActiveDatasetIndex(prev.length), 0);
                return [...prev, sheetWithId];
            });
        })();
    }
  }, [location.state, projectId]);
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
      setShowRightSidebar(true);
      
      if (datasetIndex !== null) {
          setActiveDatasetIndex(datasetIndex);
      }
      
      setActiveItem(null);
      setSelectedSubsheetIndex('main');
      
      navigate(`/analysis?projectId=${projectId}&view=graphedit&graphId=${graph.id}`);
  };

    // Structural edits (insert/delete rows or columns, header rename) replace the sheet shape
    // wholesale, so snapshot it first -- the cell-level undo history can't revert those.
    const recordSnapshot = () => {
        const d = datasets[activeDatasetIndex];
        if (!d) return;
        dispatch({
            type: 'PUSH_SNAPSHOT',
            payload: {
                sheetIndex: activeDatasetIndex,
                before: { data: d.data, columns: d.columns, items: d.items, columnTypes: d.columnTypes }
            }
        });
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

        if (saveType === 'sub') {
            const renamedKey = nextValue.trim();
            if (!renamedKey || renamedKey === colKey) {
                setEditingCell(null);
                setEditValue("");
                return;
            }

            const subItemIndex = dataset.items?.findIndex(
                item => (item.name || item.subdatasetname) === activeItem
            ) ?? -1;

            recordSnapshot();

            const renameColumnInRows = (rows, oldKey, newKey) => {
                return (rows || []).map((row) => {
                    const baseRow = row || {};
                    if (oldKey === newKey) return baseRow;
                    if (!(oldKey in baseRow)) return baseRow;
                    const { [oldKey]: oldValue, ...rest } = baseRow;
                    return { ...rest, [newKey]: oldValue };
                });
            };

            setDatasets(prev => prev.map((d, i) => {
                if (i !== activeDatasetIndex) return d;

                if (subItemIndex !== -1) {
                    const newItems = [...(d.items || [])];
                    const currentItem = newItems[subItemIndex];
                    const currentRows = currentItem?.subdatasetdata || [];
                    const currentColumns = currentItem?.subdatasetcolumnname || Object.keys(currentRows[0] || {});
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

                const currentRows = d.data || [];
                const currentColumns = normCols(d.columns, currentRows[0]);
                const nextColumns = currentColumns.includes(colKey)
                    ? currentColumns.map((column) => column === colKey ? renamedKey : column)
                    : [...currentColumns, renamedKey];
                const nextRows = renameColumnInRows(currentRows, colKey, renamedKey);
                return {
                    ...d,
                    columns: nextColumns,
                    data: nextRows,
                };
            }));
        } else {
            dispatch({
                type: 'UPDATE_CELL',
                payload: {
                    sheetIndex: activeDatasetIndex,
                    rowIndex,
                    colKey,
                    value: nextValue
                }
            });
        }

        setEditingCell(null);
        setEditValue("");
    };

    const handleBatchSaveCells = (cells, ensureColumns) => {
        if (!cells || cells.length === 0) return;
        dispatch({
            type: 'UPDATE_CELL_BATCH',
            payload: {
                sheetIndex: activeDatasetIndex,
                changes: cells,
                ensureColumns
            }
        });
    };
    const handleDeleteRows = (rowIndices) => {
        if (!rowIndices || rowIndices.length === 0) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        recordSnapshot();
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
        setNotification(t('graph.notify.rowsDeleted')); setTimeout(() => setNotification(null), 3000);
    };

    const handleDeleteCols = (colKeys) => {
        if (!colKeys || colKeys.length === 0) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        recordSnapshot();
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
        setNotification(t('graph.notify.columnsDeleted')); setTimeout(() => setNotification(null), 3000);
    };

    // Insert empty row(s) above or below the reference row index
    const handleInsertRows = (rowIndex, position) => {
        if (rowIndex == null) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        recordSnapshot();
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
        setNotification(t('graph.notify.rowInserted')); setTimeout(() => setNotification(null), 3000);
    };

    // Insert an empty column before or after the reference column key
    const handleInsertCols = (colKey, position) => {
        if (!colKey) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        recordSnapshot();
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
        setNotification(t('graph.notify.columnInserted')); setTimeout(() => setNotification(null), 3000);
    };

    // Insert blank cells (shift existing cells down or right)
    const handleInsertCells = (rowIndices, colKeys, direction) => {
        if (!rowIndices?.length || !colKeys?.length) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        recordSnapshot();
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
            let nextCols = allCols;
            if (direction === 'down') {
                // For each col, shift values at/below selected rows downward and insert empty.
                // Values pushed past the last row extend the sheet instead of being dropped.
                const minRow = Math.min(...rowIndices);
                const shifted = {};
                let neededRows = srcRows.length;
                for (const ck of colKeys) {
                    const vals = newRows.map(r => r[ck] ?? '');
                    const inserted = [...vals.slice(0, minRow), ...Array(rowIndices.length).fill(''), ...vals.slice(minRow)];
                    // Only grow as far as the last non-empty value that moved past the old end
                    let last = inserted.length - 1;
                    while (last >= srcRows.length && inserted[last] === '') last--;
                    neededRows = Math.max(neededRows, last + 1);
                    shifted[ck] = inserted;
                }
                while (newRows.length < neededRows) newRows.push({});
                for (const ck of colKeys) {
                    newRows = newRows.map((r, ri) => ({ ...r, [ck]: shifted[ck][ri] ?? '' }));
                }
            } else {
                // For each row, shift values at/right of selected cols rightward and insert empty.
                // Values pushed past the last column go into new "Column N" columns.
                const colSet = new Set(colKeys);
                const firstColIdx = allCols.findIndex(c => colSet.has(c));
                const insertedByRow = {};
                let neededCols = allCols.length;
                for (const ri of rowIndices) {
                    if (!newRows[ri]) continue;
                    const before = allCols.slice(0, firstColIdx).map(c => newRows[ri][c] ?? '');
                    const after  = allCols.slice(firstColIdx).map(c => newRows[ri][c] ?? '');
                    const inserted = [...before, ...Array(colKeys.length).fill(''), ...after];
                    let last = inserted.length - 1;
                    while (last >= allCols.length && inserted[last] === '') last--;
                    neededCols = Math.max(neededCols, last + 1);
                    insertedByRow[ri] = inserted;
                }
                if (neededCols > allCols.length) {
                    const taken = new Set(allCols);
                    const extra = [];
                    let n = allCols.length + 1;
                    while (allCols.length + extra.length < neededCols) {
                        while (taken.has(`Column ${n}`)) n++;
                        extra.push(`Column ${n}`); taken.add(`Column ${n}`); n++;
                    }
                    nextCols = [...allCols, ...extra];
                }
                for (const ri of Object.keys(insertedByRow).map(Number)) {
                    const newRow = {};
                    nextCols.forEach((c, ci) => { newRow[c] = insertedByRow[ri][ci] ?? ''; });
                    newRows[ri] = newRow;
                }
            }
            if (subItemIndex !== -1) {
                const newItems = [...d.items];
                newItems[subItemIndex] = {
                    ...newItems[subItemIndex],
                    subdatasetdata: newRows,
                    ...(nextCols !== allCols ? { subdatasetcolumnname: nextCols } : {}),
                };
                return { ...d, items: newItems };
            }
            return { ...d, data: newRows, ...(nextCols !== allCols ? { columns: nextCols } : {}) };
        }));
        setNotification(t('graph.notify.cellsInserted')); setTimeout(() => setNotification(null), 3000);
    };

    // direction: 'up' — shift cells up in column | 'left' — shift cells left in row
    const handleDeleteCells = (rowIndices, colKeys, direction) => {
        if (!rowIndices?.length || !colKeys?.length) return;
        const dataset = datasets[activeDatasetIndex];
        if (!dataset) return;
        recordSnapshot();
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
        setNotification(t('graph.notify.cellsDeleted')); setTimeout(() => setNotification(null), 3000);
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

  const performRename = async (target, datasetIndex, itemIndex, graphIndex, value) => {
    const trimmed = value.trim();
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
        updateDataset(bId, { name: trimmed })
          .catch(err => console.error('Error renaming dataset on backend:', err));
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

  const handleCommitRename = async () => {
    if (!renamePopover) return;
    const { target, datasetIndex, itemIndex, graphIndex, value } = renamePopover;
    setRenamePopover(null);
    await performRename(target, datasetIndex, itemIndex, graphIndex, value);
  };

  const handleDeleteDataset = () => {
    const idx = contextMenu.datasetIndex;
    closeContextMenu();
    if (idx === null || idx === undefined) return;

    const target = datasets[idx];
    // Fire-and-forget backend delete
    if (target?.backendId) {
      deleteDataset(target.backendId)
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
      const json = await createDataset({ name: finalName, data: source.data, project_id: projectId });
      backendId = json.id ?? json.dataset?.id ?? null;
    } catch (err) {
      console.error('Error duplicating dataset to backend:', err);
    }

    const tempId = backendId || `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    // Deep-clone so items/graphs are truly independent
    const duplicate = {
      ...JSON.parse(JSON.stringify(source)),
      id: tempId,
      backendId: backendId,
      name: finalName,
      expanded: true,
    };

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
    setNotification(t('graph.notify.reportDeleted'));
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
    if (graph.id) {
      fetch(`/api/graphs/${graph.id}`, { method: 'DELETE' })
        .then(res => {
          if (!res.ok && res.status !== 404) throw new Error(`Delete failed (${res.status})`);
        })
        .catch(err => {
          console.error("Failed to delete graph:", err);
          setNotification(t('graph.notify.graphDeleteFailed'), 'error');
          setTimeout(() => setNotification(null), 3000);
          reloadWorkspaceDatasets();
        });
    }
    setWorkspaceGraphCount(prev => Math.max(0, prev - 1));
    setDatasets(prev => prev.map((d, di) => {
      if (di !== datasetIndex) return d;
      const newItems = [...d.items];
      newItems[itemIndex] = { ...newItems[itemIndex], graphs: newItems[itemIndex].graphs.filter((_, gi) => gi !== graphIndex) };
      return { ...d, items: newItems, dirty: true };
    }));
    setNotification(t('graph.notify.graphDeleted'));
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

  useEffect(() => {
    const handleClick = (e) => {
      if (headerDropdownRef.current && !headerDropdownRef.current.contains(e.target)) {
        setHeaderDropdown(false);
      }
    };
    if (headerDropdown) {
      document.addEventListener('mousedown', handleClick);
      return () => document.removeEventListener('mousedown', handleClick);
    }
  }, [headerDropdown]);

  const allTabs = useMemo(() => {
    const tabs = [];
    datasets.forEach((ds, dsIndex) => {
      tabs.push({ type: 'dataset', dsIndex, name: ds.name, data: ds.data });
      if (ds.items) {
        ds.items.forEach((item, itemIndex) => {
          const tabName = item.subdatasetname || item.name || '';
          if (!isItemInternal(item)) {
            tabs.push({ type: 'item', dsIndex, itemIndex, name: tabName, data: item.data });
          }
        });
      }
    });
    return tabs;
  }, [datasets]);

  const datasetOptions = useMemo(() => {
    return datasets.map((ds, idx) => ({
      label: ds.name,
      value: idx
    }));
  }, [datasets]);

  const handleSelectDatasetOption = (idx) => {
      setActiveDatasetIndex(idx);
      setSelectedSubsheetIndex('main');
      setActiveItem(null);
  };
  

  const handleRenameSketch = async (newName) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (trimmed === sketchName) return;

    try {
      if (projectId) {
        await renameSketch(projectId, trimmed);
      }
      setSketchName(trimmed);
      setNotification(`Renamed to "${trimmed}"`);
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      console.error('Error renaming sketch:', err);
      setNotification(t('graph.notify.renameFailed'), 'error');
      setTimeout(() => setNotification(null), 3000);
    }
  };

  return (
    <div className={`relative w-screen h-screen bg-[#F3F4F6] overflow-hidden font-sans ${tw.textPrimary}`} style={{ width: '100vw', height: '100vh' }}>
      <TopNav
        fileName={sketchName}
        onFileNameChange={handleRenameSketch}
        showRuler={false}
        canUndo={datasetsState.undoStack.length > 0}
        canRedo={datasetsState.redoStack.length > 0}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onRedo={() => dispatch({ type: 'REDO' })}
        syncStatus={syncStatus}
        onSyncClick={runSync}
        onExportClick={() => setShowExportModal(true)}

        centerElement={
          <div className="flex bg-gray-100/80 border border-gray-200/60 rounded-lg p-[3px] gap-[3px]">
            {['Data', 'Graph'].map((tab) => {
              const tabLower = tab.toLowerCase();
              const isActive = tabLower === 'graph'
                ? (queryView === 'graph' || queryView === 'graphcreation' || queryView === 'graphedit')
                : (queryView !== 'graph' && queryView !== 'graphcreation' && queryView !== 'graphedit');
              return (
                <button
                  key={tab}
                  onClick={() => {
                    setMiddleTab(tabLower);
                    if (tabLower === 'graph') {
                      if (workspaceGraphCount === 0) {
                        navigate(`/analysis?projectId=${projectId}&view=graphcreation`);
                      } else {
                        navigate(`/analysis?projectId=${projectId}&view=graph`);
                      }
                    } else {
                      navigate(`/analysis?projectId=${projectId}`);
                      setViewMode('table');
                      const activeItemObj = datasets[activeDatasetIndex]?.items?.find(
                        item => (item.name || item.subdatasetname) === activeItem
                      );
                      if (activeItemObj && isItemInternal(activeItemObj)) {
                        setActiveItem(activeItemObj.sourceSheetName && activeItemObj.sourceSheetName !== 'main' ? activeItemObj.sourceSheetName : null);
                      }
                    }
                  }}
                  className={`px-5 py-1 text-xs font-semibold rounded-[5px] transition-all duration-150 ${
                    isActive
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/40'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        }
      />

      {/* Container for Graph Creation View */}
      <div 
        className={`absolute top-20 left-3 right-3 bottom-3 transition-all duration-300 ease-in-out ${
          (queryView === 'graphcreation' || queryView === 'graphedit')
            ? 'opacity-100 scale-100 pointer-events-auto z-10' 
            : 'opacity-0 scale-[0.985] pointer-events-none z-0'
        }`}
        style={{ height: 'calc(100vh - 92px)' }}
      >
        <div className="w-full h-full flex flex-row gap-3 overflow-hidden">
          {/* Left Panel: Graph Details */}
          <div className="w-[320px] h-full flex-shrink-0 bg-white rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.04)] p-4 flex flex-col overflow-y-auto no-scrollbar" style={{ height: '100%' }}>
            <h2 className="text-base font-bold text-gray-800 tracking-wide mb-4">Graph details</h2>
            
            {/* SELECT DATA SET */}
            <div className="space-y-4">
              <div>
                <CustomDropdown
                  label="SELECT DATA SET"
                  options={datasetOptions}
                  value={activeDatasetIndex}
                  onChange={handleSelectDatasetOption}
                  placeholder="Select dataset"
                />
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(true)}
                  className="flex items-center gap-1.5 text-[#2F8F6A] hover:text-[#1f352c] text-xs font-semibold cursor-pointer mt-1.5 transition-colors w-fit select-none bg-transparent border-none outline-none p-0"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
                  </svg>
                  <span>Filter your data{dataFilters.length > 0 ? ` (${dataFilters.length})` : ''}</span>
                </button>
              </div>

              {/* GRAPH TYPE */}
              <div>
                <label className="text-[11px] font-medium text-gray-600 block mb-1">GRAPH TYPE</label>
                <button
                  ref={graphTypeBtnRef}
                  onClick={() => setIsGraphDropdownOpen(!isGraphDropdownOpen)}
                  className={`w-full flex items-center justify-between gap-1 px-2 py-1 text-sm text-gray-700 hover:bg-gray-100/50 rounded transition-colors border border-transparent text-left ${isGraphDropdownOpen ? 'bg-gray-100/50' : ''}`}
                >
                  <div className="flex items-center gap-2 truncate">
                    {selectedGraphObj ? (
                      <>
                        <span className="text-gray-500">{selectedGraphObj.icon}</span>
                        <span className="truncate text-gray-700">{selectedGraphObj.label}</span>
                      </>
                    ) : (
                      <span className="text-gray-400">Select graph type</span>
                    )}
                  </div>
                  <svg className={`w-3.5 h-3.5 text-gray-500 transition-transform duration-200 ${isGraphDropdownOpen ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>
                </button>
              </div>

              {/* CATEGORY VARIABLE (only for pie/donut) */}
              {['pie', 'donut'].includes(selectedGraphType) && (
                <div>
                  <CustomDropdown
                    label="CATEGORY VARIABLE"
                    options={parentSheetColumns.map(c => ({ label: c, value: c }))}
                    value={graphConfig.category}
                    onChange={(v) => setGraphConfig(p => ({ ...p, category: v }))}
                    placeholder="Select category"
                  />
                </div>
              )}

              {/* VALUE VARIABLE (only for heatmap, well_plate, pie, donut) */}
              {(['heatmap', 'well_plate'].includes(selectedGraphType) || ['pie', 'donut'].includes(selectedGraphType)) && (
                <div>
                  <CustomDropdown
                    label="VALUE VARIABLE"
                    options={valueColumnOptions.map(c => ({ label: c, value: c }))}
                    value={graphConfig.value}
                    onChange={(v) => setGraphConfig(p => ({ ...p, value: v }))}
                    placeholder="Select value"
                  />
                </div>
              )}

              {/* X-AXIS VARIABLE (not for pie/donut) */}
              {!['pie', 'donut'].includes(selectedGraphType) && (
                <div>
                  <CustomDropdown
                    label="X-AXIS VARIABLE"
                    options={parentSheetColumns.map(c => ({ label: c, value: c }))}
                    value={graphConfig.xAxis}
                    onChange={(v) => setGraphConfig(p => ({ ...p, xAxis: v }))}
                    placeholder="Select variable"
                  />
                </div>
              )}

              {/* Y-AXIS VARIABLE (not for pie/donut) */}
              {!['pie', 'donut'].includes(selectedGraphType) && (
                <div>
                  <CustomDropdown
                    label="Y-AXIS VARIABLE"
                    options={parentSheetColumns.map(c => ({ label: c, value: c }))}
                    value={graphConfig.yAxis || graphConfig.yAxes?.[0]}
                    onChange={(v) => setGraphConfig(p => ({ ...p, yAxis: v, yAxes: [v] }))}
                    placeholder="Select variable"
                  />
                </div>
              )}

              {/* GROUPING VARIABLE (OPTIONAL) (not for heatmap, well_plate, pie, donut) */}
              {!['heatmap', 'well_plate', 'pie', 'donut'].includes(selectedGraphType) && (
                <div>
                  <CustomDropdown
                    label="GROUPING VARIABLE (OPTIONAL)"
                    options={[
                      { label: 'Select group', value: '' },
                      ...parentSheetColumns.map(c => ({ label: c, value: c }))
                    ]}
                    value={graphConfig.grouping}
                    onChange={(v) => setGraphConfig(p => ({ ...p, grouping: v }))}
                    placeholder="Select group"
                  />
                </div>
              )}
            </div>

            {/* CONTINUE BUTTON */}
            <div className="mt-auto pt-6">
              <button
                onClick={handleCreateGraph}
                disabled={
                  !selectedGraphType || 
                  (['pie', 'donut'].includes(selectedGraphType)
                    ? (!graphConfig.category || !graphConfig.value)
                    : (!graphConfig.xAxis || !(graphConfig.yAxis || graphConfig.yAxes?.[0]) || (['heatmap', 'well_plate'].includes(selectedGraphType) && !graphConfig.value)))
                }
                className={`w-full py-3 rounded-xl font-bold transition-all text-sm tracking-wide ${
                  (!selectedGraphType || 
                  (['pie', 'donut'].includes(selectedGraphType)
                    ? (!graphConfig.category || !graphConfig.value)
                    : (!graphConfig.xAxis || !(graphConfig.yAxis || graphConfig.yAxes?.[0]) || (['heatmap', 'well_plate'].includes(selectedGraphType) && !graphConfig.value))))
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200'
                    : 'bg-[#2D4A3E] text-white hover:bg-[#1f352c] shadow-[0_4px_14px_rgba(45,74,62,0.25)] hover:translate-y-[-1px]'
                }`}
              >
                Continue
              </button>
            </div>
          </div>

          {/* Center Panel: Graph Preview */}
          <div className="flex-1 h-full bg-white rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.04)] p-4 flex flex-col overflow-hidden relative" style={{ height: '100%' }}>
            <div className="flex items-center justify-between mb-4 flex-shrink-0">
              <h2 className="text-base font-bold text-gray-800 tracking-wide">Graph preview</h2>
              {viewMode === 'graph' && currentGraph && (
                <button
                  onClick={handleCreateNewGraphClick}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors bg-[#2D4A3E] hover:bg-[#1f352c] border-none shadow-[0_2px_6px_rgba(45,74,62,0.15)] cursor-pointer"
                >
                  <MdAdd size={14} />
                  <span>Create new graph</span>
                </button>
              )}
            </div>
            <div 
              style={{
                display: 'flex',
                flexDirection: 'column',
                flex: '1 1 0%',
                minHeight: 0,
                height: 'calc(100% - 40px)',
                overflow: 'hidden',
                width: '100%',
                gap: '16px'
              }}
            >
              <div 
                style={{
                  border: '1px solid #F1F5F9',
                  borderRadius: '16px',
                  backgroundColor: '#FAFAFB',
                  overflow: 'hidden',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flex: '1 1 0%',
                  minHeight: 0,
                  width: '100%'
                }}
              >
                {viewMode === 'graph' && currentGraph ? (
                  <GraphView currentGraph={currentGraph} />
                ) : (
                  <div className="flex flex-col items-center text-center p-6 max-w-sm">
                    <div className="w-12 h-12 rounded-xl bg-[#E8F2EC] text-[#2D4A3E] flex items-center justify-center mb-4">
                      {ColumnIcon}
                    </div>
                    <h3 className="text-sm font-bold text-gray-800 mb-1">No graph preview yet</h3>
                    <p className="text-xs text-gray-500 leading-relaxed">
                      Customize your data to see a graph preview here.
                    </p>
                  </div>
                )}
              </div>
              {viewMode === 'graph' && currentGraph && (
                <DisplayedDataPanel currentGraph={currentGraph} datasets={datasets} activeDatasetIndex={activeDatasetIndex} graphConfig={graphConfig} activeSheetData={activeSheetData} />
              )}
            </div>
          </div>

          {/* Right Panel: Customize Graph */}
          <div className="w-[320px] h-full flex-shrink-0 bg-white rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col" style={{ height: '100%' }}>
            {(queryView === 'graphcreation' || queryView === 'graphedit') && viewMode === 'graph' && currentGraph ? (
              <GraphEditPanel
                currentGraph={currentGraph}
                onRegenerate={handleRegenerateGraph}
                columns={activeSheetData.columns}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                <div className="w-12 h-12 rounded-xl bg-gray-50 text-gray-400 flex items-center justify-center mb-4 border border-gray-100">
                  <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M12 8C12.5523 8 13 7.55228 13 7C13 6.44772 12.5523 6 12 6C11.4477 6 11 6.44772 11 7C11 7.55228 11.4477 8 12 8Z" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M7.5 10.5C8.05228 10.5 8.5 10.0523 8.5 9.5C8.5 8.94772 8.05228 8.5 7.5 8.5C6.94772 8.5 6.5 8.94772 6.5 9.5C6.5 10.0523 6.94772 10.5 7.5 10.5Z" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M16.5 10.5C17.0523 10.5 17.5 10.0523 17.5 9.5C17.5 8.94772 17.0523 8.5 16.5 8.5C15.9477 8.5 15.5 8.94772 15.5 9.5C15.5 10.0523 15.9477 10.5 16.5 10.5Z" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M6 14C6.5 14 7 14.5 7 15C7 15.5 6.5 16 6 16C5.5 16 5 15.5 5 15C5 14.5 5.5 14 6 14Z" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M18 14C18.5 14 19 14.5 19 15C19 15.5 18.5 16 18 16C17.5 16 17 15.5 17 15C17 15.5 17.5 14 18 14Z" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M9.5 18.5C10.0523 18.5 10.5 18.0523 10.5 17.5C10.5 16.9477 10.0523 16.5 9.5 16.5C8.94772 16.5 8.5 16.9477 8.5 17.5C8.5 18.0523 8.94772 18.5 9.5 18.5Z" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M14.5 18.5C15.0523 18.5 15.5 18.0523 15.5 17.5C15.5 16.9477 15.0523 16.5 14.5 16.5C13.9477 16.5 13.5 16.9477 13.5 17.5C13.5 18.0523 13.9477 18.5 14.5 18.5Z" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <h3 className="text-sm font-bold text-gray-800 mb-1">Generate a graph to edit</h3>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Container for Spreadsheet Table View */}
      <div 
        className={`absolute top-20 left-3 right-3 bottom-3 transition-all duration-300 ease-in-out ${
          (queryView !== 'graph' && queryView !== 'graphcreation' && queryView !== 'graphedit')
            ? 'opacity-100 scale-100 pointer-events-auto z-10' 
            : 'opacity-0 scale-[0.985] pointer-events-none z-0'
        }`}
        style={{ height: 'calc(100vh - 92px)' }}
      >
        <div className="w-full h-full flex flex-row gap-3 overflow-hidden relative">
          <div className="absolute top-0 right-0 bottom-0 left-0 flex flex-row gap-3 overflow-hidden">
            <div className="flex-1 flex flex-col overflow-hidden min-w-0 min-h-0">
                <div className="flex-1 flex flex-col overflow-hidden relative bg-white rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.04)] border border-gray-100 min-w-0 min-h-0 isolate z-0">
                  {/* Header - Tabs */}
                  <div className="flex items-center justify-between gap-3 px-4 py-2 border-b border-gray-100 bg-white shrink-0 z-10 w-full">
                    <div className="flex items-center gap-1 shrink-0">
                      <button 
                        onClick={handleCreateEmptySheet}
                        className="p-1.5 text-gray-400 hover:text-gray-700 transition-colors rounded-md hover:bg-gray-50"
                        title="Create Empty Sheet"
                      >
                        <MdAdd size={20} />
                      </button>
                    </div>
                    
                    {/* Tabs List */}
                    <div className="flex-1 flex items-center gap-2 overflow-x-auto h-8 px-1 min-w-0 no-scrollbar">
                      {allTabs.map((tab, idx) => {
                        const isActive = activeDatasetIndex === tab.dsIndex && 
                                         ((tab.type === 'dataset' && activeItem === null) || 
                                          (tab.type === 'item' && activeItem === tab.name));
                                          
                        const isEditing = editingTab && 
                                          editingTab.type === tab.type && 
                                          editingTab.dsIndex === tab.dsIndex && 
                                          editingTab.itemIndex === (tab.type === 'item' ? tab.itemIndex : null);
                                          
                        return (
                          <div key={idx} className="relative flex items-center shrink-0">
                            <button
                              onClick={() => {
                                if (isEditing) return;
                                setActiveDatasetIndex(tab.dsIndex);
                                setActiveItem(tab.type === 'item' ? tab.name : null);
                                setViewMode('table');
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setEditingTab({ type: tab.type, dsIndex: tab.dsIndex, itemIndex: tab.type === 'item' ? tab.itemIndex : null });
                                setEditingValue(tab.name || '');
                              }}
                              className={`flex items-center gap-1.5 px-3.5 py-1 text-xs font-semibold whitespace-nowrap rounded-lg border transition-all duration-200 ${
                                isActive 
                                  ? 'text-[#2D4A3E] bg-[#E8F2EC] border-[#B2D8C3] shadow-[0_1px_3px_rgba(45,74,62,0.05)]' 
                                  : 'text-gray-500 border-transparent hover:text-gray-800 hover:bg-gray-50'
                              }`}
                            >
                              {isEditing ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingValue}
                                  onChange={(e) => setEditingValue(e.target.value)}
                                  onBlur={() => {
                                    performRename(tab.type === 'dataset' ? 'dataset' : 'column', tab.dsIndex, tab.type === 'item' ? tab.itemIndex : null, null, editingValue);
                                    setEditingTab(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      performRename(tab.type === 'dataset' ? 'dataset' : 'column', tab.dsIndex, tab.type === 'item' ? tab.itemIndex : null, null, editingValue);
                                      setEditingTab(null);
                                    }
                                    if (e.key === 'Escape') {
                                      setEditingTab(null);
                                    }
                                  }}
                                  className="bg-transparent text-inherit uppercase text-[10px] tracking-wide font-semibold border-none focus:outline-none w-28 px-0.5 rounded cursor-text"
                                  onClick={(e) => e.stopPropagation()}
                                />
                              ) : (
                                <span className="tracking-wide uppercase text-[10px] select-none">{tab.name || 'Sheet'}</span>
                              )}
                              
                              {isActive && !isEditing && (
                                <span 
                                  className="p-0.5 rounded hover:bg-[#D5EADF] text-[#2D4A3E] transition-colors ml-0.5 cursor-pointer flex items-center justify-center"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleContextMenu(e, tab.type === 'dataset' ? 'dataset' : 'column', tab.dsIndex, tab.type === 'item' ? tab.itemIndex : null);
                                  }}
                                >
                                  <MdKeyboardArrowDown size={14} />
                                </span>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
    
                    {/* Hidden File Upload Input */}
                    <input type="file" id="file-upload-input" className="hidden" accept=".csv,.xlsx,.xls" onChange={handleFileUpload} />

                    {/* Toggle right sidebar button */}
                    <button
                      onClick={() => setShowRightSidebar(prev => !prev)}
                      className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border transition-all duration-200 ${
                        showRightSidebar
                          ? 'text-[#2D4A3E] bg-[#E8F2EC] border-[#B2D8C3] shadow-[0_1px_3px_rgba(45,74,62,0.05)] hover:bg-[#d8e8dc]'
                          : 'text-gray-500 border-transparent hover:text-gray-800 hover:bg-gray-50'
                      }`}
                      title={showRightSidebar ? "Hide Graphs Sidebar" : "Show Graphs Sidebar"}
                    >
                      <MdBarChart size={16} />
                      <span className="tracking-wide uppercase text-[10px] select-none">{showRightSidebar ? "Hide Graphs" : "Show Graphs"}</span>
                    </button>
                  </div>
    
                  {/* Main Content Area */}
                  <div className="flex-1 overflow-hidden relative min-h-0 flex flex-col bg-white rounded-b-2xl">
                     {viewMode === 'table' && isReport ? (
                         <ReportTableView data={tableData} />
                     ) : viewMode === 'table' ? (
                          <>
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
                            {shouldShowOverlay && (
                              <div className="absolute inset-0 flex flex-col items-center justify-center z-10 p-6 pointer-events-none">
                                <div className="pointer-events-auto flex flex-col items-center text-center max-w-md">
                                  <div className="w-12 h-12 bg-[#E8F2EC] text-[#2D4A3E] rounded-full flex items-center justify-center mb-5 shadow-[0_2px_8px_rgba(45,74,62,0.08)]">
                                    <MdTableChart size={24} />
                                  </div>
                                  <h3 className="text-[17px] font-bold text-slate-800 mb-2">Add a dataset</h3>
                                  <p className="text-[13px] text-slate-500 mb-6 leading-relaxed">
                                    Upload a file or start with a blank spreadsheet.
                                    <span className="block text-[11px] text-slate-400 mt-1.5 font-medium">Supported formats: .csv, .xlsx, .xls, .prism, .pzfx up to 50MB</span>
                                  </p>
                                  <div className="flex items-center gap-3">
                                    <button
                                      onClick={handleBlankSpreadsheetClick}
                                      className="px-5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-all duration-150"
                                    >
                                      Blank spreadsheet
                                    </button>
                                    <button
                                      onClick={() => {
                                        document.getElementById('file-upload-input').click();
                                      }}
                                      className="px-5 py-2 text-xs font-semibold text-white bg-[#2D4A3E] hover:bg-[#1f352c] rounded-lg shadow-[0_1px_2px_rgba(0,0,0,0.05)] flex items-center gap-2 transition-all duration-150"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                                      </svg>
                                      Upload dataset
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </>
                     ) : (
                          <div className="flex-1 flex flex-col min-h-0 bg-[#F8FAFC] p-4 gap-4 overflow-y-auto no-scrollbar">
                            {/* Graph Card */}
                            <div className="flex-1 min-h-[380px] bg-white rounded-2xl border border-gray-200 shadow-[0_2px_8px_rgba(0,0,0,0.02)] overflow-hidden relative flex flex-col shrink-0">
                              <div className="flex-1 relative min-h-0">
                                <GraphView currentGraph={currentGraph} />
                              </div>
                            </div>

                            {/* Displayed Data collapsible bar */}
                            <DisplayedDataPanel currentGraph={currentGraph} datasets={datasets} activeDatasetIndex={activeDatasetIndex} activeSheetData={activeSheetData} />
                          </div>
                     )}
                  </div>
                </div>
            </div>
    
            {showRightSidebar && (
              <RightGraphSidebar
                projectId={projectId}
                datasets={datasets}
                activeDatasetIndex={activeDatasetIndex}
                activeItem={activeItem}
                setActiveItem={setActiveItem}
                selectedGraphType={selectedGraphType}
                setSelectedGraphType={setSelectedGraphType}
                graphConfig={graphConfig}
                setGraphConfig={setGraphConfig}
                handleCreateGraph={handleCreateGraph}
                getColumnsByType={getColumnsByType}
                setDatasets={setDatasets}
                onFitSaved={handleFitSaved}
                currentGraph={currentGraph}
                setCurrentGraph={setCurrentGraph}
                viewMode={viewMode}
                setViewMode={setViewMode}
                showGraph={showGraph}
                handleRegenerateGraph={handleRegenerateGraph}
                onCreateGraphClick={handleCreateNewGraphClick}
                onDeleteGraph={(graph) => {
                  const itemIndex = datasets[activeDatasetIndex].items.findIndex(i => (i.name || i.subdatasetname) === graph.parentItemName);
                  if (itemIndex === -1) return;
                  const graphIndex = datasets[activeDatasetIndex].items[itemIndex].graphs.findIndex(g => g.name === graph.name);
                  if (graphIndex === -1) return;
                  
                  // Set contextMenu state and call handleDeleteGraph
                  setContextMenu({
                    show: false,
                    x: 0, y: 0,
                    type: 'graph',
                    datasetIndex: activeDatasetIndex,
                    itemIndex,
                    graphIndex
                  });
                  
                  // We need to wait for state to update, or better yet, just extract the delete logic:
                  if (currentGraph?.name === graph.name) {
                    setCurrentGraph(null);
                    setViewMode('table');
                  }
                  if (graph.id) {
                    fetch(`/api/graphs/${graph.id}`, { method: 'DELETE' }).catch(err => console.error("Failed to delete graph:", err));
                  }
                  setWorkspaceGraphCount(prev => Math.max(0, prev - 1));
                  setDatasets(prev => prev.map((d, di) => {
                    if (di !== activeDatasetIndex) return d;
                    const newItems = [...d.items];
                    newItems[itemIndex] = { ...newItems[itemIndex], graphs: newItems[itemIndex].graphs.filter((_, gi) => gi !== graphIndex) };
                    return { ...d, items: newItems };
                  }));
                  
                  setNotification("Graph deleted");
                  setTimeout(() => setNotification(null), 3000);
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Container for Graphs Overview View */}
      <div 
        className={`absolute top-20 left-3 right-3 bottom-3 transition-all duration-300 ease-in-out ${
          queryView === 'graph' 
            ? 'opacity-100 scale-100 pointer-events-auto z-10' 
            : 'opacity-0 scale-[0.985] pointer-events-none z-0'
        }`}
        style={{ height: 'calc(100vh - 92px)' }}
      >
        <div className="w-full h-full bg-white rounded-2xl border border-gray-100 shadow-[0_4px_20px_rgba(0,0,0,0.04)] p-6 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between shrink-0 pb-4 border-b border-gray-100">
            <div>
              <h2 className="text-xl font-bold text-gray-800">Graphs ({overviewTotalCount})</h2>
              <p className="text-xs text-gray-500 mt-1">Visualize and manage your generated plots for this dataset</p>
            </div>
            <button
              onClick={handleCreateNewGraphClick}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#2D4A3E] hover:bg-[#1f352c] text-white rounded-xl text-xs font-bold shadow-[0_4px_14px_rgba(45,74,62,0.25)] hover:translate-y-[-1px] active:translate-y-[0px] transition-all duration-150"
            >
              <MdAdd size={18} />
              <span>Create new graph</span>
            </button>
          </div>

          {/* Controls / Filters */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-4 shrink-0 bg-white border-b border-gray-100/50">
            <div className="flex flex-wrap items-center gap-3">
              {/* Search graphs */}
              <div className="relative w-64">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </span>
                <input
                  type="text"
                  placeholder="Search graphs..."
                  value={dashboardSearch}
                  onChange={(e) => setDashboardSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 text-xs rounded-xl border border-gray-200 focus:outline-none focus:border-[#2F8F6A] focus:ring-1 focus:ring-[#2F8F6A] transition-all"
                />
              </div>

              {/* Sheet filter */}
              <div className="w-[200px]">
                <CustomDropdown
                  label="Filter"
                  horizontal={true}
                  options={sheetFilterOptions}
                  value={dashboardSheetFilter}
                  onChange={handleDashboardSheetFilterChange}
                  menuWidth={180}
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Sort by */}
              <div className="w-[180px]">
                <CustomDropdown
                  label="Sort by"
                  horizontal={true}
                  options={sortOptions}
                  value={dashboardSortBy}
                  onChange={setDashboardSortBy}
                  menuWidth={140}
                />
              </div>

              {/* Sort order toggle */}
              <button
                onClick={() => setDashboardSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600 hover:text-gray-900 transition-all"
                title={dashboardSortOrder === 'asc' ? "Sort Ascending" : "Sort Descending"}
              >
                {dashboardSortOrder === 'asc' ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Cards Grid */}
          <div className={`flex-1 overflow-y-auto pt-6 pb-2 no-scrollbar min-h-0 ${overviewGraphs.length === 0 ? 'flex flex-col' : ''}`}>
            {overviewGraphs.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-12 flex-1 border border-dashed border-gray-200 rounded-2xl">
                <div className="w-12 h-12 rounded-xl bg-gray-50 text-gray-400 flex items-center justify-center mb-4 border border-gray-100">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 002 2h2a2 2 0 002-2z" />
                  </svg>
                </div>
                <h3 className="text-sm font-bold text-gray-800 mb-1">No graphs found</h3>
                <p className="text-xs text-gray-500 max-w-xs">
                  {dashboardSearch || dashboardSheetFilter !== 'all' 
                    ? "Try adjusting your filters or search terms." 
                    : "Get started by generating your first graph plot."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {overviewGraphs.map((g) => (
                  <div
                    key={g.id}
                    onClick={() => handleEditGraphClick(g)}
                    className="flex flex-col bg-white rounded-2xl border border-gray-200/85 hover:border-[#2F8F6A]/50 shadow-sm hover:shadow-md cursor-pointer transition-all duration-200 overflow-hidden group hover:translate-y-[-2px] relative"
                  >
                    {/* SVG Chart Preview Container */}
                    <div className="aspect-[4/3] w-full bg-gray-50/50 flex items-center justify-center p-4 border-b border-gray-100 overflow-hidden relative">
                      {(g.image_url || g.imageUrl || g.image) ? (
                        <img
                          src={g.image_url || g.imageUrl || g.image}
                          alt={g.name}
                          className="max-w-full max-h-full object-contain mix-blend-multiply"
                        />
                      ) : (
                        <span className="text-xs text-gray-400">Preview not available</span>
                      )}
                      
                      {/* Delete button (hover overlay) */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (g.id) {
                            fetch(`/api/graphs/${g.id}`, { method: 'DELETE' }).catch(err => console.error("Failed to delete graph:", err));
                          }
                          setWorkspaceGraphCount(prev => Math.max(0, prev - 1));
                          setOverviewTotalCount(prev => Math.max(0, prev - 1));
                          setOverviewGraphs(prev => prev.filter(x => x.id !== g.id));

                          const dsIdx = datasets.findIndex(ds => ds.id === g.datasetId);
                          if (dsIdx !== -1) {
                            const itemIndex = datasets[dsIdx].items?.findIndex(
                              i => (i.name || i.subdatasetname) === g.parentItemName
                            );
                            if (itemIndex !== -1 && itemIndex !== undefined) {
                              const graphIndex = datasets[dsIdx].items[itemIndex].graphs?.findIndex(
                                x => x.id === g.id || x.name === g.name
                              );
                              if (graphIndex !== -1 && graphIndex !== undefined) {
                                if (currentGraph?.id === g.id || currentGraph?.name === g.name) {
                                  setCurrentGraph(null);
                                  setViewMode('table');
                                }
                                setDatasets(prev => prev.map((d, di) => {
                                  if (di !== dsIdx) return d;
                                  const newItems = [...d.items];
                                  newItems[itemIndex] = {
                                    ...newItems[itemIndex],
                                    graphs: newItems[itemIndex].graphs.filter((_, gi) => gi !== graphIndex)
                                  };
                                  return { ...d, items: newItems, dirty: true };
                                }));
                              }
                            }
                          }
                          setNotification("Graph deleted");
                          setTimeout(() => setNotification(null), 3000);
                        }}
                        className="absolute top-3 right-3 p-1.5 bg-white/95 hover:bg-red-50 text-gray-400 hover:text-red-600 rounded-lg shadow-sm border border-gray-100 opacity-0 group-hover:opacity-100 transition-all duration-150 z-10"
                        title="Delete graph"
                      >
                        <MdDelete size={14} />
                      </button>
                    </div>

                    {/* Metadata Details */}
                    <div className="p-4 flex flex-col justify-between flex-grow min-w-0">
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-gray-800 truncate" title={g.name}>
                            {g.name}
                          </h3>
                          <span className="shrink-0 text-[10px] font-semibold text-[#2F8F6A] bg-[#E8F5EF] px-2 py-0.5 rounded-full uppercase tracking-wider">
                            {g.type}
                          </span>
                        </div>
                        
                        <p className="text-[11px] text-gray-500 mt-1 truncate">
                          {g.config?.xAxis && (g.config?.yAxis || g.config?.yAxes?.[0]) 
                            ? `${g.config.xAxis} vs. ${g.config.yAxis || g.config.yAxes[0]}` 
                            : g.config?.xAxis 
                              ? `X: ${g.config.xAxis}` 
                              : "Custom plot variables"}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-gray-50 pt-3 shrink-0">
                        {/* Parent Subsheet Tag */}
                        <div className="flex items-center gap-1 text-[10px] font-medium text-gray-400 bg-gray-50 border border-gray-100 rounded-lg px-2 py-1 max-w-[150px]">
                          <svg className="w-3 h-3 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                          <span className="truncate">
                            {g.sourceSheetName === 'main' ? (g.datasetName || 'Main Sheet') : g.sourceSheetName}
                          </span>
                        </div>

                        {/* Date Created */}
                        <span className="text-[10px] text-gray-400">
                          {g.createdAt 
                            ? new Date(g.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                            : "Recently"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {overviewIsFetching && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mt-6">
                {[...Array(4)].map((_, i) => (
                  <div key={`skeleton-${i}`} className="aspect-[4/3] w-full bg-gray-50/50 rounded-2xl animate-pulse border border-gray-100" style={{ height: '180px' }} />
                ))}
              </div>
            )}
            <div ref={overviewSentinelRef} id="overview-sentinel" style={{ height: '10px', width: '100%' }} />
          </div>
        </div>
      </div>

      {/* PORTAL GRAPH TYPE DROPDOWN */}
      {isGraphDropdownOpen && createPortal(
        <>
          <style>{`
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
            .animate-fade-in-down {
              animation: fadeInDown 0.15s ease-out;
            }
            @keyframes fadeInDown {
              from { opacity: 0; transform: translateY(-4px); }
              to { opacity: 1; transform: translateY(0); }
            }
          `}</style>
          <div
            ref={graphTypeMenuRef}
            onWheel={(e) => e.stopPropagation()}
            className="fixed z-[9999] bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden overflow-y-auto max-h-[300px] py-1 custom-dropdown-scrollbar mt-1 animate-fade-in-down"
            style={{
              top: `${graphDropdownPos.top}px`,
              left: `${graphDropdownPos.left}px`,
              width: `${graphDropdownPos.width}px`
            }}
          >
          {GRAPH_CATEGORIES.map((cat, catIdx) => (
            <div key={catIdx}>
              <div className="px-3 py-1.5 text-[10px] font-bold text-gray-400 bg-gray-50/50 uppercase tracking-wider select-none border-y border-gray-100/30 first:border-t-0">
                {cat.title}
              </div>
              {cat.types.map((t, idx) => {
                const isSelected = selectedGraphType === t.id;
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      setSelectedGraphType(t.id);
                      setGraphConfig(prev => ({
                        ...prev,
                        xAxis: '',
                        yAxis: '',
                        yAxes: [],
                        grouping: '',
                        category: '',
                        value: ''
                      }));
                      setIsGraphDropdownOpen(false);
                    }}
                    className={`w-full px-4 py-2 hover:bg-gray-50 flex items-center gap-2.5 transition-colors text-left text-sm ${isSelected ? 'bg-[#E8F2EC] text-[#2D4A3E] font-semibold' : 'text-gray-700'}`}
                  >
                    <span className={`flex-shrink-0 ${isSelected ? 'text-[#2D4A3E]' : 'text-gray-400'}`}>{t.icon}</span>
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        </>,
        document.body
      )}

      {/* Context Menu */}
      {contextMenu.show && (() => {
        // Estimated menu dimensions — used to flip before overflowing the viewport
        const menuW = 180;
        const menuH = contextMenu.type === 'dataset' ? 156 : contextMenu.type === 'graph' ? 96 : 156;
        const top  = contextMenu.y + menuH > window.innerHeight - 8
          ? Math.max(4, contextMenu.y - menuH)
          : contextMenu.y;
        const handleMoveTab = (direction) => {
          const { datasetIndex, itemIndex, type } = contextMenu;
          setContextMenu({ show: false, x: 0, y: 0, type: '', datasetIndex: null, itemIndex: null, graphIndex: null });
          if (type === 'dataset') {
            if (datasetIndex === null) return;
            if (direction === 'left' && datasetIndex > 0) {
              setDatasets(prev => {
                const next = [...prev];
                const temp = next[datasetIndex - 1];
                next[datasetIndex - 1] = next[datasetIndex];
                next[datasetIndex] = temp;
                return next;
              });
              if (activeDatasetIndex === datasetIndex) setActiveDatasetIndex(datasetIndex - 1);
              else if (activeDatasetIndex === datasetIndex - 1) setActiveDatasetIndex(datasetIndex);
            } else if (direction === 'right' && datasetIndex < datasets.length - 1) {
              setDatasets(prev => {
                const next = [...prev];
                const temp = next[datasetIndex + 1];
                next[datasetIndex + 1] = next[datasetIndex];
                next[datasetIndex] = temp;
                return next;
              });
              if (activeDatasetIndex === datasetIndex) setActiveDatasetIndex(datasetIndex + 1);
              else if (activeDatasetIndex === datasetIndex + 1) setActiveDatasetIndex(datasetIndex);
            }
          } else if (type === 'column') {
            if (datasetIndex === null || itemIndex === null) return;
            if (direction === 'left' && itemIndex > 0) {
              setDatasets(prev => prev.map((d, di) => {
                if (di !== datasetIndex) return d;
                const nextItems = [...d.items];
                const temp = nextItems[itemIndex - 1];
                nextItems[itemIndex - 1] = nextItems[itemIndex];
                nextItems[itemIndex] = temp;
                return { ...d, items: nextItems };
              }));
            } else if (direction === 'right' && itemIndex < (datasets[datasetIndex]?.items?.length || 0) - 1) {
              setDatasets(prev => prev.map((d, di) => {
                if (di !== datasetIndex) return d;
                const nextItems = [...d.items];
                const temp = nextItems[itemIndex + 1];
                nextItems[itemIndex + 1] = nextItems[itemIndex];
                nextItems[itemIndex] = temp;
                return { ...d, items: nextItems };
              }));
            }
          }
        };

        return (
        <div
          className="fixed bg-white rounded-lg shadow-lg z-50 min-w-[160px] py-1 border border-gray-200"
          style={{ top: contextMenu.y, left: contextMenu.x }}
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
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={() => handleMoveTab('left')}
              >
                <MdArrowBack size={14} />
                Move Left
              </div>
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={() => handleMoveTab('right')}
              >
                <MdArrowForward size={14} />
                Move Right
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
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={handleOpenRename}
              >
                <MdEdit size={14} />
                Rename
              </div>
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={() => handleMoveTab('left')}
              >
                <MdArrowBack size={14} />
                Move Left
              </div>
              <div
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm"
                onClick={() => handleMoveTab('right')}
              >
                <MdArrowForward size={14} />
                Move Right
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
      <MessageBox
        visible={!!notification}
        type={notificationType}
        mode="toast"
        position="top-right"
        message={notification}
        duration={3000}
        onClose={() => setNotification(null)}
      />

      {/* Export Modal */}
      <MountOnFirstOpen isOpen={showExportModal}>
        <AnalysisExportModal
          isOpen={showExportModal}
          onClose={() => setShowExportModal(false)}
          datasets={datasets}
          sketchId={projectId}
        />
      </MountOnFirstOpen>

      {/* Filter Your Data Modal */}
      <FilterYourDataModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        columns={parentSheetColumns}
        parentData={parentSheetData}
        initialFilters={dataFilters}
        onApply={(filters) => {
          setDataFilters(filters);
          setIsFilterModalOpen(false);
        }}
      />
    </div>
  );
};


export default DatasetAndGraphIllustrationPage;