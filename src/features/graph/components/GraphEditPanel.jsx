import React, { useState, useEffect } from 'react';
import RangeSlider from '@/components/ui/RangeSlider';

// ─── Design tokens ────────────────────────────────────────────────────────────
const T = {
  bg: '#FFFFFF',
  sectionBg: '#FFFFFF',
  primary: '#2D4A3E',
  primaryHover: '#1f352c',
  accent: '#2F8F6A',
  accentLight: '#4CAF8E',
  border: '#E5E7EB',
  borderLight: '#F3F4F6',
  textMain: '#1F2937',
  textMuted: '#4B5563',
  textHint: '#9CA3AF',
  surface: '#E8F5EF',
  inputBg: '#F9FAFB',
  font: "'Inter', system-ui, -apple-system, sans-serif",
};

// ─── Available color palettes ─────────────────────────────────────────────────
const PALETTES = [
  {
    id: 'scisketch',
    label: 'SciSketch Forest',
    colors: ['#2D4A3E', '#2F8F6A', '#4CAF8E', '#2ACC8B', '#5A6B63'],
  },
  {
    id: 'scisketch_ocean',
    label: 'SciSketch Ocean',
    colors: ['#1E3A8A', '#3B82F6', '#60A5FA', '#93C5FD', '#1D4ED8'],
  },
  {
    id: 'scisketch_coral',
    label: 'SciSketch Coral',
    colors: ['#9C2A2A', '#E05A47', '#F0806E', '#F7B2A9', '#7C1F1F'],
  },
  {
    id: 'scisketch_amber',
    label: 'SciSketch Amber',
    colors: ['#744210', '#D69E2E', '#ECC94B', '#F6E05E', '#975A16'],
  },
  {
    id: 'pastel_candy',
    label: 'Pastel Candy',
    colors: ['#FFB7B2', '#FFDAC1', '#E2F0CB', '#B5EAD7', '#C7CEEA'],
  },
  {
    id: 'pastel_spring',
    label: 'Pastel Spring',
    colors: ['#FBC4AB', '#FFD8BE', '#ECE4B7', '#A9DEF9', '#E4C1F9'],
  },
  {
    id: 'pastel_forest',
    label: 'Pastel Forest',
    colors: ['#D8E2DC', '#FFE5D9', '#FFCAD4', '#F4ACB7', '#9D8189'],
  },
  {
    id: 'ocean',
    label: 'Classic Ocean',
    colors: ['#2563EB', '#0891B2', '#0284C7', '#6366F1', '#7C3AED'],
  },
  {
    id: 'warm',
    label: 'Classic Warm',
    colors: ['#DC2626', '#D97706', '#B45309', '#9333EA', '#E07272'],
  },
  {
    id: 'muted',
    label: 'Classic Muted',
    colors: ['#378ADD', '#E07272', '#3BAD7A', '#D47AC8', '#E09020'],
  },
];

const getStyleProp = (styleOverrides, camelKey, snakeKey, fallback) => {
  if (!styleOverrides) return fallback;
  if (styleOverrides[camelKey] !== undefined) return styleOverrides[camelKey];
  if (styleOverrides[snakeKey] !== undefined) return styleOverrides[snakeKey];
  return fallback;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const SectionTitle = ({ children }) => (
  <p style={{
    fontSize: 11,
    fontWeight: 700,
    color: T.textHint,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    margin: '20px 0 10px',
    fontFamily: T.font,
  }}>
    {children}
  </p>
);

const Label = ({ children }) => (
  <label style={{
    display: 'block',
    fontSize: 12,
    fontWeight: 500,
    color: T.textMuted,
    marginBottom: 5,
    fontFamily: T.font,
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
      padding: '8px 10px',
      fontSize: 13,
      fontFamily: T.font,
      color: T.textMain,
      background: T.inputBg,
      border: `1px solid ${T.border}`,
      borderRadius: 6,
      outline: 'none',
      boxSizing: 'border-box',
      transition: 'all 0.15s ease',
      marginBottom: 10,
    }}
    onFocus={e => { e.target.style.borderColor = T.accent; e.target.style.boxShadow = `0 0 0 3px rgba(47,143,106,0.08)`; }}
    onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = 'none'; }}
  />
);

