import { useState } from "react";
import { ChevronRight, FlipHorizontal, Palette } from "lucide-react";
import { NumSpinnerSlider, CustomDropdown, PaletteSwatches } from "@/components/ui";
import SharedHeader from "./SharedHeader";
import ResetConfirmDialog from "./ResetConfirmDialog";
import { useI18n } from "@/features/i18n";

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

const COLOR_PRESETS = [
  "#b0b8d0", "#4a7fc1", "#2d4fa0", "#1a6fc4",
  "#2a8a8a", "#2d7a3a", "#3a6e1a",
  "#3a5c1a", "#7ab030", "#b8a020", "#c07820", "#a04820",
];

const LINE_TYPES = ["Straight", "Curve", "Elbow", "Polyline", "Wavy", "ZigZag"];
const EFFECT_OPTIONS = ["None", "Shadow", "Glow", "Outline"];

const BIO_PRESETS = [
  { labelKey: "editPanel.linePanel.bioPreset.activation", arrowEnd: "filled", dash: [] },
  { labelKey: "editPanel.linePanel.bioPreset.inhibition", arrowEnd: "tee", dash: [] },
  { labelKey: "editPanel.linePanel.bioPreset.stimulation", arrowEnd: "open", dash: [] },
  { labelKey: "editPanel.linePanel.bioPreset.catalysis", arrowEnd: "filled", dash: [8, 5] },
  { labelKey: "editPanel.linePanel.bioPreset.binding", arrowEnd: "circle", arrowStart: "circle", dash: [] },
  { labelKey: "editPanel.linePanel.bioPreset.dissociation", arrowEnd: "diamond", dash: [] },
];

const ARROW_STYLES = [
  { value: "none", labelKey: "editPanel.linePanel.arrowStyle.none" },
  { value: "arrow", labelKey: "editPanel.linePanel.arrowStyle.arrow" },
  { value: "filled", labelKey: "editPanel.linePanel.arrowStyle.filled" },
  { value: "open", labelKey: "editPanel.linePanel.arrowStyle.open" },
  { value: "tee", labelKey: "editPanel.linePanel.arrowStyle.tee" },
  { value: "circle", labelKey: "editPanel.linePanel.arrowStyle.circle" },
  { value: "square", labelKey: "editPanel.linePanel.arrowStyle.square" },
  { value: "diamond", labelKey: "editPanel.linePanel.arrowStyle.diamond" },
  { value: "halfArrow", labelKey: "editPanel.linePanel.arrowStyle.halfArrow" },
];

