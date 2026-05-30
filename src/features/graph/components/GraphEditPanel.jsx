/**
 * GraphEditPanel.jsx
 *
 * Right-side panel shown when a graph is displayed (viewMode === 'graph').
 * Allows editing chart title, axis labels, font sizes, font weight, 
 * graph colors, and then re-generating the chart via "Save & Regenerate".
 */
import React, { useState, useEffect } from 'react';

// ─── Design tokens ────────────────────────────────────────────────────────────
const T = {
  bg: '#FFFFFF',
  sectionBg: '#EFF1E9',
  primary: '#2D4A3E',
  primaryHover: '#1f352c',
  accent: '#2F8F6A',
  accentLight: '#4CAF8E',
  border: '#D1D5D0',
  borderLight: '#E5E7EB',
  textMain: '#2D4A3E',
  textMuted: '#5A6B63',
  textHint: '#8D988F',
  surface: '#F2FBF7',
  inputBg: '#FAFAF8',
  font: "'Inter', system-ui, -apple-system, sans-serif",
};

// ─── Available color palettes ─────────────────────────────────────────────────
const PALETTES = [
  {
    id: 'scisketch',
    label: 'SciSketch',
    colors: ['#2D4A3E', '#2F8F6A', '#4CAF8E', '#2ACC8B', '#5A6B63'],
  },
  {
    id: 'ocean',
    label: 'Ocean',
    colors: ['#2563EB', '#0891B2', '#0284C7', '#6366F1', '#7C3AED'],
  },
  {
    id: 'warm',
    label: 'Warm',
    colors: ['#DC2626', '#D97706', '#B45309', '#9333EA', '#E07272'],
  },
  {
    id: 'muted',
    label: 'Muted',
    colors: ['#378ADD', '#E07272', '#3BAD7A', '#D47AC8', '#E09020'],
  },
];

// ─── Sub-components ───────────────────────────────────────────────────────────

const SectionTitle = ({ children }) => (
  <p style={{
    fontSize: 14.5,
    fontWeight: 700,
    color: T.textMuted,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    margin: '16px 0 8px',
    fontFamily: T.font,
  }}>
    {children}
  </p>
);

const Label = ({ children }) => (
  <label style={{
    display: 'block',
    fontSize: 14.5,
    fontWeight: 600,
    color: T.textMuted,
    marginBottom: 4,
    fontFamily: T.font,
    letterSpacing: '0.04em',
  }}>
    {children}
  </label>
);

const TextInput = ({ value, onChange, placeholder }) => (
  <input
    type="text"
    value={value}
    onChange={e => onChange(e.target.value)}
    placeholder={placeholder}
    style={{
      width: '100%',
      padding: '9px 12px',
      fontSize: 14,
      fontFamily: T.font,
      color: T.textMain,
      background: T.inputBg,
      border: `1.5px solid ${T.border}`,
      borderRadius: 7,
      outline: 'none',
      boxSizing: 'border-box',
      transition: 'border-color 0.15s',
      marginBottom: 10,
    }}
    onFocus={e => { e.target.style.borderColor = T.accent; e.target.style.boxShadow = `0 0 0 3px rgba(47,143,106,0.10)`; }}
    onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = 'none'; }}
  />
);

const NumberInput = ({ value, onChange, min, max, label, unit }) => (
  <div style={{ marginBottom: 10 }}>
    <Label>{label}</Label>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        style={{ flex: 1, accentColor: T.accent, height: 4, cursor: 'pointer' }}
      />
      <span style={{
        fontSize: 14,
        fontWeight: 600,
        color: T.primary,
        fontFamily: T.font,
        minWidth: 34,
        textAlign: 'right',
      }}>
        {value}{unit}
      </span>
    </div>
  </div>
);

