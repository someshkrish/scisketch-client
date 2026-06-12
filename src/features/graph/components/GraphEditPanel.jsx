import React, { useState, useEffect, useRef } from 'react';
import { CustomDropdown, ColorPickerMenu, RangeSlider } from '@/components/ui';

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
  <div style={{ marginBottom: 12 }}>
    {label && <Label>{label}</Label>}
    <CustomDropdown
      options={options}
      value={value}
      onChange={onChange}
      placeholder="Select..."
    />
  </div>
);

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
    legendPosition: 'best',
    textColor: '#222222',
    fontFamily: 'sans-serif',
    fontStyle: 'normal',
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
    const defaultLegendPos = (currentGraph.type === 'pie' || currentGraph.type === 'donut') ? 'none' : 'best';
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
      legendPosition: getStyleProp(styleOverrides, 'legendPosition', 'legend_position', defaultLegendPos),
      textColor: getStyleProp(styleOverrides, 'textColor', 'text_color', '#222222'),
      fontFamily: getStyleProp(styleOverrides, 'fontFamily', 'font_family', 'sans-serif'),
      fontStyle: getStyleProp(styleOverrides, 'fontStyle', 'font_style', 'normal'),
    }));
    setSaved(false);
  }, [currentGraph]);

  const selectedPaletteColors =
    PALETTES.find(p => p.id === style.selectedPalette)?.colors || PALETTES[0].colors;

  const stateRef = useRef({ style, dataConfig, onRegenerate });
  useEffect(() => {
    stateRef.current = { style, dataConfig, onRegenerate };
  }, [style, dataConfig, onRegenerate]);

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
    const colors = PALETTES.find(p => p.id === latestStyle.selectedPalette)?.colors || PALETTES[0].colors;
    const styleOverrides = {
      ...latestStyle,
      colors,
    };
    try {
      await stateRef.current.onRegenerate({ ...styleOverrides, configOverrides: stateRef.current.dataConfig });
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
    if (['title', 'xLabel', 'yLabel'].includes(key)) {
      delay = 1000; // 1000ms debounce for text typing
    } else if (['titleFontSize', 'axisFontSize', 'tickFontSize'].includes(key)) {
      delay = 100; // 100ms debounce for slider steps
    } else if (['textColor', 'bgColor', 'gridColor'].includes(key)) {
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
          Edit Graph Style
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
              Updating...
            </span>
          )}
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

        <AccordionSection title="Fonts Style" id="fonts_style" activeId={activeSection} setActiveId={setActiveSection}>
          {/* Font Family Selection */}
          <SelectInput
            label="Font Family"
            value={style.fontFamily}
            onChange={v => update('fontFamily', v)}
            options={[
              { value: 'sans-serif', label: 'Sans-Serif (Default)' },
              { value: 'serif', label: 'Serif' },
              { value: 'monospace', label: 'Monospace' },
              { value: 'DejaVu Sans', label: 'DejaVu Sans' },
              { value: 'Roboto', label: 'Roboto' },
              { value: 'Source Code Pro', label: 'Source Code Pro' },
              { value: 'Helvetica', label: 'Helvetica' },
            ]}
          />

          {/* Font Style Selection */}
          <SelectInput
            label="Font Italic style"
            value={style.fontStyle}
            onChange={v => update('fontStyle', v)}
            options={[
              { value: 'normal', label: 'Normal / Upright' },
              { value: 'italic', label: 'Italic' },
            ]}
          />

          {/* Font Color Selection */}
          <div style={{ marginBottom: 16 }}>
            <Label>Font Color</Label>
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
            label="Title font size"
            value={style.titleFontSize}
            onChange={v => update('titleFontSize', v)}
            min={8} max={24} unit="pt"
          />
          <SelectInput
            label="Title font weight"
            value={style.titleFontWeight}
            onChange={v => update('titleFontWeight', v)}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'bold', label: 'Bold' },
            ]}
          />

          <div style={{ borderTop: `1px dashed ${T.border}`, margin: '14px 0' }} />

          <NumberInput
            label="Axis label font size"
            value={style.axisFontSize}
            onChange={v => update('axisFontSize', v)}
            min={7} max={20} unit="pt"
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

          <div style={{ borderTop: `1px dashed ${T.border}`, margin: '14px 0' }} />

          <NumberInput
            label="Tick label font size"
            value={style.tickFontSize}
            onChange={v => update('tickFontSize', v)}
            min={6} max={18} unit="pt"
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

        <AccordionSection title="Legend" id="legend" activeId={activeSection} setActiveId={setActiveSection}>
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
                    { value: 'none', label: 'Hide' },
                    { value: 'inside', label: 'Inside' },
                    { value: 'outside', label: 'Outside' }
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
                      <Label>Alignment Position</Label>
                      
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
                          Auto / Best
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
                                Plot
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
