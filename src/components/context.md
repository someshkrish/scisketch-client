# Components Context

This folder contains the primary UI orchestration for two major product flows:
1) slide-based illustration editing and 2) dataset/graph exploration.

## Primary Entry Flows

### 1) Illustration flow (Top bar + Slides + Canvas + Left sidebar)
- `CanvaSlide.jsx` is the orchestration hub.
- It initializes slide state from `localStorage` (`slidesState`) or falls back to bundled `shapes.json`.
- It normalizes incoming layer data into `slides[]` with one active slide and per-slide `sceneGraph`.
- It wires three core surfaces:
	- `SlidesConsole` (right side): slide CRUD, select, reorder, rename
	- `Canvas` (center): canvas rendering/editing and scene graph mutation
	- `SideBar` (left): icon/shape/line insertion panels

### 2) Dataset + graph flow
- `DatasetAndGraphIllustrationPage.jsx` owns uploaded datasets, selected dataset/subdataset, graph mode, and graph config.
- Uses CSV/Excel parsers (`papaparse`, `xlsx`) and generates Plotly-compatible traces/layout.
- Delegates UI to `dataset-graph/Sidebar`, `GraphCreatorPanel`, `TableView`, and `GraphView`.

## State Ownership and Data Movement

### Slide/canvas state
- Owned by reducer in `slides/slidesReducer.js`.
- Mutation methods passed from `CanvaSlide`:
	- `setFigure` → reducer `UPDATE_FIGURE`
	- `setSceneGraph` → reducer `UPDATE_SCENE_GRAPH`
	- `setColour` → reducer `CHANGE_SLIDE_COLOUR`
	- `setDimensions` → reducer `UPDATE_CANVA_SIZE`
	- `setFigurePositionsOnAllSlides` → reducer `UPDATE_FIGURE_POS_ON_ALL_SLIDES`
- Persisted on each reducer state change back to `localStorage` as `layers` format (`version: '2.0'`).

### Shape insertion flow
- Left `SideBar` toggles `IconsTemplatesPanel` for `search`, `shapes`, and `lines` modes.
- `onAddShape` in `CanvaSlide` appends to active slide’s flat `figure` list; reducer patches/creates scene graph nodes.

### Dataset/graph state
- Dataset page stores arrays of dataset rows + nested UI structure (datasets, items, graphs, analyses).
- Graph generation derives column types on sample rows, validates required config, and creates `currentGraph` payload consumed by Plotly.

## Component Responsibilities (High Level)
- `TopBar.jsx`: document name editing, top controls shell (menu/upload/undo/redo UI).
- `CanvaSlide.jsx`: root orchestrator for illustration editing session.
- `Canvas.jsx`: viewport/canvas settings wrapper around `canva/CanvasArea.jsx`.
- `SideBar.jsx`: left vertical tool launcher.
- `DatasetAndGraphIllustrationPage.jsx`: end-to-end graphing workflow page.

## Known Behavior Notes
- Scene graph is the canonical render/edit data model for canvas.
- Grouping and ungrouping are keyboard-driven in canvas:
	- `Ctrl/Cmd + G` with 2+ selected objects creates a new group.
	- `Ctrl/Cmd + G` with one selected group performs one-level ungroup.
- Reducer includes compatibility behavior for flat `figure` updates while preserving group hierarchy where possible.

## Maintenance Checklist
- Update this file when adding/removing major flows or moving state ownership.
- Keep data contract changes synchronized with `slidesReducer`, `CanvasArea`, and dataset graph components.
