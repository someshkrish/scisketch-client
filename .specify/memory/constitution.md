<!--
  Sync Impact Report
  ═══════════════════
  Version change: N/A → 1.0.0 (initial ratification)
  Modified principles: N/A (first version)
  Added sections:
    - Core Principles (6 principles)
    - Architecture Constraints
    - Development Workflow
    - Governance
  Removed sections: N/A
  Templates requiring updates:
    - .specify/templates/plan-template.md        ✅ compatible (Constitution Check section exists)
    - .specify/templates/spec-template.md         ✅ compatible (no constitution-specific refs needed)
    - .specify/templates/tasks-template.md        ✅ compatible (phase structure supports principles)
    - .specify/templates/checklist-template.md    ✅ compatible
  Follow-up TODOs: none
-->

# SciSketch Constitution

## Core Principles

### I. Centralized Theming (NON-NEGOTIABLE)

Every colour value used across the application MUST be defined in
`src/theme/colors.js`. No component may hardcode hex, RGB, or HSL
literals directly.

- The `brand` export provides core identity hex values for JS
  style props and inline `style={}` usage.
- The `tw` export provides pre-built Tailwind arbitrary-value class
  fragments so JIT can tree-shake them.
- Domain-specific exports (`canvas`, `ruler`, `grid`, `feedback`,
  `ui`, `chart`, `shapes`, `pickerPalette`) scope colours to their
  consuming subsystem.
- When a new colour is needed, add it to `src/theme/colors.js`
  first, then consume the export — never the raw value.
- Legacy `THEME` in `utils/chartConstants.js` re-exports from `tw`
  helpers and MUST NOT be extended with new hardcoded values.

**Rationale**: A single source of truth for colours prevents
palette drift, enables global theme changes, and ensures Tailwind
JIT sees every arbitrary-value class literal.

### II. Feature-Folder Architecture

Functionalities MUST be grouped by domain into dedicated folders
under `src/components/`. Each domain folder contains only the
components, hooks, and helpers specific to that feature.

- `canva/` — canvas viewport, stage rendering, selection, settings.
  - `canva/tools/` — canvas-specific tool layers (ruler, grid,
    alignment guides, selection manager).
- `slides/` — slide CRUD, reducer, thumbnails, reordering.
- `toolbar/` — contextual shape menus and transform panels.
- `dataset-graph/` — dataset upload, table editing, graph config,
  Plotly rendering.
- `icons/` — SVG icon asset archives, metadata scripts, licenses.
- `ui/` — reusable UI primitives (dropdowns, tooltips, message
  boxes, numeric inputs).
- `utils/` — scene graph model, shape renderers, serialization.
- `data/` — static shape/line definition data.
- `theme/` — centralised colour definitions (see Principle I).

New features MUST create or extend the appropriate domain folder.
Cross-cutting utilities belong in `utils/`; shared UI primitives
belong in `ui/`. Components MUST NOT import logic from unrelated
domain folders without explicit justification.

**Rationale**: Colocating related code reduces navigation overhead,
limits blast radius of changes, and makes feature boundaries
explicit.

### III. Context Documentation

Every folder under `src/components/` MUST contain a `context.md`
file that describes:

1. The folder's purpose and scope.
2. Component responsibilities (high-level).
3. State ownership and data flow contracts.
4. Theme integration (which exports from `colors.js` are used).
5. A maintenance checklist for future contributors.

`context.md` files MUST be updated whenever:
- A component is added, removed, or renamed.
- State ownership or data contracts change.
- New colour exports are consumed.

**Rationale**: Context files serve as living documentation that
keeps AI agents and human developers oriented without reading
every source file.

### IV. Clean State Ownership

State MUST be owned at exactly one level and transferred via
explicit callbacks, reducers, or props — never duplicated across
siblings.

- Slide/canvas state is owned by `slidesReducer.js` and mutated
  exclusively through its action types.
- Dataset/graph state is owned by
  `DatasetAndGraphIllustrationPage.jsx`.
- Canvas viewport state (zoom, pan, toggles) is owned by
  `Canvas.jsx`.
- UI primitives are stateless regarding domain data; they accept
  `value` + `onChange` controlled-input contracts.
- Scene graph (`sceneGraph`) is the canonical render/edit data
  model for the canvas — all mutations flow through
  `setSceneGraph` dispatching `UPDATE_SCENE_GRAPH`.

**Rationale**: Single ownership eliminates conflicting updates,
simplifies debugging, and makes data flow traceable through the
component tree.

### V. Dependency Isolation

Shared dependencies and cross-cutting concerns MUST be maintained
separately from feature code.

