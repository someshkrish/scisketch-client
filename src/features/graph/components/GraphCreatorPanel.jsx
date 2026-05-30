/**
 * GraphCreatorPanel.jsx
 *
 * Right panel — pick a chart type, configure axes (supports multiple Y columns),
 * and create a Matplotlib graph.
 *
 * Charts that support multiple Y:   bar, barh, line, scatter, box, violin
 * Charts that support grouping:     bar, line, scatter, violin, box
 * Charts with category/value axes:  pie
 * Charts with matrix axes:          heatmap
 */
import React, { useState, useMemo } from 'react';
<<<<<<< HEAD:src/features/graph/components/GraphCreatorPanel.jsx
import { FiChevronDown, FiAlertCircle } from "react-icons/fi";
import { MdAdd, MdRefresh } from "react-icons/md";
import CustomDropdown from "@/components/ui/CustomDropdown";
import MultiSelectDropdown from "@/components/ui/MultiSelectDropdown";
import { brand } from '@/theme/colors';
=======
>>>>>>> graph:src/components/analyze-graph/GraphCreatorPanel.jsx

// ─── Design tokens (SciSketch brand) ─────────────────────────────────────────
const T = {
  bg: '#FFFFFF',
  sectionBg: '#EFF1E9',
  primary: '#2D4A3E',
  primaryHover: '#1f352c',
  accent: '#2F8F6A',
  accentLight: '#4CAF8E',
  border: '#D1D5D0',
  textMain: '#2D4A3E',
  textMuted: '#5A6B63',
  textHint: '#8D988F',
  surface: '#F2FBF7',
  font: "'Inter', system-ui, -apple-system, sans-serif",
};

