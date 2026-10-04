import React, { useState, useEffect, useRef } from 'react';
import { CustomDropdown, ColorPickerMenu, RangeSlider } from '@/components/ui';
import { useI18n } from '@/features/i18n';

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
    labelKey: 'graph.palette.scisketchForest',
    colors: ['#2D4A3E', '#2F8F6A', '#4CAF8E', '#2ACC8B', '#5A6B63'],
  },
  {
    id: 'scisketch_ocean',
    labelKey: 'graph.palette.scisketchOcean',
    colors: ['#1E3A8A', '#3B82F6', '#60A5FA', '#93C5FD', '#1D4ED8'],
  },
  {
    id: 'scisketch_coral',
    labelKey: 'graph.palette.scisketchCoral',
    colors: ['#9C2A2A', '#E05A47', '#F0806E', '#F7B2A9', '#7C1F1F'],
  },
  {
    id: 'scisketch_amber',
    labelKey: 'graph.palette.scisketchAmber',
    colors: ['#744210', '#D69E2E', '#ECC94B', '#F6E05E', '#975A16'],
  },
  {
    id: 'pastel_candy',
    labelKey: 'graph.palette.pastelCandy',
    colors: ['#FFB7B2', '#FFDAC1', '#E2F0CB', '#B5EAD7', '#C7CEEA'],
  },
  {
    id: 'pastel_spring',
    labelKey: 'graph.palette.pastelSpring',
    colors: ['#FBC4AB', '#FFD8BE', '#ECE4B7', '#A9DEF9', '#E4C1F9'],
  },
  {
    id: 'pastel_forest',
    labelKey: 'graph.palette.pastelForest',
    colors: ['#D8E2DC', '#FFE5D9', '#FFCAD4', '#F4ACB7', '#9D8189'],
  },
  {
    id: 'ocean',
    labelKey: 'graph.palette.classicOcean',
    colors: ['#2563EB', '#0891B2', '#0284C7', '#6366F1', '#7C3AED'],
  },
  {
    id: 'warm',
    labelKey: 'graph.palette.classicWarm',
    colors: ['#DC2626', '#D97706', '#B45309', '#9333EA', '#E07272'],
  },
  {
    id: 'muted',
    labelKey: 'graph.palette.classicMuted',
    colors: ['#378ADD', '#E07272', '#3BAD7A', '#D47AC8', '#E09020'],
  },
  // Mono themes: one hue, dark to light. A chart with more series than the five colours shown here gets that many
  // distinct shades spread along the ramp (the chart service expands every palette to the number of colours needed).
  {
    id: 'mono_blue',
    labelKey: 'graph.palette.monoBlue',
    colors: ['#163E85', '#2563C4', '#4D8FDD', '#86B4EA', '#BFD7F5'],
  },
  {
    id: 'mono_green',
    labelKey: 'graph.palette.monoGreen',
    colors: ['#1B5A3A', '#2F8556', '#52A97F', '#8CC8A8', '#C4E3D2'],
  },
  {
    id: 'mono_red',
    labelKey: 'graph.palette.monoRed',
    colors: ['#7E1E16', '#C0392B', '#E0695C', '#EE9D92', '#F6C9C2'],
  },
  {
    id: 'mono_purple',
    labelKey: 'graph.palette.monoPurple',
    colors: ['#3D1F7A', '#6439B0', '#8E6BCD', '#B59DE0', '#D9CCF0'],
  },
  {
    id: 'mono_amber',
    labelKey: 'graph.palette.monoAmber',
    colors: ['#7A4A05', '#B87208', '#E39F1E', '#F1C265', '#F8DFA8'],
  },
  {
    id: 'mono_grey',
    labelKey: 'graph.palette.monoGrey',
    colors: ['#2B3238', '#525B63', '#7F8991', '#AEB5BB', '#D9DDE0'],
  },
];

