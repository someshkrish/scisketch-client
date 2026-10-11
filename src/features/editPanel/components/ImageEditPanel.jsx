import { useState, useCallback, useMemo } from "react";
import { ChevronRight, CopyPlus, RefreshCw, ChevronDown, Copy, Check } from "lucide-react";
import { NumSpinnerSlider } from "@/components/ui";
import { describeImageAdjustments, formatAdjustmentSummary } from "@/utils/adjustmentProvenance";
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

const COLOR_OVERLAYS = [
  "#1a6fc4", "#7b4fc4", "#c44f8a", "#c44f4f",
  "#c47a4f", "#c4b84f", "#4fc44f",
];

const DEFAULT_IMAGE = {
  opacity: 1,
  saturation: 100,
  glow: 0,
  glowColor: "#ffffff",
  blur: 0,
  colorOverlay: null,
  imageFit: "original",
  // Phase 10d -- the scientific filter set
  brightness: 0,
  contrast: 0,
  grayscale: false,
  invert: false,
  enhance: 0,
  hue: 0,
  luminance: 0,
};

const SectionHeader = ({ title, isOpen, onToggle }) => (
  <div style={sectionHeaderStyle} onClick={onToggle}>
    <span style={sectionLabelStyle}>{title}</span>
    <div style={{ color: "#94A3B8", transition: "transform 0.2s", transform: isOpen ? "rotate(90deg)" : "rotate(0deg)" }}>
      <ChevronRight size={13} />
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Helpers to resolve what a layer's CURRENT effective color is,
// accounting for colorOverrides that may have been applied.
// ---------------------------------------------------------------------------

/**
 * Given a layer object and the current colorOverrides map,
 * return the hex color that should be shown in the editor swatch.
 *
 * Priority: colorOverride.fill > colorOverride (string) > layer.fill
 */
const resolveLayerDisplayColor = (layer, colorOverrides) => {
  if (!layer) return "#e5e7eb";

  const override = colorOverrides?.[layer.id];
  if (override) {
    if (typeof override === "object" && override.fill) return override.fill;
    if (typeof override === "string") return override;
  }

  // layer.fill may be "currentColor" — show a neutral swatch in that case
  if (!layer.fill || layer.fill === "currentColor" || layer.fill === "inherit") {
    return "#888888"; // grey placeholder for currentColor layers
  }

  return layer.fill;
};

/**
 * Build the resolved style object for the currently selected layer,
 * merging layer defaults with any user overrides.
 */
const resolveSelectedLayerStyle = (selectedLayerObj, colorOverrides) => {
  if (!selectedLayerObj) return {};

  const existing = colorOverrides?.[selectedLayerObj.id];
  const base = typeof existing === "object" ? existing : (existing ? { fill: existing } : {});

  // Resolve currentColor in the base layer fill so inputs show something useful
  const baseFill = selectedLayerObj.fill === "currentColor" || !selectedLayerObj.fill
    ? "#888888"
    : selectedLayerObj.fill;

  return {
    fill: base.fill ?? baseFill,
    stroke: base.stroke ?? "#000000",
    strokeWidth: base.strokeWidth ?? 0,
    opacity: base.opacity !== undefined ? base.opacity : 1,
  };
};

// ---------------------------------------------------------------------------

const ImageEditPanel = ({
  element = {},
  sceneGraph,
  updateTransform,
  updateProperties,
  onArrange,
  onFlip,
  onDelete,
  onDuplicate,
  onClose,
  onSelectAllSame,
  isPinned,
  onTogglePin,
}) => {
  const { t } = useI18n();
  const [sections, setSections] = useState({
    layers: true,
    style: true,
    appearance: false
  });

  const toggleSection = (key) => setSections(s => ({ ...s, [key]: !s[key] }));

  const [confirmReset, setConfirmReset] = useState(false);
  const resetAll = () => setConfirmReset(true);
  const doReset = () => {
    setConfirmReset(false);
    updateProperties(element.id, { ...DEFAULT_IMAGE });
  };

  const opacity = element.opacity ?? 1;
  const saturation = element.saturation ?? 100;
  const glow = element.glow ?? 0;
  const glowColor = element.glowColor || "#ffffff";
  const blur = element.blur ?? 0;
  const colorOverlay = element.colorOverlay || null;
  const imageFit = element.imageFit || "original";
  const brightness = element.brightness ?? 0;
  const contrast = element.contrast ?? 0;
  const grayscale = element.grayscale ?? false;
  const invert = element.invert ?? false;
  const enhance = element.enhance ?? 0;
  const hue = element.hue ?? 0;
  const luminance = element.luminance ?? 0;

  // Phase 10e -- derived straight from `element`, so it can never drift out
  // of sync with the sliders below.
  const adjustmentSummary = useMemo(() => describeImageAdjustments(element), [element]);
  const [summaryCopied, setSummaryCopied] = useState(false);
  const handleCopySummary = useCallback(() => {
    navigator.clipboard?.writeText(formatAdjustmentSummary(adjustmentSummary));
    setSummaryCopied(true);
    setTimeout(() => setSummaryCopied(false), 1500);
  }, [adjustmentSummary]);

  const layers = element.layers || [];
  const colorOverrides = element.colorOverrides || {};

  const handleLayerPropertyChange = (layerId, key, value) => {
    const newOverrides = { ...colorOverrides };

    // Determine which layer IDs to update:
    // If a group color is selected (multi-path group, not expanded to individual),
    // apply the change to ALL layers in that group.
    const selectedGroupColor = element.selectedGroupColor;
    const targetIds = selectedGroupColor
      ? layers
          .filter(l => resolveLayerDisplayColor(l, colorOverrides) === selectedGroupColor)
          .map(l => l.id)
      : [layerId];

    targetIds.forEach((id) => {
      const existing = newOverrides[id];
      const currentObj = typeof existing === "object"
        ? { ...existing }
        : (existing ? { fill: existing } : {});
      currentObj[key] = value;
      newOverrides[id] = currentObj;
    });

    updateProperties(element.id, { colorOverrides: newOverrides });
  };

  const [expandedGroups, setExpandedGroups] = useState({});

  // Group layers by their effective fill color
  const layerGroups = useMemo(() => {
    if (!layers.length) return [];
    const groups = [];
    const colorMap = new Map();

    layers.forEach((layer) => {
      const displayColor = resolveLayerDisplayColor(layer, colorOverrides);
      const key = displayColor;
      if (!colorMap.has(key)) {
        colorMap.set(key, { color: displayColor, layers: [] });
        groups.push(colorMap.get(key));
      }
      colorMap.get(key).layers.push(layer);
    });

    return groups;
  }, [layers, colorOverrides]);

  const toggleGroup = (color) =>
    setExpandedGroups((prev) => ({ ...prev, [color]: !prev[color] }));

  const selectedLayerObj = layers.find(l => l.id === element.selectedLayer);
  const currentLayerStyle = resolveSelectedLayerStyle(selectedLayerObj, colorOverrides);

  const layerFill = currentLayerStyle.fill || "#000000";
  const layerStroke = currentLayerStyle.stroke || "#000000";
  const layerStrokeWidth = currentLayerStyle.strokeWidth ?? 0;
  const layerOpacity = currentLayerStyle.opacity !== undefined ? currentLayerStyle.opacity : 1;

  // Swatch color shown next to the layer row — resolves currentColor gracefully
  const swatchForSelected = resolveLayerDisplayColor(selectedLayerObj, colorOverrides);

  const isCurrentColorLayer =
    selectedLayerObj?.fill === "currentColor" || !selectedLayerObj?.fill;

  const isSVG = element.url?.toLowerCase().endsWith('.svg');

  const handleReparseLayers = useCallback(async () => {
    if (!element.url) return;
    try {
      const svgText = element.svgSource || await fetch(element.url).then(r => r.text());
      const { extractSVGLayers } = await import('@/utils/svgColors.js');
      const layers = extractSVGLayers(svgText);
      if (layers && layers.length > 0) {
        updateProperties(element.id, {
          layers,
          colorOverrides: element.colorOverrides || {},
          svgSource: svgText
        });
      }
    } catch (err) {
      console.error('Failed to re-parse SVG layers', err);
    }
  }, [element.url, element.svgSource, element.id, element.colorOverrides, updateProperties]);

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
      />

      <div className="flex-1 overflow-y-auto p-2">

        {/* LAYERS */}
        {isSVG && layers.length === 0 && (
          <section style={{ ...sectionCardStyle, padding: 10 }}>
            <p className="text-xs text-gray-400">{t('editPanel.imagePanel.noSvgLayers')}</p>
            <button
              onClick={handleReparseLayers}
              className="flex items-center gap-2 text-xs text-blue-500 hover:text-blue-700 hover:underline"
            >
              <RefreshCw size={12} />
              {t('editPanel.imagePanel.parseSvgLayers')}
            </button>
          </section>
        )}
        {layers.length > 0 && (
          <section style={sectionCardStyle}>
            <div className="flex items-center justify-between">
              <SectionHeader
                title={t('editPanel.imagePanel.iconLayers')}
                isOpen={sections.layers}
                onToggle={() => toggleSection('layers')}
              />
              {isSVG && (
                <button
                  onClick={handleReparseLayers}
                  className="p-1 text-gray-400 hover:text-blue-500 transition"
                  title={t('editPanel.imagePanel.reparseSvgLayers')}
                >
                  <RefreshCw size={12} />
                </button>
              )}
            </div>
            {sections.layers && (
              <div className="space-y-3 animate-fadeIn" style={{ padding: "2px 10px 10px" }}>

                {/* Edit all layers toggle */}
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500">{t('editPanel.imagePanel.editAllLayers')}</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={element.editAllLayers || false}
                      onChange={(e) =>
                        updateProperties(element.id, { editAllLayers: e.target.checked })
                      }
                    />
                    <div className="w-7 h-4 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-500" />
                  </label>
                </div>

                {/* Layer list — grouped by color */}
                <div className="space-y-0.5 border border-gray-100 rounded-lg overflow-hidden bg-gray-50 p-1">
                  {layerGroups.map((group) => {
                    const isExpanded = expandedGroups[group.color];
                    const isSinglePath = group.layers.length === 1;
                    const representativeLayer = group.layers[0];
                    const groupSelected = group.layers.some(l => l.id === element.selectedLayer);

                    return (
                      <div key={group.color}>
                        {/* Group header row */}
                        <div
                          className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer transition-colors ${
                            groupSelected && isSinglePath
                              ? "bg-white border border-blue-200 shadow-sm"
                              : groupSelected && !isSinglePath && element.selectedGroupColor === group.color
                              ? "bg-white border border-blue-200 shadow-sm"
                              : "hover:bg-gray-100 border border-transparent"
                          }`}
                          onClick={() => {
                            if (isSinglePath) {
                              // Single path — select it as an individual layer, clear group mode
                              updateProperties(element.id, {
                                selectedLayer: representativeLayer.id,
                                selectedGroupColor: null,
                              });
                            } else {
                              toggleGroup(group.color);
                              // Select entire group — set group color so edits apply to all
                              if (!isExpanded) {
                                updateProperties(element.id, {
                                  selectedLayer: representativeLayer.id,
                                  selectedGroupColor: group.color,
                                });
                              } else {
                                // Collapsing — keep group selection
                                updateProperties(element.id, {
                                  selectedGroupColor: group.color,
                                });
                              }
                            }
                          }}
                        >
                          {/* Color swatch */}
                          <div
                            className="w-4 h-4 rounded-sm border border-gray-200 shrink-0"
                            style={{ backgroundColor: group.color }}
                          />
                          <span className="text-xs truncate flex-1">
                            {isSinglePath
                              ? representativeLayer.name || t('editPanel.imagePanel.layerFallback', { id: representativeLayer.id })
                              : t('editPanel.imagePanel.pathsCount', { count: group.layers.length })}
                          </span>
                          {!isSinglePath && (
                            <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
                              {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                            </span>
                          )}
                        </div>

                        {/* Expanded individual paths */}
                        {!isSinglePath && isExpanded && (
                          <div className="ml-4 border-l border-gray-200 pl-1 space-y-0.5 mt-0.5">
                            {group.layers.map((layer) => {
                              const swatchColor = resolveLayerDisplayColor(layer, colorOverrides);
                              const overrideObj = colorOverrides[layer.id];
                              const overrideOpacity =
                                typeof overrideObj === "object" && overrideObj.opacity !== undefined
                                  ? overrideObj.opacity
                                  : 1;
                              return (
                                <div
                                  key={layer.id}
                                  className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer transition-colors ${
                                    element.selectedLayer === layer.id
                                      ? "bg-white border border-blue-200 shadow-sm"
                                      : "hover:bg-gray-100 border border-transparent"
                                  }`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    // Individual path selected — exit group-edit mode
                                    updateProperties(element.id, {
                                      selectedLayer: layer.id,
                                      selectedGroupColor: null,
                                    });
                                  }}
                                >
                                  <div
                                    className="w-3 h-3 rounded-sm border border-gray-200 shrink-0"
                                    style={{ backgroundColor: swatchColor }}
                                  />
                                  <span className="text-[10px] truncate flex-1">
                                    {layer.name || t('editPanel.imagePanel.layerFallback', { id: layer.id })}
                                  </span>
                                  <span className="text-[9px] text-gray-400">
                                    {Math.round(overrideOpacity * 100)}%
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Per-layer editor */}
                {element.selectedLayer && !element.editAllLayers && selectedLayerObj && (
                  <div className="bg-gray-50 border border-gray-200 rounded-md p-2 space-y-2 mt-2">
                    <div className="flex justify-between items-center">
                      <p className="text-[10px] text-gray-400 uppercase font-semibold">
                        {element.selectedGroupColor
                          ? t('editPanel.imagePanel.groupEdit', { count: layerGroups.find(g => g.color === element.selectedGroupColor)?.layers.length ?? '' })
                          : t('editPanel.imagePanel.layerEdit')}
                      </p>
                      {/* Reset: clears all layers in the group or just the single layer */}
                      {(element.selectedGroupColor
                        ? layers.some(l =>
                            resolveLayerDisplayColor(l, colorOverrides) === element.selectedGroupColor &&
                            colorOverrides[l.id]
                          )
                        : colorOverrides[selectedLayerObj.id]
                      ) && (
                        <button
                          className="text-[10px] text-red-500 hover:text-red-700"
                          onClick={() => {
                            const newOverrides = { ...colorOverrides };
                            if (element.selectedGroupColor) {
                              layers
                                .filter(l => resolveLayerDisplayColor(l, colorOverrides) === element.selectedGroupColor)
                                .forEach(l => delete newOverrides[l.id]);
                            } else {
                              delete newOverrides[selectedLayerObj.id];
                            }
                            updateProperties(element.id, { colorOverrides: newOverrides });
                          }}
                        >
                          {t('editPanel.imagePanel.resetColor')}
                        </button>
                      )}
                    </div>

                    {isCurrentColorLayer && (
                      <p className="text-[10px] text-amber-500 bg-amber-50 rounded px-2 py-1">
                        {t('editPanel.imagePanel.currentColorHintPrefix')} <code>currentColor</code>{t('editPanel.imagePanel.currentColorHintSuffix')}
                      </p>
                    )}

                    <div className="p-2 space-y-4">

                      {/* Fill */}
                      <div className="space-y-1.5">
                        <span className="text-xs text-gray-500 font-medium">{t('editPanel.imagePanel.fill')}</span>
                        <div className="grid grid-cols-[80px_1fr] items-center gap-2">
                          <input
                            type="color"
                            value={layerFill === "transparent" || layerFill === "none" || layerFill === "currentColor"
                              ? "#888888"
                              : layerFill}
                            onChange={(e) =>
                              handleLayerPropertyChange(selectedLayerObj.id, "fill", e.target.value)
                            }
                            className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0.5"
                          />
                          <div className="flex gap-1">
                            <input
                              value={layerFill}
                              onChange={(e) =>
                                handleLayerPropertyChange(selectedLayerObj.id, "fill", e.target.value)
                              }
                              className="h-8 text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent flex-1 font-mono uppercase"
                            />
                            <button
                              onClick={() =>
                                handleLayerPropertyChange(selectedLayerObj.id, "fill", "transparent")
                              }
                              className="px-2 text-[10px] font-medium border border-gray-200 rounded hover:bg-gray-100"
                            >
                              {t('editPanel.imagePanel.none')}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Stroke */}
                      <div className="space-y-1.5">
                        <span className="text-xs text-gray-500 font-medium">{t('editPanel.imagePanel.border')}</span>
                        <div className="grid grid-cols-[80px_1fr] items-center gap-2">
                          <input
                            type="color"
                            value={layerStroke === "transparent" || layerStroke === "none"
                              ? "#ffffff"
                              : layerStroke}
                            onChange={(e) =>
                              handleLayerPropertyChange(selectedLayerObj.id, "stroke", e.target.value)
                            }
                            className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0.5"
                          />
                          <div className="flex gap-1">
                            <input
                              value={layerStroke}
                              onChange={(e) =>
                                handleLayerPropertyChange(selectedLayerObj.id, "stroke", e.target.value)
                              }
                              className="h-8 text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent flex-1 font-mono uppercase"
                            />
                            <button
                              onClick={() =>
                                handleLayerPropertyChange(selectedLayerObj.id, "stroke", "none")
                              }
                              className="px-2 text-[10px] font-medium border border-gray-200 rounded hover:bg-gray-100"
                            >
                              {t('editPanel.imagePanel.none')}
                            </button>
                          </div>
                        </div>

                        <div className="pt-1">
                          <NumSpinnerSlider
                            label={t('editPanel.textPanel.width')}
                            value={layerStrokeWidth}
                            min={0}
                            max={20}
                            onChange={(v) =>
                              handleLayerPropertyChange(selectedLayerObj.id, "strokeWidth", v)
                            }
                          />
                        </div>
                      </div>

                      {/* Opacity */}
                      <div className="space-y-1.5 pt-1">
                        <NumSpinnerSlider
                          label={t('editPanel.shapePanel.opacity')}
                          value={Math.round(layerOpacity * 100)}
                          min={0}
                          max={100}
                          onChange={(v) =>
                            handleLayerPropertyChange(selectedLayerObj.id, "opacity", v / 100)
                          }
                        />
                      </div>

                    </div>
                  </div>
                )}

                {/* Select all same */}
                {(element.iconId || element.url) && (
                  <button
                    onClick={() =>
                      onSelectAllSame?.(element.iconId ?? element.url ?? element.name)
                    }
                    className="w-full text-xs font-medium border border-blue-200 text-blue-600 rounded-lg py-1.5 hover:bg-blue-50 flex items-center justify-center gap-1.5 transition"
                  >
                    <CopyPlus size={14} />
                    {t('editPanel.imagePanel.selectAllSame')}
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* STYLE */}
        <section style={sectionCardStyle}>
          <SectionHeader
            title={t('editPanel.textPanel.style')}
            isOpen={sections.style}
            onToggle={() => toggleSection('style')}
          />
          {sections.style && (
            <div className="space-y-4 animate-fadeIn" style={{ padding: "2px 10px 10px" }}>

              {/* Color Overlay */}
              <div>
                <p className="text-xs text-gray-500 mb-2">{t('editPanel.imagePanel.colorOverlay')}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={() => updateProperties(element.id, { colorOverlay: null })}
                    className="h-6 px-2 rounded-md border border-gray-200 text-xs text-gray-500 hover:bg-gray-50 transition"
                    style={{ borderColor: colorOverlay === null ? "#1d4ed8" : "" }}
                  >
                    {t('editPanel.imagePanel.none')}
                  </button>
                  {COLOR_OVERLAYS.map((color) => (
                    <button
                      key={color}
                      onClick={() => updateProperties(element.id, { colorOverlay: color })}
                      className="w-6 h-6 rounded-md border-2 transition hover:scale-110"
                      style={{
                        background: color,
                        borderColor: colorOverlay === color ? "#1d4ed8" : "transparent",
                        boxShadow: colorOverlay === color ? "0 0 0 2px #bfdbfe" : "none",
                      }}
                    />
                  ))}
                  <input
                    type="color"
                    value={colorOverlay || "#000000"}
                    onChange={(e) =>
                      updateProperties(element.id, { colorOverlay: e.target.value })
                    }
                    className="w-6 h-6 p-0 rounded-md border border-gray-200 cursor-pointer overflow-hidden"
                    title={t('editPanel.imagePanel.customColor')}
                  />
                </div>
              </div>

              <NumSpinnerSlider
                label={t('editPanel.shapePanel.opacity')}
                value={Math.round(opacity * 100)}
                min={0} max={100}
                onChange={(v) => updateProperties(element.id, { opacity: v / 100 })}
              />

              <NumSpinnerSlider
                label={t('editPanel.imagePanel.saturation')}
                value={saturation}
                min={0} max={200}
                onChange={(v) => updateProperties(element.id, { saturation: v })}
              />

              <div className="flex gap-2 items-start">
                <div className="flex-1">
                  <NumSpinnerSlider
                    label={t('editPanel.imagePanel.glowIntensity')}
                    value={glow}
                    min={0} max={100}
                    onChange={(v) => updateProperties(element.id, { glow: v })}
                  />
                </div>
                <div className="pt-4 mt-1.5 text-center flex flex-col justify-end">
                  <span className="text-[10px] text-gray-400 leading-none mb-1">{t('editPanel.textPanel.color')}</span>
                  <input
                    type="color"
                    value={glowColor}
                    onChange={(e) =>
                      updateProperties(element.id, { glowColor: e.target.value })
                    }
                    className="w-7 h-7 p-0.5 rounded border border-gray-200 cursor-pointer shrink-0 bg-white"
                  />
                </div>
              </div>

              <NumSpinnerSlider
                label={t('editPanel.imagePanel.blur')}
                value={blur}
                min={0} max={20}
                onChange={(v) => updateProperties(element.id, { blur: v })}
              />

            </div>
          )}
        </section>

        {/* SCIENTIFIC ADJUSTMENTS -- Phase 10d. Every one of these is a
            whole-image adjustment (no per-region/selective variant), which
            is a deliberate constraint, not an oversight: that's the line
            journal policy draws between enhancement and manipulation. */}
        <section style={sectionCardStyle}>
          <SectionHeader
            title={t('editPanel.imagePanel.scientificAdjustments')}
            isOpen={sections.appearance}
            onToggle={() => toggleSection('appearance')}
          />
          {sections.appearance && (
            <div className="space-y-4 animate-fadeIn" style={{ padding: "2px 10px 10px" }}>

              {/* Phase 10e -- read-only, copyable record of every non-default
                  adjustment currently on this image. Live feedback while
                  editing; the values themselves are read straight off the
                  same node the sliders below write to, so this can never
                  drift out of sync with what's actually applied. */}
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    {t('editPanel.imagePanel.adjustmentsLabel')}
                  </span>
                  {adjustmentSummary.length > 0 && (
                    <button
                      onClick={handleCopySummary}
                      className="flex items-center gap-1 text-[10px] text-blue-500 hover:text-blue-700"
                    >
                      {summaryCopied ? <Check size={11} /> : <Copy size={11} />}
                      {summaryCopied ? t('editPanel.imagePanel.copied') : t('editPanel.imagePanel.copy')}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-gray-600 leading-snug">
                  {adjustmentSummary.length > 0
                    ? formatAdjustmentSummary(adjustmentSummary)
                    : t('editPanel.imagePanel.noAdjustments')}
                </p>
              </div>

              <NumSpinnerSlider
                label={t('editPanel.imagePanel.brightness')}
                value={brightness}
                min={-100} max={100}
                onChange={(v) => updateProperties(element.id, { brightness: v })}
              />

              <NumSpinnerSlider
                label={t('editPanel.imagePanel.contrast')}
                value={contrast}
                min={-100} max={100}
                onChange={(v) => updateProperties(element.id, { contrast: v })}
              />

              <NumSpinnerSlider
                label={t('editPanel.imagePanel.enhance')}
                value={enhance}
                min={-100} max={100}
                onChange={(v) => updateProperties(element.id, { enhance: v })}
              />

              <NumSpinnerSlider
                label={t('editPanel.imagePanel.hue')}
                value={hue}
                min={-180} max={180}
                onChange={(v) => updateProperties(element.id, { hue: v })}
              />

              <NumSpinnerSlider
                label={t('editPanel.imagePanel.luminance')}
                value={luminance}
                min={-100} max={100}
                onChange={(v) => updateProperties(element.id, { luminance: v })}
              />

              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-medium">{t('editPanel.imagePanel.grayscale')}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={grayscale}
                    onChange={(e) => updateProperties(element.id, { grayscale: e.target.checked })}
                  />
                  <div className="w-7 h-4 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-500" />
                </label>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-medium">{t('editPanel.imagePanel.invert')}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={invert}
                    onChange={(e) => updateProperties(element.id, { invert: e.target.checked })}
                  />
                  <div className="w-7 h-4 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-500" />
                </label>
              </div>

            </div>
          )}
        </section>


      </div>

      <ResetConfirmDialog visible={confirmReset} message={t('editPanel.imagePanel.resetConfirm')} onConfirm={doReset} onCancel={() => setConfirmReset(false)} />
    </div>
  );
};

export default ImageEditPanel;