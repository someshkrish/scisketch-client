# Components Context

This folder contains the primary UI orchestration for two major product flows:
1) slide-based illustration editing and 2) dataset/graph exploration.

## Primary Entry Flows

### 1) Illustration flow (Top bar + Slides + Canvas + Left sidebar)
- `CanvaSlide.jsx` is the orchestration hub.
- It initializes slide state from `localStorage` (`slidesState`) or falls back to bundled `shapes.json`.
- It normalizes incoming layer data into `slides[]` with one active slide and per-slide `sceneGraph`.
- Top-level state `name` is the illustration filename source of truth (separate from per-slide `title`).
- It wires three core surfaces:
	- `SlidesConsole` (right side): slide CRUD, select, reorder, rename
	- `Canvas` (center): canvas rendering/editing and scene graph mutation
	- `SideBar` (left): icon/shape/line insertion panels

### 2) Dataset + graph flow
- `DatasetAndGraphIllustrationPage.jsx` owns uploaded datasets, selected dataset/subdataset, graph mode, and graph config.
- Uses CSV/Excel parsers (`papaparse`, `xlsx`) and generates Plotly-compatible traces/layout.
- Delegates UI to `dataset-graph/Sidebar`, `GraphCreatorPanel`, `TableView`, and `GraphView`.

### 3) Protein Visualization (PDB) flow
- `pdb/PdbPanel.jsx` (triggered from `SideBar`) allows users to search the PDB database or upload `.pdb`/`.cif` files.
- `pdb/ProteinViewerModal.jsx` renders the 3D structure using Mol*.
- Upon "Save & Insert", it captures a high-resolution snapshot and inserts it as an `image` node into the active slide's scene graph.
- Includes a dedicated `isSaving` state to show a loading overlay during the export process.

## State Ownership and Data Movement

### Slide/canvas state
- Owned by reducer in `slides/slidesReducer.js`.
- Mutation methods passed from `CanvaSlide`:
	- `setSceneGraph` → reducer `UPDATE_SCENE_GRAPH`
	- `setColour` → reducer `CHANGE_SLIDE_COLOUR`
	- `setDimensions` → reducer `UPDATE_CANVA_SIZE`
	- `setFigurePositionsOnAllSlides` → reducer `UPDATE_FIGURE_POS_ON_ALL_SLIDES`
- Undo/redo is reducer-managed using a capped history stack (`10` operations).
- Persisted on each reducer state change back to `localStorage` as `layers` format (`version: '2.0'`).
- History stacks are intentionally excluded from persistence.

### Shape insertion flow
- Left `SideBar` toggles `IconsTemplatesPanel` for `search`, `shapes`, and `lines` modes.
- `onAddShape` in `CanvaSlide` dispatches `ADD_SHAPE`; reducer appends into active slide scene graph.
- Canvas drag/drop insertion also writes directly to scene graph and is history-tracked.

### Dataset/graph state
- Dataset page stores arrays of dataset rows + nested UI structure (datasets, items, graphs, analyses).
- Graph generation derives column types on sample rows, validates required config, and creates `currentGraph` payload consumed by Plotly.

## Component Responsibilities (High Level)
- `TopBar.jsx`: document name editing, top controls shell, and wired undo/redo triggers (tooltips now show plain `Undo` / `Redo` labels without shortcut strings).
- `CanvaSlide.jsx`: root orchestrator for illustration editing session.
- `Canvas.jsx`: viewport/canvas settings wrapper around `canva/CanvasArea.jsx`.
- `SideBar.jsx`: left vertical tool launcher.
- `pdb/PdbPanel.jsx`: sidebar panel for protein discovery and loading.
- `pdb/ProteinViewerModal.jsx`: modal-based Mol* 3D viewer and styler.
- `ui/ShortcutsHelp.jsx`: bottom-left shortcuts helper FAB with OS-aware icon (Mac command / Windows logo / Linux icon) and hover menu listing keyboard shortcuts.
- `DatasetAndGraphIllustrationPage.jsx`: end-to-end graphing workflow page.

## Known Behavior Notes
- Scene graph is the canonical render/edit data model for canvas.
- Grouping and ungrouping are keyboard-driven in canvas:
	- `Ctrl/Cmd + G` with 2+ selected objects creates a new group.
	- `Ctrl/Cmd + G` with one selected group performs one-level ungroup.
- Global undo/redo shortcuts are handled in `CanvaSlide`:
	- `Ctrl/Cmd + Z` -> undo
	- `Ctrl/Cmd + Shift + Z` or `Ctrl/Cmd + Y` -> redo
- Shortcut discoverability is surfaced via `ShortcutsHelp` (rendered in `IllustrationPage.jsx`) instead of embedding shortcut text inside undo/redo tooltips.
- Reducer includes compatibility behavior for flat `figure` updates while preserving group hierarchy where possible.
- TopBar filename editing commits via callback into reducer action `UPDATE_ILLUSTRATION_NAME` (currently local state + localStorage only; backend sync utility to be added separately).

## Centralized Theme

All colours are centralized in `src/theme/colors.js`. No component should hardcode hex values directly.

| Export | Purpose | Consumers |
|--------|---------|----------|
| `brand` | Core identity hex values (primary, accent, secondary, border, etc.) | Canvas/JS style props, inline `style={}` |
| `tw` | Pre-built Tailwind class fragments (`text-[#2D4A3E]`, etc.) for JIT safety | Tailwind `className` strings |
| `canvas` | Konva editor colours (selection, transformer, guides) | `CanvasArea`, alignment tools |
| `ruler` / `grid` | Ruler & grid overlay colours | `Ruler.jsx`, `Grid.jsx` |
| `feedback` | Semantic toast/alert palettes (info/success/warning/error) | `MessageBox.jsx` |
| `ui` | Shared component colours (tooltip, range slider, shortcuts FAB/panel sizing + colours) | UI primitives |
| `chart` | Graph/chart defaults (palette, axis, legend) | `DatasetAndGraphIllustrationPage` |
| `shapes` | Shape template defaults (fill, stroke, fallback) | `ShapeToolbar`, `ShapeUtils`, `shapesAndLines` |
| `pickerPalette` | Colour picker swatch rows | `CanvasSettings.jsx` |

Legacy `THEME` object in `utils/chartConstants.js` now re-exports from `tw` helpers.

## Maintenance Checklist
- Update this file when adding/removing major flows or moving state ownership.
- Keep data contract changes synchronized with `slidesReducer`, `CanvasArea`, and dataset graph components.
- When adding new colours, add them to `src/theme/colors.js` first; never hardcode hex values in components.
- If adding new Tailwind arbitrary-value classes, add a corresponding `tw.*` entry so JIT can tree-shake them.