const getStyleProp = (styleOverrides, key, fallback) => {
  if (!styleOverrides) return fallback;
  if (styleOverrides[key] !== undefined) return styleOverrides[key];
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
    maxLength={255}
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

const SelectInput = ({ value, onChange, options, label }) => {
  const { t } = useI18n();
  return (
  <div style={{ marginBottom: 12 }}>
    {label && <Label>{label}</Label>}
    <CustomDropdown
      options={options}
      value={value}
      onChange={onChange}
      placeholder={t('graph.editPanel.selectPlaceholder')}
    />
  </div>
  );
};

const ColorPickerWrapper = ({ color, onChange, showTransparentOption = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef(null);

  const bgStyle = color === 'transparent'
    ? { background: 'url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAIklEQVQIW2NkQAKrVq36zwjjgzhhYWGMYAEYB8RmROaABADeOQ8CXl/xfgAAAABJRU5ErkJggg==) repeat' }
    : { backgroundColor: color || '#000000' };

  return (
    <div style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          width: 44,
          height: 32,
          borderRadius: 6,
          border: `1px solid ${T.border}`,
          cursor: 'pointer',
          padding: 2,
          background: T.inputBg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          transition: 'all 0.15s ease',
        }}
      >
        <div style={{
          width: '100%',
          height: '100%',
          borderRadius: 4,
          border: '1px solid rgba(0,0,0,0.06)',
          ...bgStyle
        }} />
      </button>
      {isOpen && (
        <ColorPickerMenu
          color={color}
          onChange={onChange}
          onClose={() => setIsOpen(false)}
          position="bottom"
          align="start"
          showTransparentOption={showTransparentOption}
          triggerRef={triggerRef}
        />
      )}
    </div>
  );
};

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

// A bar/column chart with one series (no grouping, at most one y column): each bar is just a row of the same
// measurement, so colouring them differently adds no information. Those charts offer a one-colour mode, stored as a
// palette with a single entry (`colors: [hex]`), which is what the chart service draws every bar with.
const isFlatBarChart = (graph) => {
  if (!graph || !['column', 'bar', 'barh'].includes(graph.type)) return false;
  const cfg = graph.config || {};
  const yCount = Array.isArray(cfg.yAxes) && cfg.yAxes.length ? cfg.yAxes.length : (cfg.yAxis ? 1 : 0);
  return !cfg.grouping && yCount <= 1;
};