const ArrowIcon = ({ type, flip = false }) => {
  const style = { transform: flip ? "scaleX(-1)" : "none" };
  return (
    <svg width="24" height="16" viewBox="0 0 24 16" style={style} className="text-gray-700 shrink-0">
      {type === "none" && (
        <line x1="3" y1="8" x2="21" y2="8" stroke="currentColor" strokeWidth="1.5" />
      )}
      {type === "arrow" && (
        <>
          <line x1="3" y1="8" x2="19" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <polyline points="14,4 19,8 14,12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </>
      )}
      {type === "filled" && (
        <>
          <line x1="3" y1="8" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <polygon points="13,4 21,8 13,12" fill="currentColor" />
        </>
      )}
      {type === "circle" && (
        <>
          <line x1="3" y1="8" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="19" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
      {type === "square" && (
        <>
          <line x1="3" y1="8" x2="14" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <rect x="14" y="5" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
      {type === "diamond" && (
        <>
          <line x1="3" y1="8" x2="12" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <polygon points="12,8 16,5 20,8 16,11" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
      {type === "tee" && (
        <>
          <line x1="3" y1="8" x2="19" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <line x1="20" y1="4" x2="20" y2="12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
        </>
      )}
      {type === "open" && (
        <>
          <line x1="3" y1="8" x2="16" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <polyline points="14,4 20,8 14,12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
        </>
      )}
      {type === "halfArrow" && (
        <>
          <line x1="3" y1="8" x2="18" y2="8" stroke="currentColor" strokeWidth="1.5" />
          <line x1="14" y1="4" x2="20" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </>
      )}
    </svg>
  );
};

const ArrowSelect = ({ value, onChange, flip = false }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative flex-1">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between h-8 px-2 border border-gray-200 rounded bg-white hover:bg-gray-50 transition"
      >
        <ArrowIcon type={value} flip={flip} />
        <svg width="10" height="10" viewBox="0 0 10 10" className="text-gray-400 shrink-0">
          <polyline points="2,3 5,7 8,3" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open && (
        <div className="absolute z-50 top-9 left-0 right-0 bg-white border border-gray-200 rounded shadow-lg py-1">
          {ARROW_STYLES.map(style => (
            <button
              key={style.value}
              onClick={() => { onChange(style.value); setOpen(false); }}
              className={`w-full flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 transition ${value === style.value ? "bg-blue-50 text-blue-600" : ""}`}
            >
              <ArrowIcon type={style.value} flip={flip} />
              <span className="text-xs">{t(style.labelKey)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const DEFAULT_LINE = {
  opacity: 1,
  stroke: "#232323",
  strokeWidth: 1.54,
  dash: [],
  lineType: "straight",
  lineEffect: "none",
  arrowStart: "none",
  arrowEnd: "arrow",
  arrowStartSize: 100,
  arrowEndSize: 100,
};

const SectionHeader = ({ title, isOpen, onToggle }) => (
  <div style={sectionHeaderStyle} onClick={onToggle}>
    <span style={sectionLabelStyle}>{title}</span>
    <div style={{ color: "#94A3B8", transition: "transform 0.2s", transform: isOpen ? "rotate(90deg)" : "rotate(0deg)" }}>
      <ChevronRight size={13} />
    </div>
  </div>
);
const LineEditPanel = ({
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
  const [showPalette, setShowPalette] = useState(false);
  const [sections, setSections] = useState({
    style: true,
    line: true,
    arrows: true
  });

  const isFreehand = element.type === 'freehand' || element.type === 'pencil';

  const toggleSection = (key) => setSections(s => ({ ...s, [key]: !s[key] }));

  const [confirmReset, setConfirmReset] = useState(false);
  const resetAll = () => setConfirmReset(true);
  const doReset = () => {
    setConfirmReset(false);
    updateProperties(element.id, { ...DEFAULT_LINE });
  };

  const opacity = element.opacity ?? 1;
  const stroke = element.stroke || "#232323";
  const strokeWidth = element.strokeWidth ?? 1.54;
  const dashInfo = element.dash || [];
  const lineType = element.lineType || "straight";
  const effect = element.lineEffect || "none";
  let effectColor = element.lineEffectColor || "#000000";
  let effectIntensity = element.lineEffectIntensity ?? 50;
  if (effect === "glow") effectColor = element.lineEffectColor || "#bfdbfe";

  const arrowStart = element.arrowStart || "none";
  const arrowEnd = element.arrowEnd || "arrow";
  const arrowStartSize = element.arrowStartSize ?? 100;
  const arrowEndSize = element.arrowEndSize ?? 100;

  const visiblePresets = showMorePresets ? COLOR_PRESETS : COLOR_PRESETS.slice(0, 12);

  return (
    <div
      className="flex flex-col h-full select-none"
      style={{ background: "#FFFFFF", color: "#0F172A", fontSize: 13, fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif" }}
    >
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
        hideSize={true}
      />

      <div className="flex-1 overflow-y-auto p-2">

        {/* STYLE / PRESETS */}
        <section style={sectionCardStyle}>
          <SectionHeader title={t('editPanel.linePanel.stylePresets')} isOpen={sections.style} onToggle={() => toggleSection('style')} />
          {sections.style && (
            <div className="space-y-3 animate-fadeIn" style={{ padding: "2px 10px 10px" }}>
              <div className="flex justify-between items-center mb-1 text-xs text-gray-400">
                <span>{t('editPanel.linePanel.colorPresets')}</span>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {visiblePresets.map((color, i) => (
                  <button
                    key={i}
                    onClick={() => updateProperties(element.id, { stroke: color })}
                    className="aspect-square rounded-full border-2 transition hover:scale-110"
                    style={{
                      background: color,
                      borderColor: stroke === color ? "#3b82f6" : "transparent",
                      boxShadow: stroke === color ? "0 0 0 2px #bfdbfe" : "none",
                    }}
                  />
                ))}
              </div>
              <button onClick={() => setShowMorePresets(!showMorePresets)} className="text-blue-500 text-xs hover:underline">
                {showMorePresets ? t('editPanel.linePanel.seeLess') : t('editPanel.linePanel.seeMore')}
              </button>
              <div className="pt-2">
                <NumSpinnerSlider label={t('editPanel.textPanel.transparency')} value={Math.round(opacity * 100)} min={0} max={100} onChange={(v) => updateProperties(element.id, { opacity: v / 100 })} />
              </div>
            </div>
          )}
        </section>

        {/* LINE */}
        <section style={sectionCardStyle}>
          <SectionHeader title={t('editPanel.linePanel.line')} isOpen={sections.line} onToggle={() => toggleSection('line')} />
          {sections.line && (
            <div className="space-y-4 animate-fadeIn" style={{ padding: "2px 10px 10px" }}>
              <div className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="color" value={stroke}
                    onChange={(e) => updateProperties(element.id, { stroke: e.target.value })}
                    className="w-8 h-8 shrink-0 rounded border border-gray-200 cursor-pointer p-0.5"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPalette(v => !v)}
                    title={t('palette.toggle')}
                    aria-label={t('palette.toggle')}
                    aria-pressed={showPalette}
                    className={`w-7 h-8 shrink-0 flex items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-100 ${showPalette ? 'bg-gray-200' : 'bg-white'}`}
                  >
                    <Palette size={14} />
                  </button>
                </div>
                <input
                  value={stroke}
                  onChange={(e) => updateProperties(element.id, { stroke: e.target.value })}
                  className="h-8 text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent w-full min-w-0 font-mono uppercase"
                />
              </div>
              {showPalette && <PaletteSwatches value={stroke} onPick={(hex) => updateProperties(element.id, { stroke: hex })} />}

              <NumSpinnerSlider label={t('editPanel.textPanel.width')} value={strokeWidth} min={0.5} max={20} step={0.5} onChange={(v) => updateProperties(element.id, { strokeWidth: v })} />

              <div>
                <span className="text-xs text-gray-500 mb-1 block">{t('editPanel.linePanel.dashType')}</span>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { id: "none", labelKey: "editPanel.linePanel.dashNone", dash: [] },
                    { id: "dashed", labelKey: "editPanel.linePanel.dashDashed", dash: [8, 8] },
                    { id: "dotted", labelKey: "editPanel.linePanel.dashDotted", dash: [2, 6] },
                    { id: "custom", labelKey: "editPanel.linePanel.dashCustom", dash: [-1] } // Marker for custom UI
                  ].map(opt => {
                    const isCustom = dashInfo.length > 2 || (dashInfo.length === 2 && !((dashInfo[0] === 8 && dashInfo[1] === 8) || (dashInfo[0] === 2 && dashInfo[1] === 6)));
                    const isActive = opt.id === "custom" ? isCustom : (dashInfo.join(',') === opt.dash.join(',') || (dashInfo.length === 0 && opt.id === "none"));
                    return (
                      <button
                        key={opt.id}
                        onClick={() => updateProperties(element.id, { dash: opt.dash[0] === -1 ? [10, 5] : opt.dash })}
                        className={`py-1.5 px-1 text-xs text-center truncate border rounded-md hover:bg-gray-50 ${isActive ? "bg-blue-50 text-blue-600 font-medium border-blue-200" : "text-gray-500 border-gray-200"}`}
                      >
                        {t(opt.labelKey)}
                      </button>
                    )
                  })}
                </div>
                {(dashInfo.length > 2 || (dashInfo.length === 2 && !((dashInfo[0] === 8 && dashInfo[1] === 8) || (dashInfo[0] === 2 && dashInfo[1] === 6)))) && (
                  <div className="flex gap-2 mt-2">
                    <div className="flex-1">
                      <NumSpinnerSlider label={t('editPanel.linePanel.length')} value={dashInfo[0] ?? 10} min={1} max={50} onChange={v => updateProperties(element.id, { dash: [v, dashInfo[1] ?? 5] })} />
                    </div>
                    <div className="flex-1">
                      <NumSpinnerSlider label={t('editPanel.linePanel.gap')} value={dashInfo[1] ?? 5} min={1} max={50} onChange={v => updateProperties(element.id, { dash: [dashInfo[0] ?? 10, v] })} />
                    </div>
                  </div>
                )}
              </div>

              {!isFreehand && (
                <div>
                  <span className="text-xs text-gray-500 mb-1 block">{t('editPanel.linePanel.type')}</span>
                  <div className="grid grid-cols-3 gap-1">
                    {LINE_TYPES.map(lt => (
                      <button
                        key={lt}
                        onClick={() => updateProperties(element.id, { lineType: lt.toLowerCase() })}
                        className={`py-1.5 px-1 text-xs text-center truncate border rounded-md hover:bg-gray-50 ${lineType === lt.toLowerCase() ? "bg-blue-50 text-blue-600 font-medium border-blue-200" : "text-gray-500 border-gray-200"}`}
                      >
                        {t(`editPanel.linePanel.lineType.${lt.toLowerCase()}`)}
                      </button>
                    ))}
                  </div>
                  {lineType === "elbow" && (
                    <div className="mt-3">
                      <NumSpinnerSlider label={t('editPanel.textPanel.cornerRadius')} value={element.cornerRadius ?? 10} min={0} max={50} onChange={(v) => updateProperties(element.id, { cornerRadius: v })} />
                    </div>
                  )}
                </div>
              )}

              {!isFreehand && (
                <div>
                  <span className="text-xs text-gray-500 mb-1 block">{t('editPanel.linePanel.effect')}</span>
                  <CustomDropdown
                    options={EFFECT_OPTIONS.map(ef => ({ value: ef.toLowerCase(), label: t(`editPanel.linePanel.effectType.${ef.toLowerCase()}`) }))}
                    value={effect}
                    onChange={(v) => updateProperties(element.id, { lineEffect: v })}
                    itemClassName="text-xs"
                    buttonClassName="!h-8 !text-xs !border-gray-200 !rounded-md !bg-white"
                  />
                  {(effect === "shadow" || effect === "glow" || effect === "outline") && (
                    <div className="flex gap-2 items-start mt-3">
                      <div className="flex-1">
                        <NumSpinnerSlider label={t('editPanel.linePanel.intensity')} value={effectIntensity} min={0} max={100} onChange={v => updateProperties(element.id, { lineEffectIntensity: v })} />
                      </div>
                      <div className="pt-4 mt-1.5 text-center flex flex-col justify-end">
                        <span className="text-[10px] text-gray-400 leading-none mb-1">{t('editPanel.textPanel.color')}</span>
                        <input type="color" value={effectColor} onChange={e => updateProperties(element.id, { lineEffectColor: e.target.value })} className="w-7 h-7 p-0.5 rounded border border-gray-200 cursor-pointer shrink-0 bg-white" />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* ARROW & BIO PRESETS — hidden for freehand */}
        {!isFreehand && (
          <>
            <section style={sectionCardStyle}>
              <SectionHeader title={t('editPanel.linePanel.arrowHeads')} isOpen={sections.arrows} onToggle={() => toggleSection('arrows')} />
              {sections.arrows && (
                <div className="space-y-4 animate-fadeIn" style={{ padding: "2px 10px 10px" }}>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>{t('editPanel.linePanel.startEnd')}</span>
                    <button
                      onClick={() => updateProperties(element.id, { arrowStart: arrowEnd, arrowEnd: arrowStart, arrowStartSize: arrowEndSize, arrowEndSize: arrowStartSize })}
                      className="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-600 hover:underline transition font-medium"
                    >
                      <FlipHorizontal size={13} />
                      {t('editPanel.linePanel.flipHeads')}
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <ArrowSelect value={arrowStart} onChange={(v) => updateProperties(element.id, { arrowStart: v })} flip />
                    <ArrowSelect value={arrowEnd} onChange={(v) => updateProperties(element.id, { arrowEnd: v })} />
                  </div>
                  <NumSpinnerSlider label={t('editPanel.linePanel.startSize')} value={arrowStartSize} min={20} max={300} onChange={(v) => updateProperties(element.id, { arrowStartSize: v })} />
                  <NumSpinnerSlider label={t('editPanel.linePanel.endSize')} value={arrowEndSize} min={20} max={300} onChange={(v) => updateProperties(element.id, { arrowEndSize: v })} />
                </div>
              )}
            </section>

            <section style={sectionCardStyle}>
              <SectionHeader title={t('editPanel.linePanel.biologyPresets')} isOpen={sections.bio ?? true} onToggle={() => toggleSection('bio')} />
              {(sections.bio ?? true) && (
                <div className="grid grid-cols-2 gap-2 animate-fadeIn" style={{ padding: "2px 10px 10px" }}>
                  {BIO_PRESETS.map(preset => (
                    <button
                      key={preset.labelKey}
                      onClick={() => updateProperties(element.id, {
                        arrowEnd: preset.arrowEnd,
                        arrowStart: preset.arrowStart || 'none',
                        dash: preset.dash,
                        arrowEndSize: 100,
                        arrowStartSize: 100,
                      })}
                      className="py-1.5 px-2 text-xs border border-gray-200 rounded hover:bg-blue-50 hover:border-blue-300 hover:text-blue-600 transition text-gray-600"
                    >
                      {t(preset.labelKey)}
                    </button>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

      </div>

      <ResetConfirmDialog visible={confirmReset} message={t('editPanel.linePanel.resetConfirm')} onConfirm={doReset} onCancel={() => setConfirmReset(false)} />
    </div>
  );
};

export default LineEditPanel;