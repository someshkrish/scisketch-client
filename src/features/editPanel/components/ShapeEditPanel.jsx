import { useState } from "react";
import { Palette } from "lucide-react";
import { NumSpinnerSlider, CustomDropdown, PaletteSwatches } from "@/components/ui";
import SharedHeader from "./SharedHeader";
import ResetConfirmDialog from "./ResetConfirmDialog";
import { useI18n } from "@/features/i18n";

const PRESETS = [
  { fill: "#c8c8e8", stroke: "#a0a0c8" },
  { fill: "#d8c8e8", stroke: "#b0a0c8" },
  { fill: "#a0a0c0", stroke: "#8080a0" },
  { fill: "#e8d0c0", stroke: "#c8b0a0" },
  { fill: "#e8c8c8", stroke: "#c8a0a0" },
  { fill: "#e8d8b0", stroke: "#c8b890" },
  { fill: "#e8c870", stroke: "#c8a850" },
  { fill: "#b8d890", stroke: "#98b870" },
  { fill: "#a0c870", stroke: "#80a850" },
  { fill: "#b0d8b0", stroke: "#90b890" },
  { fill: "#90c8c0", stroke: "#70a8a0" },
  { fill: "#a0c8d8", stroke: "#80a8b8" },
];

const DEFAULT_SHAPE = {
  opacity: 1,
  fill: "#c8c8e8",
  stroke: "#a0a0c8",
  strokeWidth: 2,
  dash: [],
};

// ── Design-system primitives ─────────────────────────────────────────────────

const sectionCardStyle = {
  borderRadius: 12,
  background: "#F8FAFC",
  border: "1px solid #F1F5F9",
  marginBottom: 6,
  overflow: "hidden",
};

const sectionHeaderStyle = {
  height: 34,
  padding: "0 10px",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  cursor: "pointer",
  userSelect: "none",
};

const sectionLabelStyle = {
  fontSize: 11,
  fontWeight: 620,
  letterSpacing: ".05em",
  textTransform: "uppercase",
  color: "#64748B",
};