const SelectInput = ({ value, onChange, options, label }) => (
  <div style={{ marginBottom: 10 }}>
    {label && <Label>{label}</Label>}
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      style={{
        width: '100%',
        padding: '9px 12px',
        fontSize: 14,
        fontFamily: T.font,
        color: T.textMain,
        background: T.inputBg,
        border: `1.5px solid ${T.border}`,
        borderRadius: 7,
        outline: 'none',
        cursor: 'pointer',
        appearance: 'none',
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%235A6B63' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'right 10px center',
        paddingRight: 30,
      }}
    >
      {options.map(o => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  </div>
);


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
const GraphEditPanel = ({ currentGraph, onRegenerate, columns = [] }) => {
  const [style, setStyle] = useState({
    title: '',
    xLabel: '',
    yLabel: '',
    titleFontSize: 14,
    axisfontSize: 14,
    tickFontSize: 10,
    titleFontWeight: 'bold',
    axisFontWeight: 'normal',
    selectedPalette: 'scisketch',
    customColors: [],
    bgColor: 'transparent',
    gridColor: '#dddddd',
    showGrid: true,
  });

  
  const [dataConfig, setDataConfig] = useState({
    xAxis: '',
    yAxes: [],
    grouping: '',
    category: '',
    value: '',
  });

  useEffect(() => {
    if (!currentGraph) return;
    setDataConfig({
      xAxis: currentGraph.config?.xAxis || '',
      yAxes: (currentGraph.config?.yAxes && currentGraph.config.yAxes.length > 0) ? currentGraph.config.yAxes : (currentGraph.config?.yAxis ? [currentGraph.config.yAxis] : []),
      grouping: currentGraph.config?.grouping || '',
      category: currentGraph.config?.category || '',
      value: currentGraph.config?.value || '',
    });
  }, [currentGraph?.name, currentGraph?.type]);

  const updateData = (key, val) => {
    setDataConfig(prev => ({ ...prev, [key]: val }));
    setSaved(false);
  };

  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Initialize from currentGraph config
  useEffect(() => {
    if (!currentGraph) return;
    setStyle(prev => ({
      ...prev,
      title: currentGraph.styleOverrides?.title ?? (currentGraph.name || ''),
      xLabel: currentGraph.styleOverrides?.xLabel ?? (currentGraph.config?.xAxis || ''),
      yLabel: currentGraph.styleOverrides?.yLabel ?? (currentGraph.config?.yAxis || ''),
      titleFontSize: currentGraph.styleOverrides?.titleFontSize ?? 14,
      axisFontSize: currentGraph.styleOverrides?.axisFontSize ?? 12,
      tickFontSize: currentGraph.styleOverrides?.tickFontSize ?? 10,
      titleFontWeight: currentGraph.styleOverrides?.titleFontWeight ?? 'bold',
      axisFontWeight: currentGraph.styleOverrides?.axisFontWeight ?? 'normal',
      selectedPalette: currentGraph.styleOverrides?.selectedPalette ?? 'scisketch',
      bgColor: currentGraph.styleOverrides?.bgColor ?? 'transparent',
      gridColor: currentGraph.styleOverrides?.gridColor ?? '#dddddd',
      showGrid: currentGraph.styleOverrides?.showGrid ?? true,
    }));
    setSaved(false);
  }, [currentGraph?.name, currentGraph?.type]);

  const update = (key, val) => {
    setStyle(prev => ({ ...prev, [key]: val }));
    setSaved(false);
  };

  const selectedPaletteColors =
    PALETTES.find(p => p.id === style.selectedPalette)?.colors || PALETTES[0].colors;

  const handleSave = async () => {
    if (!onRegenerate) return;
    setIsSaving(true);
    setSaved(false);
    const styleOverrides = {
      ...style,
      colors: selectedPaletteColors,
    };
    await onRegenerate({ ...styleOverrides, configOverrides: dataConfig });
    setIsSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  if (!currentGraph) return null;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      background: T.bg,
      fontFamily: T.font,
      overflowY: 'auto',
    }}>
      {/* ── Header ──────────────────────────────────────────────── */}
      <div style={{
        padding: '16px 18px 12px',
        borderBottom: `1px solid ${T.border}`,
        background: T.sectionBg,
        flexShrink: 0,
      }}>
        <h3 style={{
          margin: 0,
          fontSize: 16,
          fontWeight: 700,
          color: T.primary,
          display: 'flex',
          alignItems: 'center',
          gap: 7,
        }}>
          <svg viewBox="0 0 20 20" fill="currentColor" width="15" height="15">
            <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/>
          </svg>
          Edit Graph Style
        </h3>
        <p style={{ margin: '4px 0 0', fontSize: 14.5, color: T.textMuted }}>
          {currentGraph.name} · {currentGraph.type?.replace(/_/g, ' ')}
        </p>
      </div>

      <div style={{ padding: '8px 16px 16px', flex: 1 }}>


        {/* ── Data Configuration ──────────────────────────────── */}
        <SectionTitle>Data Columns</SectionTitle>
        
        {['pie', 'donut'].includes(currentGraph?.type) && (
          <>
            <ColSelect label="Label Column" value={dataConfig.category} onChange={v => updateData('category', v)} columns={columns} />
            <ColSelect label="Value Column" value={dataConfig.value} onChange={v => updateData('value', v)} columns={columns} />
          </>
        )}

        {['heatmap', 'well_plate'].includes(currentGraph?.type) && (
          <>
            <ColSelect label="X Column" value={dataConfig.xAxis} onChange={v => updateData('xAxis', v)} columns={columns} />
            <ColSelect label="Y Column" value={dataConfig.yAxes?.[0] || dataConfig.yAxis} onChange={v => updateData('yAxes', [v])} columns={columns} />
            <ColSelect label="Value Column" value={dataConfig.value} onChange={v => updateData('value', v)} columns={columns} optional />
          </>
        )}

        {['bar', 'barh', 'line', 'scatter', 'box', 'violin', 'column', 'dose_response', 'mean_line', 'mean_point'].includes(currentGraph?.type) && (
          <>
            <ColSelect
              label="X Axis (category)"
              value={dataConfig.xAxis}
              onChange={v => updateData('xAxis', v)}
              columns={columns}
            />
            <MultiYSelect
              label="Y Axis"
              selected={dataConfig.yAxes || []}
              onChange={vals => updateData('yAxes', vals)}
              columns={columns.filter(c => c !== dataConfig.xAxis)}
            />
            {['bar', 'line', 'scatter', 'violin', 'box', 'column', 'mean_point', 'mean_line'].includes(currentGraph?.type) && (
              <ColSelect
                label="Group By"
                value={dataConfig.grouping}
                onChange={v => updateData('grouping', v)}
                columns={columns.filter(c => c !== dataConfig.xAxis && !(dataConfig.yAxes || []).includes(c))}
                optional
              />
            )}
          </>
        )}

        <div style={{ borderTop: `1px solid ${T.border}`, margin: '14px 0' }} />

        {/* ── Titles ──────────────────────────────────────────── */}
        <SectionTitle>Text &amp; Labels</SectionTitle>

        <Label>Chart Title</Label>
        <TextInput
          value={style.title}
          onChange={v => update('title', v)}
          placeholder="Chart title…"
        />

        <Label>X-Axis Label</Label>
        <TextInput
          value={style.xLabel}
          onChange={v => update('xLabel', v)}
          placeholder={currentGraph.config?.xAxis || 'X Axis'}
        />

        <Label>Y-Axis Label</Label>
        <TextInput
          value={style.yLabel}
          onChange={v => update('yLabel', v)}
          placeholder={currentGraph.config?.yAxis || 'Y Axis'}
        />

        {/* ── Font Sizes ──────────────────────────────────────── */}
        <SectionTitle>Font Sizes</SectionTitle>

        <NumberInput
          label="Title font size"
          value={style.titleFontSize}
          onChange={v => update('titleFontSize', v)}
          min={8} max={24} unit="pt"
        />
        <NumberInput
          label="Axis label font size"
          value={style.axisFontSize}
          onChange={v => update('axisFontSize', v)}
          min={7} max={20} unit="pt"
        />
        <NumberInput
          label="Tick label font size"
          value={style.tickFontSize}
          onChange={v => update('tickFontSize', v)}
          min={6} max={18} unit="pt"
        />

        {/* ── Font Weight ─────────────────────────────────────── */}
        <SectionTitle>Font Weight</SectionTitle>

        <SelectInput
          label="Title weight"
          value={style.titleFontWeight}
          onChange={v => update('titleFontWeight', v)}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'bold', label: 'Bold' },
          ]}
        />
        <SelectInput
          label="Axis label weight"
          value={style.axisFontWeight}
          onChange={v => update('axisFontWeight', v)}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'bold', label: 'Bold' },
          ]}
        />

        {/* ── Color Palette ────────────────────────────────────── */}
        <SectionTitle>Color Palette</SectionTitle>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 10 }}>
          {PALETTES.map(p => {
            const isActive = style.selectedPalette === p.id;
            return (
              <button
                key={p.id}
                onClick={() => update('selectedPalette', p.id)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: isActive ? `2px solid ${T.accent}` : `1.5px solid ${T.border}`,
                  background: isActive ? '#E8F5EF' : T.bg,
                  cursor: 'pointer',
                  textAlign: 'left',
                  boxShadow: isActive ? `0 0 0 3px rgba(47,143,106,0.10)` : 'none',
                }}
              >
                <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                  {p.colors.slice(0, 5).map((c, i) => (
                    <div key={i} style={{
                      width: 14, height: 14, borderRadius: 3,
                      background: c, border: '1px solid rgba(0,0,0,0.08)',
                    }}/>
                  ))}
                </div>
                <span style={{ fontSize: 14, fontWeight: isActive ? 700 : 500, color: isActive ? T.accent : T.textMuted, fontFamily: T.font }}>
                  {p.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Color preview strip */}
        <div style={{ display: 'flex', gap: 5, marginBottom: 14 }}>
          {selectedPaletteColors.map((c, i) => (
            <div key={i} style={{
              flex: 1, height: 20, borderRadius: 4,
              background: c, border: '1px solid rgba(0,0,0,0.08)',
            }}/>
          ))}
        </div>

        {/* ── Background & Grid ────────────────────────────────── */}
        <SectionTitle>Background &amp; Grid</SectionTitle>

        <div style={{ display: 'flex', gap: 10, marginBottom: 10, alignItems: 'center' }}>
          <div style={{ flex: 1 }}>
            <Label>Background</Label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="color"
                value={style.bgColor === 'transparent' ? '#ffffff' : style.bgColor}
                onChange={e => update('bgColor', e.target.value)}
                disabled={style.bgColor === 'transparent'}
                style={{ width: 36, height: 30, borderRadius: 6, border: `1.5px solid ${T.border}`, cursor: style.bgColor === 'transparent' ? 'not-allowed' : 'pointer', padding: 2, opacity: style.bgColor === 'transparent' ? 0.5 : 1 }}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: 14, color: T.textMuted, fontFamily: T.font }}>
                <input 
                  type="checkbox" 
                  checked={style.bgColor === 'transparent'} 
                  onChange={e => update('bgColor', e.target.checked ? 'transparent' : '#ffffff')}
                />
                Transparent
              </label>
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <Label>Grid color</Label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="color"
                value={style.gridColor}
                onChange={e => update('gridColor', e.target.value)}
                style={{ width: 36, height: 30, borderRadius: 6, border: `1.5px solid ${T.border}`, cursor: 'pointer', padding: 2 }}
              />
              <span style={{ fontSize: 14, color: T.textMuted, fontFamily: T.font }}>{style.gridColor}</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <button
            role="switch"
            aria-checked={style.showGrid}
            onClick={() => update('showGrid', !style.showGrid)}
            style={{
              width: 40, height: 22,
              borderRadius: 11,
              background: style.showGrid ? T.accent : T.border,
              border: 'none',
              cursor: 'pointer',
              padding: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: style.showGrid ? 'flex-end' : 'flex-start',
              transition: 'background 0.2s',
              flexShrink: 0,
            }}
          >
            <div style={{ width: 18, height: 18, borderRadius: 9, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }}/>
          </button>
          <span style={{ fontSize: 14, color: T.textMuted, fontFamily: T.font }}>
            Show grid lines
          </span>
        </div>

        {/* ── Divider ─────────────────────────────────────────── */}
        <div style={{ borderTop: `1px solid ${T.border}`, marginBottom: 14 }} />

        {/* ── Save Button ──────────────────────────────────────── */}
        <button
          id="btn-save-graph-style"
          onClick={handleSave}
          disabled={isSaving}
          style={{
            width: '100%',
            padding: '10px 0',
            borderRadius: 8,
            border: 'none',
            background: saved
              ? `linear-gradient(135deg, ${T.accent} 0%, ${T.accentLight} 100%)`
              : isSaving
                ? T.sectionBg
                : `linear-gradient(135deg, ${T.primary} 0%, #3a6354 100%)`,
            color: isSaving ? T.textHint : '#FFFFFF',
            fontWeight: 700,
            fontSize: 14.5,
            fontFamily: T.font,
            cursor: isSaving ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
            letterSpacing: '0.02em',
            boxShadow: isSaving ? 'none' : '0 4px 14px rgba(45, 74, 62, 0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
          }}
          onMouseEnter={e => {
            if (!isSaving) e.currentTarget.style.background = `linear-gradient(135deg, ${T.primaryHover} 0%, ${T.primary} 100%)`;
          }}
          onMouseLeave={e => {
            if (!isSaving && !saved) e.currentTarget.style.background = `linear-gradient(135deg, ${T.primary} 0%, #3a6354 100%)`;
          }}
        >
          {isSaving ? (
            '⏳ Regenerating…'
          ) : saved ? (
            <>
              <svg viewBox="0 0 20 20" fill="currentColor" width="15" height="15"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
              Saved!
            </>
          ) : (
            <>
              <svg viewBox="0 0 20 20" fill="currentColor" width="15" height="15"><path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd"/></svg>
              Save &amp; Regenerate
            </>
          )}
        </button>

        <p style={{ fontSize: 14, color: T.textHint, textAlign: 'center', marginTop: 8, fontFamily: T.font }}>
          Changes will regenerate the Matplotlib chart
        </p>
      </div>
    </div>
  );
};

export default GraphEditPanel;
