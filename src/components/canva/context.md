# Canva Context

This folder implements the editable Konva stage, viewport mechanics, selection UX, and canvas-level settings.

## Core Architecture

### `Canvas.jsx` (wrapper/controller)
- Owns viewport-level state: zoom %, stage position, grid/ruler/guidelines toggles, canvas size model.
- Computes viewport offsets and handles resize recentering.
- Passes all control/state into `CanvasArea.jsx`, plus UI components:
	- `ZoomSlider.jsx`
	- `CanvasSettings.jsx`

### `CanvasArea.jsx` (main runtime)
- Responsible for rendering scene graph into Konva `Stage` + `Layer`s.
- Converts `activeSlide.sceneGraph` into render tree via `sceneGraphToRenderTree`.
- Triggers a `window.dispatchEvent(new CustomEvent('canvas-mousedown'))` on canvas click to safely close external React UI panels (like Sidebar templates) without interfering with Konva's internal event propagation.
- Handles:
	- camera panning/zoom anchoring
	- selection rectangle
	- shape/group click selection
	- drag/transform sync back into scene graph (`updateNodeTransform`, `updateGroupTransform`)
	- context menu and transform panel integration
	- drop-to-canvas insertion flow
	- 20px auto-offset duplication workflows (`handleDuplicate`)

## Rendering and Mutation Flow

### Shape Rendering (`ShapeUtils.jsx`)
- **Wrapper Components**: Complex shapes (`KonvaRectComponent`, `KonvaCircleComponent`) use local React refs to toggle `.cache()` on the underlying Konva node when effects (drop shadows, blur, glow) are enabled. This prevents shadows from rendering "inside" transparent elements.
- **Text Backgrounds**: Text elements with `bgFill` utilize a specialized `<KonvaTextWithBg>` component that measures text bounds via `useLayoutEffect` to dynamically render a fitted background rectangle.
- **Line/Arrow Pivots**: Line groups dynamically compute the visual center of their coordinate arrays (`midX`, `midY`) and apply them as `offsetX`/`offsetY` so that free-rotation pivots naturally around the center of the path rather than its origin.
- **Stroke Positions**: Shapes map `strokePosition` ("inside", "outside", "center") to geometrical bounds calculations (adjusting radius or width/height offsets) prior to passing properties to Konva elements.

### SVG Asset Parsing (`svgColors.js`)
- SVGs are parsed by reading the DOM tree of the imported file. 
- Elements (`path`, `rect`, `circle`, etc.) are indexed by their traversal order (`layer_0`, `layer_1`). 
- `overrideSVGColorsToDataUrl` injects inline styles/attributes per-index, allowing users to independently edit the color, stroke, and opacity of every individual vector object within an imported biological asset.

### Mutation Flow
1. `activeSlide.sceneGraph` received from parent.
2. Render tree built from hierarchical nodes (group + shape nodes).
3. Konva nodes render with event handlers.
4. On drag/transform, current Konva world values are pushed into scene graph updates.
5. `setSceneGraph(activeSlide.id, nextSceneGraph, options)` dispatches reducer mutation upstream.
	- `options.trackHistory: false` for live per-frame updates (drag/transform move).
	- `options.trackHistory: true` + `options.historyBeforeSceneGraph` for end-of-operation commits.

## Selection Flow

### Selection manager
- `tools/Selection.js` stores selected node IDs and group IDs as sets.
- Hook `useSelection(sceneGraph)` keeps selection object bound to latest graph reference.

### User interactions
- Click shape: single select unless modifier key (`shift/ctrl/cmd`) for toggle.
- Clicking grouped children resolves to top/root group selection via `groupIdVsParentMap` + `getTopLevelGroup` fallback.
- Box select (`mouse down/move/up` on empty stage) intersects `.selectable` nodes and promotes grouped members to root group IDs.
- `Ctrl/Cmd + G` keyboard flow in `CanvasArea`:
	- single selected group -> `ungroupOneLevel`
	- multi-selection (2+) -> `groupSelectedNodes`
	- Both operations fire an auto-dismissing toast notification via `useMessageBox`:
		- **Group**: success toast — `"Grouped! — N objects joined as "<truncated-id>…""` (2.5s, bottom-center).
		- **Ungroup**: info toast — `"Group dissolved — Ungrouped "<truncated-id>…" — objects are now independent."` (2.5s, bottom-center).
	- Toast rendering is handled by `<MessageBoxPortal />` rendered at the bottom of the `CanvasArea` JSX tree.
