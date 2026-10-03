/**
 * graphChartRequest.js
 *
 * Turns a saved graph (its config, style and data rows) into the chart request the chart endpoint
 * takes, so a graph can be re-drawn without opening the graph page.
 *
 * The first five functions (aggregateMeanMedian, sanitizeGraphData, buildGraphPayload,
 * applyDataFilters, mapGraphFromEditContext) were moved here VERBATIM from
 * DatasetAndGraphIllustrationPage.jsx, which now imports them from here; there is exactly one copy.
 * They are plain functions of their arguments (no component state), so they run anywhere, including
 * the poster's "import graph at a chosen resolution" flow and the node unit tests.
 *
 * Keep this file free of `@/` alias imports so `node --test` can load it directly.
 */

// Helper: calculate mean/median group statistics and standard deviations
export const aggregateMeanMedian = (data, xCol, yCols, groupCol) => {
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
export const sanitizeGraphData = (data, config) => {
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
export const buildGraphPayload = (graphType, data, config, chartTitle, xLabel, yLabel, style) => {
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


export const applyDataFilters = (data, filters) => {
  if (!filters || filters.length === 0) return data;
  return data.filter(row =>
    filters.every(f => {
      if (!f.column || !f.selectedValues || f.selectedValues.length === 0) return true;
      return f.selectedValues.includes(String(row[f.column]));
    })
  );
};


export const mapGraphFromEditContext = (editContext) => {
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


/**
 * The style object the chart endpoint expects, built from a graph's saved style overrides.
 * Same mapping and defaults as the page's regenerate path (handleRegenerateGraph); a pie/donut
 * defaults its legend to 'none'.
 */
export const styleFromOverrides = (styleOverrides = {}, graphType = '') => ({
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
});

// What the server persists of a graph's config (GraphConfig): everything else the page keeps in memory
// while editing (histogram column, bubble zAxis, volcano fc_col/p_col, survival columns, ...) is NOT
// saved, so a graph that needs those cannot be re-drawn from its saved record.
const PERSISTED_CONFIG_KEYS = new Set(['xAxis', 'yAxis', 'yAxes', 'grouping', 'category', 'value', 'dataLayout']);

// Config fields each chart type must have for buildGraphPayload to produce a usable request,
// read off buildGraphPayload above. A key outside PERSISTED_CONFIG_KEYS makes the type unsupported here.
const REQUIRED_CONFIG = {
  bar: ['xAxis', 'yAxes'], column: ['xAxis', 'yAxes'], barh: ['xAxis', 'yAxes'],
  line: ['xAxis', 'yAxes'], dose_response: ['xAxis', 'yAxes'], mean_line: ['xAxis', 'yAxes'],
  mean_point: ['xAxis', 'yAxes'], scatter: ['xAxis', 'yAxes'],
  box: ['yAxes'], violin: ['yAxes'],
  pie: ['category', 'value'], donut: ['category', 'value'],
  heatmap: ['xAxis', 'yAxis'], well_plate: ['xAxis', 'yAxis'],
  swarm: ['xAxis', 'yAxis'], doseresponse: ['xAxis', 'yAxis'], violinjitter: ['xAxis', 'yAxis'],
  enzymekinetics: ['xAxis', 'yAxis'], radar: ['xAxis', 'yAxes'],
  // Not re-drawable from the saved record (their config is not persisted):
  histogram: ['column'], bubble: ['xAxis', 'yAxis', 'zAxis'], volcano: ['fc_col', 'p_col'],
  survival: ['time_col', 'event_col'], ternary: ['top_col', 'left_col', 'right_col'],
  clusteredheatmap: ['columns'], pcabiplot: ['columns'], circos: ['source_col', 'target_col'],
  sequencelogo: ['sequence_col'], dendrogram: ['columns', 'label_col'],
};

const hasValue = (v) => (Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() !== '' : v != null);

/**
 * True when the graph can be re-drawn at another resolution from what is saved about it: its chart
 * type is known and every config field it needs is both persisted and filled in. Graphs that fail
 * this can still be imported at the resolution they were saved at.
 */
export const canRebuildGraph = (graphType, config = {}) => {
  const required = REQUIRED_CONFIG[graphType];
  if (!required) return false;
  return required.every((key) => PERSISTED_CONFIG_KEYS.has(key) && hasValue(config[key]));
};

/** 'bar' for '/api/chart/bar/base64' -- the slug the server takes as the chart type. */
export const chartSlugFromEndpoint = (endpoint) => {
  const m = /\/chart\/([^/]+)\/base64/.exec(endpoint || '');
  return m ? m[1] : null;
};

/**
 * The chart request for a saved graph, from its edit-context (what GET /graphs/{id}/edit-context returns)
 * and the rows of its sub-dataset file. Mirrors the page's regenerate path: saved filters applied,
 * title/labels from the style overrides, pie/donut axes cleared.
 *
 * @returns {{chartType: string, body: object, graph: object} | null} null when no request can be built
 *          (no rows left after filtering, or an unusable graph type/config)
 */
export const buildChartRequestForGraph = (editContext, rows) => {
  const graph = mapGraphFromEditContext(editContext);
  if (!canRebuildGraph(graph.type, graph.config)) return null;
  const data = applyDataFilters(Array.isArray(rows) ? rows : [], graph.filters || []);
  if (data.length === 0) return null;

  const overrides = graph.styleOverrides || {};
  const cfg = { ...(graph.config || {}) };
  const chartTitle = overrides.title || graph.name || 'Chart';
  const xLabel = overrides.xLabel || cfg.xAxis || 'X';
  const yLabel = overrides.yLabel || cfg.yAxis || 'Y';
  if (['pie', 'donut'].includes(graph.type)) {
    cfg.xAxis = '';
    cfg.yAxis = '';
    cfg.yAxes = [];
    cfg.grouping = '';
  }
  const payload = buildGraphPayload(graph.type, data, cfg, chartTitle, xLabel, yLabel, styleFromOverrides(overrides, graph.type));
  const chartType = payload ? chartSlugFromEndpoint(payload.endpoint) : null;
  return payload && chartType ? { chartType, body: payload.body, graph } : null;
};