// ─── Chart catalogue ──────────────────────────────────────────────────────────
// multiY: whether 1 X + multiple Y is supported
// grouping: whether a "Group By" column is available
const CHART_TYPES = [
  {
    id: 'bar', label: 'Column / Bar', multiY: true, grouping: true,
    description: 'Compare values across categories',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><rect x="2" y="14" width="6" height="16" rx="1.5"/><rect x="13" y="6" width="6" height="24" rx="1.5"/><rect x="24" y="10" width="6" height="20" rx="1.5"/></svg>,
  },
  {
    id: 'barh', label: 'Horizontal Bar', multiY: true, grouping: false,
    description: 'Horizontal comparison of values',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><rect x="2" y="2" width="18" height="6" rx="1.5"/><rect x="2" y="13" width="27" height="6" rx="1.5"/><rect x="2" y="24" width="22" height="6" rx="1.5"/></svg>,
  },
  {
    id: 'line', label: 'Line', multiY: true, grouping: true,
    description: 'Show trends over a continuous variable',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" width="22" height="22"><polyline points="2,26 10,14 18,18 26,6 30,10"/><circle cx="10" cy="14" r="2.5" fill="currentColor" stroke="none"/><circle cx="18" cy="18" r="2.5" fill="currentColor" stroke="none"/><circle cx="26" cy="6" r="2.5" fill="currentColor" stroke="none"/></svg>,
  },
  {
    id: 'scatter', label: 'Scatter', multiY: true, grouping: true,
    description: 'Correlate two numeric variables',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><circle cx="6" cy="24" r="3"/><circle cx="12" cy="14" r="3"/><circle cx="18" cy="20" r="3"/><circle cx="24" cy="8" r="3"/><circle cx="28" cy="18" r="3"/></svg>,
  },
  {
    id: 'pie', label: 'Pie Chart', multiY: false, grouping: false,
    description: 'Show proportional distribution',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><path d="M16 2 A14 14 0 0 1 28 22 L16 16 Z" fill="#2F8F6A"/><path d="M28 22 A14 14 0 0 1 4 22 L16 16 Z" fill="#4CAF8E"/><path d="M4 22 A14 14 0 0 1 16 2 L16 16 Z" fill="#2D4A3E"/></svg>,
  },
  {
    id: 'box', label: 'Box Plot', multiY: true, grouping: true,
    description: 'Distribution, median and spread',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="22" height="22"><rect x="7" y="8" width="8" height="16" rx="1" fill="currentColor" fillOpacity="0.15"/><line x1="11" y1="8" x2="11" y2="4"/><line x1="11" y1="24" x2="11" y2="28"/><line x1="8" y1="15" x2="16" y2="15" strokeWidth="2.5"/><rect x="19" y="10" width="8" height="14" rx="1" fill="currentColor" fillOpacity="0.15"/><line x1="23" y1="10" x2="23" y2="5"/><line x1="23" y1="24" x2="23" y2="28"/><line x1="20" y1="18" x2="28" y2="18" strokeWidth="2.5"/></svg>,
  },
  {
    id: 'violin', label: 'Violin', multiY: true, grouping: true,
    description: 'Distribution shape with density',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><ellipse cx="10" cy="16" rx="6" ry="13" opacity="0.9"/><ellipse cx="22" cy="16" rx="5" ry="11" opacity="0.6"/></svg>,
  },
  {
    id: 'heatmap', label: 'Heatmap', multiY: false, grouping: false,
    description: 'Two-dimensional data intensity',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><rect x="2" y="2" width="6" height="6" rx="1" opacity="0.2"/><rect x="10" y="2" width="6" height="6" rx="1" opacity="0.6"/><rect x="18" y="2" width="6" height="6" rx="1" opacity="1"/><rect x="2" y="10" width="6" height="6" rx="1" opacity="0.8"/><rect x="10" y="10" width="6" height="6" rx="1" opacity="0.4"/><rect x="18" y="10" width="6" height="6" rx="1" opacity="0.7"/><rect x="2" y="18" width="6" height="6" rx="1" opacity="0.5"/><rect x="10" y="18" width="6" height="6" rx="1" opacity="1"/><rect x="18" y="18" width="6" height="6" rx="1" opacity="0.3"/></svg>,
  },
  {
    id: 'histogram', label: 'Histogram', multiY: false, grouping: false,
    description: 'Frequency distribution of a single variable',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><rect x="4" y="16" width="4" height="12" rx="1"/><rect x="10" y="8" width="4" height="20" rx="1"/><rect x="16" y="12" width="4" height="16" rx="1"/><rect x="22" y="20" width="4" height="8" rx="1"/></svg>,
  },
  {
    id: 'bubble', label: 'Bubble Chart', multiY: false, grouping: false,
    description: '3D scatter plot where size represents value',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><circle cx="10" cy="22" r="4"/><circle cx="22" cy="12" r="8"/><circle cx="16" cy="18" r="2"/></svg>,
  },
  {
    id: 'radar', label: 'Radar Chart', multiY: true, grouping: false,
    description: 'Compare multiple quantitative variables',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" width="22" height="22"><polygon points="16,2 30,12 24,28 8,28 2,12" fill="currentColor" fillOpacity="0.2"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/></svg>,
  },
  {
    id: 'volcano', label: 'Volcano Plot', multiY: false, grouping: false,
    description: 'Significance vs Fold-Change for genomics',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><circle cx="8" cy="8" r="3" fill="#E07272"/><circle cx="24" cy="8" r="3" fill="#378ADD"/><circle cx="16" cy="24" r="3" fill="#D1D5D0"/><circle cx="12" cy="20" r="2" fill="#D1D5D0"/><circle cx="20" cy="20" r="2" fill="#D1D5D0"/></svg>,
  },
  {
    id: 'swarm', label: 'Swarm Plot', multiY: false, grouping: false,
    description: 'Individual data points adjusted for overlap',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><circle cx="16" cy="6" r="2"/><circle cx="12" cy="10" r="2"/><circle cx="20" cy="10" r="2"/><circle cx="16" cy="14" r="2"/><circle cx="8" cy="14" r="2"/><circle cx="24" cy="14" r="2"/></svg>,
  },
  {
    id: 'survival', label: 'Survival Curve', multiY: false, grouping: false,
    description: 'Kaplan-Meier survival probability over time',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22"><polyline points="2,4 12,4 12,14 22,14 22,24 30,24"/></svg>,
  },
  {
    id: 'ternary', label: 'Ternary Plot', multiY: false, grouping: false,
    description: 'Composition of three elements summing to 100%',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" width="22" height="22"><polygon points="16,4 28,26 4,26"/><circle cx="16" cy="18" r="1.5" fill="currentColor"/></svg>,
  },
  {
    id: 'doseresponse', label: 'Dose-Response', multiY: false, grouping: false,
    description: 'Fit 4PL curve to concentration-response data',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="22" height="22"><path d="M2,28 Q10,28 16,16 T30,4"/></svg>,
  },
  {
    id: 'enzymekinetics', label: 'Enzyme Kinetics', multiY: false, grouping: false,
    description: 'Michaelis-Menten & Lineweaver-Burk fit',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="22" height="22"><path d="M2,28 Q12,12 30,8"/><line x1="2" y1="28" x2="30" y2="28" strokeWidth="1.5"/></svg>,
  },
  {
    id: 'clusteredheatmap', label: 'Clustered Heatmap', multiY: false, grouping: false,
    description: 'Hierarchical matrix clustering with dendrograms',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><rect x="6" y="6" width="24" height="24" rx="1" fill="#4CAF8E"/><line x1="2" y1="12" x2="6" y2="12" stroke="currentColor" strokeWidth="2"/><line x1="2" y1="20" x2="6" y2="20" stroke="currentColor" strokeWidth="2"/><polyline points="2,12 4,12 4,20 2,20" stroke="currentColor" strokeWidth="2" fill="none"/></svg>,
  },
  {
    id: 'pcabiplot', label: 'PCA Biplot', multiY: false, grouping: false,
    description: 'Principal Component Analysis biplot with variance load',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><circle cx="10" cy="18" r="2.5"/><circle cx="22" cy="12" r="2.5"/><circle cx="16" cy="24" r="2.5"/><line x1="16" y1="16" x2="26" y2="8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><polygon points="26,8 22,9 25,12" fill="currentColor"/></svg>,
  },
  {
    id: 'circos', label: 'Circos Plot', multiY: false, grouping: false,
    description: 'Circular layout representing regional translocations',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" width="22" height="22"><circle cx="16" cy="16" r="13" strokeDasharray="4 2"/><path d="M6,10 Q16,16 26,10" strokeWidth="2"/><path d="M6,22 Q16,16 26,22" strokeWidth="2"/></svg>,
  },
  {
    id: 'sequencelogo', label: 'Sequence Logo', multiY: false, grouping: false,
    description: 'Nucleotide or amino acid information stack motif',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><text x="4" y="28" fontFamily="sans-serif" fontWeight="bold" fontSize="28" fill="#31A354">A</text></svg>,
  },
  {
    id: 'violinjitter', label: 'Violin Jitter', multiY: false, grouping: false,
    description: 'Kernel density violins with overlaid experimental points',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><ellipse cx="16" cy="16" rx="5" ry="12" opacity="0.6"/><circle cx="16" cy="10" r="1.5" fill="black"/><circle cx="15" cy="18" r="1.5" fill="black"/><circle cx="17" cy="24" r="1.5" fill="black"/></svg>,
  },
  {
    id: 'dendrogram', label: 'Dendrogram', multiY: false, grouping: false,
    description: 'Phylogenetic tree showing biological linkages',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" width="22" height="22"><polyline points="4,8 16,8 16,24 4,24"/><line x1="16" y1="16" x2="28" y2="16"/></svg>,
  }
];