- Escape clears selection and transient overlays.
- Arrow-key nudging:
	- `Arrow` moves selected object/group/multi-selection by 1px.
	- `Shift + Arrow` moves by 10px.
	- Each keypress is committed as one undoable operation.

## Undo/Redo Tracking Integration

- History commits are operation-based (not frame-based).
- Dragging and transforming use a two-phase flow:
	- start: capture pre-operation scene graph snapshot
	- move: live updates with `trackHistory: false`
	- end: single commit with `trackHistory: true` and captured `historyBeforeSceneGraph`
- Property edits from context menu / transform panel are history-tracked via `handleUpdateShape`.
	- Includes text property changes.
	- Includes arrow/line `points` edits (curves/bends/flips).
- Object lifecycle edits are history-tracked:
	- add object (sidebar add or canvas drop)
	- delete object/group leaf cleanup
- Group/ungroup and arrange operations are committed as discrete history entries.

## Canvas Tools

### `ZoomSlider.jsx`
- Nonlinear slider mapping:
	- left half: `10% -> 100%`
	- right half: `100% -> 1000%`
- Buttons use exponential zoom (`1.08x` factor).
- Menu toggles ruler, grid (with size submenu), guidelines.

### `CanvasSettings.jsx`
- Edits canvas width/height with unit conversion (`px`, `in`, `cm`) using 96 DPI.
- Supports aspect lock, presets, reset, and color picker modes.
- Debounced input updates to avoid high-frequency stage recalculation.
- During transform handles, syncs local input state from stage transform values.

### Tool layer components (`tools/`)
- `Ruler.jsx`: ruler rendering synced to stage camera.
- `Grid.jsx`: visible-world grid lines with scale-adjusted stroke width.
- `AlignmentGuides.jsx`: frame-loop alignment hints, highlight boxes, spacing and edge/center guides.
- `SnappingHelper.jsx`: magnetic snapping system for grid, ruler, and alignment guides. See `tools/context.md` for full documentation.

## Toast Notifications

- `CanvasArea` uses the `useMessageBox` hook (from `../ui/MessageBox`) for imperative toast messages.
- `showMessage(opts)` pushes a toast; `<MessageBoxPortal />` must be in JSX for rendering.
- Currently used for group/ungroup feedback; can be extended for any canvas action feedback (e.g., delete, lock, export).

## Important Constraints
- Min canvas dimension is clamped (90 px in transform/bounds logic).
- Group children are generally non-draggable directly; root group drag handles top-level movement.
- Ungroup behavior is one-level only: direct children are promoted; nested groups remain grouped.
- Snapping and alignment guides exclude shapes that are descendants of the currently selected group (via Konva parent-chain walk in `AlignmentUtils.collectAlignmentPositions`). This prevents groups from self-snapping to their own children.

## Theme Integration

All canvas colours are sourced from `src/theme/colors.js`:
- `CanvasArea.jsx` imports `canvas as C` for selection fill/stroke, transformer colours, anchor styles, and guide colours.
- `CanvasSettings.jsx` imports `brand`, `tw`, and `pickerPalette` for accent colours and swatch arrays.
- `ZoomSlider.jsx` imports `ui` for range slider fill/track values.
- `Ruler.jsx` imports `ruler as R` for tick, text, guide, tooltip, and context menu colours.
- `Grid.jsx` imports `grid as gridColors` for grid stroke colour.
- `AlignmentGuides.jsx` imports `canvas as C` for guide, align, spacing, highlight, and rotation bound colours.

No component in this folder hardcodes hex values; all colours flow from the centralized theme.

## Extension Checklist
- Add new keyboard shortcuts inside `CanvasArea` keydown effect and document collisions.
- If introducing new scene graph transforms, keep renderer (`sceneGraphToRenderTree`) and mutation helpers in sync.
- Validate selection behavior for grouped and nested grouped shapes after interaction changes.
- When adding new toast messages, use the existing `showMessage` call in `CanvasArea`; keep messages concise and auto-dismiss (2–4s).
- Avoid toast z-index conflicts with context menus and transform panel (toast layer is `z-[9999]`).
- When adding new canvas colours, define them in `canvas` export of `src/theme/colors.js`.