// Chevron svg
const Chevron = ({ open }) => (
  <svg
    width="13" height="13" viewBox="0 0 24 24"
    fill="none" stroke="#94A3B8" strokeWidth="2.2"
    strokeLinecap="round" strokeLinejoin="round"
    style={{ transform: open ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform 0.2s" }}
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);

const SectionCard = ({ title, isOpen, onToggle, children }) => (
  <div style={sectionCardStyle}>
    <div style={sectionHeaderStyle} onClick={onToggle}>
      <span style={sectionLabelStyle}>{title}</span>
      <Chevron open={isOpen} />
    </div>
    {isOpen && (
      <div style={{ padding: "2px 10px 10px", display: "flex", flexDirection: "column", gap: 6 }}>
        {children}
      </div>
    )}
  </div>
);

// Small pill input for shadow X/Y/B
const MiniInput = ({ label, value, onChange }) => (
  <div style={{
    height: 30,
    display: "flex", alignItems: "center", gap: 5,
    padding: "0 8px",
    background: "#FFFFFF",
    border: "1px solid #E2E8F0",
    borderRadius: 9,
  }}>
    <span style={{ fontSize: 10.5, color: "#94A3B8" }}>{label}</span>
    <input
      type="number"
      value={value}
      onChange={e => onChange(Number(e.target.value))}
      style={{
        flex: 1, border: "none", outline: "none",
        background: "transparent", fontSize: 12,
        fontVariantNumeric: "tabular-nums", color: "#0F172A", minWidth: 0,
      }}
    />
  </div>
);

// Segment pill (Solid / Dashed / Dotted etc.)
const SegmentPill = ({ options, value, onChange }) => {
  const { t } = useI18n();
  return (
  <div style={{
    display: "flex", alignItems: "center", gap: 2, padding: 2,
    background: "#F1F5F9", borderRadius: 9,
  }}>
    {options.map(opt => {
      const active = opt.value === value;
      return (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          style={{
            flex: 1, height: 26, border: "none",
            background: active ? "#FFFFFF" : "transparent",
            borderRadius: 7,
            fontSize: 11.5, fontWeight: active ? 560 : 530,
            color: active ? "#0F172A" : "#64748B",
            cursor: "pointer",
            boxShadow: active ? "0 1px 3px rgba(15,23,42,.08)" : "none",
            transition: "background 0.15s ease",
          }}
          onMouseEnter={e => { if (!active) { e.currentTarget.style.background = "#FFFFFF"; e.currentTarget.style.color = "#0F172A"; } }}
          onMouseLeave={e => { if (!active) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#64748B"; } }}
        >
          {t(opt.labelKey)}
        </button>
      );
    })}
  </div>
  );
};

// Color row: swatch + hex + value label, plus an optional palette v2 swatch grid
const ColorRow = ({ color, onChange, label, opacity, palette = true }) => {
  const { t } = useI18n();
  const [showPalette, setShowPalette] = useState(false);
  return (
  <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 0 }}>
  <div style={{
    height: 30,
    display: "flex", alignItems: "center", gap: 8,
    padding: "0 9px",
    background: "#FFFFFF",
    border: "1px solid #E2E8F0",
    borderRadius: 9,
  }}>
    <label style={{ display: "flex", alignItems: "center", cursor: "pointer" }}>
      <input
        type="color"
        value={color}
        onChange={e => onChange(e.target.value)}
        style={{ width: 0, height: 0, opacity: 0, position: "absolute" }}
      />
      <div style={{
        width: 16, height: 16, borderRadius: 5,
        background: color,
        border: "1px solid rgba(15,23,42,.12)",
        flexShrink: 0,
      }} />
    </label>
    <input
      value={color.replace('#', '')}
      onChange={e => onChange('#' + e.target.value.replace('#', ''))}
      style={{
        flex: 1, minWidth: 0, border: "none", outline: "none",
        background: "transparent", fontSize: 12,
        fontVariantNumeric: "tabular-nums", color: "#0F172A",
      }}
    />
    {opacity != null && (
      <span style={{ fontSize: 11.5, color: "#64748B", fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
        {opacity}
      </span>
    )}
    {label != null && !opacity && (
      <span style={{ fontSize: 11.5, color: "#64748B", flexShrink: 0 }}>{label}</span>
    )}
    {palette && (
      <button
        type="button"
        onClick={() => setShowPalette(v => !v)}
        title={t('palette.toggle')}
        aria-label={t('palette.toggle')}
        aria-pressed={showPalette}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          width: 20, height: 20, border: "none", borderRadius: 5, padding: 0, flexShrink: 0,
          background: showPalette ? "#E2E8F0" : "transparent",
          color: "#64748B", cursor: "pointer",
        }}
      >
        <Palette size={13} />
      </button>
    )}
  </div>
  {palette && showPalette && <PaletteSwatches value={color} onPick={onChange} />}
  </div>
  );
};

// Custom opacity slider
const OpacitySlider = ({ value, onChange }) => {
  const { t } = useI18n();
  const pct = Math.round(value * 100);
  return (
    <div style={{
      borderRadius: 12,
      background: "#F8FAFC",
      border: "1px solid #F1F5F9",
      marginBottom: 6,
      padding: 10,
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 9 }}>
        <span style={sectionLabelStyle}>{t('editPanel.shapePanel.opacity')}</span>
        <span style={{ fontSize: 11.5, fontWeight: 560, fontVariantNumeric: "tabular-nums" }}>{pct}%</span>
      </div>
      <div style={{ position: "relative", height: 13, display: "flex", alignItems: "center" }}>
        <div style={{ position: "absolute", left: 0, right: 0, height: 3, borderRadius: 2, background: "#E2E8F0" }} />
        <div style={{ position: "absolute", left: 0, width: `${pct}%`, height: 3, borderRadius: 2, background: "#2563EB" }} />
        <input
          type="range"
          min={0} max={100}
          value={pct}
          onChange={e => onChange(Number(e.target.value) / 100)}
          style={{
            position: "absolute", left: 0, right: 0, width: "100%",
            opacity: 0, height: 13, cursor: "pointer", margin: 0,
          }}
        />
        <div style={{
          position: "absolute",
          left: `${pct}%`,
          width: 13, height: 13,
          marginLeft: -6.5,
          borderRadius: "50%",
          background: "#FFFFFF",
          border: "1.5px solid #2563EB",
          boxShadow: "0 1px 4px rgba(15,23,42,.16)",
          pointerEvents: "none",
        }} />
      </div>
    </div>
  );
};

// Blend mode row: label + dropdown. Values are Konva/canvas globalCompositeOperation
// strings directly -- no translation layer needed between panel and renderer.
const BLEND_MODES = [
  { key: "normal", value: "source-over" },
  { key: "multiply", value: "multiply" },
  { key: "screen", value: "screen" },
  { key: "overlay", value: "overlay" },
  { key: "darken", value: "darken" },
  { key: "lighten", value: "lighten" },
  { key: "colorDodge", value: "color-dodge" },
  { key: "colorBurn", value: "color-burn" },
  { key: "hardLight", value: "hard-light" },
  { key: "softLight", value: "soft-light" },
  { key: "difference", value: "difference" },
  { key: "exclusion", value: "exclusion" },
  { key: "hue", value: "hue" },
  { key: "saturation", value: "saturation" },
  { key: "color", value: "color" },
  { key: "luminosity", value: "luminosity" },
];

const BlendModeRow = ({ value, onChange }) => {
  const { t } = useI18n();
  return (
  <div style={{
    borderRadius: 12,
    background: "#F8FAFC",
    border: "1px solid #F1F5F9",
    marginBottom: 6,
    padding: 10,
    display: "flex", alignItems: "center", justifyContent: "space-between",
  }}>
    <span style={sectionLabelStyle}>{t('editPanel.shapePanel.blendMode')}</span>
    <div style={{ width: 132 }}>
      <CustomDropdown
        options={BLEND_MODES.map(m => ({ value: m.value, label: t(`editPanel.shapePanel.blendModes.${m.key}`) }))}
        value={value || "source-over"}
        onChange={onChange}
        itemClassName="text-xs"
        menuWidth={160}
        menuAlign="end"
        direction="up"
        buttonClassName="!h-7 !text-xs !border-[#E2E8F0] !rounded-[7px] !bg-white !text-[#0F172A]"
      />
    </div>
  </div>
  );
};

// Toggle switch
const Toggle = ({ checked, onChange }) => (
  <div
    onClick={() => onChange(!checked)}
    style={{
      width: 30, height: 18, borderRadius: 10,
      background: checked ? "#2563EB" : "#E2E8F0",
      position: "relative", cursor: "pointer",
      transition: "background 0.2s ease",
      flexShrink: 0,
    }}
  >
    <div style={{
      position: "absolute",
      top: 2,
      left: checked ? 14 : 2,
      width: 14, height: 14,
      borderRadius: "50%",
      background: "#FFFFFF",
      boxShadow: "0 1px 3px rgba(15,23,42,.2)",
      transition: "left 0.2s ease",
    }} />
  </div>
);

// ── Main component ───────────────────────────────────────────────────────────

const ShapeEditPanel = ({
  element = {},
  sceneGraph,
  updateTransform,
  updateProperties,
  onArrange,
  onFlip,
  onDelete,
  onDuplicate,
  onClose,
  isPinned,
  onTogglePin,
}) => {
  const { t } = useI18n();
  const [showMorePresets, setShowMorePresets] = useState(false);
  const visiblePresets = showMorePresets ? PRESETS : PRESETS.slice(0, 12);

  const [sections, setSections] = useState({
    presets: true,
    appearance: true,
    stroke: true,
    opacity: true,
    radius: true,
    effects: false,
  });

  const toggleSection = (key) => setSections(s => ({ ...s, [key]: !s[key] }));

  const [confirmReset, setConfirmReset] = useState(false);
  const resetAll = () => setConfirmReset(true);
  const doReset = () => {
    setConfirmReset(false);
    updateProperties(element.id, { ...DEFAULT_SHAPE });
  };

  const isGradient = element.fill?.toString().startsWith("url(");
  const fillType = isGradient ? "gradient" : (element.fill === "transparent" ? "none" : "solid");

  const opacity = element.opacity ?? 1;
  const fill = element.fill || "#c8c8e8";
  const stroke = element.stroke || "#a0a0c8";
  const strokeWidth = element.strokeWidth ?? 2;
  const dropShadow = element.dropShadow || { enabled: false, x: 0, y: 2, blur: 8, spread: 0, color: "#000000", opacity: 0.2 };
  const innerShadow = element.innerShadow || { enabled: false, x: 0, y: 0, blur: 10, color: "#000000", opacity: 0.2 };
  const glowEffect = element.glowEffect || { enabled: false, blur: 10, color: "#4f9eff", opacity: 0.6 };
  const dashInfo = element.dash || [];

  const dashValue =
    dashInfo.join(',') === [8, 8].join(',') ? 'Dashed' :
    dashInfo.join(',') === [2, 6].join(',') ? 'Dotted' :
    'Solid';

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "#FFFFFF", color: "#0F172A", fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif", fontSize: 13 }}>
      <SharedHeader
        element={element}
        sceneGraph={sceneGraph}
        updateTransform={updateTransform}
        updateProperties={updateProperties}
        onArrange={onArrange}
        onFlip={onFlip}
        onDelete={onDelete}
        onDuplicate={onDuplicate}
        onClose={onClose}
        isPinned={isPinned}
        onTogglePin={onTogglePin}
        onReset={resetAll}
      />

      <div style={{ flex: 1, overflowY: "auto", padding: 8 }}>

        {/* ── Style Presets ── */}
        <div style={sectionCardStyle}>
          <div style={sectionHeaderStyle} onClick={() => toggleSection("presets")}>
            <span style={sectionLabelStyle}>{t('editPanel.linePanel.stylePresets')}</span>
            <Chevron open={sections.presets} />
          </div>
          {sections.presets && (
            <div style={{ padding: "2px 10px 10px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 6, marginBottom: 6 }}>
                {visiblePresets.map((preset, i) => (
                  <button
                    key={i}
                    onClick={() => updateProperties(element.id, { fill: preset.fill, stroke: preset.stroke })}
                    style={{
                      aspectRatio: "1",
                      borderRadius: 8,
                      border: `2px solid ${fill === preset.fill ? "#2563EB" : preset.stroke}`,
                      background: preset.fill,
                      boxShadow: fill === preset.fill ? "0 0 0 3px #DBEAFE" : "none",
                      cursor: "pointer",
                      transition: "transform 0.15s, box-shadow 0.15s",
                      fontSize: 9,
                      color: "#555",
                      fontWeight: 500,
                    }}
                    onMouseEnter={e => { e.currentTarget.style.transform = "scale(1.08)"; }}
                    onMouseLeave={e => { e.currentTarget.style.transform = "scale(1)"; }}
                  >
                    Aa
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowMorePresets(!showMorePresets)}
                style={{ fontSize: 11, color: "#2563EB", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                {showMorePresets ? t('editPanel.linePanel.seeLess') : t('editPanel.linePanel.seeMore')}
              </button>
            </div>
          )}
        </div>

        {/* ── Appearance (Fill + Stroke style) ── */}
        <SectionCard title={t('editPanel.shapePanel.appearance')} isOpen={sections.appearance} onToggle={() => toggleSection("appearance")}>
          {/* Fill type selector */}
          <SegmentPill
            options={[
              { labelKey: "editPanel.shapePanel.fillNone", value: "none" },
              { labelKey: "editPanel.shapePanel.fillSolid", value: "solid" },
              { labelKey: "editPanel.shapePanel.fillLinear", value: "linear" },
              { labelKey: "editPanel.shapePanel.fillRadial", value: "radial" },
            ]}
            value={
              fill === "transparent" ? "none" :
              isGradient ? (element.fillConfig?.type || "linear") :
              "solid"
            }
            onChange={(type) => {
              if (type === "none") updateProperties(element.id, { fill: "transparent" });
              else if (type === "solid") updateProperties(element.id, { fill: "#c8c8e8", fillConfig: null });
              else updateProperties(element.id, {
                fill: "url(#dynamic-grad)",
                fillConfig: { type, angle: 90, stops: [{ offset: 0, color: "#ffffff" }, { offset: 1, color: "#000000" }] }
              });
            }}
          />

          {/* Solid fill color */}
          {fillType === "solid" && fill !== "transparent" && (
            <ColorRow
              color={fill}
              onChange={c => updateProperties(element.id, { fill: c })}
              opacity="100%"
            />
          )}

          {/* Gradient fill */}
          {fillType === "gradient" && element.fillConfig && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ height: 4, borderRadius: 2, border: "1px solid #E2E8F0", background: `linear-gradient(to right, ${element.fillConfig.stops[0].color}, ${element.fillConfig.stops[1].color})` }} />
              <div style={{ display: "flex", gap: 6 }}>
                <ColorRow palette={false} color={element.fillConfig.stops[0].color} onChange={c => {
                  const newStops = [...element.fillConfig.stops]; newStops[0] = { ...newStops[0], color: c };
                  updateProperties(element.id, { fillConfig: { ...element.fillConfig, stops: newStops } });
                }} />
                <ColorRow palette={false} color={element.fillConfig.stops[1].color} onChange={c => {
                  const newStops = [...element.fillConfig.stops]; newStops[1] = { ...newStops[1], color: c };
                  updateProperties(element.id, { fillConfig: { ...element.fillConfig, stops: newStops } });
                }} />
              </div>
            </div>
          )}

          {/* Stroke color */}
          <ColorRow
            color={stroke}
            onChange={c => updateProperties(element.id, { stroke: c })}
            label={`${strokeWidth}px`}
          />

          {/* Stroke style */}
          <SegmentPill
            options={[
              { labelKey: "editPanel.shapePanel.dashSolid", value: "Solid" },
              { labelKey: "editPanel.linePanel.dashDashed", value: "Dashed" },
              { labelKey: "editPanel.linePanel.dashDotted", value: "Dotted" },
            ]}
            value={dashValue}
            onChange={v => {
              const map = { Solid: [], Dashed: [8, 8], Dotted: [2, 6] };
              updateProperties(element.id, { dash: map[v] });
            }}
          />

          {/* Stroke width */}
          <NumSpinnerSlider
            label={t('editPanel.shapePanel.strokeWidth')}
            value={strokeWidth}
            min={0} max={20}
            onChange={v => updateProperties(element.id, { strokeWidth: v })}
          />

          {/* Stroke position -- only rect/circle implement true inside/outside offset
              (by shrinking/growing width/height, an approximation that only makes sense
              for those two types). True inside/outside on a star or an arbitrary path is
              an offset-curve geometry problem that belongs to Phase 8, not here -- so the
              control is hidden rather than shown and silently doing nothing. See handoff.md,
              Phase 7 build spec. */}
          {["rect", "rectangle", "circle", "ellipse"].includes(element.type) && (
            <SegmentPill
              options={[
                { labelKey: "editPanel.shapePanel.strokeInside", value: "inside" },
                { labelKey: "editPanel.shapePanel.strokeCenter", value: "center" },
                { labelKey: "editPanel.shapePanel.strokeOutside", value: "outside" },
              ]}
              value={element.strokePosition || "center"}
              onChange={v => updateProperties(element.id, { strokePosition: v })}
            />
          )}
        </SectionCard>

        {/* ── Opacity slider ── */}
        <OpacitySlider
          value={opacity}
          onChange={v => updateProperties(element.id, { opacity: v })}
        />

        {/* ── Blend mode (Phase 7c) ── */}
        <BlendModeRow
          value={element.blendMode}
          onChange={v => updateProperties(element.id, { blendMode: v })}
        />

        {/* ── Corner Radius (rect / polygon only) ── */}
        {(element.type === "rect" || element.type === "polygon") && (
          <SectionCard title={t('editPanel.textPanel.cornerRadius')} isOpen={sections.radius} onToggle={() => toggleSection("radius")}>
            <NumSpinnerSlider
              label={t('editPanel.shapePanel.radius')}
              value={element.cornerRadius ?? 0}
              min={0} max={100}
              onChange={v => updateProperties(element.id, { cornerRadius: v })}
            />
          </SectionCard>
        )}

        {/* ── Effects ── */}
        <SectionCard title={t('editPanel.shapePanel.effects')} isOpen={sections.effects} onToggle={() => toggleSection("effects")}>
          {/* Drop Shadow */}
          <div style={{
            height: 32,
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "0 9px",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 9,
          }}>
            <span style={{ fontSize: 12 }}>{t('editPanel.shapePanel.dropShadow')}</span>
            <Toggle
              checked={dropShadow.enabled}
              onChange={v => updateProperties(element.id, { dropShadow: { ...dropShadow, enabled: v } })}
            />
          </div>
          {dropShadow.enabled && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
              <MiniInput label="X" value={dropShadow.x} onChange={v => updateProperties(element.id, { dropShadow: { ...dropShadow, x: v } })} />
              <MiniInput label="Y" value={dropShadow.y} onChange={v => updateProperties(element.id, { dropShadow: { ...dropShadow, y: v } })} />
              <MiniInput label="B" value={dropShadow.blur} onChange={v => updateProperties(element.id, { dropShadow: { ...dropShadow, blur: v } })} />
            </div>
          )}

          {/* Inner Shadow */}
          <div style={{
            height: 32,
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "0 9px",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 9,
          }}>
            <span style={{ fontSize: 12 }}>{t('editPanel.shapePanel.innerShadow')}</span>
            <Toggle
              checked={innerShadow.enabled}
              onChange={v => updateProperties(element.id, { innerShadow: { ...innerShadow, enabled: v } })}
            />
          </div>
          {innerShadow.enabled && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
              <MiniInput label="X" value={innerShadow.x} onChange={v => updateProperties(element.id, { innerShadow: { ...innerShadow, x: v } })} />
              <MiniInput label="Y" value={innerShadow.y} onChange={v => updateProperties(element.id, { innerShadow: { ...innerShadow, y: v } })} />
              <MiniInput label="B" value={innerShadow.blur} onChange={v => updateProperties(element.id, { innerShadow: { ...innerShadow, blur: v } })} />
            </div>
          )}

          {/* Glow */}
          <div style={{
            height: 32,
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "0 9px",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 9,
          }}>
            <span style={{ fontSize: 12 }}>{t('editPanel.shapePanel.glow')}</span>
            <Toggle
              checked={glowEffect.enabled}
              onChange={v => updateProperties(element.id, { glowEffect: { ...glowEffect, enabled: v } })}
            />
          </div>
          {glowEffect.enabled && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
              <MiniInput label="B" value={glowEffect.blur} onChange={v => updateProperties(element.id, { glowEffect: { ...glowEffect, blur: v } })} />
              <div style={{ gridColumn: "span 2" }}>
                <ColorRow
                  color={glowEffect.color}
                  onChange={c => updateProperties(element.id, { glowEffect: { ...glowEffect, color: c } })}
                  opacity={`${Math.round(glowEffect.opacity * 100)}%`}
                />
              </div>
            </div>
          )}
        </SectionCard>

      </div>

      <ResetConfirmDialog visible={confirmReset} message={t('editPanel.shapePanel.resetConfirm')} onConfirm={doReset} onCancel={() => setConfirmReset(false)} />
    </div>
  );
};

export default ShapeEditPanel;