// ─── Main Component ───────────────────────────────────────────────────────────
const GraphEditPanel = ({ currentGraph, onRegenerate, columns = [] }) => {
  const { t } = useI18n();
  const [activeSection, setActiveSection] = useState('text');
  const [style, setStyle] = useState({
    title: '',
    xLabel: '',
    yLabel: '',
    categoryLabel: '',
    valueLabel: '',
    titleFontSize: 14,
    axisFontSize: 12,
    tickFontSize: 10,
    titleFontWeight: 'bold',
    axisFontWeight: 'normal',
    selectedPalette: 'scisketch',
    singleColor: null,
    customColors: [],
    bgColor: 'transparent',
    gridColor: '#dddddd',
    showGrid: true,
    legendPosition: 'best',
    textColor: '#222222',
    fontFamily: 'sans-serif',
    fontStyle: 'normal',
  });

  
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Initialize from currentGraph config
  useEffect(() => {
    if (!currentGraph) return;
    const styleOverrides = currentGraph.styleOverrides || {};
    const defaultLegendPos = (currentGraph.type === 'pie' || currentGraph.type === 'donut') ? 'none' : 'best';
    setStyle(prev => ({
      ...prev,
      title: getStyleProp(styleOverrides, 'title', currentGraph.name || ''),
      xLabel: getStyleProp(styleOverrides, 'xLabel', currentGraph.config?.xAxis || ''),
      yLabel: getStyleProp(styleOverrides, 'yLabel', currentGraph.config?.yAxis || ''),
      categoryLabel: getStyleProp(styleOverrides, 'categoryLabel', currentGraph.config?.category || ''),
      valueLabel: getStyleProp(styleOverrides, 'valueLabel', currentGraph.config?.value || ''),
      titleFontSize: getStyleProp(styleOverrides, 'titleFontSize', 14),
      axisFontSize: getStyleProp(styleOverrides, 'axisFontSize', 12),
      tickFontSize: getStyleProp(styleOverrides, 'tickFontSize', 10),
      titleFontWeight: getStyleProp(styleOverrides, 'titleFontWeight', 'bold'),
      axisFontWeight: getStyleProp(styleOverrides, 'axisFontWeight', 'normal'),
      selectedPalette: getStyleProp(styleOverrides, 'selectedPalette', 'scisketch'),
      singleColor: (() => {
        if (!isFlatBarChart(currentGraph)) return null;
        const saved = Array.isArray(styleOverrides.colors) ? styleOverrides.colors : [];
        if (saved.length === 1) return saved[0];
        if (saved.length > 1) return null;   // an explicit multi-colour palette was chosen: keep it
        const palette = PALETTES.find(p => p.id === getStyleProp(styleOverrides, 'selectedPalette', 'scisketch')) || PALETTES[0];
        return palette.colors[0];            // never styled: one colour is the default for a one-series bar chart
      })(),
      bgColor: getStyleProp(styleOverrides, 'bgColor', 'transparent'),
      gridColor: getStyleProp(styleOverrides, 'gridColor', '#dddddd'),
      showGrid: getStyleProp(styleOverrides, 'showGrid', true),
      legendPosition: getStyleProp(styleOverrides, 'legendPosition', defaultLegendPos),
      textColor: getStyleProp(styleOverrides, 'textColor', '#222222'),
      fontFamily: getStyleProp(styleOverrides, 'fontFamily', 'sans-serif'),
      fontStyle: getStyleProp(styleOverrides, 'fontStyle', 'normal'),
    }));
    setSaved(false);
  }, [currentGraph]);

  const selectedPaletteColors =
    PALETTES.find(p => p.id === style.selectedPalette)?.colors || PALETTES[0].colors;

  const stateRef = useRef({ style, onRegenerate });
  useEffect(() => {
    stateRef.current = { style, onRegenerate };
  }, [style, onRegenerate]);

  const debounceTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const performRegenerate = async (latestStyle) => {
    if (!stateRef.current.onRegenerate) return;
    setIsSaving(true);
    const paletteColors = PALETTES.find(p => p.id === latestStyle.selectedPalette)?.colors || PALETTES[0].colors;
    const colors = latestStyle.singleColor ? [latestStyle.singleColor] : paletteColors;
    const styleOverrides = {
      ...latestStyle,
      colors,
    };
    try {
      await stateRef.current.onRegenerate(styleOverrides);
    } catch (err) {
      console.error("Auto-regeneration failed:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const triggerAutoRegenerate = (latestStyle, delay) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (delay === 0) {
      performRegenerate(latestStyle);
    } else {
      debounceTimerRef.current = setTimeout(() => {
        performRegenerate(stateRef.current.style);
      }, delay);
    }
  };

  const update = (key, val) => {
    const nextStyle = { ...style, [key]: val };
    setStyle(nextStyle);
    setSaved(false);

    let delay = 0;
    if (['title', 'xLabel', 'yLabel', 'categoryLabel', 'valueLabel'].includes(key)) {
      delay = 1000; // 1000ms debounce for text typing
    } else if (['titleFontSize', 'axisFontSize', 'tickFontSize'].includes(key)) {
      delay = 100; // 100ms debounce for slider steps
    } else if (['textColor', 'bgColor', 'gridColor', 'singleColor'].includes(key)) {
      delay = 300; // 300ms debounce for color picker dragging
    }

    triggerAutoRegenerate(nextStyle, delay);
  };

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
          width: '100%',
        }}>
          <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14" style={{ color: T.textMuted }}>
            <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/>
          </svg>
          {t('graph.editPanel.title')}
          {isSaving && (
            <span style={{
              fontSize: 11,
              fontWeight: 500,
              color: T.accent,
              background: '#E8F5EF',
              padding: '2px 6px',
              borderRadius: 4,
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}>
              <span className="animate-pulse" style={{ width: 6, height: 6, borderRadius: '50%', background: T.accent }} />
              {t('graph.editPanel.updating')}
            </span>
          )}
        </h3>
        <p style={{ margin: '3px 0 0', fontSize: 12, color: T.textMuted }}>
          {currentGraph.name} · {currentGraph.type?.replace(/_/g, ' ')}
        </p>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }} className="custom-dropdown-scrollbar">
        <AccordionSection title={t('graph.editPanel.section.textLabels')} id="text" activeId={activeSection} setActiveId={setActiveSection}>
          <Label>{t('graph.editPanel.chartTitle')}</Label>
          <TextInput
            value={style.title}
            onChange={v => update('title', v)}
            placeholder={t('graph.editPanel.chartTitlePlaceholder')}
          />

          {['pie', 'donut'].includes(currentGraph.type) ? (
            <>
              <Label>{t('graph.editPanel.categoryLabel')}</Label>
              <TextInput
                value={style.categoryLabel}
                onChange={v => update('categoryLabel', v)}
                placeholder={currentGraph.config?.category || t('graph.editPanel.categoryFallback')}
              />

              <Label>{t('graph.editPanel.valueLabel')}</Label>
              <TextInput
                value={style.valueLabel}
                onChange={v => update('valueLabel', v)}
                placeholder={currentGraph.config?.value || t('graph.editPanel.valueFallback')}
              />
            </>
          ) : (
            <>
              <Label>{t('graph.editPanel.xAxisLabel')}</Label>
              <TextInput
                value={style.xLabel}
                onChange={v => update('xLabel', v)}
                placeholder={currentGraph.config?.xAxis || t('graph.editPanel.xAxisFallback')}
              />

              <Label>{t('graph.editPanel.yAxisLabel')}</Label>
              <TextInput
                value={style.yLabel}
                onChange={v => update('yLabel', v)}
                placeholder={currentGraph.config?.yAxis || t('graph.editPanel.yAxisFallback')}
              />
            </>
          )}
        </AccordionSection>

        <AccordionSection title={t('graph.editPanel.section.fontsStyle')} id="fonts_style" activeId={activeSection} setActiveId={setActiveSection}>
          {/* Font Family Selection */}
          <SelectInput
            label={t('graph.editPanel.fontFamily')}
            value={style.fontFamily}
            onChange={v => update('fontFamily', v)}
            options={[
              { value: 'sans-serif', label: t('graph.editPanel.sansSerifDefault') },
              { value: 'serif', label: t('graph.editPanel.serif') },
              { value: 'monospace', label: t('graph.editPanel.monospace') },
              { value: 'DejaVu Sans', label: 'DejaVu Sans' },
              { value: 'Roboto', label: 'Roboto' },
              { value: 'Source Code Pro', label: 'Source Code Pro' },
              { value: 'Helvetica', label: 'Helvetica' },
            ]}
          />

          {/* Font Style Selection */}
          <SelectInput
            label={t('graph.editPanel.fontItalicStyle')}
            value={style.fontStyle}
            onChange={v => update('fontStyle', v)}
            options={[
              { value: 'normal', label: t('graph.editPanel.normalUpright') },
              { value: 'italic', label: t('graph.editPanel.italic') },
            ]}
          />

          {/* Font Color Selection */}
          <div style={{ marginBottom: 16 }}>
            <Label>{t('graph.editPanel.fontColor')}</Label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ColorPickerWrapper
                color={style.textColor}
                onChange={val => update('textColor', val)}
              />
              <span style={{ fontSize: 13, color: T.textMuted, fontFamily: T.font, fontWeight: 500 }}>{style.textColor}</span>
            </div>
          </div>

          <div style={{ borderTop: `1px dashed ${T.border}`, margin: '14px 0' }} />

          {/* Sizes and weights subheaders */}
          <NumberInput
            label={t('graph.editPanel.titleFontSize')}
            value={style.titleFontSize}
            onChange={v => update('titleFontSize', v)}
            min={8} max={24} unit="pt"
          />
          <SelectInput
            label={t('graph.editPanel.titleFontWeight')}
            value={style.titleFontWeight}
            onChange={v => update('titleFontWeight', v)}
            options={[
              { value: 'normal', label: t('graph.editPanel.normal') },
              { value: 'bold', label: t('graph.editPanel.bold') },
            ]}
          />

          <div style={{ borderTop: `1px dashed ${T.border}`, margin: '14px 0' }} />

          <NumberInput
            label={t('graph.editPanel.axisLabelFontSize')}
            value={style.axisFontSize}
            onChange={v => update('axisFontSize', v)}
            min={7} max={20} unit="pt"
          />
          <SelectInput
            label={t('graph.editPanel.axisLabelWeight')}
            value={style.axisFontWeight}
            onChange={v => update('axisFontWeight', v)}
            options={[
              { value: 'normal', label: t('graph.editPanel.normal') },
              { value: 'bold', label: t('graph.editPanel.bold') },
            ]}
          />

          <div style={{ borderTop: `1px dashed ${T.border}`, margin: '14px 0' }} />

          <NumberInput
            label={t('graph.editPanel.tickLabelFontSize')}
            value={style.tickFontSize}
            onChange={v => update('tickFontSize', v)}
            min={6} max={18} unit="pt"
          />
        </AccordionSection>

        <AccordionSection title={t('graph.editPanel.section.colorPalette')} id="colors" activeId={activeSection} setActiveId={setActiveSection}>
          {isFlatBarChart(currentGraph) && (
            <div style={{ marginBottom: 14 }}>
              <SelectInput
                label={t('graph.editPanel.barColorMode')}
                value={style.singleColor ? 'single' : 'byCategory'}
                onChange={mode => update('singleColor', mode === 'single' ? selectedPaletteColors[0] : null)}
                options={[
                  { value: 'single', label: t('graph.editPanel.barColorSingle') },
                  { value: 'byCategory', label: t('graph.editPanel.barColorByCategory') },
                ]}
              />
              {style.singleColor && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <ColorPickerWrapper color={style.singleColor} onChange={val => update('singleColor', val)} />
                  <span style={{ fontSize: 13, color: T.textMuted, fontFamily: T.font, fontWeight: 500 }}>{t('graph.editPanel.barColor')}: {style.singleColor}</span>
                </div>
              )}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginBottom: 10 }}>
            {PALETTES.map(p => {
              const isActive = style.selectedPalette === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    // in one-colour mode the bars take the new palette's first colour
                    const next = { ...style, selectedPalette: p.id, singleColor: style.singleColor ? p.colors[0] : null };
                    setStyle(next);
                    setSaved(false);
                    triggerAutoRegenerate(next, 0);
                  }}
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
                    {t(p.labelKey)}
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

        <AccordionSection title={t('graph.editPanel.section.legend')} id="legend" activeId={activeSection} setActiveId={setActiveSection}>
          {(() => {
            const getLegendMode = (pos) => {
              if (pos === 'none') return 'none';
              if (pos && pos.startsWith('outside_')) return 'outside';
              return 'inside';
            };

            const currentMode = getLegendMode(style.legendPosition);

            const handleModeChange = (mode) => {
              if (mode === 'none') {
                update('legendPosition', 'none');
              } else if (mode === 'inside') {
                update('legendPosition', 'best');
              } else if (mode === 'outside') {
                update('legendPosition', 'outside_center_right');
              }
            };

            const insideGrid = [
              ['inside_top_left', 'inside_top_center', 'inside_top_right'],
              ['inside_center_left', 'inside_center', 'inside_center_right'],
              ['inside_bottom_left', 'inside_bottom_center', 'inside_bottom_right']
            ];

            const outsideGrid = [
              ['outside_top_left', 'outside_top_center', 'outside_top_right'],
              ['outside_center_left', 'plot_area', 'outside_center_right'],
              ['outside_bottom_left', 'outside_bottom_center', 'outside_bottom_right']
            ];

            return (
              <>
                {/* Mode Selector */}
                <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
                  {[
                    { value: 'none', label: t('graph.editPanel.hide') },
                    { value: 'inside', label: t('graph.editPanel.inside') },
                    { value: 'outside', label: t('graph.editPanel.outside') }
                  ].map(m => {
                    const isSel = currentMode === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => handleModeChange(m.value)}
                        style={{
                          flex: 1,
                          padding: '7px 10px',
                          borderRadius: 6,
                          fontSize: 12.5,
                          fontWeight: isSel ? 600 : 500,
                          fontFamily: T.font,
                          background: isSel ? T.surface : T.inputBg,
                          color: isSel ? T.accent : T.textMuted,
                          border: isSel ? `1.5px solid ${T.accent}` : `1px solid ${T.border}`,
                          cursor: 'pointer',
                          textAlign: 'center',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {/* Alignment Grid Control */}
                {currentMode !== 'none' && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '10px 0 5px' }}>
                    <div style={{ alignSelf: 'stretch', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <Label>{t('graph.editPanel.alignmentPosition')}</Label>

                      {currentMode === 'inside' && (
                        <button
                          type="button"
                          onClick={() => update('legendPosition', 'best')}
                          style={{
                            padding: '3px 10px',
                            borderRadius: 12,
                            fontSize: 11,
                            fontFamily: T.font,
                            fontWeight: style.legendPosition === 'best' ? 600 : 500,
                            cursor: 'pointer',
                            background: style.legendPosition === 'best' ? T.surface : T.inputBg,
                            color: style.legendPosition === 'best' ? T.accent : T.textMuted,
                            border: style.legendPosition === 'best' ? `1px solid ${T.accent}` : `1px solid ${T.border}`,
                            transition: 'all 0.12s',
                          }}
                        >
                          {t('graph.editPanel.autoBest')}
                        </button>
                      )}
                    </div>

                    {/* 3x3 Grid */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 44px)',
                      gridTemplateRows: 'repeat(3, 44px)',
                      gap: 6,
                      padding: 8,
                      background: '#F9FAFB',
                      border: `1px solid ${T.border}`,
                      borderRadius: 8,
                    }}>
                      {(currentMode === 'inside' ? insideGrid : outsideGrid).map((row, rIdx) => 
                        row.map((pos, cIdx) => {
                          if (pos === 'plot_area') {
                            return (
                              <div
                                key="plot_area"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  background: '#EFF1E9',
                                  border: '1px dashed #A3B899',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  color: '#2D4A3E',
                                  fontWeight: 700,
                                  userSelect: 'none',
                                }}
                              >
                                {t('graph.editPanel.plot')}
                              </div>
                            );
                          }

                          const isSelected = style.legendPosition === pos;
                          return (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => update('legendPosition', pos)}
                              title={pos.replace(/_/g, ' ')}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                background: isSelected ? T.accent : '#FFFFFF',
                                border: isSelected ? `1.5px solid ${T.accent}` : `1px solid ${T.border}`,
                                borderRadius: 4,
                                cursor: 'pointer',
                                transition: 'all 0.12s',
                                outline: 'none',
                              }}
                            >
                              <div style={{
                                width: isSelected ? 8 : 6,
                                height: isSelected ? 8 : 6,
                                borderRadius: '50%',
                                background: isSelected ? '#FFFFFF' : '#D1D5DB',
                              }} />
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </AccordionSection>

        <AccordionSection title={t('graph.editPanel.section.backgroundGrid')} id="grid" activeId={activeSection} setActiveId={setActiveSection}>
          <div style={{ marginBottom: 14 }}>
            <Label>{t('graph.editPanel.background')}</Label>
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
                    {mode === 'transparent' ? t('graph.editPanel.noneTransparent') : t('graph.editPanel.color')}
                  </button>
                );
              })}
            </div>
            {style.bgColor !== 'transparent' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <ColorPickerWrapper
                  color={style.bgColor}
                  onChange={val => update('bgColor', val)}
                  showTransparentOption={true}
                />
                <span style={{ fontSize: 13, color: T.textMuted, fontFamily: T.font }}>{style.bgColor}</span>
              </div>
            )}
          </div>

          <div style={{ marginBottom: 10 }}>
            <Label>{t('graph.editPanel.grid')}</Label>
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
                    {mode === 'none' ? t('graph.editPanel.none') : t('graph.editPanel.color')}
                  </button>
                );
              })}
            </div>
            {style.showGrid && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <ColorPickerWrapper
                  color={style.gridColor}
                  onChange={val => update('gridColor', val)}
                />
                <span style={{ fontSize: 13, color: T.textMuted, fontFamily: T.font }}>{style.gridColor}</span>
              </div>
            )}
          </div>
        </AccordionSection>
      </div>


    </div>
  );
};

export default GraphEditPanel;
