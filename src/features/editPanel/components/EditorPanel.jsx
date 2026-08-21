import { EDIT_PANEL_REGISTRY } from "./editPanelRegistry";
import EmptyStatePanel from "./EmptyStatePanel";
import SymbolSlotsPanel from "./SymbolSlotsPanel";
import { useEffect, useRef } from "react";

// Exported so CanvasArea can keep the FloatingToolbar's auto-placement
// clear of this dock -- see FloatingToolbar's `avoidRect` prop.
export const EDITOR_PANEL_LEFT = 96;
export const EDITOR_PANEL_WIDTH = 272;

const panelShellStyle = {
  position: "absolute",
  left: EDITOR_PANEL_LEFT,
  top: "50%",
  transform: "translateY(-50%)",
  width: EDITOR_PANEL_WIDTH,
  maxHeight: "82vh",
  background: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: 18,
  boxShadow: "0 2px 8px rgba(15,23,42,.06)",
  display: "flex",
  flexDirection: "column",
  overflowY: "auto",
  overflowX: "hidden",
  // FloatingToolbar (same relative-positioned CanvasArea container) is a sibling
  // absolute element with an explicit z-40. Without an explicit zIndex here this
  // panel stacks below it regardless of DOM order, so the toolbar intercepts
  // clicks on whatever panel content it happens to overlap.
  zIndex: 50,
};

const EditorPanel = ({
  selectedElement,
  updateTransform,
  updateProperties,
  onArrange,
  onFlip,
  onDelete,
  onDuplicate,
  onClose,
  isPinned = false,
  onTogglePin,
  selectionIds,
  sceneGraph,
  onSelectAllSame,
  onApplySlotOverride,
  onRenameSlot,
  onUnassignSlot,
  onRenameSymbol,
}) => {
  const panelRef = useRef(null);

  // Always register the wheel handler hook (hooks must be called unconditionally)
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;

    const handler = (e) => e.stopPropagation();

    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  // If nothing is selected, show the empty panel
  if (!selectedElement) {
    return (
      <div
        ref={panelRef}
        className="editor-panel"
        style={panelShellStyle}
        onWheel={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <EmptyStatePanel />
      </div>
    );
  }

  const transform = selectedElement.transform || {};
  const properties = selectedElement.properties || {};
  const normalizedElement = {
    ...selectedElement,
    ...properties,
    ...transform,
    id: selectedElement.id,
    type:
      selectedElement.type ||
      selectedElement.shape?.type ||
      properties.type ||
      selectedElement.metadata?.type ||
      selectedElement.kind ||
      selectedElement.elementType ||
      selectedElement.shapeType ||
      null,
    x: transform.x ?? selectedElement.x ?? 0,
    y: transform.y ?? selectedElement.y ?? 0,
    rotation: transform.rotation ?? selectedElement.rotation ?? 0,
    scaleX: transform.scaleX ?? selectedElement.scaleX ?? 1,
    scaleY: transform.scaleY ?? selectedElement.scaleY ?? 1,
  };

  // Normalize the element type from a few common locations so we can
  // match shapes that store their type under nested properties.
  const elementType =
    normalizedElement.type ||
    null;

  // Dev-only debug log to inspect the selected element and resolved type
  if (process.env.NODE_ENV !== "production") {
    // eslint-disable-next-line no-console
    console.log("EditorPanel: resolved elementType ->", elementType, "selectedElement ->", normalizedElement);
  }

  // Phase 9e -- a symbol instance is `type: 'group'`, which has no entry in
  // EDIT_PANEL_REGISTRY (a plain group has no fill/appearance of its own),
  // so it's checked ahead of the type-based lookup rather than added as a
  // registry entry keyed on `type` -- the panel choice here depends on a
  // property (symbolId), not the node's structural type.
  let PanelComponent = normalizedElement.symbolId ? SymbolSlotsPanel : null;

  // Try a direct registry lookup first
  if (!PanelComponent) PanelComponent = elementType ? EDIT_PANEL_REGISTRY[elementType] : null;

  // If we couldn't find a panel, heuristically detect line-like elements
  if (!PanelComponent) {
    const hasPoints = Boolean(normalizedElement.points || (normalizedElement.shape && normalizedElement.shape.points));
    const hasPointer = Boolean(normalizedElement.pointerLength || normalizedElement.pointerWidth);

    if (hasPoints || hasPointer) {
      PanelComponent = EDIT_PANEL_REGISTRY["line"] || EDIT_PANEL_REGISTRY["shape"] || EmptyStatePanel;
    }
  }

  // Final fallbacks
  PanelComponent = PanelComponent || EDIT_PANEL_REGISTRY["shape"] || EmptyStatePanel;

  return (
    <div
      ref={panelRef}
      className="editor-panel"
      style={panelShellStyle}
      onWheel={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <PanelComponent
        element={normalizedElement}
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
        onSelectAllSame={onSelectAllSame}
        selectionIds={selectionIds}
        onApplySlotOverride={onApplySlotOverride}
        onRenameSlot={onRenameSlot}
        onUnassignSlot={onUnassignSlot}
        onRenameSymbol={onRenameSymbol}
      />
    </div>
  );
};

export default EditorPanel;
