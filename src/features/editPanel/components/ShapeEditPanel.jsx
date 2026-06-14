import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { NumSpinnerSlider } from "@/components/ui";
import SharedHeader from "./SharedHeader";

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

const SectionHeader = ({ title, isOpen, onToggle }) => (
  <div
    className="flex justify-between items-center cursor-pointer py-1 select-none"
    onClick={onToggle}
  >
    <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">{title}</h3>
    <div className={`text-gray-400 transition-transform ${isOpen ? 'rotate-90' : ''}`}>
      <ChevronRight size={14} />
    </div>
  </div>
);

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
  const [showMorePresets, setShowMorePresets] = useState(false);
  const visiblePresets = showMorePresets ? PRESETS : PRESETS.slice(0, 12);

  const [sections, setSections] = useState({
    fill: true,
    stroke: true,
    radius: true,
    effects: false
  });

  const toggleSection = (key) => setSections(s => ({ ...s, [key]: !s[key] }));

  const resetAll = () => {
    if (!window.confirm("Reset all shape styling?")) return;
    updateProperties(element.id, { ...DEFAULT_SHAPE });
  };

  const isGradient = element.fill?.toString().startsWith("url(");
  const fillType = isGradient ? "gradient" : (element.fill === "transparent" ? "none" : "solid");

  const opacity = element.opacity ?? 1;
  const fill = element.fill || "#c8c8e8";
  const stroke = element.stroke || "#a0a0c8";
  const strokeWidth = element.strokeWidth ?? 2;
  const dropShadow = element.dropShadow || { enabled: false, x: 5, y: 5, blur: 5, spread: 0, color: "#000000", opacity: 0.2 };
  const innerShadow = element.innerShadow || { enabled: false, x: 0, y: 0, blur: 10, color: "#000000", opacity: 0.2 };
  const glowEffect = element.glowEffect || { enabled: false, blur: 10, color: "#4f9eff", opacity: 0.6 };
  const dashInfo = element.dash || [];

  return (
    <div className="flex flex-col h-full bg-white text-gray-700 text-sm">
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

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">

        {/* Presets */}
        <section className="space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Style Presets</h3>
            <span className="text-xs text-gray-400">Presets</span>
          </div>
          <div className="grid grid-cols-6 gap-2">
            {visiblePresets.map((preset, i) => (
              <button
                key={i}
                onClick={() => updateProperties(element.id, { fill: preset.fill, stroke: preset.stroke })}
                className="border-2 rounded-lg aspect-square flex items-center justify-center text-xs font-medium transition hover:scale-105"
                style={{
                  background: preset.fill,
                  borderColor: fill === preset.fill ? "#3b82f6" : preset.stroke,
                  color: "#555",
                  boxShadow: fill === preset.fill ? "0 0 0 2px #bfdbfe" : "none"
                }}
              >
                Aa
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowMorePresets(!showMorePresets)}
            className="text-blue-500 text-xs hover:underline"
          >
            {showMorePresets ? "See less" : "See more"}
          </button>
        </section>

        <div className="border-t border-gray-100 pt-4" />

        {/* Fill */}
        <section className="space-y-3">
          <SectionHeader title="Fill" isOpen={sections.fill} onToggle={() => toggleSection('fill')} />
          {sections.fill && (
            <div className="space-y-3 animate-fadeIn">
              <div className="flex border border-gray-200 rounded-lg overflow-hidden">
                {["None", "Solid", "Linear", "Radial"].map(type => (
                  <button
                    key={type}
                    onClick={() => {
                      if (type === "None") updateProperties(element.id, { fill: "transparent" });
                      else if (type === "Solid") updateProperties(element.id, { fill: "#c8c8e8", fillConfig: null });
                      else updateProperties(element.id, {
                        fill: "url(#dynamic-grad)",
                        fillConfig: { type: type.toLowerCase(), angle: 90, stops: [{ offset: 0, color: "#ffffff" }, { offset: 1, color: "#000000" }] }
                      });
                    }}
                    className={`flex-1 py-1 text-xs text-center hover:bg-gray-50 ${(type === "None" && fill === "transparent") || (type === "Solid" && fillType === "solid" && fill !== "transparent") || (type.toLowerCase() === element.fillConfig?.type) ? "bg-blue-50 text-blue-600 font-medium" : "text-gray-500"}`}
                  >
                    {type}
                  </button>
                ))}
              </div>

              {fillType === "solid" && fill !== "transparent" && (
                <div className="grid grid-cols-[80px_1fr] items-center gap-2">
                  <input
                    type="color" value={fill}
                    onChange={(e) => updateProperties(element.id, { fill: e.target.value })}
                    className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0.5"
                  />
                  <input
                    value={fill}
                    onChange={(e) => updateProperties(element.id, { fill: e.target.value })}
                    className="h-8 text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent flex-1 font-mono uppercase"
                  />
                </div>
              )}

              {fillType === "gradient" && element.fillConfig && (
                <div className="space-y-3 bg-gray-50 p-2 rounded border border-gray-100">
                  <div className="h-4 rounded border border-gray-200 relative" style={{ background: `linear-gradient(to right, ${element.fillConfig.stops[0].color}, ${element.fillConfig.stops[1].color})` }} />
                  <div className="flex gap-2 justify-between">
                    <input type="color" value={element.fillConfig.stops[0].color} onChange={(e) => {
                      const newStops = [...element.fillConfig.stops]; newStops[0].color = e.target.value;
                      updateProperties(element.id, { fillConfig: { ...element.fillConfig, stops: newStops } });
                    }} className="w-8 h-8 rounded cursor-pointer p-0.5 border border-gray-200 bg-white" />
                    <input type="color" value={element.fillConfig.stops[1].color} onChange={(e) => {
                      const newStops = [...element.fillConfig.stops]; newStops[1].color = e.target.value;
                      updateProperties(element.id, { fillConfig: { ...element.fillConfig, stops: newStops } });
                    }} className="w-8 h-8 rounded cursor-pointer p-0.5 border border-gray-200 bg-white" />
                  </div>
                  {element.fillConfig.type === 'linear' && (
                    <NumSpinnerSlider label="Angle" value={element.fillConfig.angle} min={0} max={360} onChange={(v) => updateProperties(element.id, { fillConfig: { ...element.fillConfig, angle: v } })} />
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        <div className="border-t border-gray-100 pt-4" />

        {/* Stroke */}
        <section className="space-y-3">
          <SectionHeader title="Stroke" isOpen={sections.stroke} onToggle={() => toggleSection('stroke')} />
          {sections.stroke && (
            <div className="space-y-3 animate-fadeIn">
              <div className="grid grid-cols-[80px_1fr] items-center gap-2">
                <input
                  type="color" value={stroke}
                  onChange={(e) => updateProperties(element.id, { stroke: e.target.value })}
                  className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0.5"
                />
                <input
                  value={stroke}
                  onChange={(e) => updateProperties(element.id, { stroke: e.target.value })}
                  className="h-8 text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent flex-1 font-mono uppercase"
                />
              </div>

              <NumSpinnerSlider
                label="Width"
                value={strokeWidth}
                min={0}
                max={20}
                onChange={(v) => updateProperties(element.id, { strokeWidth: v })}
              />

              <div className="flex border border-gray-200 rounded-lg overflow-hidden mt-1">
                {["Inside", "Center", "Outside"].map(pos => (
                  <button
                    key={pos}
                    onClick={() => updateProperties(element.id, { strokePosition: pos.toLowerCase() })}
                    className={`flex-1 py-1 text-xs text-center hover:bg-gray-50 ${(element.strokePosition || "center") === pos.toLowerCase() ? "bg-blue-50 text-blue-600 font-medium" : "text-gray-500"}`}
                  >
                    {pos}
                  </button>
                ))}
              </div>

              <div className="flex border border-gray-200 rounded-lg overflow-hidden mt-1 mt-2">
                {[
                  { label: "None", dash: [] },
                  { label: "Dashed", dash: [8, 8] },
                  { label: "Dotted", dash: [2, 6] },
                ].map(opt => (
                  <button
                    key={opt.label}
                    onClick={() => updateProperties(element.id, { dash: opt.dash })}
                    className={`flex-1 py-1 text-xs text-center hover:bg-gray-50 ${(dashInfo.join(',') === opt.dash.join(',')) || (dashInfo.length === 0 && opt.label === 'None') ? "bg-blue-50 text-blue-600 font-medium" : "text-gray-500"}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

            </div>
          )}
        </section>

        {(element.type === 'rect' || element.type === 'polygon') && (
          <>
            <div className="border-t border-gray-100 pt-4" />
            <section className="space-y-3">
              <SectionHeader title="Corner Radius" isOpen={sections.radius} onToggle={() => toggleSection('radius')} />
              {sections.radius && (
                <div className="space-y-3 animate-fadeIn">
                  <NumSpinnerSlider
                    label="Radius"
                    value={element.cornerRadius ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => updateProperties(element.id, { cornerRadius: v })}
                  />
                </div>
              )}
            </section>
          </>
        )}

        <div className="border-t border-gray-100 pt-4" />

        {/* Effects */}
        <section className="space-y-3">
          <SectionHeader title="Effects" isOpen={sections.effects} onToggle={() => toggleSection('effects')} />
          {sections.effects && (
            <div className="space-y-4 animate-fadeIn">
              <NumSpinnerSlider
                label="Opacity"
                value={Math.round(opacity * 100)}
                min={0}
                max={100}
                onChange={(v) => updateProperties(element.id, { opacity: v / 100 })}
              />

              {/* Drop Shadow */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={dropShadow.enabled} onChange={(e) => updateProperties(element.id, { dropShadow: { ...dropShadow, enabled: e.target.checked } })} className="rounded text-blue-500" />
                  Drop Shadow
                </label>
                {dropShadow.enabled && (
                  <div className="pl-6 space-y-2">
                    <NumSpinnerSlider label="X" value={dropShadow.x} min={-50} max={50} onChange={v => updateProperties(element.id, { dropShadow: { ...dropShadow, x: v } })} />
                    <NumSpinnerSlider label="Y" value={dropShadow.y} min={-50} max={50} onChange={v => updateProperties(element.id, { dropShadow: { ...dropShadow, y: v } })} />
                    <NumSpinnerSlider label="Blur" value={dropShadow.blur} min={0} max={100} onChange={v => updateProperties(element.id, { dropShadow: { ...dropShadow, blur: v } })} />
                    <div className="flex gap-2">
                      <input type="color" value={dropShadow.color} onChange={e => updateProperties(element.id, { dropShadow: { ...dropShadow, color: e.target.value } })} className="w-8 h-8 rounded border border-gray-200 p-0.5" />
                      <NumSpinnerSlider label="Opacity" value={Math.round(dropShadow.opacity * 100)} min={0} max={100} onChange={v => updateProperties(element.id, { dropShadow: { ...dropShadow, opacity: v / 100 } })} />
                    </div>
                  </div>
                )}
              </div>

              {/* Inner Shadow */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={innerShadow.enabled} onChange={(e) => updateProperties(element.id, { innerShadow: { ...innerShadow, enabled: e.target.checked } })} className="rounded text-blue-500" />
                  Inner Shadow
                </label>
                {innerShadow.enabled && (
                  <div className="pl-6 space-y-2">
                    <NumSpinnerSlider label="X" value={innerShadow.x} min={-50} max={50} onChange={v => updateProperties(element.id, { innerShadow: { ...innerShadow, x: v } })} />
                    <NumSpinnerSlider label="Y" value={innerShadow.y} min={-50} max={50} onChange={v => updateProperties(element.id, { innerShadow: { ...innerShadow, y: v } })} />
                    <NumSpinnerSlider label="Blur" value={innerShadow.blur} min={0} max={100} onChange={v => updateProperties(element.id, { innerShadow: { ...innerShadow, blur: v } })} />
                    <div className="flex gap-2">
                      <input type="color" value={innerShadow.color} onChange={e => updateProperties(element.id, { innerShadow: { ...innerShadow, color: e.target.value } })} className="w-8 h-8 rounded border border-gray-200 p-0.5" />
                      <NumSpinnerSlider label="Opacity" value={Math.round(innerShadow.opacity * 100)} min={0} max={100} onChange={v => updateProperties(element.id, { innerShadow: { ...innerShadow, opacity: v / 100 } })} />
                    </div>
                  </div>
                )}
              </div>

              {/* Glow */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={glowEffect.enabled} onChange={(e) => updateProperties(element.id, { glowEffect: { ...glowEffect, enabled: e.target.checked } })} className="rounded text-blue-500" />
                  Glow
                </label>
                {glowEffect.enabled && (
                  <div className="pl-6 space-y-2">
                    <NumSpinnerSlider label="Blur" value={glowEffect.blur} min={0} max={100} onChange={v => updateProperties(element.id, { glowEffect: { ...glowEffect, blur: v } })} />
                    <div className="flex gap-2">
                      <input type="color" value={glowEffect.color} onChange={e => updateProperties(element.id, { glowEffect: { ...glowEffect, color: e.target.value } })} className="w-8 h-8 rounded border border-gray-200 p-0.5" />
                      <NumSpinnerSlider label="Opacity" value={Math.round(glowEffect.opacity * 100)} min={0} max={100} onChange={v => updateProperties(element.id, { glowEffect: { ...glowEffect, opacity: v / 100 } })} />
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}
        </section>

      </div >
    </div >
  );
};

export default ShapeEditPanel;

