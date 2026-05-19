import React, { useState, useMemo } from 'react';
import { FiChevronDown, FiAlertCircle } from "react-icons/fi";
import { MdAdd, MdRefresh } from "react-icons/md";
import CustomDropdown from "@/components/ui/CustomDropdown";
import MultiSelectDropdown from "@/components/ui/MultiSelectDropdown";
import { brand } from '@/theme/colors';


const ANALYZE_OPTIONS = [
  "Nonlinear Regression (Curve Fit)",
  "Interpolate a Standard Curve",
  "Simple Linear Regression",
  "Simple Logistic Regression",
  "Fit Spline/LOWESS",
  "Deming (Model II) Linear Regression",
  "Multiple Linear Regression",
  "Multiple Logistic Regression",
  "Cox Proportional Hazards Regression",
  "Plot a Function"
];

// Equations available inside Nonlinear Regression (Curve Fit)
const NONLINEAR_EQUATION_TYPES = [
  "Standard curves to interpolate",
  "Dose-response - Stimulation",
  "Dose-response - Inhibition",
  "Dose-response - Special, X is concentration",
  "Dose-response - Special, X is log(concentration)",
  "Binding - Saturation",
  "Binding - Competitive",
  "Binding - Kinetics",
  "Enzyme kinetics - Inhibition",
  "Enzyme kinetics - Velocity as a function of substrate",
  "Exponential",
  "Lines",
  "Polynomial",
  "Gaussian",
  "Sine waves",
  "Growth curves",
  "Linear quadratic curves",
  "Classic equations from prior versions of Prism",
];

// Only these NLR equations are currently implemented
const IMPLEMENTED_NLR_EQUATIONS = new Set([
  "Enzyme kinetics - Inhibition",
  "Enzyme kinetics - Velocity as a function of substrate",
  "Polynomial",
]);

const ENZYME_VELOCITY_SUBTYPES = [
  { value: 'michaelis-menten',     label: 'Michaelis-Menten' },
  { value: 'kcat',                 label: 'kcat' },
  { value: 'allosteric-sigmoidal', label: 'Allosteric sigmoidal' },
];

const ENZYME_INHIBITION_SUBTYPES = [
  { value: 'competitive',    label: 'Competitive inhibition' },
  { value: 'noncompetitive', label: 'Noncompetitive inhibition' },
  { value: 'uncompetitive',  label: 'Uncompetitive inhibition' },
  { value: 'mixed',          label: 'Mixed model inhibition' },
  { value: 'substrate',      label: 'Substrate inhibition' },
  { value: 'morrison_ki',    label: 'Morrison Ki' },
];

// Helper to map display name to internal regression type
const mapType = (t) => {
    switch (t) {
      case 'Simple Linear Regression': return 'linear';
      case 'Nonlinear Regression (Curve Fit)': return 'polynomial'; // Defaulting to poly for now
      case 'Simple Logistic Regression': return 'logistic'; 
      case 'Power': return 'power';
      case 'Logarithmic': return 'logarithmic';
      case 'Exponential': return 'exponential';
      case 'Fit Spline/LOWESS': return 'spline';
      default: return 'linear';
    }
};

