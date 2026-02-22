# Slides Context

This folder contains slide workspace controls and the reducer that governs slide-level state transitions.

## Core Flow

1. `CanvaSlide.jsx` passes reducer-backed state and callbacks into `SlidesConsole`.
2. `SlidesConsole` provides add/select/delete/reorder/rename entry points.
3. `SlidesList` and card/menu components handle per-slide UI actions.
4. Events dispatch reducer actions in `slidesReducer.js`.

## `slidesReducer.js` Responsibilities

### Slide-level actions
- `ADD_SLIDE`: creates new slide with empty scene graph root and activates it.
- `SELECT_SLIDE`: marks one active slide.
- `REMOVE_SLIDE`: removes a slide, re-normalizes order, activates nearest neighbor.
- `REORDER_SLIDES`: repositions by index and normalizes order.
- `RENAME_SLIDE`: updates title.
- `UPDATE_ILLUSTRATION_NAME`: updates root-level illustration `name` (used by TopBar filename editing and future backend sync utility).

### Canvas-level actions
- `CHANGE_SLIDE_COLOUR`: updates slide and global color state.
- `UPDATE_CANVA_SIZE`: propagates width/height.
- `UPDATE_FIGURE_POS_ON_ALL_SLIDES`: shifts node positions when canvas anchor-based resize occurs.
- `UPDATE_SCENE_GRAPH`: direct scene graph replacement for active interactions.
	- Supports history metadata: `trackHistory`, `historyBeforeSceneGraph`, `historyLabel`.
- `UPDATE_FIGURE`: compatibility pathway to patch existing scene graph using flat figure data.
- `UNDO`: restore previous scene graph snapshot for the last tracked operation.
- `REDO`: re-apply the most recently undone operation.

### History model
- Stored in reducer state as:
	- `history.undoStack`
	- `history.redoStack`
	- `history.limit` (currently `10`)
- Entries are scene-graph snapshots:
	- `slideId`
	- `beforeSceneGraph`
	- `afterSceneGraph`
	- `label`, `timestamp`
- New tracked operation clears `redoStack`.

## Scene Graph Handling Notes
- Reducer intentionally preserves hierarchy where possible during `UPDATE_FIGURE`.
- For grouped nodes, property updates are preferred over naive world-transform overwrite.
- New dropped shapes are appended as root children when absent from graph.
- Snapshot-based history captures non-transform edits too (for example text content and arrow/line `points` changes).
- Illustration display name is stored at root-level `state.name`; slide names remain in `slide.title`.

## UI Components in this Folder
- `SlidesConsole.jsx`: collapsible right-side shell + top controls.
- `SlidesList.jsx`: list rendering and drag/reorder behavior.
- `SlideCard.jsx` / `SlideThumbnail.jsx`: visual card and preview.
- `SlideMenu.jsx`: per-item contextual actions.

## Invariants
- Exactly one slide should be active after each reducer transaction.
- `order` values are contiguous after add/remove/reorder.
- Every slide has a valid `sceneGraph.root` node.
- History keeps only the most recent 10 tracked operations.

## Theme Integration

- `SlideCard.jsx` imports `tw` from `src/theme/colors.js` for active border (`tw.borderSlideActive`) and editing input border.
- `SlidesConsole.jsx` imports `tw` for hover accent on icon buttons (`tw.hoverTextSlideActive`).
- `CanvaSlide.jsx` (parent) imports `brand` for `BASE_SLIDE_COLOUR` (`brand.white`).

## Maintenance Checklist
- When introducing new slide actions, update both reducer and console callback wiring.
- Keep thumbnail rendering assumptions synchronized with scene graph schema changes.
- Use `tw.*` or `brand.*` from `src/theme/colors.js` for any new colour references.