- Third-party integrations (Konva, Plotly, papaparse, xlsx) MUST
  be wrapped or consumed through adapter layers, not scattered
  across feature components.
- Shape rendering adapters (`KonvaShapeRenderer`,
  `SVGShapeRenderer`, `GradientUtils`) live in `utils/` and expose
  a uniform API to consumers.
- Chart constants and type mappings live in
  `utils/chartConstants.js`.
- Static shape/line definitions live in `data/shapesAndLines.jsx`.

When adding a new external dependency:
1. Document it in `package.json` with a version constraint.
2. Create or extend an adapter in `utils/` if the dependency
   touches more than one feature folder.
3. Update the relevant `context.md` file(s).

**Rationale**: Isolating dependencies behind adapters reduces
coupling, makes library migrations tractable, and keeps feature
code focused on business logic.

### VI. Scene Graph as Single Source of Truth

The hierarchical scene graph (`{ root, nodes }`) is the canonical
data model for all canvas rendering and editing.

- Every visual element on the canvas MUST exist as a node in the
  active slide's `sceneGraph`.
- Flat `figure` arrays are a compatibility pathway only; new
  features MUST use scene graph operations from
  `SceneGraphUtils.js`.
- Grouping and ungrouping operate on the scene graph hierarchy;
  world transforms MUST be computed via `localToWorld` to prevent
  visual jumps.
- Every slide MUST have a valid `sceneGraph.root` node after any
  reducer transaction.

**Rationale**: A single hierarchical model eliminates
representation drift between flat and tree structures, supports
nested groups, and provides a stable serialization target.

## Architecture Constraints

- **Runtime**: React 19 + Vite (dev/build), deployed as a static
  SPA.
- **Canvas engine**: `react-konva` (Konva.js) for interactive
  editing; SVG renderer for export/thumbnails.
- **Charting**: `react-plotly.js` / `plotly.js` for dataset graph
  rendering.
- **Styling**: Tailwind CSS v4 with JIT. Arbitrary-value classes
  MUST be registered in the `tw` export of `colors.js`.
- **Persistence**: `localStorage` — slides serialized as `layers`
  format (`version: '2.0'`).
- **Icons**: Licensed SVG archives under `icons/` with
  license-first folder layout. Metadata generated by Python
  scripts (`index.py`, `drawiolib.py`).
- **Minimum canvas dimension**: 90 px (enforced in transform and
  bounds logic).
- **DPI**: 96 DPI assumed for unit conversions (`px ↔ in ↔ cm`).
- **Keyboard conventions**: `Ctrl/Cmd + G` for group/ungroup on
  canvas.

## Development Workflow

- **Folder creation**: When adding a new feature area, create a
  domain folder under `src/components/`, add a `context.md` file
  immediately, and wire it into the appropriate entry flow
  (`CanvaSlide.jsx` or `DatasetAndGraphIllustrationPage.jsx`).
- **Colour additions**: Add to `src/theme/colors.js` → add `tw.*`
  entry if Tailwind class needed → consume export in component →
  document in folder `context.md` under "Theme Integration".
- **Scene graph changes**: Update `SceneGraphUtils.js` → update
  `slidesReducer.js` if action types change → update
  `canva/context.md` and `utils/context.md`.
- **Component contracts**: Callback-first architecture. UI
  primitives MUST NOT own domain state. Controlled inputs
  (`value` + `onChange`) are required for all value-bearing
  components.
- **Toast notifications**: Use `useMessageBox` hook +
  `<MessageBoxPortal />` for transient feedback. Do not create
  ad-hoc notification systems.

## Governance

This constitution supersedes all informal conventions and MUST be
consulted before architectural decisions.

- **Amendments**: Any change to principles requires updating this
  document, incrementing the version, and propagating changes to
  affected `context.md` files and templates under
  `.specify/templates/`.
- **Versioning**: MAJOR.MINOR.PATCH semantic versioning.
  - MAJOR: Principle removal or backward-incompatible redefinition.
  - MINOR: New principle or materially expanded guidance.
  - PATCH: Wording clarifications, typo fixes, non-semantic
    refinements.
- **Compliance**: All PRs and code reviews MUST verify adherence
  to these principles. Violations MUST be justified in writing
  (e.g., in the PR description or a Complexity Tracking table in
  the implementation plan).
- **Context.md audit**: After any constitution amendment, all
  `context.md` files MUST be reviewed for alignment with updated
  principles.
- **Guidance**: Use folder-level `context.md` files as runtime
  development guidance for both human developers and AI agents.

**Version**: 1.0.0 | **Ratified**: 2026-02-15 | **Last Amended**: 2026-02-15
