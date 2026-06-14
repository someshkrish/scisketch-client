import { EDIT_PANEL_REGISTRY } from "./editPanelRegistry";
import EmptyStatePanel from "./EmptyStatePanel";
import { useEffect, useRef } from "react";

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
  onSelectAllSame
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
        className="editor-panel absolute left-24 top-1/2 -translate-y-1/2 w-[320px] h-[700px] bg-white rounded-2xl border border-gray-200 shadow-xl flex flex-col overflow-hidden"
        onWheel={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <EmptyStatePanel />
      </div>
    );
  }

  // Normalize the element type from a few common locations so we can
  // match shapes that store their type under nested properties.
  const elementType =
    selectedElement.type ||
    selectedElement.shape?.type ||
    selectedElement.properties?.type ||
    selectedElement.metadata?.type ||
    selectedElement.kind ||
    selectedElement.elementType ||
    selectedElement.shapeType ||
    null;

  // Dev-only debug log to inspect the selected element and resolved type
  if (process.env.NODE_ENV !== "production") {
    // eslint-disable-next-line no-console
    console.log("EditorPanel: resolved elementType ->", elementType, "selectedElement ->", selectedElement);
  }

  // Try a direct registry lookup first
  let PanelComponent = elementType ? EDIT_PANEL_REGISTRY[elementType] : null;

  // If we couldn't find a panel, heuristically detect line-like elements
  if (!PanelComponent) {
    const hasPoints = Boolean(selectedElement.points || selectedElement.properties?.points || (selectedElement.shape && selectedElement.shape.points));
    const hasPointer = Boolean(selectedElement.pointerLength || selectedElement.properties?.pointerLength || selectedElement.pointerWidth || selectedElement.properties?.pointerWidth);

    if (hasPoints || hasPointer) {
      PanelComponent = EDIT_PANEL_REGISTRY["line"] || EDIT_PANEL_REGISTRY["shape"] || EmptyStatePanel;
    }
  }

  // Final fallbacks
  PanelComponent = PanelComponent || EDIT_PANEL_REGISTRY["shape"] || EmptyStatePanel;

  return (
    <div
      ref={panelRef}
      className="editor-panel absolute left-24 top-1/2 -translate-y-1/2 w-[320px] h-[700px] bg-white rounded-2xl border border-gray-200 shadow-xl flex flex-col overflow-hidden"
      onWheel={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <PanelComponent
        element={selectedElement}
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
      />
    </div>
  );
};

export default EditorPanel;
