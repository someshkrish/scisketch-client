# Toolbar Context

This folder provides contextual editing surfaces on top of canvas selection: right-click shape menu and floating transform panel.

## Interaction Flow

1. User selects shape/group on canvas.
2. `CanvasArea` opens `ShapeContextMenu` on context menu events.
3. Menu action callbacks (`onArrange`, `onFlip`, `onAction`, etc.) are delegated back to canvas logic.
4. For transform-focused edits, `TransformPanel` opens near selection and sends `onUpdate` patches.

## `ShapeToolbar.jsx` (context menu)
- Exposes nested menus:
	- Edit panel
	- Arrange (front/back ordering)
	- Transform trigger
	- Flip (conditional by shape type)
	- Crop options
	- Lock options
	- More actions (copy/delete/etc.)
- Designed as callback-driven UI: menu is stateless about data model and defers mutations upstream.

## `TransformPanel.jsx`
- Supports rotation for all compatible shapes.
- Supports unit + width/height controls for dimension-capable types (`rect`, `image`, `img`).
- Includes lock toggle for ratio behavior and reset action.
- Emits normalized update patches (`width`, `height`, `rotation`, `scaleX/scaleY`) through `onUpdate`.
- These emitted patches are committed through `CanvasArea` as undoable history operations.

## Important Notes
- Some menu options are placeholders unless corresponding handlers are implemented in `CanvasArea`.
- Transform panel keeps local UI state and syncs from incoming `shape` props when not actively editing.
- Ratio handling in panel uses internal constants; if this changes, update UX expectations and docs.
- Context-menu and transform-panel changes (including text property edits and arrow/line point edits) participate in undo/redo history.

## Integration Contracts
- Required props for `ShapeContextMenu`:
	- `selectedShape`, `position`, `onClose`
	- mutation callbacks for arrange/flip/crop/action/update
- Required props for `TransformPanel`:
	- `shape`, `position`, `onUpdate`

## Theme Integration

- `ShapeToolbar.jsx` imports `shapes` from `src/theme/colors.js` for default fill colour (`shapes.defaultFill`).
- No hardcoded hex values; all shape defaults flow from the centralized theme.

## Maintenance Checklist
- Keep action IDs in menu in sync with switch handlers in `CanvasArea`.
- Ensure shape-type capability checks match renderer-supported shape semantics.
- When adding new default shape colours, extend the `shapes` export in `src/theme/colors.js`.
