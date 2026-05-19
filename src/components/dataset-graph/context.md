# Dataset Graph Context

This folder powers the dataset exploration experience: hierarchical dataset navigation, table editing, graph configuration, and Plotly rendering.

## End-to-End Flow

1. User uploads dataset files (CSV/XLSX/XLS) from page-level controls.
2. Parsed rows are stored in `datasets[]` with nested structures (`items`, `graphs`, `analyses`).
3. Left sidebar selection decides active dataset and active subdataset item.
4. User configures graph type + variable mapping in graph creator panel.
5. Graph generation builds `plotData` + `layout` and stores `currentGraph`.
6. Main panel toggles between editable table view and graph view.

## Component Responsibilities

### `Sidebar.jsx`
- Collapsible nested navigator with three levels:
	- dataset
	- subdataset/column item
	- graph/analysis entries
- Handles expansion state, active selection highlighting, and file-input trigger.
- Emits callbacks for context menus and graph selection.

### `GraphCreatorPanel.jsx`
- Chart type picker grouped by category from `utils/chartConstants`.
- Dynamic config form by chart class:
	- categorical
	- continuous
	- matrix (supports `long` vs `wide` data layout)
	- other
- Uses shared dropdown primitives (`CustomDropdown`, `MultiSelectDropdown`).
- Calls `handleCreateGraph` to produce graph artifact.

### `TableView.jsx`
- Paginated table with top pager controls.
- Supports direct cell editing (double-click), commit on blur/Enter, cancel on Escape.
- Consumes prepared `tableData`, `tableColumns`, and editing handlers from parent.

### `GraphView.jsx`
- Thin wrapper around `react-plotly.js`.
- Uses `currentGraph.plotData` and `currentGraph.layout`.
- Enables resize handling and `scrollZoom`.

## Data Contract Expectations
- `datasets[activeIndex].data` must be array of row objects.
- Graph config keys expected by generation pipeline include:
	- `xAxis`, `yAxis`, `grouping`, `sample`, `category`, `value`
	- matrix mode: `dataLayout`, `rowLabel`, `dataColumns`
- `currentGraph` should include at minimum:
	- `name`, `type`, `config`, `plotData`, `layout`

## Column Type Heuristics
- Type detection samples early rows and labels columns as continuous if most non-empty values are numeric.
- This heuristic influences dropdown options and validation.

## UX/Behavior Notes
- Graph creation short-circuits when required mapping is missing.
- Existing graph entries are shown in hierarchy and can be re-opened.
- Sidebar active visuals intentionally distinguish dataset breadcrumb vs active child graph.

## Theme Integration

All colours are sourced from `src/theme/colors.js` via the `tw` and `brand` exports:
- `Sidebar.jsx` → `tw`, `brand` — active/inactive item states, expansion borders, gradient fills.
- `GraphCreatorPanel.jsx` → `brand` — panel bg, dropdown accents, toggle buttons, generate button.
- `TableView.jsx` → `tw` — table header bg/text, focus borders.
- `GraphView.jsx` → `tw` — graph title text colour.

Legacy `THEME` object in `utils/chartConstants.js` now re-exports from `tw` helpers and should not be extended with new hardcoded values.

## Maintenance Checklist
- Keep chart category constants (`chartConstants.js`) synchronized with form rendering logic here.
- If graph config schema changes, update both creator controls and `DatasetAndGraphIllustrationPage` generation logic.
- Validate matrix (`wide`) flow after any dropdown or data normalization changes.
- Add new colours to `src/theme/colors.js`; do not hardcode hex values in components.