const NumberInput = ({ value, onChange, min, max, label, unit }) => (
  <div style={{ marginBottom: 10 }}>
    <Label>{label}</Label>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ flex: 1 }}>
        <RangeSlider
          min={min}
          max={max}
          value={value}
          onChange={onChange}
        />
      </div>
      <span style={{
        fontSize: 13,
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
        padding: '8px 12px',
        fontSize: 13,
        fontFamily: T.font,
        color: T.textMain,
        background: T.inputBg,
        border: `1px solid ${T.border}`,
        borderRadius: 6,
        outline: 'none',
        cursor: 'pointer',
        appearance: 'none',
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%234B5563' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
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

// ─── Collapsible Accordion Section ───────────────────────────────────────────
const AccordionSection = ({ title, id, activeId, setActiveId, children }) => {
  const isOpen = activeId === id;
  return (
    <div style={{ borderBottom: `1px solid ${T.border}` }}>
      <button
        onClick={() => setActiveId(isOpen ? '' : id)}
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '14px 16px',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
          fontFamily: T.font,
        }}
      >
        <span style={{
          fontSize: 11,
          fontWeight: 700,
          color: T.textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          flex: 1
        }}>
          {title}
        </span>
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke={T.textHint}
          strokeWidth="2"
          style={{
            transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)',
            transition: 'transform 250ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
      <div className={`accordion-wrapper ${isOpen ? 'open' : ''}`}>
        <div className="accordion-inner">
          <div style={{
            padding: '4px 16px 16px',
            background: '#FFFFFF',
          }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────
const GraphEditPanel = ({ currentGraph, onRegenerate, columns = [] }) => {
  const [activeSection, setActiveSection] = useState('text');
  const [style, setStyle] = useState({
    title: '',
    xLabel: '',
    yLabel: '',
    titleFontSize: 14,
    axisFontSize: 12,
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

  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Initialize from currentGraph config
  useEffect(() => {
    if (!currentGraph) return;
    const styleOverrides = currentGraph.styleOverrides || {};
    setStyle(prev => ({
      ...prev,
      title: getStyleProp(styleOverrides, 'title', 'title', currentGraph.name || ''),
      xLabel: getStyleProp(styleOverrides, 'xLabel', 'x_label', currentGraph.config?.xAxis || ''),
      yLabel: getStyleProp(styleOverrides, 'yLabel', 'y_label', currentGraph.config?.yAxis || ''),
      titleFontSize: getStyleProp(styleOverrides, 'titleFontSize', 'title_fontsize', 14),
      axisFontSize: getStyleProp(styleOverrides, 'axisFontSize', 'axis_fontsize', 12),
      tickFontSize: getStyleProp(styleOverrides, 'tickFontSize', 'tick_fontsize', 10),
      titleFontWeight: getStyleProp(styleOverrides, 'titleFontWeight', 'title_fontweight', 'bold'),
      axisFontWeight: getStyleProp(styleOverrides, 'axisFontWeight', 'axis_fontweight', 'normal'),
      selectedPalette: getStyleProp(styleOverrides, 'selectedPalette', 'selected_palette', 'scisketch'),
      bgColor: getStyleProp(styleOverrides, 'bgColor', 'bg_color', 'transparent'),
      gridColor: getStyleProp(styleOverrides, 'gridColor', 'grid_color', '#dddddd'),
      showGrid: getStyleProp(styleOverrides, 'showGrid', 'show_grid', true),
    }));
    setSaved(false);
  }, [currentGraph]);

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

  useEffect(() => {
    if (!currentGraph) return;
    
    // Check if the current state differs from the prop values
    const styleOverrides = currentGraph.styleOverrides || {};
    const propTitle = getStyleProp(styleOverrides, 'title', 'title', currentGraph.name || '');
    const propXLabel = getStyleProp(styleOverrides, 'xLabel', 'x_label', currentGraph.config?.xAxis || '');
    const propYLabel = getStyleProp(styleOverrides, 'yLabel', 'y_label', currentGraph.config?.yAxis || '');
    const propTitleFontSize = getStyleProp(styleOverrides, 'titleFontSize', 'title_fontsize', 14);
    const propAxisFontSize = getStyleProp(styleOverrides, 'axisFontSize', 'axis_fontsize', 12);
    const propTickFontSize = getStyleProp(styleOverrides, 'tickFontSize', 'tick_fontsize', 10);
    const propTitleFontWeight = getStyleProp(styleOverrides, 'titleFontWeight', 'title_fontweight', 'bold');
    const propAxisFontWeight = getStyleProp(styleOverrides, 'axisFontWeight', 'axis_fontweight', 'normal');
    const propSelectedPalette = getStyleProp(styleOverrides, 'selectedPalette', 'selected_palette', 'scisketch');
    const propBgColor = getStyleProp(styleOverrides, 'bgColor', 'bg_color', 'transparent');
    const propGridColor = getStyleProp(styleOverrides, 'gridColor', 'grid_color', '#dddddd');
    const propShowGrid = getStyleProp(styleOverrides, 'showGrid', 'show_grid', true);
    
    const propXAxis = currentGraph.config?.xAxis || '';
    const propYAxes = (currentGraph.config?.yAxes && currentGraph.config.yAxes.length > 0) ? currentGraph.config.yAxes : (currentGraph.config?.yAxis ? [currentGraph.config.yAxis] : []);
    const propGrouping = currentGraph.config?.grouping || '';
    const propCategory = currentGraph.config?.category || '';
    const propValue = currentGraph.config?.value || '';

    const styleChanged = 
      style.title !== propTitle ||
      style.xLabel !== propXLabel ||
      style.yLabel !== propYLabel ||
      style.titleFontSize !== propTitleFontSize ||
      style.axisFontSize !== propAxisFontSize ||
      style.tickFontSize !== propTickFontSize ||
      style.titleFontWeight !== propTitleFontWeight ||
      style.axisFontWeight !== propAxisFontWeight ||
      style.selectedPalette !== propSelectedPalette ||
      style.bgColor !== propBgColor ||
      style.gridColor !== propGridColor ||
      style.showGrid !== propShowGrid;

    const dataChanged =
      dataConfig.xAxis !== propXAxis ||
      JSON.stringify(dataConfig.yAxes) !== JSON.stringify(propYAxes) ||
      dataConfig.grouping !== propGrouping ||
      dataConfig.category !== propCategory ||
      dataConfig.value !== propValue;

    if (!styleChanged && !dataChanged) return;

    const timer = setTimeout(() => {
      setIsSaving(true);
      const selectedPaletteColors =
        PALETTES.find(p => p.id === style.selectedPalette)?.colors || PALETTES[0].colors;
      const styleOverrides = {
        ...style,
        colors: selectedPaletteColors,
        configOverrides: dataConfig
      };
      onRegenerate?.(styleOverrides).finally(() => {
        setIsSaving(false);
      });
    }, 400); // 400ms debounce
    return () => clearTimeout(timer);
  }, [style, dataConfig, currentGraph, onRegenerate]);

  if (!currentGraph) return null;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      background: T.bg,
      fontFamily: T.font,
    }}>
      {/* ── Header ──────────────────────────────────────────────── */}
      <div style={{
        padding: '16px 16px 12px',
        borderBottom: `1px solid ${T.border}`,
        background: T.sectionBg,
        flexShrink: 0,
      }}>
        <h3 style={{
          margin: 0,
          fontSize: 14,
          fontWeight: 600,
          color: T.primary,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}>
          <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14" style={{ color: T.textMuted }}>
            <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/>
          </svg>
          Edit Graph Style
        </h3>
        <p style={{ margin: '3px 0 0', fontSize: 12, color: T.textMuted }}>
          {currentGraph.name} · {currentGraph.type?.replace(/_/g, ' ')}
        </p>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }} className="custom-dropdown-scrollbar">
        <AccordionSection title="Text & Labels" id="text" activeId={activeSection} setActiveId={setActiveSection}>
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
        </AccordionSection>

        <AccordionSection title="Font Sizes" id="sizes" activeId={activeSection} setActiveId={setActiveSection}>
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
        </AccordionSection>

        <AccordionSection title="Font Weight" id="weights" activeId={activeSection} setActiveId={setActiveSection}>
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
        </AccordionSection>

        <AccordionSection title="Color Palette" id="colors" activeId={activeSection} setActiveId={setActiveSection}>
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
                    border: isActive ? `1.5px solid ${T.accent}` : `1.5px solid ${T.border}`,
                    background: isActive ? '#EFF6FF' : T.bg,
                    cursor: 'pointer',
                    textAlign: 'left',
                    boxShadow: isActive ? `0 0 0 3px rgba(37,99,235,0.06)` : 'none',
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
                  <span style={{ fontSize: 13, fontWeight: isActive ? 600 : 500, color: isActive ? T.accent : T.textMuted, fontFamily: T.font }}>
                    {p.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Color preview strip */}
          <div style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
            {selectedPaletteColors.map((c, i) => (
              <div key={i} style={{
                flex: 1, height: 20, borderRadius: 4,
                background: c, border: '1px solid rgba(0,0,0,0.08)',
              }}/>
            ))}
          </div>
        </AccordionSection>

        <AccordionSection title="Background & Grid" id="grid" activeId={activeSection} setActiveId={setActiveSection}>
          <div style={{ marginBottom: 14 }}>
            <Label>Background</Label>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
              {['transparent', 'color'].map(mode => {
                const isSel = mode === 'transparent' ? style.bgColor === 'transparent' : style.bgColor !== 'transparent';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => update('bgColor', mode === 'transparent' ? 'transparent' : '#ffffff')}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: isSel ? 600 : 500,
                      fontFamily: T.font,
                      background: isSel ? T.surface : T.inputBg,
                      color: isSel ? T.accent : T.textMuted,
                      border: isSel ? `1px solid ${T.accent}` : `1px solid ${T.border}`,
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {mode === 'transparent' ? 'None / Transparent' : 'Color'}
                  </button>
                );
              })}
            </div>
            {style.bgColor !== 'transparent' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <input
                  type="color"
                  value={style.bgColor}
                  onChange={e => update('bgColor', e.target.value)}
                  style={{ width: 40, height: 28, borderRadius: 4, border: `1px solid ${T.border}`, cursor: 'pointer', padding: 2 }}
                />
                <span style={{ fontSize: 13, color: T.textMuted, fontFamily: T.font }}>{style.bgColor}</span>
              </div>
            )}
          </div>

          <div style={{ marginBottom: 10 }}>
            <Label>Grid</Label>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
              {['none', 'color'].map(mode => {
                const isSel = mode === 'none' ? !style.showGrid : style.showGrid;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => update('showGrid', mode === 'color')}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: isSel ? 600 : 500,
                      fontFamily: T.font,
                      background: isSel ? T.surface : T.inputBg,
                      color: isSel ? T.accent : T.textMuted,
                      border: isSel ? `1px solid ${T.accent}` : `1px solid ${T.border}`,
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {mode === 'none' ? 'None' : 'Color'}
                  </button>
                );
              })}
            </div>
            {style.showGrid && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <input
                  type="color"
                  value={style.gridColor}
                  onChange={e => update('gridColor', e.target.value)}
                  style={{ width: 40, height: 28, borderRadius: 4, border: `1px solid ${T.border}`, cursor: 'pointer', padding: 2 }}
                />
                <span style={{ fontSize: 13, color: T.textMuted, fontFamily: T.font }}>{style.gridColor}</span>
              </div>
            )}
          </div>
        </AccordionSection>
      </div>

      {/* ── Save Button ──────────────────────────────────────── */}
      <div style={{ padding: '12px 16px 16px', borderTop: `1px solid ${T.border}`, background: T.bg, flexShrink: 0 }}>
        <button
          id="btn-save-graph-style"
          onClick={handleSave}
          disabled={isSaving}
          style={{
            width: '100%',
            padding: '10px 0',
            borderRadius: 6,
            border: 'none',
            background: saved
              ? T.accent
              : isSaving
                ? T.surface
                : T.primary,
            color: isSaving ? T.textHint : '#FFFFFF',
            fontWeight: 600,
            fontSize: 13,
            fontFamily: T.font,
            cursor: isSaving ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
          }}
          onMouseEnter={e => {
            if (!isSaving && !saved) e.currentTarget.style.background = T.primaryHover;
          }}
          onMouseLeave={e => {
            if (!isSaving && !saved) e.currentTarget.style.background = T.primary;
          }}
        >
          {isSaving ? (
            '⏳ Regenerating…'
          ) : saved ? (
            <>
              <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/></svg>
              Saved!
            </>
          ) : (
            <>
              <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14"><path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd"/></svg>
              Save &amp; Regenerate
            </>
          )}
        </button>

        <p style={{ fontSize: 12, color: T.textHint, textAlign: 'center', marginTop: 8, fontFamily: T.font, margin: '8px 0 0' }}>
          Changes will regenerate the Matplotlib chart
        </p>
      </div>
    </div>
  );
};

export default GraphEditPanel;
