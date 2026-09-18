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
import { FiChevronDown, FiAlertCircle } from "react-icons/fi";
import { MdAdd, MdRefresh } from "react-icons/md";
import CustomDropdown from "@/components/ui/CustomDropdown";
import MultiSelectDropdown from "@/components/ui/MultiSelectDropdown";
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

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
    id: 'column', labelKey: 'graph.chartType.column.label', multiY: true, grouping: true,
    descKey: 'graph.chartType.column.description',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><rect x="2" y="14" width="6" height="16" rx="1.5"/><rect x="13" y="6" width="6" height="24" rx="1.5"/><rect x="24" y="10" width="6" height="20" rx="1.5"/></svg>,
  },
  {
    id: 'box', labelKey: 'graph.chartType.box.label', multiY: true, grouping: true,
    descKey: 'graph.chartType.box.description',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" width="22" height="22"><rect x="7" y="8" width="8" height="16" rx="1" fill="currentColor" fillOpacity="0.15"/><line x1="11" y1="8" x2="11" y2="4"/><line x1="11" y1="24" x2="11" y2="28"/><line x1="8" y1="15" x2="16" y2="15" strokeWidth="2.5"/><rect x="19" y="10" width="8" height="14" rx="1" fill="currentColor" fillOpacity="0.15"/><line x1="23" y1="10" x2="23" y2="5"/><line x1="23" y1="24" x2="23" y2="28"/><line x1="20" y1="18" x2="28" y2="18" strokeWidth="2.5"/></svg>,
  },
  {
    id: 'violin', labelKey: 'graph.chartType.violin.label', multiY: true, grouping: true,
    descKey: 'graph.chartType.violin.description',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><ellipse cx="10" cy="16" rx="6" ry="13" opacity="0.9"/><ellipse cx="22" cy="16" rx="5" ry="11" opacity="0.6"/></svg>,
  },
  {
    id: 'mean_point', labelKey: 'graph.chartType.meanPoint.label', multiY: true, grouping: true,
    descKey: 'graph.chartType.meanPoint.description',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" width="22" height="22"><circle cx="8" cy="22" r="3" fill="currentColor" stroke="none"/><circle cx="16" cy="12" r="3" fill="currentColor" stroke="none"/><circle cx="24" cy="18" r="3" fill="currentColor" stroke="none"/><line x1="8" y1="14" x2="8" y2="30"/><line x1="16" y1="4" x2="16" y2="20"/><line x1="24" y1="10" x2="24" y2="26"/></svg>,
  },
  {
    id: 'mean_line', labelKey: 'graph.chartType.meanLine.label', multiY: true, grouping: true,
    descKey: 'graph.chartType.meanLine.description',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" width="22" height="22"><polyline points="4,22 16,12 28,18"/><circle cx="4" cy="22" r="2.5" fill="currentColor" stroke="none"/><circle cx="16" cy="12" r="2.5" fill="currentColor" stroke="none"/><circle cx="28" cy="18" r="2.5" fill="currentColor" stroke="none"/><line x1="4" y1="14" x2="4" y2="30"/><line x1="16" y1="4" x2="16" y2="20"/><line x1="28" y1="10" x2="28" y2="26"/></svg>,
  },
  {
    id: 'scatter', labelKey: 'graph.chartType.scatter.label', multiY: true, grouping: true,
    descKey: 'graph.chartType.scatter.description',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><circle cx="6" cy="24" r="3"/><circle cx="12" cy="14" r="3"/><circle cx="18" cy="20" r="3"/><circle cx="24" cy="8" r="3"/><circle cx="28" cy="18" r="3"/></svg>,
  },
  {
    id: 'doseresponse', labelKey: 'graph.chartType.doseresponse.label', multiY: false, grouping: true,
    descKey: 'graph.chartType.doseresponse.description',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" width="22" height="22"><path d="M2,28 Q10,28 16,16 T30,4"/></svg>,
  },
  {
    id: 'line', labelKey: 'graph.chartType.line.label', multiY: true, grouping: true,
    descKey: 'graph.chartType.line.description',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" width="22" height="22"><polyline points="2,26 10,14 18,18 26,6 30,10"/><circle cx="10" cy="14" r="2.5" fill="currentColor" stroke="none"/><circle cx="18" cy="18" r="2.5" fill="currentColor" stroke="none"/><circle cx="26" cy="6" r="2.5" fill="currentColor" stroke="none"/></svg>,
  },
  {
    id: 'pie', labelKey: 'graph.chartType.pie.label', multiY: false, grouping: false,
    descKey: 'graph.chartType.pie.description',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><path d="M16 2 A14 14 0 0 1 28 22 L16 16 Z" fill="#2F8F6A"/><path d="M28 22 A14 14 0 0 1 4 22 L16 16 Z" fill="#4CAF8E"/><path d="M4 22 A14 14 0 0 1 16 2 L16 16 Z" fill="#2D4A3E"/></svg>,
  },
  {
    id: 'donut', labelKey: 'graph.chartType.donut.label', multiY: false, grouping: false,
    descKey: 'graph.chartType.donut.description',
    icon: <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="4.5" width="22" height="22"><circle cx="16" cy="16" r="10" stroke="#2F8F6A" strokeDasharray="30 15 18 10" /></svg>,
  },
  {
    id: 'heatmap', labelKey: 'graph.chartType.heatmap.label', multiY: false, grouping: false,
    descKey: 'graph.chartType.heatmap.description',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><rect x="2" y="2" width="6" height="6" rx="1" opacity="0.2"/><rect x="10" y="2" width="6" height="6" rx="1" opacity="0.6"/><rect x="18" y="2" width="6" height="6" rx="1" opacity="1"/><rect x="2" y="10" width="6" height="6" rx="1" opacity="0.8"/><rect x="10" y="10" width="6" height="6" rx="1" opacity="0.4"/><rect x="18" y="10" width="6" height="6" rx="1" opacity="0.7"/><rect x="2" y="18" width="6" height="6" rx="1" opacity="0.5"/><rect x="10" y="18" width="6" height="6" rx="1" opacity="1"/><rect x="18" y="18" width="6" height="6" rx="1" opacity="0.3"/></svg>,
  },
  {
    id: 'well_plate', labelKey: 'graph.chartType.wellPlate.label', multiY: false, grouping: false,
    descKey: 'graph.chartType.wellPlate.description',
    icon: <svg viewBox="0 0 32 32" fill="currentColor" width="22" height="22"><circle cx="6" cy="6" r="3" opacity="0.4"/><circle cx="16" cy="6" r="3" opacity="0.8"/><circle cx="26" cy="6" r="3" opacity="1"/><circle cx="6" cy="16" r="3" opacity="0.9"/><circle cx="16" cy="16" r="3" opacity="0.5"/><circle cx="26" cy="16" r="3" opacity="0.7"/><circle cx="6" cy="26" r="3" opacity="0.6"/><circle cx="16" cy="26" r="3" opacity="1"/><circle cx="26" cy="26" r="3" opacity="0.3"/></svg>,
  }
];