const AnalyzePanel = ({
    activeDatasetIndex,
    setActiveItem,
    datasets,
    setDatasets,
    isGraphDropdownOpen, // Reusing existing prop names for compatibility
    setIsGraphDropdownOpen, // Reusing existing prop names for compatibility
    selectedGraphType, // We will use this to store the selected Analysis Type
    setSelectedGraphType, // We will use this to set the selected Analysis Type
    onFitSaved,        // callback(fitData) → persists analysis to backend
}) => {
    
    // Auto-select X column as first, others as Y if tableFormat is xy
    const currentDataset = datasets?.[activeDatasetIndex];
    const columns = useMemo(() => {
        if (!currentDataset) return [];
        // Prefer dataset.columns (same source TableView uses), fall back to data[0] keys
        if (Array.isArray(currentDataset.columns) && currentDataset.columns.length > 0) {
            return currentDataset.columns;
        }
        return Object.keys((currentDataset.data || [])[0] || {});
    }, [currentDataset]);

    const [config, setConfig] = useState({
        xAxis: "",
        yAxes: [], // Store multiple Y columns
        yAxis: "", // Single Y fallback
        polyOrder: 2
    });
    
    const [result, setResult] = useState(null);
    // Nonlinear Regression equation selector
    const [nlrEquationType, setNlrEquationType] = useState('');
    const [isNlrEquationDropOpen, setIsNlrEquationDropOpen] = useState(false);
    // Enzyme kinetics - Inhibition sub-state
    const [inhibitionSubType, setInhibitionSubType] = useState('competitive');
    const [inhibitorConcs, setInhibitorConcs] = useState({}); // yCol -> [I] value
    const [isInhibitionSubDropOpen, setIsInhibitionSubDropOpen] = useState(false);
    // Enzyme kinetics - Velocity sub-state
    const [velocitySubType, setVelocitySubType] = useState('michaelis-menten');
    const [enzymeConcs, setEnzymeConcs] = useState({});      // yCol -> [E] value (kcat only)
    const [isVelocitySubDropOpen, setIsVelocitySubDropOpen] = useState(false);
    // Pending report — shown when a report with the same base name already exists
    // shape: { prefix, reportData, graph, fitSavedData }
    const [pendingReport, setPendingReport] = useState(null);

    // Commit a pending report: 'replace' overwrites the first matching item, 'new' appends
    const commitReport = (mode) => {
        if (!pendingReport) return;
        const { prefix, reportData, graph, fitSavedData } = pendingReport;
        let savedName = null;
        setDatasets(prev => prev.map((ds, i) => {
            if (i !== activeDatasetIndex) return ds;
            const matches = (ds.items || []).filter(it => it.isReport && it.name.startsWith(prefix));
            let reportName;
            let newItems;
            if (mode === 'replace' && matches.length > 0) {
                // Replace the most recently added matching report
                const lastMatchIdx = (ds.items || []).map((it, idx) => it.isReport && it.name.startsWith(prefix) ? idx : -1).filter(x => x !== -1).pop();
                reportName = (ds.items || [])[lastMatchIdx].name;
                newItems = [...(ds.items || [])];
                newItems[lastMatchIdx] = { name: reportName, isReport: true, reportData, graphs: [graph], analyses: [], expanded: true };
            } else {
                reportName = matches.length === 0 ? prefix : `${prefix} ${matches.length + 1}`;
                newItems = [...(ds.items || []), { name: reportName, isReport: true, reportData, graphs: [graph], analyses: [], expanded: true }];
            }
            savedName = reportName;
            return { ...ds, items: newItems, expanded: true };
        }));
        if (setActiveItem && savedName) setActiveItem(savedName);
        if (onFitSaved && fitSavedData) onFitSaved(fitSavedData);
        setPendingReport(null);
    };

    const colOptions = useMemo(() => 
        columns.map(c => ({ value: c, label: c })), 
        [columns]
    );

    // Auto-detection logic for X/Y — also resets yAxes when dataset changes
    useMemo(() => {
        if (currentDataset && columns.length > 0) {
            // Prefer the first numeric column as X; fall back to first column
            const data = currentDataset.data || [];
            const numericCols = columns.filter(c => {
                const sample = data.slice(0, 20);
                return sample.some(row => !isNaN(parseFloat(row[c])));
            });
            const firstNumeric = numericCols[0] || columns[0];
            const secondNumeric = numericCols.find(c => c !== firstNumeric) || columns[1] || columns[0];
            setConfig(prev => ({
                ...prev,
                xAxis: firstNumeric,
                yAxis: secondNumeric,
                yAxes: [], // reset so all numeric columns are used by default
            }));
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentDataset]);

    const [isLoading, setIsLoading] = useState(false);

    const handleCalculate = async () => {
        if (!selectedGraphType) return;
        if (!config.xAxis) {
            setResult({ error: 'No numeric X column found. Please ensure your dataset has at least one numeric column.' });
            return;
        }
        
        let targetYAxes = config.yAxes;
        
        // If no Y axes selected, and user said "first is x remaining are y", 
        // we should select all remaining.
        const isMultiY = selectedGraphType === "Simple Linear Regression" || selectedGraphType === "Nonlinear Regression (Curve Fit)";
        if (isMultiY) {
            if (!targetYAxes || targetYAxes.length === 0) {
                // Use all columns except X that have at least some numeric data
                targetYAxes = columns.filter(c => {
                    if (c === config.xAxis) return false;
                    const sample = (currentDataset?.data || []).slice(0, 20);
                    return sample.some(row => !isNaN(parseFloat(row[c])));
                });
            }
        } else {
            // Use single Y
             if (!config.yAxis) {
                setResult({ error: 'Please select a Y column.' });
                return;
             }
        }


        if (selectedGraphType === "Nonlinear Regression (Curve Fit)" && nlrEquationType === "Enzyme kinetics - Inhibition") {
            if (targetYAxes.length === 0) {
                setResult({ error: "No Y columns (velocity) selected." });
                return;
            }
            const selectedSubType = ENZYME_INHIBITION_SUBTYPES.find(s => s.value === inhibitionSubType);
            if (!['competitive', 'noncompetitive', 'uncompetitive', 'mixed'].includes(inhibitionSubType)) {
                setResult({ error: `"${selectedSubType?.label}" is not yet implemented. Currently Competitive, Noncompetitive, Uncompetitive, and Mixed inhibition are available.` });
                return;
            }

            // ── Shared helpers ───────────────────────────────────────────────────
            const _JOURNAL_COLORS = [
                '#C0392B', '#2980B9', '#27AE60', '#8E44AD',
                '#D35400', '#16A085', '#2C3E50', '#7F8C8D'
            ];
            const _MARKER_SYMBOLS = ['circle', 'square', 'triangle-up', 'diamond', 'triangle-down', 'cross'];
            const GLOBAL_KEY = 'Global (shared)';
            const fmt  = (v) => v != null ? Number(v).toPrecision(4) : 'N/A';
            const fmtCI = (ci) => ci && ci[0] != null
                ? `${Number(ci[0]).toPrecision(4)} to ${Number(ci[1]).toPrecision(4)}`
                : 'N/A';

            const buildEnzLayout = (title, xLabel) => ({
                title: { text: title, font: { size: 16, family: 'Arial, sans-serif', color: '#111' } },
                plot_bgcolor: '#ffffff', paper_bgcolor: '#ffffff',
                font: { family: 'Arial, sans-serif', size: 12, color: '#111' },
                xaxis: {
                    title: { text: `[S] ${xLabel}`, font: { size: 13 } },
                    showline: true, linewidth: 2, linecolor: '#111',
                    mirror: false, ticks: 'outside', tickwidth: 1.5, tickcolor: '#111',
                    showgrid: false, zeroline: true, zerolinecolor: '#aaa', zerolinewidth: 1,
                },
                yaxis: {
                    title: { text: 'Velocity (v)', font: { size: 13 } },
                    showline: true, linewidth: 2, linecolor: '#111',
                    mirror: false, ticks: 'outside', tickwidth: 1.5, tickcolor: '#111',
                    showgrid: false, zeroline: true, zerolinecolor: '#aaa', zerolinewidth: 1,
                },
                legend: {
                    x: 1.02, y: 1, xanchor: 'left', yanchor: 'top',
                    bgcolor: 'rgba(0,0,0,0)', bordercolor: 'rgba(0,0,0,0)',
                    font: { size: 11 },
                },
                margin: { l: 60, r: 160, t: 60, b: 60 },
            });

            const buildScatterAndCurveTraces = (y_cols, per_column, curves, data, xCol) => {
                const traces = [];
                y_cols.forEach((yc, idx) => {
                    const color  = _JOURNAL_COLORS[idx % _JOURNAL_COLORS.length];
                    const symbol = _MARKER_SYMBOLS[idx % _MARKER_SYMBOLS.length];
                    const ILabel = `[I]=${Number(per_column[yc]?.I ?? 0).toPrecision(3)}`;
                    const pts    = data.map(row => ({
                        x: parseFloat(row[xCol]),
                        y: parseFloat(row[yc])
                    })).filter(pt => !isNaN(pt.x) && !isNaN(pt.y));

                    traces.push({
                        type: 'scatter', mode: 'markers',
                        name: `${yc} (${ILabel})`,
                        x: pts.map(pt => pt.x),
                        y: pts.map(pt => pt.y),
                        marker: { color, size: 7, symbol, line: { color, width: 1 } },
                        showlegend: true,
                    });
                    const curvePts = curves[yc] || [];
                    traces.push({
                        type: 'scatter', mode: 'lines',
                        name: `${yc} fit`,
                        x: curvePts.map(pt => pt[0]),
                        y: curvePts.map(pt => pt[1]),
                        line: { color, width: 1.5, dash: 'solid' },
                        showlegend: false,
                    });
                });
                return traces;
            };

            // ── Competitive inhibition ───────────────────────────────────────────
            if (inhibitionSubType === 'competitive') {
                setIsLoading(true);
                setResult(null);
                try {
                    const response = await fetch('http://127.0.0.1:5000/api/analytics/enzyme-inhibition', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            type: 'competitive',
                            xCol: config.xAxis,
                            yCols: targetYAxes,
                            inhibitorConcs: inhibitorConcs,
                            data: currentDataset.data
                        })
                    });
                    const res = await response.json();
                    if (!response.ok) {
                        setResult({ error: res.error || 'Enzyme inhibition calculation failed.' });
                        setIsLoading(false);
                        return;
                    }

                    const { parameters: p, ci_95, per_column, global: glob, curves, y_cols } = res;

                    const reportRows = [
                        { param: 'Competitive inhibition' },
                        { param: '' },
                        { param: 'Best-fit values' },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmt(p.Km) }), {}),
                            [GLOBAL_KEY]: fmt(p.Km)
                        },
                        {
                            param: '     ɪ',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: `= ${Number(per_column[yc]?.I ?? 0).toFixed(4)}` }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     Ki',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmt(p.Ki) }), {}),
                            [GLOBAL_KEY]: fmt(p.Ki)
                        },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmt(p.Vmax) }), {}),
                            [GLOBAL_KEY]: fmt(p.Vmax)
                        },
                        { param: '' },
                        { param: '95% CI (asymptotic)' },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.Km) }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.Km)
                        },
                        {
                            param: '     Ki',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.Ki) }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.Ki)
                        },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.Vmax) }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.Vmax)
                        },
                        { param: '' },
                        { param: 'Goodness of Fit' },
                        {
                            param: '     Degrees of Freedom',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: '' }), {}),
                            [GLOBAL_KEY]: String(glob.dof)
                        },
                        {
                            param: '     R squared',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: Number(per_column[yc]?.r2).toFixed(4) }), {}),
                            [GLOBAL_KEY]: Number(glob.r2).toFixed(4)
                        },
                        {
                            param: '     Sum of Squares',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: Number(per_column[yc]?.ss).toPrecision(4) }), {}),
                            [GLOBAL_KEY]: Number(glob.ss_total).toPrecision(4)
                        },
                        {
                            param: '     Sy.x',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: '' }), {}),
                            [GLOBAL_KEY]: Number(glob.syx).toPrecision(4)
                        },
                        { param: '' },
                        { param: 'Constraints' },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Km > 0 and shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     ɪ',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: `ɪ = ${Number(per_column[yc]?.I ?? 0).toFixed(4)}` }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     Ki',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Ki > 0 and shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Vmax > 0 and shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        { param: '' },
                        { param: 'Number of points' },
                        {
                            param: '     # of X values',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: String(per_column[yc]?.n_x ?? '') }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     # Y values analyzed',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: String(per_column[yc]?.n_y ?? '') }), {}),
                            [GLOBAL_KEY]: ''
                        },
                    ];

                    const enzLayout   = buildEnzLayout(currentDataset.name, config.xAxis);
                    const plotTraces  = buildScatterAndCurveTraces(y_cols, per_column, curves, currentDataset.data, config.xAxis);
                    const enzGraph    = {
                        name: 'Competitive Inhibition Plot',
                        plotData: plotTraces,
                        layout: enzLayout,
                        type: 'Enzyme kinetics - Inhibition (Competitive)',
                        config: { xAxis: config.xAxis, yAxis: y_cols.join(', ') },
                    };
                    const PREFIX_ENZ  = 'Report: Competitive Inhibition';
                    const fitSavedDataEnz = {
                        name: `Enzyme Kinetics – Competitive Inhibition (${targetYAxes.join(', ')})`,
                        analysis_type: 'enzyme-inhibition-competitive',
                        source_cols: { x: config.xAxis, y: targetYAxes },
                        params: { Km: p.Km, Ki: p.Ki, Vmax: p.Vmax, inhibitorConcs },
                        report: { rows: reportRows, columns: ['param', ...y_cols, GLOBAL_KEY] },
                        graph: { traces: plotTraces, layout: enzLayout },
                    };
                    const existingEnz = (currentDataset?.items || []).some(
                        it => it.isReport && it.name.startsWith(PREFIX_ENZ)
                    );
                    if (existingEnz) {
                        setPendingReport({ prefix: PREFIX_ENZ, reportData: reportRows, graph: enzGraph, fitSavedData: fitSavedDataEnz });
                    } else {
                        setDatasets(prev => prev.map((ds, i) => {
                            if (i !== activeDatasetIndex) return ds;
                            return { ...ds, items: [...(ds.items || []), { name: PREFIX_ENZ, isReport: true, reportData: reportRows, graphs: [enzGraph], analyses: [], expanded: true }], expanded: true };
                        }));
                        if (setActiveItem) setActiveItem(PREFIX_ENZ);
                        if (onFitSaved) onFitSaved(fitSavedDataEnz);
                    }
                    setResult(null);
                } catch (e) {
                    console.error(e);
                    setResult({ error: 'Failed to connect to the analytics server or fitting failed.' });
                } finally {
                    setIsLoading(false);
                }
                return;
            }

            // ── Noncompetitive inhibition  v = Vmax*S / ((Km+S)*(1+I/Ki)) ───────
            if (inhibitionSubType === 'noncompetitive') {
                setIsLoading(true);
                setResult(null);
                try {
                    const response = await fetch('http://127.0.0.1:5000/api/analytics/enzyme-inhibition', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            type: 'noncompetitive',
                            xCol: config.xAxis,
                            yCols: targetYAxes,
                            inhibitorConcs: inhibitorConcs,
                            data: currentDataset.data
                        })
                    });
                    const res = await response.json();
                    if (!response.ok) {
                        setResult({ error: res.error || 'Enzyme noncompetitive calculation failed.' });
                        setIsLoading(false);
                        return;
                    }

                    const { parameters: p, ci_95, unstable = {}, per_column, global: glob, curves, y_cols } = res;

                    // For noncompetitive: show "Unstable" / "???" / "(Very wide)" on poor fits
                    const fmtParam = (val, paramKey) =>
                        unstable[paramKey] ? 'Unstable' : fmt(val);
                    const fmtCINoncomp = (ci, paramKey) => {
                        if (unstable[paramKey]) return '(Very wide)';
                        return ci && ci[0] != null
                            ? `${Number(ci[0]).toPrecision(4)} to ${Number(ci[1]).toPrecision(4)}`
                            : '???';
                    };

                    const reportRows = [
                        { param: 'Noncompetitive inhibition' },
                        { param: '' },
                        { param: 'Best-fit values' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.Vmax, 'Vmax') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.Vmax, 'Vmax')
                        },
                        {
                            param: '     ɪ',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: `= ${Number(per_column[yc]?.I ?? 0).toFixed(4)}` }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     Ki',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.Ki, 'Ki') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.Ki, 'Ki')
                        },
                        {
                            param: '     KM',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.Km, 'Km') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.Km, 'Km')
                        },
                        { param: '' },
                        { param: '95% CI (profile likelihood)' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCINoncomp(ci_95.Vmax, 'Vmax') }), {}),
                            [GLOBAL_KEY]: fmtCINoncomp(ci_95.Vmax, 'Vmax')
                        },
                        {
                            param: '     Ki',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCINoncomp(ci_95.Ki, 'Ki') }), {}),
                            [GLOBAL_KEY]: fmtCINoncomp(ci_95.Ki, 'Ki')
                        },
                        {
                            param: '     KM',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCINoncomp(ci_95.Km, 'Km') }), {}),
                            [GLOBAL_KEY]: fmtCINoncomp(ci_95.Km, 'Km')
                        },
                        { param: '' },
                        { param: 'Goodness of Fit' },
                        {
                            param: '     Degrees of Freedom',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: '' }), {}),
                            [GLOBAL_KEY]: String(glob.dof)
                        },
                        {
                            param: '     R squared',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: Number(per_column[yc]?.r2).toFixed(4) }), {}),
                            [GLOBAL_KEY]: Number(glob.r2).toFixed(4)
                        },
                        {
                            param: '     Sum of Squares',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: Number(per_column[yc]?.ss).toPrecision(4) }), {}),
                            [GLOBAL_KEY]: Number(glob.ss_total).toPrecision(4)
                        },
                        {
                            param: '     Sy.x',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: '' }), {}),
                            [GLOBAL_KEY]: Number(glob.syx).toPrecision(4)
                        },
                        { param: '' },
                        { param: 'Constraints' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Vmax is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     ɪ',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: `ɪ = ${Number(per_column[yc]?.I ?? 0).toFixed(4)}` }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     Ki',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Ki is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     KM',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'KM is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        { param: '' },
                        { param: 'Number of points' },
                        {
                            param: '     # of X values',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: String(per_column[yc]?.n_x ?? '') }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     # Y values analyzed',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: String(per_column[yc]?.n_y ?? '') }), {}),
                            [GLOBAL_KEY]: ''
                        },
                    ];

                    const enzLayout   = buildEnzLayout(currentDataset.name, config.xAxis);
                    const plotTraces  = buildScatterAndCurveTraces(y_cols, per_column, curves, currentDataset.data, config.xAxis);
                    const enzGraph    = {
                        name: 'Noncompetitive Inhibition Plot',
                        plotData: plotTraces,
                        layout: enzLayout,
                        type: 'Enzyme kinetics - Inhibition (Noncompetitive)',
                        config: { xAxis: config.xAxis, yAxis: y_cols.join(', ') },
                    };
                    const PREFIX_ENZ  = 'Report: Noncompetitive Inhibition';
                    const fitSavedDataEnz = {
                        name: `Enzyme Kinetics – Noncompetitive Inhibition (${targetYAxes.join(', ')})`,
                        analysis_type: 'enzyme-inhibition-noncompetitive',
                        source_cols: { x: config.xAxis, y: targetYAxes },
                        params: { Km: p.Km, Ki: p.Ki, Vmax: p.Vmax, inhibitorConcs },
                        report: { rows: reportRows, columns: ['param', ...y_cols, GLOBAL_KEY] },
                        graph: { traces: plotTraces, layout: enzLayout },
                    };
                    const existingEnz = (currentDataset?.items || []).some(
                        it => it.isReport && it.name.startsWith(PREFIX_ENZ)
                    );
                    if (existingEnz) {
                        setPendingReport({ prefix: PREFIX_ENZ, reportData: reportRows, graph: enzGraph, fitSavedData: fitSavedDataEnz });
                    } else {
                        setDatasets(prev => prev.map((ds, i) => {
                            if (i !== activeDatasetIndex) return ds;
                            return { ...ds, items: [...(ds.items || []), { name: PREFIX_ENZ, isReport: true, reportData: reportRows, graphs: [enzGraph], analyses: [], expanded: true }], expanded: true };
                        }));
                        if (setActiveItem) setActiveItem(PREFIX_ENZ);
                        if (onFitSaved) onFitSaved(fitSavedDataEnz);
                    }
                    setResult(null);
                } catch (e) {
                    console.error(e);
                    setResult({ error: 'Failed to connect to the analytics server or fitting failed.' });
                } finally {
                    setIsLoading(false);
                }
                return;
            }

            // ── Uncompetitive inhibition  v = Vmax*S / (Km + S*(1+I/AlphaKi)) ─────
            if (inhibitionSubType === 'uncompetitive') {
                setIsLoading(true);
                setResult(null);
                try {
                    const response = await fetch('http://127.0.0.1:5000/api/analytics/enzyme-inhibition', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            type: 'uncompetitive',
                            xCol: config.xAxis,
                            yCols: targetYAxes,
                            inhibitorConcs: inhibitorConcs,
                            data: currentDataset.data
                        })
                    });
                    const res = await response.json();
                    if (!response.ok) {
                        setResult({ error: res.error || 'Enzyme uncompetitive calculation failed.' });
                        setIsLoading(false);
                        return;
                    }

                    const { parameters: p, ci_95, unstable = {}, per_column, global: glob, curves, y_cols } = res;

                    const fmtParam = (val, paramKey) =>
                        unstable[paramKey] ? 'Unstable' : fmt(val);
                    const fmtCI = (ci, paramKey) => {
                        if (unstable[paramKey]) return '(Very wide)';
                        return ci && ci[0] != null
                            ? `${Number(ci[0]).toPrecision(4)} to ${Number(ci[1]).toPrecision(4)}`
                            : '???';
                    };

                    const reportRows = [
                        { param: 'Uncompetitive inhibition' },
                        { param: '' },
                        { param: 'Best-fit values' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.Vmax, 'Vmax') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.Vmax, 'Vmax')
                        },
                        {
                            param: '     I',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: `= ${Number(per_column[yc]?.I ?? 0).toPrecision(4)}` }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     AlphaKi',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.AlphaKi, 'AlphaKi') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.AlphaKi, 'AlphaKi')
                        },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.Km, 'Km') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.Km, 'Km')
                        },
                        { param: '' },
                        { param: '95% CI (profile likelihood)' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.Vmax, 'Vmax') }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.Vmax, 'Vmax')
                        },
                        {
                            param: '     AlphaKi',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.AlphaKi, 'AlphaKi') }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.AlphaKi, 'AlphaKi')
                        },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.Km, 'Km') }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.Km, 'Km')
                        },
                        { param: '' },
                        { param: 'Goodness of Fit' },
                        {
                            param: '     Degrees of Freedom',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: '' }), {}),
                            [GLOBAL_KEY]: String(glob.dof)
                        },
                        {
                            param: '     R squared',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: Number(per_column[yc]?.r2).toFixed(4) }), {}),
                            [GLOBAL_KEY]: Number(glob.r2).toFixed(4)
                        },
                        {
                            param: '     Sum of Squares',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: Number(per_column[yc]?.ss).toPrecision(4) }), {}),
                            [GLOBAL_KEY]: Number(glob.ss_total).toPrecision(4)
                        },
                        {
                            param: '     Sy.x',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: '' }), {}),
                            [GLOBAL_KEY]: Number(glob.syx).toPrecision(4)
                        },
                        { param: '' },
                        { param: 'Constraints' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Vmax is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     I',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: `I = ${Number(per_column[yc]?.I ?? 0).toPrecision(4)}` }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     AlphaKi',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'AlphaKi is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Km is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        { param: '' },
                        { param: 'Number of points' },
                        {
                            param: '     # of X values',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: String(per_column[yc]?.n_x ?? '') }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     # Y values analyzed',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: String(per_column[yc]?.n_y ?? '') }), {}),
                            [GLOBAL_KEY]: ''
                        },
                    ];

                    const enzLayout  = buildEnzLayout(currentDataset.name, config.xAxis);
                    const plotTraces = buildScatterAndCurveTraces(y_cols, per_column, curves, currentDataset.data, config.xAxis);
                    const enzGraph   = {
                        name: 'Uncompetitive Inhibition Plot',
                        plotData: plotTraces,
                        layout: enzLayout,
                        type: 'Enzyme kinetics - Inhibition (Uncompetitive)',
                        config: { xAxis: config.xAxis, yAxis: y_cols.join(', ') },
                    };
                    const PREFIX_ENZ  = 'Report: Uncompetitive Inhibition';
                    const fitSavedDataEnz = {
                        name: `Enzyme Kinetics – Uncompetitive Inhibition (${targetYAxes.join(', ')})`,
                        analysis_type: 'enzyme-inhibition-uncompetitive',
                        source_cols: { x: config.xAxis, y: targetYAxes },
                        params: { Km: p.Km, AlphaKi: p.AlphaKi, Vmax: p.Vmax, inhibitorConcs },
                        report: { rows: reportRows, columns: ['param', ...y_cols, GLOBAL_KEY] },
                        graph: { traces: plotTraces, layout: enzLayout },
                    };
                    const existingEnz = (currentDataset?.items || []).some(
                        it => it.isReport && it.name.startsWith(PREFIX_ENZ)
                    );
                    if (existingEnz) {
                        setPendingReport({ prefix: PREFIX_ENZ, reportData: reportRows, graph: enzGraph, fitSavedData: fitSavedDataEnz });
                    } else {
                        setDatasets(prev => prev.map((ds, i) => {
                            if (i !== activeDatasetIndex) return ds;
                            return { ...ds, items: [...(ds.items || []), { name: PREFIX_ENZ, isReport: true, reportData: reportRows, graphs: [enzGraph], analyses: [], expanded: true }], expanded: true };
                        }));
                        if (setActiveItem) setActiveItem(PREFIX_ENZ);
                        if (onFitSaved) onFitSaved(fitSavedDataEnz);
                    }
                    setResult(null);
                } catch (e) {
                    console.error(e);
                    setResult({ error: 'Failed to connect to the analytics server or fitting failed.' });
                } finally {
                    setIsLoading(false);
                }
                return;
            }

            // ── Mixed model inhibition  v = Vmax*S / (Km*(1+I/Ki) + S*(1+I/alphaKi)) ────
            if (inhibitionSubType === 'mixed') {
                setIsLoading(true);
                setResult(null);
                try {
                    const response = await fetch('http://127.0.0.1:5000/api/analytics/enzyme-inhibition', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            type: 'mixed',
                            xCol: config.xAxis,
                            yCols: targetYAxes,
                            inhibitorConcs: inhibitorConcs,
                            data: currentDataset.data
                        })
                    });
                    const res = await response.json();
                    if (!response.ok) {
                        setResult({ error: res.error || 'Enzyme mixed model calculation failed.' });
                        setIsLoading(false);
                        return;
                    }

                    const { parameters: p, ci_95, unstable = {}, per_column, global: glob, curves, y_cols } = res;

                    const fmtParam = (val, paramKey) =>
                        unstable[paramKey] ? 'Unstable' : fmt(val);
                    const fmtCI = (ci, paramKey) => {
                        if (unstable[paramKey]) return '(Very wide)';
                        return ci && ci[0] != null
                            ? `${Number(ci[0]).toPrecision(4)} to ${Number(ci[1]).toPrecision(4)}`
                            : '???';
                    };

                    const reportRows = [
                        { param: 'Mixed model inhibition' },
                        { param: 'Formula: v = Vmax·S / (Km·(1+I/Ki) + S·(1+I/αKi))' },
                        { param: '' },
                        { param: 'Best-fit values' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.Vmax, 'Vmax') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.Vmax, 'Vmax')
                        },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.Km, 'Km') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.Km, 'Km')
                        },
                        {
                            param: '     Ki  (competitive)',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.Ki, 'Ki') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.Ki, 'Ki')
                        },
                        {
                            param: '     αKi (modifier)',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtParam(p.alphaKi, 'alphaKi') }), {}),
                            [GLOBAL_KEY]: fmtParam(p.alphaKi, 'alphaKi')
                        },
                        {
                            param: '     I',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: `= ${Number(per_column[yc]?.I ?? 0).toPrecision(4)}` }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        { param: '' },
                        { param: '95% CI (asymptotic)' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.Vmax, 'Vmax') }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.Vmax, 'Vmax')
                        },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.Km, 'Km') }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.Km, 'Km')
                        },
                        {
                            param: '     Ki  (competitive)',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.Ki, 'Ki') }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.Ki, 'Ki')
                        },
                        {
                            param: '     αKi (modifier)',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: fmtCI(ci_95.alphaKi, 'alphaKi') }), {}),
                            [GLOBAL_KEY]: fmtCI(ci_95.alphaKi, 'alphaKi')
                        },
                        { param: '' },
                        { param: 'Goodness of Fit' },
                        {
                            param: '     Degrees of Freedom',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: '' }), {}),
                            [GLOBAL_KEY]: String(glob.dof)
                        },
                        {
                            param: '     R squared',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: Number(per_column[yc]?.r2).toFixed(4) }), {}),
                            [GLOBAL_KEY]: Number(glob.r2).toFixed(4)
                        },
                        {
                            param: '     Sum of Squares',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: Number(per_column[yc]?.ss).toPrecision(4) }), {}),
                            [GLOBAL_KEY]: Number(glob.ss_total).toPrecision(4)
                        },
                        {
                            param: '     Sy.x',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: '' }), {}),
                            [GLOBAL_KEY]: Number(glob.syx).toPrecision(4)
                        },
                        { param: '' },
                        { param: 'Constraints' },
                        {
                            param: '     Vmax',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Vmax is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     Km',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Km is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     Ki',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'Ki is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     αKi',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: 'αKi is shared' }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     I',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: `I = ${Number(per_column[yc]?.I ?? 0).toPrecision(4)}` }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        { param: '' },
                        { param: 'Number of points' },
                        {
                            param: '     # of X values',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: String(per_column[yc]?.n_x ?? '') }), {}),
                            [GLOBAL_KEY]: ''
                        },
                        {
                            param: '     # Y values analyzed',
                            ...y_cols.reduce((a, yc) => ({ ...a, [yc]: String(per_column[yc]?.n_y ?? '') }), {}),
                            [GLOBAL_KEY]: ''
                        },
                    ];

                    const enzLayout  = buildEnzLayout(currentDataset.name, config.xAxis);
                    const plotTraces = buildScatterAndCurveTraces(y_cols, per_column, curves, currentDataset.data, config.xAxis);
                    const enzGraph   = {
                        name: 'Mixed Model Inhibition Plot',
                        plotData: plotTraces,
                        layout: enzLayout,
                        type: 'Enzyme kinetics - Inhibition (Mixed)',
                        config: { xAxis: config.xAxis, yAxis: y_cols.join(', ') },
                    };
                    const PREFIX_ENZ  = 'Report: Mixed Model Inhibition';
                    const fitSavedDataEnz = {
                        name: `Enzyme Kinetics – Mixed Model Inhibition (${targetYAxes.join(', ')})`,
                        analysis_type: 'enzyme-inhibition-mixed',
                        source_cols: { x: config.xAxis, y: targetYAxes },
                        params: { Km: p.Km, Ki: p.Ki, alphaKi: p.alphaKi, Vmax: p.Vmax, inhibitorConcs },
                        report: { rows: reportRows, columns: ['param', ...y_cols, GLOBAL_KEY] },
                        graph: { traces: plotTraces, layout: enzLayout },
                    };
                    const existingEnz = (currentDataset?.items || []).some(
                        it => it.isReport && it.name.startsWith(PREFIX_ENZ)
                    );
                    if (existingEnz) {
                        setPendingReport({ prefix: PREFIX_ENZ, reportData: reportRows, graph: enzGraph, fitSavedData: fitSavedDataEnz });
                    } else {
                        setDatasets(prev => prev.map((ds, i) => {
                            if (i !== activeDatasetIndex) return ds;
                            return { ...ds, items: [...(ds.items || []), { name: PREFIX_ENZ, isReport: true, reportData: reportRows, graphs: [enzGraph], analyses: [], expanded: true }], expanded: true };
                        }));
                        if (setActiveItem) setActiveItem(PREFIX_ENZ);
                        if (onFitSaved) onFitSaved(fitSavedDataEnz);
                    }
                    setResult(null);
                } catch (e) {
                    console.error(e);
                    setResult({ error: 'Failed to connect to the analytics server or fitting failed.' });
                } finally {
                    setIsLoading(false);
                }
                return;
            }
        }

        // ── Enzyme kinetics — Velocity as a function of substrate ────────────────
        if (selectedGraphType === "Nonlinear Regression (Curve Fit)" && nlrEquationType === "Enzyme kinetics - Velocity as a function of substrate") {
            if (targetYAxes.length === 0) {
                setResult({ error: "No Y columns (velocity) selected." });
                return;
            }

            const _JOURNAL_COLORS = [
                '#C0392B', '#2980B9', '#27AE60', '#8E44AD',
                '#D35400', '#16A085', '#2C3E50', '#7F8C8D',
            ];
            const _MARKER_SYMBOLS = ['circle', 'square', 'triangle-up', 'diamond', 'triangle-down', 'cross'];
            const fmt   = (v)  => v != null ? Number(v).toPrecision(4) : 'N/A';
            const fmtCI = (ci) => ci && ci[0] != null
                ? `${Number(ci[0]).toPrecision(4)} to ${Number(ci[1]).toPrecision(4)}`
                : 'N/A';

            setIsLoading(true);
            setResult(null);
            try {
                const payload = {
                    type: velocitySubType,
                    xCol: config.xAxis,
                    yCols: targetYAxes,
                    enzymeConcs: velocitySubType === 'kcat' ? enzymeConcs : {},
                    data: currentDataset.data,
                };
                const resp = await fetch('http://127.0.0.1:5000/api/analytics/enzyme-velocity', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                if (!resp.ok) {
                    const err = await resp.json().catch(() => ({}));
                    setResult({ error: err.error || `Server error: ${resp.status}` });
                    setIsLoading(false);
                    return;
                }
                const fitData  = await resp.json();
                const perCol   = fitData.per_column || {};
                const yCols    = fitData.y_cols      || targetYAxes;
                const curvesData = fitData.curves    || {};
                const modelType  = fitData.type;

                const modelLabel =
                    modelType === 'kcat'                 ? 'kcat' :
                    modelType === 'allosteric-sigmoidal' ? 'Allosteric sigmoidal' :
                    'Michaelis-Menten';
                // Helper: flat row object keyed by column name
                const row = (param, valFn) => ({
                    param,
                    ...yCols.reduce((a, yc) => ({ ...a, [yc]: valFn ? valFn(yc) : '' }), {}),
                });

                // ── report rows (flat objects, same shape as inhibition) ───
                const rows = [];
                rows.push({ param: modelLabel });
                rows.push({ param: '' });

                rows.push({ param: 'Best-fit values' });
                if (modelType === 'allosteric-sigmoidal') {
                    rows.push(row('     Vmax', yc => fmt(perCol[yc]?.Vmax)));
                    rows.push(row('     S50',  yc => fmt(perCol[yc]?.S50)));
                    rows.push(row('     h',    yc => fmt(perCol[yc]?.h)));
                } else {
                    rows.push(row('     Vmax', yc => fmt(perCol[yc]?.Vmax)));
                    rows.push(row('     Km',   yc => fmt(perCol[yc]?.Km)));
                    if (modelType === 'kcat') {
                        rows.push(row('     kcat', yc => fmt(perCol[yc]?.kcat)));
                    }
                }
                rows.push({ param: '' });

                rows.push({ param: '95% CI (asymptotic)' });
                if (modelType === 'allosteric-sigmoidal') {
                    rows.push(row('     Vmax', yc => fmtCI(perCol[yc]?.ci_Vmax)));
                    rows.push(row('     S50',  yc => fmtCI(perCol[yc]?.ci_S50)));
                    rows.push(row('     h',    yc => fmtCI(perCol[yc]?.ci_h)));
                } else {
                    rows.push(row('     Vmax', yc => fmtCI(perCol[yc]?.ci_Vmax)));
                    rows.push(row('     Km',   yc => fmtCI(perCol[yc]?.ci_Km)));
                    if (modelType === 'kcat') {
                        rows.push(row('     kcat', yc => fmtCI(perCol[yc]?.ci_kcat)));
                    }
                }
                rows.push({ param: '' });

                rows.push({ param: 'Goodness of Fit' });
                rows.push(row('     Degrees of Freedom', yc => fmt(perCol[yc]?.dof)));
                rows.push(row('     R squared',          yc => fmt(perCol[yc]?.r2)));
                rows.push(row('     Sum of Squares',     yc => fmt(perCol[yc]?.ss)));
                rows.push(row('     Sy.x',               yc => fmt(perCol[yc]?.syx)));
                rows.push({ param: '' });

                rows.push({ param: 'Constraints' });
                if (modelType === 'allosteric-sigmoidal') {
                    rows.push(row('     Vmax', () => 'Vmax > 0'));
                    rows.push(row('     S50',  () => 'S50 > 0'));
                    rows.push(row('     h',    () => '0.1 ≤ h ≤ 10'));
                } else {
                    rows.push(row('     Vmax', () => 'Vmax > 0'));
                    rows.push(row('     Km',   () => 'Km > 0'));
                }
                rows.push({ param: '' });

                rows.push({ param: 'Number of points' });
                rows.push(row('     # of X values',       yc => fmt(perCol[yc]?.n_x)));
                rows.push(row('     # Y values analyzed', yc => fmt(perCol[yc]?.n_y)));

                const reportData = rows;   // flat array, same as inhibition handler

                // ── graph traces ───────────────────────────────────────────
                const rawTraces = [];
                yCols.forEach((yc, idx) => {
                    const color = _JOURNAL_COLORS[idx % _JOURNAL_COLORS.length];
                    const sym   = _MARKER_SYMBOLS[idx % _MARKER_SYMBOLS.length];
                    const pts   = (currentDataset.data || []).map(r => {
                        const xv = parseFloat(r[config.xAxis]);
                        const yv = parseFloat(r[yc]);
                        return (!isNaN(xv) && !isNaN(yv)) ? { x: xv, y: yv } : null;
                    }).filter(Boolean);
                    rawTraces.push({
                        x: pts.map(p => p.x), y: pts.map(p => p.y),
                        mode: 'markers', type: 'scatter', name: yc,
                        marker: { color, symbol: sym, size: 7 },
                        legendgroup: yc,
                    });
                });
                yCols.forEach((yc, idx) => {
                    const color = _JOURNAL_COLORS[idx % _JOURNAL_COLORS.length];
                    const pts   = curvesData[yc] || [];
                    rawTraces.push({
                        x: pts.map(p => p[0]), y: pts.map(p => p[1]),
                        mode: 'lines', type: 'scatter', name: `${yc} fit`,
                        line: { color, width: 2 }, legendgroup: yc, showlegend: false,
                    });
                });

                const graph = {
                    name: `${modelLabel} Plot`,
                    plotData: rawTraces,
                    layout: {
                        title: `${modelLabel}: ${currentDataset.name}`,
                        xaxis: { title: config.xAxis },
                        yaxis: { title: 'Velocity' },
                        legend: { x: 1, xanchor: 'right', y: 1 },
                        plot_bgcolor: '#ffffff',
                        paper_bgcolor: '#ffffff',
                        font: { family: 'Inter, sans-serif', size: 12 },
                    },
                    type: `Enzyme kinetics - Velocity (${modelLabel})`,
                    config: { xAxis: config.xAxis, yAxis: yCols.join(', ') },
                };

                const PREFIX = `${modelLabel} – Enzyme Velocity`;
                const fitSavedData = {
                    type: 'enzyme-velocity',
                    velocitySubType: modelType,
                    xCol: config.xAxis,
                    yCols,
                    per_column: perCol,
                    curves: curvesData,
                    datasetName: currentDataset.name,
                };

                const existingMatches = (datasets[activeDatasetIndex]?.items || []).filter(
                    it => it.isReport && it.name.startsWith(PREFIX)
                );
                if (existingMatches.length > 0) {
                    setPendingReport({ prefix: PREFIX, reportData, graph, fitSavedData });
                } else {
                    setDatasets(prev => prev.map((ds, i) => {
                        if (i !== activeDatasetIndex) return ds;
                        const newItems = [
                            ...(ds.items || []),
                            { name: PREFIX, isReport: true, reportData, graphs: [graph], analyses: [], expanded: true },
                        ];
                        return { ...ds, items: newItems, expanded: true };
                    }));
                    if (setActiveItem) setActiveItem(PREFIX);
                    if (onFitSaved) onFitSaved(fitSavedData);
                }
                setResult(null);
            } catch (e) {
                console.error(e);
                setResult({ error: 'Failed to connect to the analytics server or fitting failed.' });
            } finally {
                setIsLoading(false);
            }
            return;
        }

        if (selectedGraphType === "Simple Linear Regression") {
            if (targetYAxes.length === 0) {
                setResult({ error: "No Y columns available or selected." });
                return;
            }

            setIsLoading(true);
            setResult(null);

            try {
                const reports = {};
                const yNames = [];
                const yMissing = {};
                const yMaxReplicates = {};
                const yPoints = {}; // store raw points for graph
                
                for (const yCol of targetYAxes) {
                    const points = [];
                    let missing = 0;
                    const xGroupCount = {}; // track replicates per X value
                    currentDataset.data.forEach(row => {
                        const x = parseFloat(row[config.xAxis]);
                        const y = parseFloat(row[yCol]);
                        if (!isNaN(x) && !isNaN(y)) {
                            points.push([x, y]);
                            const xKey = String(x);
                            xGroupCount[xKey] = (xGroupCount[xKey] || 0) + 1;
                        } else {
                            missing++;
                        }
                    });
                    
                    const maxRep = Object.values(xGroupCount).length > 0
                        ? Math.max(...Object.values(xGroupCount))
                        : 0;

                    if (points.length >= 2) {
                        // Call backend for regression
                        const response = await fetch('http://127.0.0.1:5000/api/analytics/regression', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({
                                points: points,
                                type: 'linear'
                            }),
                        });

                        const data = await response.json();

                        if (response.ok) {
                            // Map backend full response to expected format
                            const p = data.parameters;
                            reports[yCol] = {
                                slope: p.slope ?? p.m,
                                intercept: p.intercept ?? p.c,
                                r2: data.r2,
                                equation: data.equation,
                                xIntercept: p.xIntercept,
                                slopeInverse: p.slopeInverse,
                                seSlope: p.seSlope,
                                seIntercept: p.seIntercept,
                                ciSlope95: p.ciSlope95,
                                ciIntercept95: p.ciIntercept95,
                                ciXIntercept95: p.ciXIntercept95,
                                syx: p.syx,
                                fStat: p.fStat,
                                dfn: p.dfn,
                                dfd: p.dfd,
                                pValueStr: p.pValueStr,
                                isSignificant: p.isSignificant,
                                n: p.n
                            };
                            yNames.push(yCol);
                            yMissing[yCol] = missing;
                            yMaxReplicates[yCol] = maxRep;
                            yPoints[yCol] = points;
                        } else {
                            console.error(`Failed to calculate regression for ${yCol}:`, data.error);
                        }
                    }
                }

                if (yNames.length === 0) {
                    setResult({ error: "Not enough valid data points in any column or calculation failed." });
                    setIsLoading(false);
                    return;
                }

            // Create Report Dataset
            const reportRows = [
                // Best-fit values
                { param: "Best-fit values" },
                { param: "Slope", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].slope.toPrecision(4)}), {}) },
                { param: "Y-intercept", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].intercept.toPrecision(4)}), {}) },
                { param: "X-intercept", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].xIntercept != null ? reports[y].xIntercept.toPrecision(4) : "NA"}), {}) },
                { param: "1/slope", ...yNames.reduce((acc, y) => ({...acc, [y]: (reports[y].slopeInverse === null || !isFinite(reports[y].slopeInverse)) ? "Inf" : reports[y].slopeInverse.toPrecision(4)}), {}) },
                { param: "" },
                
                // Std. Error
                { param: "Std. Error" },
                { param: "Slope", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].seSlope != null ? reports[y].seSlope.toPrecision(4) : "NA"}), {}) },
                { param: "Y-intercept", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].seIntercept != null ? reports[y].seIntercept.toPrecision(4) : "NA"}), {}) },
                 { param: "" },

                // 95% CI
                { param: "95% Confidence Intervals" },
                { param: "Slope", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].ciSlope95 ? `${reports[y].ciSlope95[0].toPrecision(4)} to ${reports[y].ciSlope95[1].toPrecision(4)}` : "NA"}), {}) },
                { param: "Y-intercept", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].ciIntercept95 ? `${reports[y].ciIntercept95[0].toPrecision(4)} to ${reports[y].ciIntercept95[1].toPrecision(4)}` : "NA"}), {}) },
                { param: "X-intercept", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].ciXIntercept95 ? `${reports[y].ciXIntercept95[0].toPrecision(4)} to ${reports[y].ciXIntercept95[1].toPrecision(4)}` : "NA"}), {}) },
                 { param: "" },

                // Goodness of Fit
                { param: "Goodness of Fit" },
                { param: "Sy.x", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].syx != null ? Number(reports[y].syx).toPrecision(4) : "NA"}), {}) },
                { param: "R square", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].r2.toFixed(4)}), {}) },
                 { param: "" },

                // Slope Significance
                { param: "Is slope significantly non-zero?" },
                { param: "F", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].fStat.toFixed(1)}), {}) },
                { param: "DFn, DFd", ...yNames.reduce((acc, y) => ({...acc, [y]: `${reports[y].dfn}, ${reports[y].dfd}`}), {}) },
                { param: "P value", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].pValueStr}), {}) },
                { param: "Deviation from zero?", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].isSignificant}), {}) },
                 { param: "" },

                // Equation
                { param: "Equation", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].equation}), {}) },
                 { param: "" },

                // Data
                { param: "Data" },
                { param: "Number of X values", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].n}), {}) },
                { param: "Maximum number of Y replicates", ...yNames.reduce((acc, y) => ({...acc, [y]: yMaxReplicates[y]}), {}) },
                { param: "Total number of values", ...yNames.reduce((acc, y) => ({...acc, [y]: reports[y].n}), {}) },
                { param: "Number of missing values", ...yNames.reduce((acc, y) => ({...acc, [y]: yMissing[y]}), {}) },
            ];

            // --- Build Plotly regression graph ---
            const JOURNAL_COLORS = [
                '#C0392B', '#2980B9', '#27AE60', '#8E44AD',
                '#D35400', '#16A085', '#2C3E50', '#7F8C8D'
            ];
            const MARKER_SYMBOLS = ['circle', 'square', 'triangle-up', 'diamond', 'triangle-down', 'cross'];

            const plotTraces = [];
            yNames.forEach((yCol, idx) => {
                const pts = yPoints[yCol];
                const { slope, intercept } = reports[yCol];
                const color = JOURNAL_COLORS[idx % JOURNAL_COLORS.length];
                const symbol = MARKER_SYMBOLS[idx % MARKER_SYMBOLS.length];

                const xs = pts.map(p => p[0]);
                const xMin = Math.min(...xs);
                const xMax = Math.max(...xs);
                const xRange = xMax - xMin;
                // Extend line slightly beyond data range
                const xLineMin = xMin - xRange * 0.1;
                const xLineMax = xMax + xRange * 0.1;

                // Scatter points
                plotTraces.push({
                    type: 'scatter',
                    mode: 'markers',
                    name: yCol,
                    x: pts.map(p => p[0]),
                    y: pts.map(p => p[1]),
                    marker: { color, size: 7, symbol, line: { color, width: 1 } },
                    showlegend: true,
                });

                // Regression line
                plotTraces.push({
                    type: 'scatter',
                    mode: 'lines',
                    name: `${yCol} fit`,
                    x: [xLineMin, xLineMax],
                    y: [slope * xLineMin + intercept, slope * xLineMax + intercept],
                    line: { color, width: 1.5, dash: 'solid' },
                    showlegend: false,
                });
            });

            const journalLayout = {
                title: { text: currentDataset.name, font: { size: 16, family: 'Arial, sans-serif', color: '#111' } },
                plot_bgcolor: '#ffffff',
                paper_bgcolor: '#ffffff',
                font: { family: 'Arial, sans-serif', size: 12, color: '#111' },
                xaxis: {
                    title: { text: config.xAxis, font: { size: 13 } },
                    showline: true, linewidth: 2, linecolor: '#111',
                    mirror: false, ticks: 'outside', tickwidth: 1.5, tickcolor: '#111',
                    showgrid: false, zeroline: true, zerolinecolor: '#aaa', zerolinewidth: 1,
                },
                yaxis: {
                    title: { text: yNames.length === 1 ? yNames[0] : 'Y', font: { size: 13 } },
                    showline: true, linewidth: 2, linecolor: '#111',
                    mirror: false, ticks: 'outside', tickwidth: 1.5, tickcolor: '#111',
                    showgrid: false, zeroline: true, zerolinecolor: '#aaa', zerolinewidth: 1,
                },
                legend: {
                    x: 1.02, y: 1, xanchor: 'left', yanchor: 'top',
                    bgcolor: 'rgba(0,0,0,0)', bordercolor: 'rgba(0,0,0,0)',
                    font: { size: 11 },
                },
                margin: { l: 60, r: 150, t: 60, b: 60 },
            };

            const regressionGraph = {
                name: 'Linear Regression Plot',
                plotData: plotTraces,
                layout: journalLayout,
                type: 'Simple Linear Regression',
                config: { xAxis: config.xAxis, yAxis: yNames.join(', ') },
            };
            // --- End graph build ---

            // Add as new item — ask if one already exists with same base name
            const PREFIX_LR = 'Report: Linear Regression';
            const existingLR = (currentDataset?.items || []).some(
                it => it.isReport && it.name.startsWith(PREFIX_LR)
            );
            if (existingLR) {
                setPendingReport({ prefix: PREFIX_LR, reportData: reportRows, graph: regressionGraph, fitSavedData: null });
            } else {
                setDatasets(prev => prev.map((ds, i) => {
                    if (i !== activeDatasetIndex) return ds;
                    return { ...ds, items: [...(ds.items || []), { name: PREFIX_LR, isReport: true, reportData: reportRows, graphs: [regressionGraph], analyses: [], expanded: true }], expanded: true };
                }));
                if (setActiveItem) setActiveItem(PREFIX_LR);
            }
            setResult({ success: `Report generated successfully with ${yNames.length} Y columns.` });
            } catch (e) {
                console.error(e);
                setResult({ error: 'Failed to connect to the analytics server or calculation failed.' });
            } finally {
                setIsLoading(false);
            }
            return;
        }

        const internalType = mapType(selectedGraphType);

        // Nonlinear Regression guard — check that an equation is selected and implemented
        if (selectedGraphType === "Nonlinear Regression (Curve Fit)") {
            if (!nlrEquationType) {
                setResult({ error: 'Please select an equation type for Nonlinear Regression.' });
                return;
            }
            if (!IMPLEMENTED_NLR_EQUATIONS.has(nlrEquationType)) {
                setResult({ error: `"${nlrEquationType}" is not yet implemented. Currently available: Enzyme kinetics - Inhibition, Enzyme kinetics - Velocity as a function of substrate, Polynomial.` });
                return;
            }
        }
        
        if (selectedGraphType.includes("Logistic") || selectedGraphType.includes("Spline")) {
            setResult({ error: `The algorithm for "${selectedGraphType}" is not yet implemented.` });
            return;
        }

        // For NLR with Polynomial, use first selected Y if available
        const effectiveYAxis = (selectedGraphType === "Nonlinear Regression (Curve Fit)" && targetYAxes.length > 0)
            ? targetYAxes[0]
            : config.yAxis;

        const points = [];
        currentDataset.data.forEach(row => {
            const x = parseFloat(row[config.xAxis]);
            const y = parseFloat(row[effectiveYAxis]);
            if (!isNaN(x) && !isNaN(y)) {
                points.push([x, y]);
            }
        });

        if (points.length < 2) {
            setResult({ error: 'Not enough valid data points.' });
            return;
        }

        setIsLoading(true);
        setResult(null);

        try {
            const response = await fetch('http://127.0.0.1:5000/api/analytics/regression', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ points, type: internalType, order: config.polyOrder }),
            });
            const data = await response.json();
            if (!response.ok) {
                setResult({ error: data.error || 'Calculation failed on server.' });
            } else {
                setResult({ equation: data.equation, r2: data.r2, string: data.equation });
            }
        } catch (e) {
            console.error(e);
            setResult({ error: 'Failed to connect to the analytics server.' });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className={`w-80 h-full bg-white rounded-tl-[20px] shadow-sm border border-gray-200 p-4 flex flex-col overflow-y-auto`}>
          <div className={`text-black font-semibold text-lg text-center mb-4`}>Create Analyze</div>

          {/* Report-conflict dialog */}
          {pendingReport && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
                  <div className="bg-white rounded-2xl shadow-2xl w-[400px] overflow-hidden">
                      {/* Header stripe */}
                      <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${brand.primary}, ${brand.accent})` }} />

                      {/* Body */}
                      <div className="p-7 flex flex-col gap-5">
                          {/* Icon + title */}
                          <div className="flex items-start gap-4">
                              <div className="flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center" style={{ background: brand.secondary }}>
                                  <FiAlertCircle size={22} style={{ color: brand.primary }} />
                              </div>
                              <div>
                                  <div className="font-bold text-base leading-tight" style={{ color: brand.primary }}>Report already exists</div>
                                  <div className="text-sm text-gray-500 mt-1 leading-relaxed">
                                      <span className="font-semibold text-gray-800">&ldquo;{pendingReport.prefix}&rdquo;</span> already exists for this dataset. How would you like to proceed?
                                  </div>
                              </div>
                          </div>

                          {/* Option cards */}
                          <div className="flex flex-col gap-2.5">
                              <button
                                  onClick={() => commitReport('replace')}
                                  className="w-full flex items-center gap-4 px-4 py-3.5 rounded-xl border-2 text-left transition-all hover:shadow-md"
                                  style={{ borderColor: brand.primary, background: brand.surface }}
                                  onMouseEnter={e => e.currentTarget.style.background = brand.secondary}
                                  onMouseLeave={e => e.currentTarget.style.background = brand.surface}
                              >
                                  <div className="flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: brand.primary }}>
                                      <MdRefresh size={18} color="#fff" />
                                  </div>
                                  <div>
                                      <div className="text-sm font-bold" style={{ color: brand.primary }}>Replace existing</div>
                                      <div className="text-xs text-gray-500 mt-0.5">Overwrite the current report with new results</div>
                                  </div>
                              </button>

                              <button
                                  onClick={() => commitReport('new')}
                                  className="w-full flex items-center gap-4 px-4 py-3.5 rounded-xl border-2 text-left transition-all hover:shadow-md"
                                  style={{ borderColor: brand.border, background: brand.surface }}
                                  onMouseEnter={e => { e.currentTarget.style.borderColor = brand.accent; e.currentTarget.style.background = brand.surfaceLight; }}
                                  onMouseLeave={e => { e.currentTarget.style.borderColor = brand.border; e.currentTarget.style.background = brand.surface; }}
                              >
                                  <div className="flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center bg-gray-100">
                                      <MdAdd size={18} color={brand.primary} />
                                  </div>
                                  <div>
                                      <div className="text-sm font-bold text-gray-800">Create new report</div>
                                      <div className="text-xs text-gray-500 mt-0.5">Keep the existing one and add a new report alongside</div>
                                  </div>
                              </button>
                          </div>
                      </div>

                      {/* Footer */}
                      <div className="px-7 pb-6 flex justify-end border-t border-gray-100 pt-4">
                          <button
                              onClick={() => setPendingReport(null)}
                              className="text-sm font-medium text-gray-400 hover:text-gray-700 transition-colors px-3 py-1 rounded-lg hover:bg-gray-100"
                          >Cancel</button>
                      </div>
                  </div>
              </div>
          )}
          
          <div className="relative mb-4">
            <button 
              onClick={(e) => { e.stopPropagation(); setIsGraphDropdownOpen(!isGraphDropdownOpen); }}
              className={`w-full bg-white border rounded-md pl-3 pr-10 py-2 text-sm text-left focus:outline-none focus:ring-1 focus:ring-[${brand.primary}] font-medium transition-colors ${selectedGraphType || isGraphDropdownOpen ? `border-[${brand.primary}]` : `border-[${brand.border}]`} ${selectedGraphType ? `text-black` : 'text-gray-400'}`}
            >
              {selectedGraphType || "Select Analysis Type"}
            </button>
            <div className={`absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-black`}>
              <FiChevronDown size={16} className={`transition-transform duration-200 ${isGraphDropdownOpen ? 'rotate-180' : ''}`} />
            </div>
            
            {isGraphDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsGraphDropdownOpen(false)}></div>
                <div className={`absolute z-50 w-full mt-1 bg-white border border-[${brand.border}] rounded-md shadow-md overflow-hidden animate-fade-in-down max-h-60 overflow-y-auto`}>
                    {ANALYZE_OPTIONS.map((opt) => (
                        <div
                            key={opt}
                            onClick={() => {
                                setSelectedGraphType(opt);
                                setIsGraphDropdownOpen(false);
                                setResult(null); // Clear previous results
                            }}
                            className={`px-3 py-2 text-sm text-black hover:bg-[${brand.secondary}] cursor-pointer transition-colors`}
                        >
                            {opt}
                        </div>
                    ))}
                </div>
              </>
            )}
          </div>

          {/* Configuration Options */}
          {selectedGraphType && (
            <div className="flex flex-col gap-3 animate-fade-in-up">

                {/* X is always the first column (XY table format) — shown as read-only info */}
                {config.xAxis && (
                    <p className="text-[11px] text-gray-400">
                        X axis: <span className="font-semibold text-gray-600">{config.xAxis}</span> (first column)
                    </p>
                )}

                {/* ── Nonlinear Regression: multi-Y → equation → sub-options ── */}
                {selectedGraphType === "Nonlinear Regression (Curve Fit)" && (
                    <>
                        {/* Multi-Y selector */}
                        <div className="flex flex-col gap-1">
                            <label className="text-xs font-semibold text-gray-600">Y Columns to Analyze</label>
                            <p className="text-[10px] text-gray-400">Select one or more Y columns.</p>
                            <MultiSelectDropdown
                                options={colOptions.filter(c => c.value !== config.xAxis)}
                                value={config.yAxes || []}
                                onChange={(vals) => {
                                    setConfig({...config, yAxes: vals});
                                    setInhibitorConcs(prev => {
                                        const next = {};
                                        vals.forEach(v => { next[v] = prev[v] ?? ''; });
                                        return next;
                                    });
                                }}
                                placeholder="Select Y columns..."
                            />
                        </div>

                        {/* Equation type dropdown */}
                        <div className="flex flex-col gap-1">
                            <label className="text-xs font-semibold text-gray-600">Equation</label>
                            <div className="relative">
                                <button
                                    onClick={() => setIsNlrEquationDropOpen(p => !p)}
                                    className="w-full bg-white border border-gray-300 rounded-md pl-3 pr-8 py-2 text-sm text-left focus:outline-none"
                                >
                                    {nlrEquationType || 'Select equation...'}
                                </button>
                                <FiChevronDown size={14} className={`absolute right-2 top-3 pointer-events-none transition-transform ${isNlrEquationDropOpen ? 'rotate-180' : ''}`} />
                                {isNlrEquationDropOpen && (
                                    <>
                                        <div className="fixed inset-0 z-40" onClick={() => setIsNlrEquationDropOpen(false)} />
                                        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-md shadow-md overflow-hidden max-h-52 overflow-y-auto">
                                            {NONLINEAR_EQUATION_TYPES.map(eq => (
                                                <div
                                                    key={eq}
                                                    onClick={() => { if (IMPLEMENTED_NLR_EQUATIONS.has(eq)) { setNlrEquationType(eq); setIsNlrEquationDropOpen(false); setResult(null); } }}
                                                    className={`px-3 py-2 text-sm transition-colors flex items-center justify-between
                                                        ${IMPLEMENTED_NLR_EQUATIONS.has(eq) ? 'cursor-pointer' : 'cursor-default'}
                                                        ${nlrEquationType === eq ? 'bg-gray-100 font-semibold text-black' : 'text-gray-700 hover:bg-gray-50'}
                                                        ${!IMPLEMENTED_NLR_EQUATIONS.has(eq) ? 'opacity-50' : ''}`}
                                                >
                                                    {eq}
                                                    {!IMPLEMENTED_NLR_EQUATIONS.has(eq) && (
                                                        <span className="text-[9px] text-gray-400 ml-1 italic">soon</span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Enzyme kinetics - Inhibition: model sub-type + [I] per column */}
                        {nlrEquationType === "Enzyme kinetics - Inhibition" && (
                            <>
                                <div className="flex flex-col gap-1">
                                    <label className="text-xs font-semibold text-gray-600">ɪnhibition Model</label>
                                    <div className="relative">
                                        <button
                                            onClick={() => setIsInhibitionSubDropOpen(p => !p)}
                                            className="w-full bg-white border border-gray-300 rounded-md pl-3 pr-8 py-2 text-sm text-left focus:outline-none"
                                        >
                                            {ENZYME_INHIBITION_SUBTYPES.find(s => s.value === inhibitionSubType)?.label || 'Select model...'}
                                        </button>
                                        <FiChevronDown size={14} className={`absolute right-2 top-3 pointer-events-none transition-transform ${isInhibitionSubDropOpen ? 'rotate-180' : ''}`} />
                                        {isInhibitionSubDropOpen && (
                                            <>
                                                <div className="fixed inset-0 z-40" onClick={() => setIsInhibitionSubDropOpen(false)} />
                                                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-md shadow-md overflow-hidden max-h-52 overflow-y-auto">
                                                    {ENZYME_INHIBITION_SUBTYPES.map(opt => (
                                                        <div
                                                            key={opt.value}
                                                            onClick={() => { setInhibitionSubType(opt.value); setIsInhibitionSubDropOpen(false); setResult(null); }}
                                                            className={`px-3 py-2 text-sm cursor-pointer transition-colors flex items-center justify-between
                                                                ${inhibitionSubType === opt.value ? 'bg-gray-100 font-semibold text-black' : 'text-gray-700 hover:bg-gray-50'}
                                                                ${!['competitive','noncompetitive','uncompetitive','mixed'].includes(opt.value) ? 'opacity-50' : ''}`}
                                                        >
                                                            {opt.label}
                                                            {!['competitive','noncompetitive','uncompetitive','mixed'].includes(opt.value) && (
                                                                <span className="text-[9px] text-gray-400 ml-1 italic">soon</span>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2">
                                    <label className="text-xs font-semibold text-gray-600">[I] Inhibitor concentration per column</label>
                                    <p className="text-[10px] text-gray-400">Set the inhibitor [I] for each selected Y column.</p>
                                    {(config.yAxes || []).length === 0 && (
                                        <p className="text-[10px] text-orange-400">Select Y columns above first.</p>
                                    )}
                                    {(config.yAxes || []).map(yCol => (
                                        <div key={yCol} className="flex items-center gap-2">
                                            <span className="text-xs text-gray-500 truncate w-24" title={yCol}>{yCol}</span>
                                            <input
                                                type="number"
                                                min="0"
                                                placeholder="[I] µM"
                                                value={inhibitorConcs[yCol] ?? ''}
                                                onChange={e => setInhibitorConcs(prev => ({...prev, [yCol]: e.target.value}))}
                                                className="flex-1 border border-gray-300 rounded px-2 py-1 text-xs outline-none focus:border-blue-400"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}

                        {/* Enzyme kinetics – Velocity: model sub-type + optional [E] per column (kcat only) */}
                        {nlrEquationType === "Enzyme kinetics - Velocity as a function of substrate" && (
                            <>
                                <div className="flex flex-col gap-1">
                                    <label className="text-xs font-semibold text-gray-600">Velocity Model</label>
                                    <div className="relative">
                                        <button
                                            onClick={() => setIsVelocitySubDropOpen(p => !p)}
                                            className="w-full bg-white border border-gray-300 rounded-md pl-3 pr-8 py-2 text-sm text-left focus:outline-none"
                                        >
                                            {ENZYME_VELOCITY_SUBTYPES.find(s => s.value === velocitySubType)?.label || 'Select model...'}
                                        </button>
                                        <FiChevronDown size={14} className={`absolute right-2 top-3 pointer-events-none transition-transform ${isVelocitySubDropOpen ? 'rotate-180' : ''}`} />
                                        {isVelocitySubDropOpen && (
                                            <>
                                                <div className="fixed inset-0 z-40" onClick={() => setIsVelocitySubDropOpen(false)} />
                                                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-md shadow-md overflow-hidden">
                                                    {ENZYME_VELOCITY_SUBTYPES.map(opt => (
                                                        <div
                                                            key={opt.value}
                                                            onClick={() => { setVelocitySubType(opt.value); setIsVelocitySubDropOpen(false); setResult(null); }}
                                                            className={`px-3 py-2 text-sm cursor-pointer transition-colors
                                                                ${velocitySubType === opt.value ? 'bg-gray-100 font-semibold text-black' : 'text-gray-700 hover:bg-gray-50'}`}
                                                        >
                                                            {opt.label}
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </>
                        )}

                        {nlrEquationType === "Enzyme kinetics - Velocity as a function of substrate" && velocitySubType === 'kcat' && (
                            <div className="flex flex-col gap-2">
                                <label className="text-xs font-semibold text-gray-600">[E] Enzyme concentration per column</label>
                                <p className="text-[10px] text-gray-400">Enter total enzyme concentration for each Y column (used to compute kcat = Vmax / [E]).</p>
                                {(config.yAxes || []).length === 0 && (
                                    <p className="text-[10px] text-orange-400">Select Y columns above first.</p>
                                )}
                                {(config.yAxes || []).map(yCol => (
                                    <div key={yCol} className="flex items-center gap-2">
                                        <span className="text-xs text-gray-500 truncate w-24" title={yCol}>{yCol}</span>
                                        <input
                                            type="number"
                                            min="0"
                                            step="any"
                                            placeholder="[E] nM"
                                            value={enzymeConcs[yCol] ?? ''}
                                            onChange={e => setEnzymeConcs(prev => ({ ...prev, [yCol]: e.target.value }))}
                                            className="flex-1 border border-gray-300 rounded px-2 py-1 text-xs outline-none focus:border-blue-400"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Polynomial order — only for Polynomial equation */}
                        {nlrEquationType === "Polynomial" && (
                            <div className="flex flex-col gap-1">
                                <label className="text-xs font-semibold text-gray-600">Polynomial Order</label>
                                <input
                                    type="number"
                                    min="2"
                                    max="10"
                                    value={config.polyOrder}
                                    onChange={(e) => setConfig({ ...config, polyOrder: parseInt(e.target.value) || 2 })}
                                    className="border border-gray-300 rounded px-2 py-1 text-sm outline-none focus:border-blue-500"
                                />
                            </div>
                        )}
                    </>
                )}

                {/* ── Simple Linear Regression — multi-Y ── */}
                {selectedGraphType === "Simple Linear Regression" && (
                    <div className="flex flex-col gap-1">
                        <label className="text-xs font-semibold text-gray-600">Y Columns to Analyze</label>
                        <p className="text-[10px] text-gray-400">First column is used as X (Independent). Select Y columns.</p>
                        <MultiSelectDropdown
                             options={colOptions.filter(c => c.value !== config.xAxis)}
                             value={config.yAxes || []}
                             onChange={(vals) => setConfig({...config, yAxes: vals})}
                             placeholder="Select Y columns..."
                        />
                    </div>
                )}

                {/* ── All other types — single Y ── */}
                {selectedGraphType !== "Simple Linear Regression" && selectedGraphType !== "Nonlinear Regression (Curve Fit)" && (
                     <CustomDropdown
                        label="Y Column"
                        value={config.yAxis}
                        onChange={(val) => setConfig({...config, yAxis: val})}
                        placeholder="Select Y..."
                        options={colOptions}
                    />
                )}

                <button 
                  onClick={handleCalculate}
                  disabled={isLoading}
                  className={`mt-4 w-full text-white rounded-md py-2 text-sm font-semibold shadow-md transition-colors ${isLoading ? 'bg-gray-400 cursor-not-allowed' : `bg-[${brand.primary}] hover:bg-[${brand.primaryHover}]`}`}
                >
                  {isLoading ? 'Calculating...' : 'Run Analysis'}
                </button>
            </div>
          )}

          {/* Results Display */}
          {result && (
            <div className="mt-4 bg-gray-50 p-3 rounded-lg border border-gray-100 animate-fade-in-up">
              {result.error ? (
                <p className="text-red-500 text-sm">{result.error}</p>
              ) : result.info ? (
                <p className="text-blue-500 text-sm">{result.info}</p>
              ) : (
                <div className="flex flex-col gap-2">
                   {result.success && <p className="text-green-600 text-sm">{result.success}</p>}
                   {result.string && (
                       <>
                           <div className="flex justify-between items-center border-b pb-1 mb-1">
                                <span className="font-semibold text-xs text-gray-500 uppercase">Results</span>
                           </div>
                           <p className="font-mono text-sm break-all text-gray-800">
                               <span className="font-bold text-gray-600">Eq:</span> {result.string}
                           </p>
                           <p className="font-mono text-sm text-gray-800">
                               <span className="font-bold text-gray-600">R²:</span> {result.r2 != null ? result.r2.toFixed(4) : 'N/A'}
                           </p>
                       </>
                   )}
                </div>
              )}
            </div>
          )}
        </div>
    );
};

export default AnalyzePanel;
