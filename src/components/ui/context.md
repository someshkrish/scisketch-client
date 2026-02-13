# UI Context

This folder contains reusable primitives used across canvas settings and dataset graph configuration UIs.

## Component Catalog

### `CustomDropdown.jsx`
- Single-select dropdown with outside-click close.
- Supports:
	- label + placeholder
	- disabled options
	- optional sub-label display
- Used heavily by graph creator configuration.

### `MultiSelectDropdown.jsx`
- Multi-select variant with count summary and select-all behavior.
- Emits full selected array via `onChange`.
- Used for matrix/wide data column selection.

### `NumericInput.jsx`
- Numeric input with up/down steppers.
- Shift-modified larger stepping (`SHIFT_MULTIPLIER`).
- Enforces minimum clamp before callback emit.

### `ToolTip.jsx`
- Lightweight hover tooltip wrapper (`group-hover` visibility).
- Used for icon and compact control affordances.

### Other primitives in folder
- `MenuItem.jsx`: menu row primitive (used in slider/options menus).
- `ResizeTooltip.jsx`: transient size overlay during canvas resize interactions.

## Shared UX Patterns
- Close-on-outside-click for popup primitives.
- Compact text sizing and constrained widths to support dense control panels.
- Callback-first architecture: primitives do not own domain state.

## Data and Event Contracts
- Controlled inputs expected for all value-bearing components (`value` + `onChange`).
- Parent components must provide valid options arrays (`{value,label}`) and stable keys.
- For performance-sensitive flows, parent should debounce expensive updates (done in canvas settings).

## Styling Notes
- Color tokens currently use existing Tailwind classes and project-specific hex values.
- If introducing new primitives, align with panel look-and-feel used by canvas/dataset flows.

## Maintenance Checklist
- Keep prop names and behavior consistent between single and multi select variants.
- Document any keyboard accessibility updates here (arrow navigation, enter selection, etc.) when added.