// ─── Single-select column picker ─────────────────────────────────────────────
const ColSelect = ({ label, value, onChange, columns, optional }) => (
  <div style={{ marginBottom: 10 }}>
    <label style={{ display: 'block', fontSize: 14, fontWeight: 600, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4, fontFamily: T.font }}>
      {label}
      {optional && <span style={{ fontWeight: 400, color: T.textHint, marginLeft: 4 }}>(optional)</span>}
    </label>
    <select
      value={value || ''}
      onChange={e => onChange(e.target.value)}
      style={{
        width: '100%', background: T.bg, color: T.textMain, border: `1.5px solid ${T.border}`,
        borderRadius: 7, padding: '9px 30px 9px 12px', fontSize: 14, fontFamily: T.font,
        outline: 'none', cursor: 'pointer', appearance: 'none',
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%235A6B63' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
        backgroundRepeat: 'no-repeat', backgroundPosition: 'right 10px center', boxSizing: 'border-box',
      }}
      onFocus={e => { e.target.style.borderColor = T.accent; e.target.style.boxShadow = `0 0 0 3px rgba(47,143,106,0.12)`; }}
      onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = 'none'; }}
    >
      <option value="">{optional ? '— none —' : '— select column —'}</option>
      {columns.map(c => <option key={c} value={c}>{c}</option>)}
    </select>
  </div>
);

