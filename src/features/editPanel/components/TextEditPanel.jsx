import {
  X,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  List,
  ListOrdered,
  IndentDecrease,
  IndentIncrease,
  RotateCw,
  Palette
} from "lucide-react";
import { NumSpinnerSlider, CustomDropdown, PaletteSwatches } from "@/components/ui";
import SharedHeader from "./SharedHeader";
import ResetConfirmDialog from "./ResetConfirmDialog";
import { useI18n } from "@/features/i18n";

import { useEffect, useState } from "react";

const CURVE_TYPES = [
  { value: "None", key: "none" },
  { value: "Arc", key: "arc" },
  { value: "Circular", key: "circular" },
  { value: "Wave", key: "wave" },
  { value: "S-Curve", key: "scurve" },
  { value: "Circle", key: "circle" },
];
// Picking a curve type at amount 0 renders plain text, so seed a visible bend.
const DEFAULT_CURVE_AMOUNT = 50;
const FONT_FAMILIES =["Roboto", "Inter", "Poppins", "Arial"];
const LINE_SPACINGS = [
  { value: 1.0, label: "1.0" },
  { value: 1.15, label: "1.15" },
  { value: 1.5, label: "1.5" },
  { value: 2.0, label: "2" },
];

const DEFAULT_TEXT_PROPS = {
  opacity: 1,
  curve: "None",
  curveAmount: 0,
  fontFamily: "Roboto",
  fontSize: 14,
  fill: "#000000",
  lineSpacing: 1.15,
  align: "left",
  vAlign: "bottom",
  bold: false,
  italic: false,
  underline: false,
  listStyle: "number",
  indent: 0,
  bgFill: "transparent",
  bgCornerRadius: 0,
  bgPadding: 0,
  bgStroke: "transparent",
  bgStrokeWidth: 0,
  letterSpacing: 0,
  textShadow: { enabled: false, color: "#000000", x: 2, y: 2 }
};

const DEFAULT_STYLE = {
  opacity: 1,
  curve: "None",
  curveAmount: 0,
  bgFill: "transparent",
  bgCornerRadius: 0,
  bgPadding: 0,
  bgStroke: "transparent",
  bgStrokeWidth: 0,
};

const DEFAULT_TYPOGRAPHY = {
  fontFamily: "Roboto",
  fontSize: 14,
  fill: "#000000",
  lineSpacing: 1.15,
  letterSpacing: 0,
  textShadow: { enabled: false, color: "#000000", x: 2, y: 2 }
};

const DEFAULT_ALIGNMENT = {
  align: "left",
  vAlign: "bottom",
  listStyle: "number",
  indent: 0,
  bold: false,
  italic: false,
  underline: false
};