// ─── Single-select column picker ─────────────────────────────────────────────
const ColSelect = ({ label, value, onChange, columns, optional }) => {
  const { t } = useI18n();
  return (
  <div style={{ marginBottom: 10 }}>
    <label style={{ display: 'block', fontSize: 14, fontWeight: 600, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4, fontFamily: T.font }}>
      {label}
      {optional && <span style={{ fontWeight: 400, color: T.textHint, marginLeft: 4 }}>{t('graph.creator.optionalSuffix')}</span>}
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
      <option value="">{optional ? t('graph.creator.noneOption') : t('graph.creator.selectColumnOption')}</option>
      {columns.map(c => <option key={c} value={c}>{c}</option>)}
    </select>
  </div>
  );
};

// ─── Multi-select Y-axis picker ───────────────────────────────────────────────
const MultiYSelect = ({ label, selected, onChange, columns }) => {
  const { t } = useI18n();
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
        <span style={{ fontWeight: 400, color: T.textHint, marginLeft: 4 }}>{t('graph.creator.selectOneOrMoreSuffix')}</span>
      </label>
      {columns.length === 0 && (
        <p style={{ fontSize: 14.5, color: T.textHint, fontStyle: 'italic', fontFamily: T.font }}>{t('graph.creator.noColumnsAvailable')}</p>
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
            {t('graph.creator.clearSelection')}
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
  activeItem,
}) => {
  const { t } = useI18n();
  const currentDataset = datasets?.[activeDatasetIndex];

  const normColsLocal = (cols, fallbackRow = {}) => {
    if (cols?.length) {
      if (typeof cols[0] === 'string') return cols;
      if (cols[0]?.name) return cols.map(x => x.name);
    }
    return Object.keys(fallbackRow);
  };

  const activeSheet = useMemo(() => {
    if (!currentDataset) return { data: [], columns: [] };
    if (activeItem) {
      const item = currentDataset.items?.find(
        it => (it.name || it.subdatasetname) === activeItem
      );
      if (item) {
        const data = item.subdatasetdata || item.data || [];
        const columns = normColsLocal(item.subdatasetcolumnname || item.columns, data[0]);
        return { data, columns };
      }
    }
    const data = currentDataset.data || [];
    const columns = normColsLocal(currentDataset.columns, data[0]);
    return { data, columns };
  }, [currentDataset, activeItem]);

  const isEmptyValue = (val) => {
    if (val === undefined || val === null) return true;
    const str = String(val).trim().toLowerCase();
    return str === '' || str === 'none' || str === 'undefined' || str === 'null';
  };

  const columns = useMemo(() => {
    const rawCols = activeSheet.columns || [];
    const data = activeSheet.data || [];
    
    if (!data || data.length === 0) {
      return rawCols;
    }

    return rawCols.filter(col => {
      return data.some(row => {
        return !isEmptyValue(row[col]);
      });
    });
  }, [activeSheet]);

  const selectedChart = CHART_TYPES.find(c => c.id === selectedGraphType) || null;
  const hasData = !!activeSheet.data?.length;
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
          {t('graph.rightSidebar.createGraphTitle')}
        </h3>
        <p style={{ margin: '4px 0 0', fontSize: 14.5, color: T.textMuted }}>
          {hasData ? t('graph.creator.datasetSummary', { rows: activeSheet.data.length, columns: columns.length }) : t('graph.creator.noDatasetLoaded')}
        </p>
      </div>

      <div style={{ padding: '16px 16px', flex: 1 }}>
        {/* ── Chart type grid ─────────────────────────── */}
        <p style={{ fontSize: 14.5, fontWeight: 700, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 8px' }}>
          {t('graph.creator.chartTypeLabel')}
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
                {t(chart.labelKey)}
              </button>
            );
          })}
        </div>

        {/* Description */}
        {selectedChart && (
          <p style={{ fontSize: 14, color: T.textMuted, margin: '-6px 0 16px', padding: '8px 12px', background: T.surface, borderRadius: 6, borderLeft: `3.5px solid ${T.accent}` }}>
            {t(selectedChart.descKey)}
          </p>
        )}

        {/* ── Axis configuration ──────────────────────── */}
        {selectedChart && (
          <>
            <p style={{ fontSize: 14.5, fontWeight: 700, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 8px' }}>
              {t('graph.creator.configureAxes')}
            </p>

            {/* Pie & Donut — category + value */}
            {['pie', 'donut'].includes(selectedChart.id) && (
              <>
                <ColSelect label={t('graph.creator.labelColumn')} value={graphConfig.category || ''} onChange={v => updateConfig('category', v)} columns={columns} />
                <ColSelect label={t('graph.creator.valueColumn')} value={graphConfig.value || ''} onChange={v => updateConfig('value', v)} columns={columns} />
              </>
            )}

            {/* Heatmap & Well Plate Heat Map — x + y */}
            {['heatmap', 'well_plate'].includes(selectedChart.id) && (
              <>
                <ColSelect label={t('graph.creator.xColumn')} value={graphConfig.xAxis || ''} onChange={v => updateConfig('xAxis', v)} columns={columns} />
                <ColSelect label={t('graph.creator.yColumn')} value={graphConfig.yAxis || ''} onChange={v => updateConfig('yAxis', v)} columns={columns} />
                <ColSelect label={t('graph.creator.valueColumn')} value={graphConfig.value || ''} onChange={v => updateConfig('value', v)} columns={columns} />
              </>
            )}

            {/* Dose-Response */}
            {selectedChart.id === 'doseresponse' && (
              <>
                <ColSelect label={t('graph.creator.concentrationColumn')} value={graphConfig.xAxis || ''} onChange={v => updateConfig('xAxis', v)} columns={columns} />
                <ColSelect label={t('graph.creator.responseColumn')} value={graphConfig.yAxis || ''} onChange={v => updateConfig('yAxis', v)} columns={columns} />
              </>
            )}

            {/* Multi-Y charts (bar, box, violin, mean_point, mean_line, scatter, line) */}
            {selectedChart.multiY && (
              <>
                <ColSelect
                  label={t('graph.creator.xAxisCategory')}
                  value={graphConfig.xAxis || ''}
                  onChange={v => updateConfig('xAxis', v)}
                  columns={columns}
                />
                <MultiYSelect
                  label={t('graph.creator.yAxisLabel')}
                  selected={yAxes}
                  onChange={vals => updateConfig('yAxes', vals)}
                  columns={columns.filter(c => c !== graphConfig.xAxis)}
                />
              </>
            )}

            {/* Grouping (only for charts that support it, and only when single Y is selected) */}
            {selectedChart.grouping && (
              <ColSelect
                label={t('graph.creator.groupBy')}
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
          {isCreating ? t('graph.creator.generating') : t('graph.creator.createGraphButton')}
        </button>

        {!hasData && (
          <p style={{ fontSize: 14.5, color: T.textHint, textAlign: 'center', marginTop: 10, fontFamily: T.font }}>
            {t('graph.creator.uploadDatasetHint')}
          </p>
        )}
      </div>
    </div>
  );
};

export default GraphCreatorPanel;