// ─── Multi-select Y-axis picker ───────────────────────────────────────────────
const MultiYSelect = ({ label, selected, onChange, columns }) => {
  const toggle = (col) => {
    if (selected.includes(col)) {
      onChange(selected.filter(c => c !== col));
    } else {
      onChange([...selected, col]);
    }
  };

  return (
    <div style={{ marginBottom: 10 }}>
      <label style={{ display: 'block', fontSize: 14, fontWeight: 600, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6, fontFamily: T.font }}>
        {label}
        <span style={{ fontWeight: 400, color: T.textHint, marginLeft: 4 }}>(select one or more)</span>
      </label>
      {columns.length === 0 && (
        <p style={{ fontSize: 14.5, color: T.textHint, fontStyle: 'italic', fontFamily: T.font }}>No columns available</p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 130, overflowY: 'auto', paddingRight: 2 }}>
        {columns.map(col => {
          const isSelected = selected.includes(col);
          return (
            <button
              key={col}
              type="button"
              onClick={() => toggle(col)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '7px 10px', borderRadius: 6, cursor: 'pointer',
                border: isSelected ? `1.5px solid ${T.accent}` : `1.5px solid ${T.border}`,
                background: isSelected ? '#E8F5EF' : T.bg,
                color: isSelected ? T.accent : T.textMuted,
                fontSize: 14.5, fontFamily: T.font, fontWeight: isSelected ? 600 : 400,
                textAlign: 'left', transition: 'all 0.12s',
              }}
            >
              <span style={{
                width: 14, height: 14, borderRadius: 3, flexShrink: 0,
                background: isSelected ? T.accent : 'transparent',
                border: isSelected ? `none` : `1.5px solid ${T.border}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {isSelected && (
                  <svg viewBox="0 0 10 10" fill="white" width="8" height="8">
                    <path d="M1.5 5L4 7.5 8.5 2.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
                  </svg>
                )}
              </span>
              {col}
            </button>
          );
        })}
      </div>
      {selected.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
          {selected.map(c => (
            <span key={c} style={{
              fontSize: 14, background: '#E8F5EF', color: T.accent, padding: '2px 8px',
              borderRadius: 10, fontFamily: T.font, fontWeight: 600,
              border: `1px solid ${T.accentLight}`,
            }}>
              {c}
            </span>
          ))}
          <button
            onClick={() => onChange([])}
            style={{ fontSize: 14, color: T.textHint, background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', fontFamily: T.font }}
          >
            clear
          </button>
        </div>
      )}
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────
const GraphCreatorPanel = ({
  activeDatasetIndex,
  setActiveItem,
  datasets,
  setDatasets,
  selectedGraphType,
  setSelectedGraphType,
  graphConfig,
  setGraphConfig,
  handleCreateGraph,
  getColumnsByType,
}) => {
  const currentDataset = datasets?.[activeDatasetIndex];

  const columns = useMemo(() => {
    if (!currentDataset) return [];
    if (Array.isArray(currentDataset.columns) && currentDataset.columns.length > 0) {
      return currentDataset.columns;
    }
    return Object.keys((currentDataset.data || [])[0] || {});
  }, [currentDataset]);

  const selectedChart = CHART_TYPES.find(c => c.id === selectedGraphType) || null;
  const hasData = !!datasets?.[activeDatasetIndex]?.data?.length;
  const [isCreating, setIsCreating] = useState(false);

  const updateConfig = (key, val) => setGraphConfig(prev => ({ ...prev, [key]: val }));

  // Ensure yAxes array exists in graphConfig
  const yAxes = graphConfig.yAxes || [];

  const onClickCreate = async () => {
    if (!selectedGraphType || !hasData) return;
    setIsCreating(true);
    await handleCreateGraph();
    setIsCreating(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: T.bg, fontFamily: T.font, overflowY: 'auto' }}>
      {/* ── Header ─────────────────────────────────────── */}
      <div style={{ padding: '16px 18px 12px', borderBottom: `1px solid ${T.border}`, background: T.sectionBg, flexShrink: 0 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: T.primary, display: 'flex', alignItems: 'center', gap: 7 }}>
          <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16"><path d="M2 11h3v7H2v-7zm6-5h3v12H8V6zm6-3h3v15h-3V3z"/></svg>
          Create Graph
        </h3>
        <p style={{ margin: '4px 0 0', fontSize: 14.5, color: T.textMuted }}>
          {hasData ? `${datasets[activeDatasetIndex].data.length} rows · ${columns.length} columns` : 'No dataset loaded'}
        </p>
      </div>

      <div style={{ padding: '16px 16px', flex: 1 }}>
        {/* ── Chart type grid ─────────────────────────── */}
        <p style={{ fontSize: 14.5, fontWeight: 700, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 8px' }}>
          Chart Type
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
          {CHART_TYPES.map(chart => {
            const isActive = selectedGraphType === chart.id;
            return (
              <button
                key={chart.id}
                onClick={() => {
                  setSelectedGraphType(chart.id);
                  setGraphConfig(prev => ({ ...prev, grouping: '', yAxes: [], xAxis: prev.xAxis || '', yAxis: prev.yAxis || '' }));
                }}
                title={chart.description}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  gap: 6, padding: '12px 6px', borderRadius: 8, cursor: 'pointer', textAlign: 'center',
                  lineHeight: 1.3, fontFamily: T.font, fontSize: 14.5, fontWeight: isActive ? 700 : 500,
                  border: isActive ? `2px solid ${T.accent}` : `1.5px solid ${T.border}`,
                  background: isActive ? '#E8F5EF' : T.bg,
                  color: isActive ? T.accent : T.textMuted,
                  boxShadow: isActive ? `0 0 0 3px rgba(47,143,106,0.10)` : 'none',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={e => { if (!isActive) { e.currentTarget.style.borderColor = T.accentLight; e.currentTarget.style.background = '#F2FBF7'; }}}
                onMouseLeave={e => { if (!isActive) { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.background = T.bg; }}}
              >
                <span style={{ color: isActive ? T.accent : '#9aaf9a', display: 'flex' }}>{chart.icon}</span>
                {chart.label}
              </button>
            );
          })}
        </div>

        {/* Description */}
        {selectedChart && (
          <p style={{ fontSize: 14, color: T.textMuted, margin: '-6px 0 16px', padding: '8px 12px', background: T.surface, borderRadius: 6, borderLeft: `3.5px solid ${T.accent}` }}>
            {selectedChart.description}
          </p>
        )}

        {/* ── Axis configuration ──────────────────────── */}
        {selectedChart && (
          <>
            <p style={{ fontSize: 14.5, fontWeight: 700, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 8px' }}>
              Configure Axes
            </p>

            {/* Pie — category + value */}
            {selectedChart.id === 'pie' && (
              <>
                <ColSelect label="Label Column" value={graphConfig.category || ''} onChange={v => updateConfig('category', v)} columns={columns} />
                <ColSelect label="Value Column" value={graphConfig.value || ''} onChange={v => updateConfig('value', v)} columns={columns} />
              </>
            )}

            {/* Heatmap — x + y */}
            {selectedChart.id === 'heatmap' && (
              <>
                <ColSelect label="X Column" value={graphConfig.xAxis || ''} onChange={v => updateConfig('xAxis', v)} columns={columns} />
                <ColSelect label="Y Column" value={graphConfig.yAxis || ''} onChange={v => updateConfig('yAxis', v)} columns={columns} />
                <ColSelect label="Value Column" value={graphConfig.value || ''} onChange={v => updateConfig('value', v)} columns={columns} optional />
              </>
            )}

            {/* Histogram */}
            {selectedChart.id === 'histogram' && (
              <>
                <ColSelect label="Target Column" value={graphConfig.column || ''} onChange={v => updateConfig('column', v)} columns={columns} />
              </>
            )}

            {/* Bubble */}
            {selectedChart.id === 'bubble' && (
              <>
                <ColSelect label="X Axis" value={graphConfig.xAxis || ''} onChange={v => updateConfig('xAxis', v)} columns={columns} />
                <ColSelect label="Y Axis" value={graphConfig.yAxis || ''} onChange={v => updateConfig('yAxis', v)} columns={columns} />
                <ColSelect label="Z Axis (Size)" value={graphConfig.zAxis || ''} onChange={v => updateConfig('zAxis', v)} columns={columns} />
              </>
            )}

            {/* Volcano Plot */}
            {selectedChart.id === 'volcano' && (
              <>
                <ColSelect label="Fold-Change Column" value={graphConfig.fc_col || ''} onChange={v => updateConfig('fc_col', v)} columns={columns} />
                <ColSelect label="P-Value Column" value={graphConfig.p_col || ''} onChange={v => updateConfig('p_col', v)} columns={columns} />
              </>
            )}

            {/* Swarm Plot */}
            {selectedChart.id === 'swarm' && (
              <>
                <ColSelect label="X Axis (Group)" value={graphConfig.xAxis || ''} onChange={v => updateConfig('xAxis', v)} columns={columns} />
                <ColSelect label="Y Axis (Value)" value={graphConfig.yAxis || ''} onChange={v => updateConfig('yAxis', v)} columns={columns} />
              </>
            )}

            {/* Survival Curve */}
            {selectedChart.id === 'survival' && (
              <>
                <ColSelect label="Time Column" value={graphConfig.time_col || ''} onChange={v => updateConfig('time_col', v)} columns={columns} />
                <ColSelect label="Event Column" value={graphConfig.event_col || ''} onChange={v => updateConfig('event_col', v)} columns={columns} />
                <ColSelect label="Group Column" value={graphConfig.group_col || ''} onChange={v => updateConfig('group_col', v)} columns={columns} optional />
              </>
            )}

            {/* Ternary Plot */}
            {selectedChart.id === 'ternary' && (
              <>
                <ColSelect label="Top Column" value={graphConfig.top_col || ''} onChange={v => updateConfig('top_col', v)} columns={columns} />
                <ColSelect label="Left Column" value={graphConfig.left_col || ''} onChange={v => updateConfig('left_col', v)} columns={columns} />
                <ColSelect label="Right Column" value={graphConfig.right_col || ''} onChange={v => updateConfig('right_col', v)} columns={columns} />
              </>
            )}

            {/* Dose-Response */}
            {selectedChart.id === 'doseresponse' && (
              <>
                <ColSelect label="Concentration Column" value={graphConfig.xAxis || ''} onChange={v => updateConfig('xAxis', v)} columns={columns} />
                <ColSelect label="Response Column" value={graphConfig.yAxis || ''} onChange={v => updateConfig('yAxis', v)} columns={columns} />
              </>
            )}

            {/* Enzyme Kinetics */}
            {selectedChart.id === 'enzymekinetics' && (
              <>
                <ColSelect label="Substrate Column [S]" value={graphConfig.xAxis || ''} onChange={v => updateConfig('xAxis', v)} columns={columns} />
                <ColSelect label="Velocity Column [v]" value={graphConfig.yAxis || ''} onChange={v => updateConfig('yAxis', v)} columns={columns} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 15 }}>
                  <input
                    type="checkbox"
                    id="show_lineweaver_burk"
                    checked={graphConfig.show_lineweaver_burk || false}
                    onChange={e => updateConfig('show_lineweaver_burk', e.target.checked)}
                    style={{ cursor: 'pointer', width: 16, height: 16, accentColor: T.accent }}
                  />
                  <label htmlFor="show_lineweaver_burk" style={{ fontSize: 14, color: T.textMuted, cursor: 'pointer', fontFamily: T.font }}>
                    Show Lineweaver-Burk Reciprocal Plot
                  </label>
                </div>
              </>
            )}

            {/* Clustered Heatmap */}
            {selectedChart.id === 'clusteredheatmap' && (
              <>
                <MultiYSelect label="Heatmap Columns" selected={graphConfig.columns || []} onChange={vals => updateConfig('columns', vals)} columns={columns} />
                <div style={{ marginBottom: 10 }}>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 600, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4, fontFamily: T.font }}>
                    Distance Metric
                  </label>
                  <select
                    value={graphConfig.metric || 'euclidean'}
                    onChange={e => updateConfig('metric', e.target.value)}
                    style={{
                      width: '100%', background: T.bg, color: T.textMain, border: `1.5px solid ${T.border}`,
                      borderRadius: 7, padding: '9px 12px', fontSize: 14, fontFamily: T.font, outline: 'none', cursor: 'pointer'
                    }}
                  >
                    <option value="euclidean">Euclidean</option>
                    <option value="correlation">Correlation</option>
                    <option value="cosine">Cosine</option>
                  </select>
                </div>
              </>
            )}

            {/* PCA Biplot */}
            {selectedChart.id === 'pcabiplot' && (
              <>
                <MultiYSelect label="Feature Columns" selected={graphConfig.columns || []} onChange={vals => updateConfig('columns', vals)} columns={columns} />
                <ColSelect label="Group Column" value={graphConfig.group_col || ''} onChange={v => updateConfig('group_col', v)} columns={columns} optional />
              </>
            )}

            {/* Circos Plot */}
            {selectedChart.id === 'circos' && (
              <>
                <ColSelect label="Source Region" value={graphConfig.source_col || ''} onChange={v => updateConfig('source_col', v)} columns={columns} />
                <ColSelect label="Target Region" value={graphConfig.target_col || ''} onChange={v => updateConfig('target_col', v)} columns={columns} />
                <ColSelect label="Link Weight Column" value={graphConfig.weight_col || ''} onChange={v => updateConfig('weight_col', v)} columns={columns} optional />
              </>
            )}

            {/* Sequence Logo */}
            {selectedChart.id === 'sequencelogo' && (
              <>
                <ColSelect label="Sequence Column" value={graphConfig.sequence_col || ''} onChange={v => updateConfig('sequence_col', v)} columns={columns} />
              </>
            )}

            {/* Violin Jitter */}
            {selectedChart.id === 'violinjitter' && (
              <>
                <ColSelect label="X Axis (Group)" value={graphConfig.xAxis || ''} onChange={v => updateConfig('xAxis', v)} columns={columns} />
                <ColSelect label="Y Axis (Value)" value={graphConfig.yAxis || ''} onChange={v => updateConfig('yAxis', v)} columns={columns} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 15 }}>
                  <input
                    type="checkbox"
                    id="show_jitter"
                    checked={graphConfig.show_jitter !== false}
                    onChange={e => updateConfig('show_jitter', e.target.checked)}
                    style={{ cursor: 'pointer', width: 16, height: 16, accentColor: T.accent }}
                  />
                  <label htmlFor="show_jitter" style={{ fontSize: 14, color: T.textMuted, cursor: 'pointer', fontFamily: T.font }}>
                    Overlay Data Jitter Points
                  </label>
                </div>
              </>
            )}

            {/* Dendrogram */}
            {selectedChart.id === 'dendrogram' && (
              <>
                <MultiYSelect label="Clustering Features" selected={graphConfig.columns || []} onChange={vals => updateConfig('columns', vals)} columns={columns} />
                <ColSelect label="Label Column" value={graphConfig.label_col || ''} onChange={v => updateConfig('label_col', v)} columns={columns} optional />
              </>
            )}


            {/* Multi-Y charts (bar, barh, line, scatter, box, violin) */}
            {selectedChart.multiY && (
              <>
                <ColSelect
                  label="X Axis (category)"
                  value={graphConfig.xAxis || ''}
                  onChange={v => updateConfig('xAxis', v)}
                  columns={columns}
                />
                <MultiYSelect
                  label="Y Axis"
                  selected={yAxes}
                  onChange={vals => updateConfig('yAxes', vals)}
                  columns={columns.filter(c => c !== graphConfig.xAxis)}
                />
              </>
            )}

            {/* Grouping (only for charts that support it, and only when single Y is selected) */}
            {selectedChart.grouping && (
              <ColSelect
                label="Group By"
                value={graphConfig.grouping || ''}
                onChange={v => updateConfig('grouping', v)}
                columns={columns.filter(c => c !== graphConfig.xAxis && !yAxes.includes(c))}
                optional
              />
            )}
          </>
        )}

        {/* ── Divider ─────────────────────────────────── */}
        <div style={{ borderTop: `1px solid ${T.border}`, margin: '14px 0' }} />

        {/* ── Create Button ────────────────────────────── */}
        <button
          id="btn-create-graph"
          onClick={onClickCreate}
          disabled={!selectedGraphType || isCreating || !hasData}
          style={{
            width: '100%', padding: '12px 0', borderRadius: 8, border: 'none',
            background: (!selectedGraphType || isCreating || !hasData) ? T.sectionBg : `linear-gradient(135deg, ${T.primary} 0%, #3a6354 100%)`,
            color: (!selectedGraphType || isCreating || !hasData) ? T.textHint : '#FFFFFF',
            fontWeight: 700, fontSize: 16, fontFamily: T.font, letterSpacing: '0.02em',
            cursor: (!selectedGraphType || isCreating || !hasData) ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
            boxShadow: (!selectedGraphType || isCreating || !hasData) ? 'none' : '0 4px 14px rgba(45, 74, 62, 0.30)',
          }}
          onMouseEnter={e => { if (selectedGraphType && !isCreating && hasData) { e.currentTarget.style.background = `linear-gradient(135deg, ${T.primaryHover} 0%, ${T.primary} 100%)`; e.currentTarget.style.transform = 'translateY(-1px)'; }}}
          onMouseLeave={e => { if (selectedGraphType && !isCreating && hasData) { e.currentTarget.style.background = `linear-gradient(135deg, ${T.primary} 0%, #3a6354 100%)`; e.currentTarget.style.transform = 'translateY(0)'; }}}
        >
          {isCreating ? '⏳ Generating…' : '▶ Create Graph'}
        </button>

        {!hasData && (
          <p style={{ fontSize: 14.5, color: T.textHint, textAlign: 'center', marginTop: 10, fontFamily: T.font }}>
            Upload or select a dataset to create a graph.
          </p>
        )}
      </div>
    </div>
  );
};

export default GraphCreatorPanel;

/* ============================================================================
   COMMENTED OUT — Previous analytics UI (curve fitting, regression, enzyme kinetics)
   See git history or scisketch-graph-analytics/app/routes/analytics.py for implementation.
   Also uncomment the analytics backend routes in scisketch-utils/app/routes/analytics.py
   ============================================================================ */