const TextEditPanel = ({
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
  const [showPalette, setShowPalette] = useState(false);
  const update = (props) => {
    const fontStyle = [
      props.bold ?? element.bold ? "bold" : "",
      props.italic ?? element.italic ? "italic" : ""
    ]
      .filter(Boolean)
      .join(" ");

    updateProperties?.(element.id, {
      ...props,
      fontStyle,
      textDecoration:
        props.underline ?? element.underline
          ? "underline"
          : ""
    });
  };

  const [confirmReset, setConfirmReset] = useState(false);
  const resetText = () => setConfirmReset(true);
  const doReset = () => {
    setConfirmReset(false);
    update({ ...DEFAULT_TEXT_PROPS });
  };
  const resetStyle = () => update({ ...DEFAULT_STYLE });
  const resetTypography = () => update({ ...DEFAULT_TYPOGRAPHY });
  const resetAlignment = () => update({ ...DEFAULT_ALIGNMENT });

  const curveType = element.curve || "None";
  const align = element.align || "left";
  const vAlign = element.vAlign || "bottom";
  const listStyle = element.listStyle || "number";
  const bgFill = element.bgFill || "transparent";
  const textShadow = element.textShadow || { enabled: false, color: "#000000", x: 2, y: 2 };

  useEffect(() => {
    if (!onClose) return;

    const handleKey = (e) => {
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          document.activeElement?.tagName
        )
      ) return;

      if (e.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKey);
    return () =>
      window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const btn =
    "flex-1 p-2 flex items-center justify-center cursor-pointer " +
    "hover:bg-gray-100 transition";
  const activeBtn = "bg-blue-50 text-blue-600";
  const fieldRow = "grid grid-cols-[110px_1fr] items-center gap-3";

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
        onReset={resetText}
      />

      {/* BODY */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-5">

        {/* STYLE */}
        <section className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">{t('editPanel.textPanel.style')}</h3>
            <button onClick={resetStyle} className="text-xs text-blue-600 hover:underline">{t('editPanel.textPanel.reset')}</button>
          </div>

          <NumSpinnerSlider
            label={t('editPanel.textPanel.transparency')}
            value={Math.round((element.opacity ?? 1) * 100)}
            min={0}
            max={100}
            onChange={(v) => update({ opacity: v / 100 })}
          />

          {/* Curve */}
          <div className={fieldRow}>
            <label className="text-gray-500 text-xs">{t('editPanel.textPanel.curve')}</label>
            <CustomDropdown
              options={CURVE_TYPES.map(c => ({ value: c.value, label: t(`editPanel.textPanel.curveType.${c.key}`) }))}
              value={curveType}
              onChange={(v) => update(v !== "None" && !element.curveAmount ? { curve: v, curveAmount: DEFAULT_CURVE_AMOUNT } : { curve: v })}
              itemClassName="text-xs"
              buttonClassName="!h-8 !text-xs !border-gray-200 !rounded !bg-white"
            />
          </div>

          {/* Curve Amount */}
          {curveType !== "None" && (
            <div className={`space-y-2 animate-fadeIn`}>
              <NumSpinnerSlider
                label={t('editPanel.textPanel.curveAmount')}
                value={element.curveAmount ?? 0}
                min={-100}
                max={100}
                onChange={(v) => update({ curveAmount: v })}
              />
              <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!element.curveFlip}
                  onChange={(e) => update({ curveFlip: e.target.checked })}
                  className="rounded text-blue-500"
                />
                {t('editPanel.textPanel.flipPath')}
              </label>
            </div>
          )}

          <div className="pt-2">
            <span className="text-xs text-gray-500 mb-2 block">{t('editPanel.textPanel.textBoxBackground')}</span>
            <div className="flex border border-gray-200 rounded-lg overflow-hidden mb-2">
              {[{ value: "None", labelKey: "editPanel.textPanel.bgNone" }, { value: "Solid", labelKey: "editPanel.textPanel.bgSolid" }].map(bg => (
                <button
                  key={bg.value}
                  onClick={() => update({ bgFill: bg.value === "None" ? "transparent" : "#e5e7eb" })}
                  className={`flex-1 py-1 text-xs text-center hover:bg-gray-50 ${((bgFill === "transparent" && bg.value === "None") || (bgFill !== "transparent" && bg.value === "Solid")) ? "bg-blue-50 text-blue-600 font-medium" : "text-gray-500"}`}
                >
                  {t(bg.labelKey)}
                </button>
              ))}
            </div>

            {bgFill !== "transparent" && (
              <div className="space-y-3 p-3 bg-gray-50 rounded border border-gray-100">
                <div className="grid grid-cols-[80px_1fr] items-center gap-2">
                  <input type="color" value={bgFill} onChange={(e) => update({ bgFill: e.target.value })} className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0.5" />
                  <input value={bgFill} onChange={(e) => update({ bgFill: e.target.value })} className="h-8 text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-transparent flex-1 font-mono uppercase" />
                </div>
                <NumSpinnerSlider label={t('editPanel.textPanel.cornerRadius')} value={element.bgCornerRadius ?? 0} min={0} max={40} onChange={(v) => update({ bgCornerRadius: v })} />
                <NumSpinnerSlider label={t('editPanel.textPanel.padding')} value={element.bgPadding ?? 0} min={0} max={40} onChange={(v) => update({ bgPadding: v })} />
                <div className="border-t border-gray-200 pt-2 pb-1 mt-2">
                  <span className="text-[10px] uppercase font-semibold text-gray-400 mb-2 block">{t('editPanel.textPanel.boxBorder')}</span>
                  <div className="grid grid-cols-[80px_1fr] items-center gap-2 mb-2">
                    <input type="color" value={element.bgStroke || "#000000"} onChange={(e) => update({ bgStroke: e.target.value })} className="w-8 h-8 rounded border border-gray-200 cursor-pointer p-0.5 bg-white" />
                    <NumSpinnerSlider label={t('editPanel.textPanel.width')} value={element.bgStrokeWidth ?? 0} min={0} max={10} onChange={(v) => update({ bgStrokeWidth: v })} />
                  </div>
                </div>
              </div>
            )}
          </div>

        </section>

        <section className="space-y-4 border-t border-gray-200 pt-4">

          <div className="flex justify-between items-center">
            <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">{t('editPanel.textPanel.typography')}</h3>
            <button onClick={resetTypography} className="text-xs text-blue-600 hover:underline">{t('editPanel.textPanel.reset')}</button>
          </div>

          <div className={fieldRow}>
            <label className="text-gray-500 text-xs">{t('editPanel.textPanel.font')}</label>
            <CustomDropdown
              options={FONT_FAMILIES.map(f => ({ value: f, label: f }))}
              value={element.fontFamily || "Roboto"}
              onChange={(v) => update({ fontFamily: v })}
              itemClassName="text-xs"
              buttonClassName="!h-8 !text-[11px] !border-gray-200 !rounded !bg-white"
            />
          </div>

          <NumSpinnerSlider label={t('editPanel.textPanel.size')} value={element.fontSize ?? 14} min={1} max={500} onChange={(v) => update({ fontSize: v })} />

          <div className={fieldRow}>
            <div className="flex items-center justify-between gap-1 min-w-0">
              <label className="text-gray-500 text-xs">{t('editPanel.textPanel.color')}</label>
              <button
                type="button"
                onClick={() => setShowPalette(v => !v)}
                title={t('palette.toggle')}
                aria-label={t('palette.toggle')}
                aria-pressed={showPalette}
                className={`w-6 h-6 shrink-0 flex items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-100 ${showPalette ? 'bg-gray-200' : 'bg-white'}`}
              >
                <Palette size={13} />
              </button>
            </div>
            <div className="flex gap-2 items-center min-w-0">
              <input type="color" value={element.fill || "#000000"} onChange={(e) => update({ fill: e.target.value })} className="w-8 h-8 shrink-0 rounded border border-gray-200 cursor-pointer p-0.5" />
              <input value={element.fill || "#000000"} onChange={(e) => update({ fill: e.target.value })} className="flex-1 min-w-0 w-16 h-8 font-mono text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400 uppercase" />
            </div>
          </div>
          {showPalette && <PaletteSwatches value={element.fill || "#000000"} onPick={(hex) => update({ fill: hex })} />}

          <div className={fieldRow}>
            <label className="text-gray-500 text-xs">{t('editPanel.textPanel.lineSpacing')}</label>
            <CustomDropdown
              options={LINE_SPACINGS}
              value={element.lineSpacing || 1.15}
              onChange={(v) => update({ lineSpacing: v })}
              itemClassName="text-xs"
              buttonClassName="!h-8 !text-xs !border-gray-200 !rounded !bg-white"
            />
          </div>

          <NumSpinnerSlider label={t('editPanel.textPanel.letterSpacing')} value={element.letterSpacing ?? 0} min={-5} max={20} step={0.5} onChange={(v) => update({ letterSpacing: v })} />

          <div className="pt-2">
            <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer mb-2">
              <input type="checkbox" checked={textShadow.enabled} onChange={(e) => update({ textShadow: { ...textShadow, enabled: e.target.checked } })} className="rounded text-blue-500" />
              {t('editPanel.textPanel.textShadow')}
            </label>
            {textShadow.enabled && (
              <div className="pl-6 space-y-2">
                <div className="flex gap-2 justify-between">
                  <NumSpinnerSlider label="X" value={textShadow.x} min={-20} max={20} onChange={(v) => update({ textShadow: { ...textShadow, x: v } })} />
                  <NumSpinnerSlider label="Y" value={textShadow.y} min={-20} max={20} onChange={(v) => update({ textShadow: { ...textShadow, y: v } })} />
                </div>
                <div className="flex gap-2">
                  <input type="color" value={textShadow.color} onChange={e => update({ textShadow: { ...textShadow, color: e.target.value } })} className="w-8 h-8 rounded border border-gray-200 p-0.5" />
                  <input value={textShadow.color} onChange={e => update({ textShadow: { ...textShadow, color: e.target.value } })} className="w-full h-8 font-mono text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400 uppercase" />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ALIGNMENTS */}
        <section className="space-y-4 border-t border-gray-200 pt-4">
          <div className="flex justify-between items-center">
            <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">{t('editPanel.textPanel.alignment')}</h3>
            <button onClick={resetAlignment} className="text-xs text-blue-600 hover:underline">{t('editPanel.textPanel.reset')}</button>
          </div>

          <div className="flex justify-between items-center">
            <h3 className="text-gray-500 text-xs">{t('editPanel.textPanel.horizontal')}</h3>
            <div className="flex border border-gray-200 rounded-lg overflow-hidden w-[160px]">
              <AlignLeft size={28} className={`${btn} ${align === "left" && activeBtn}`} onClick={() => update({ align: "left" })} />
              <AlignCenter size={28} className={`${btn} ${align === "center" && activeBtn}`} onClick={() => update({ align: "center" })} />
              <AlignRight size={28} className={`${btn} ${align === "right" && activeBtn}`} onClick={() => update({ align: "right" })} />
              <AlignJustify size={28} className={`${btn} ${align === "justify" && activeBtn}`} onClick={() => update({ align: "justify" })} />
            </div>
          </div>

          <div className="flex justify-between items-center">
            <h3 className="text-gray-500 text-xs">{t('editPanel.textPanel.vertical')}</h3>
            <div className="flex border border-gray-200 rounded-lg overflow-hidden w-[160px]">
              <AlignVerticalJustifyStart size={28} className={`${btn} ${vAlign === "top" && activeBtn}`} onClick={() => update({ vAlign: "top" })} />
              <AlignVerticalJustifyCenter size={28} className={`${btn} ${vAlign === "middle" && activeBtn}`} onClick={() => update({ vAlign: "middle" })} />
              <AlignVerticalJustifyEnd size={28} className={`${btn} ${vAlign === "bottom" && activeBtn}`} onClick={() => update({ vAlign: "bottom" })} />
            </div>
          </div>

          <div className="flex justify-between items-center">
            <h3 className="text-gray-500 text-xs">{t('editPanel.textPanel.decoration')}</h3>
            <div className="flex border border-gray-200 rounded-lg overflow-hidden w-[160px]">
              <Bold size={28} className={`${btn} ${element.bold && activeBtn}`} onClick={() => update({ bold: !element.bold })} />
              <Italic size={28} className={`${btn} ${element.italic && activeBtn}`} onClick={() => update({ italic: !element.italic })} />
              <Underline size={28} className={`${btn} ${element.underline && activeBtn}`} onClick={() => update({ underline: !element.underline })} />
            </div>
          </div>
        </section>

        {/* LIST STYLE */}
        <section className="flex justify-between items-center border-t border-gray-200 pt-4 pb-2">
          <h3 className="text-gray-500 text-xs">{t('poster.textSettings.listStyle')}</h3>
          <div className="flex border border-gray-200 rounded-lg overflow-hidden w-[160px]">
            <List size={28} className={`${btn} ${listStyle === "bullet" && activeBtn}`} onClick={() => update({ listStyle: listStyle === "bullet" ? "none" : "bullet" })} />
            <ListOrdered size={28} className={`${btn} ${listStyle === "number" && activeBtn}`} onClick={() => update({ listStyle: listStyle === "number" ? "none" : "number" })} />
            <IndentDecrease size={28} className={btn} onClick={() => update({ indent: Math.max((element.indent || 0) - 1, 0) })} />
            <IndentIncrease size={28} className={btn} onClick={() => update({ indent: (element.indent || 0) + 1 })} />
          </div>
        </section>
      </div>

      <ResetConfirmDialog visible={confirmReset} message={t('editPanel.textPanel.resetConfirm')} onConfirm={doReset} onCancel={() => setConfirmReset(false)} />
    </div>
  );
};

export default TextEditPanel;