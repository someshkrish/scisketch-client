import { useState } from "react";
import { ChevronRight, RotateCw, Unlink } from "lucide-react";
import SharedHeader from "./SharedHeader";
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

const SectionHeader = ({ title, isOpen, onToggle }) => (
  <div style={sectionHeaderStyle} onClick={onToggle}>
    <span style={sectionLabelStyle}>{title}</span>
    <div style={{ color: "#94A3B8", transition: "transform 0.2s", transform: isOpen ? "rotate(90deg)" : "rotate(0deg)" }}>
      <ChevronRight size={13} />
    </div>
  </div>
);

// Slot row: swatch + hex + editable name, mirrors ShapeEditPanel's ColorRow
// layout so a symbol's recolour UI reads as the same control the rest of
// the app already uses for fill.
const SlotRow = ({ slot, resolvedColor, isOverridden, onColorChange, onReset, onNameChange }) => {
  const { t } = useI18n();
  const [name, setName] = useState(slot.name);
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 8,
      padding: "0 9px", height: 34,
      background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 9,
    }}>
      <label style={{ display: "flex", alignItems: "center", cursor: "pointer" }}>
        <input
          type="color"
          value={resolvedColor}
          onChange={(e) => onColorChange(e.target.value)}
          style={{ width: 0, height: 0, opacity: 0, position: "absolute" }}
        />
        <div style={{
          width: 16, height: 16, borderRadius: 5,
          background: resolvedColor,
          border: "1px solid rgba(15,23,42,.12)",
          flexShrink: 0,
        }} />
      </label>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => { if (name.trim() && name !== slot.name) onNameChange(name.trim()); }}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        style={{
          flex: 1, minWidth: 0, border: "none", outline: "none",
          background: "transparent", fontSize: 12, color: "#0F172A",
        }}
      />
      {isOverridden && (
        <button
          onClick={onReset}
          title={t('editPanel.symbolSlots.resetToDefault')}
          style={{ border: "none", background: "transparent", color: "#94A3B8", cursor: "pointer", display: "flex" }}
        >
          <RotateCw size={12} />
        </button>
      )}
    </div>
  );
};

/**
 * Phase 9e -- shown when a symbol instance itself (not a materialized
 * child) is selected. Two things live here on purpose:
 *   - per-slot recolour, which writes `slotOverrides` on THIS instance only
 *     (onApplySlotOverride) -- the master and sibling instances never see it.
 *   - slot rename + unassign, which edit the shared symbol definition
 *     (onRenameSlot / onUnassignSlot) -- visible from any instance's panel
 *     since they're not geometry edits and don't need an "Edit master"
 *     session, but they do affect every instance of the symbol.
 * These two categories are kept in visually separate sections so which
 * scope an action affects is never ambiguous.
 */
const SymbolSlotsPanel = ({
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
  onApplySlotOverride,
  onRenameSlot,
  onUnassignSlot,
  onRenameSymbol,
}) => {
  const { t } = useI18n();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const symbolId = element.symbolId;
  const symbol = sceneGraph?.symbols?.[symbolId];
  const slotOverrides = element.slotOverrides || {};

  if (!symbol) return null;

  const assignmentsBySlot = Object.values(symbol.nodes || {}).reduce((acc, node) => {
    const slotId = node.properties?.fillSlot;
    if (!slotId) return acc;
    (acc[slotId] = acc[slotId] || []).push(node);
    return acc;
  }, {});

  return (
    <div
      className="flex flex-col h-full select-none"
      style={{ background: "#FFFFFF", color: "#0F172A", fontSize: 13, fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif" }}
    >
      <SharedHeader
        element={{ ...element, name: symbol.name, type: "symbol" }}
        updateTransform={updateTransform}
        updateProperties={updateProperties}
        onArrange={onArrange}
        onFlip={onFlip}
        onDelete={onDelete}
        onDuplicate={onDuplicate}
        onClose={onClose}
        isPinned={isPinned}
        onTogglePin={onTogglePin}
        onRename={onRenameSymbol ? (name) => onRenameSymbol(symbolId, name) : undefined}
        hideSize
      />

      <div className="flex-1 overflow-y-auto p-2">
        <section style={sectionCardStyle}>
          <SectionHeader title={t('editPanel.symbolSlots.colourSlots')} isOpen onToggle={() => {}} />
          <div style={{ padding: "2px 10px 10px", display: "flex", flexDirection: "column", gap: 6 }}>
            {!symbol.slots?.length && (
              <p style={{ fontSize: 11.5, color: "#94A3B8", padding: "4px 0" }}>
                {t('editPanel.symbolSlots.noSolidFills')}
              </p>
            )}
            {(symbol.slots || []).map((slot) => {
              const isOverridden = slotOverrides[slot.id] !== undefined;
              const resolvedColor = isOverridden ? slotOverrides[slot.id] : slot.defaultColor;
              return (
                <SlotRow
                  key={slot.id}
                  slot={slot}
                  resolvedColor={resolvedColor}
                  isOverridden={isOverridden}
                  onColorChange={(color) => onApplySlotOverride(element.id, { ...slotOverrides, [slot.id]: color })}
                  onReset={() => {
                    const { [slot.id]: _removed, ...rest } = slotOverrides;
                    onApplySlotOverride(element.id, rest);
                  }}
                  onNameChange={(name) => onRenameSlot(symbolId, slot.id, name)}
                />
              );
            })}
          </div>
        </section>

        {!!symbol.slots?.length && (
          <section style={sectionCardStyle}>
            <SectionHeader title={t('editPanel.symbolSlots.advanced')} isOpen={advancedOpen} onToggle={() => setAdvancedOpen((v) => !v)} />
            {advancedOpen && (
              <div style={{ padding: "2px 10px 10px", display: "flex", flexDirection: "column", gap: 8 }}>
                <p style={{ fontSize: 10.5, color: "#94A3B8" }}>
                  {t('editPanel.symbolSlots.unassignHint')}
                </p>
                {symbol.slots.map((slot) => (
                  <div key={slot.id}>
                    <div style={{ fontSize: 10.5, fontWeight: 620, color: "#64748B", marginBottom: 3 }}>{slot.name}</div>
                    {(assignmentsBySlot[slot.id] || []).map((node) => (
                      <div
                        key={node.id}
                        style={{
                          display: "flex", alignItems: "center", justifyContent: "space-between",
                          padding: "3px 6px", borderRadius: 6,
                        }}
                      >
                        <span style={{ fontSize: 11, color: "#0F172A" }}>{node.type}</span>
                        <button
                          onClick={() => onUnassignSlot(symbolId, node.id)}
                          title={t('editPanel.symbolSlots.unassignFromSlot')}
                          style={{ border: "none", background: "transparent", color: "#94A3B8", cursor: "pointer", display: "flex" }}
                        >
                          <Unlink size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default SymbolSlotsPanel;
