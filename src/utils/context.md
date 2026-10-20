# Utils Context

This folder defines the canvas data model helpers (scene graph), shape render adapters (Konva/SVG), and serialization utilities used by slide/canvas flows.

## Data Model: Scene Graph

### Primary schema
- `sceneGraph = { root, nodes }`
- Each node:
	- `id`, `type`, `parent`, `children[]`
	- `transform` (`x,y,rotation,scaleX,scaleY,skewX,skewY`)
	- `properties` (render + interaction attributes)
	- `metadata` (`createdAt`, `modifiedAt`)

### Key utility files
- `SceneGraph.js`: class-style helper wrapper (add/update/remove/traverse/serialize).
- `SceneGraphUtils.js`: functional helpers used directly by reducers/canvas runtime.

## Core Utility Flows (`SceneGraphUtils.js`)

### Conversion helpers
- `figureToSceneGraph`: flat figure -> root/child graph.
- `sceneGraphToFigure`: graph -> flat world-coordinate shapes (compatibility path).
- `sceneGraphToRenderTree`: graph -> hierarchical render tree for Konva group rendering.

### Mutation helpers
- `updateNodeTransform`, `updateGroupTransform`
- `updateNodeProperties`
- `addNodeToSceneGraph`
- `removeNodesWithSubtrees` (`ClipboardUtils.js`: delete/cut; removes subtrees and prunes plain groups left empty)
- `reorderChildren`
- `groupSelectedNodes` (mixed group + individual grouping)
- `ungroupOneLevel` (single-level unpack)

### Group/selection helpers
- `getTopLevelGroup`: finds root-level owning group for a node.
- `getGroupNodes`: returns all leaf nodes in a group subtree.
- `groupSelectedNodes`: creates a new parent group while preserving world transforms.
- `ungroupOneLevel`: removes a selected group and promotes its direct children to parent.

### `groupSelectedNodes` step-by-step (simple)
1. Validate input scene graph and selected IDs.
2. Remove duplicates/invalid IDs and ignore root.
3. Keep only top-level selected items (drop children whose ancestor is also selected).
4. Decide parent for new group:
	- same parent for all selected -> use that parent
	- mixed parents -> use root
5. Compute world transforms for selected items and choose group anchor (`min x`, `min y`).
6. Convert group anchor from world space into parent-local transform.
7. Create new group node with default properties and metadata.
8. Update parent children order:
	- remove moved nodes
	- insert new group at earliest selected index
9. For each moved node:
	- remove from old parent if needed
	- convert node world transform into new-group local transform
	- set `parent = newGroupId`
	- append to new group `children`
10. Return updated `sceneGraph` and `newGroupId` for selection.

Why this approach is used:
- Keeps the visual position stable (no jumps) after grouping.
- Supports grouping mixed selections (groups + individual nodes).
- Prevents double-moving descendants when both parent and child were selected.

### Coordinate math
- `localToWorld` recursively composes parent transforms.
- Used to avoid corrupting local transforms when reading/writing grouped nodes.

## Rendering Helpers

### `ShapeUtils.jsx`
- `KonvaShapeRenderer`: runtime shape renderer for canvas editing.
- `SVGShapeRenderer`: export/thumbnail renderer for SVG output.
- `GradientUtils`: shared gradient parsing for both render targets.

### Text alignment story (canvas vs thumbnail)
- Problem observed:
	- Text in canvas looked slightly shifted compared to thumbnail/SVG render.
	- Other primitives were fine; mismatch was specific to text origin/baseline behavior.
- Root cause:
	- Konva text uses `x/y` for node position and `offsetX/offsetY` for drawing origin.
	- In this project, Konva text uses center-like offsets for stable rotate/transform behavior.
	- SVG text uses absolute `x/y`, where `y` is baseline-based (not top-left).
	- SVG branch initially did not mirror Konva offset-origin math, causing drift.

### Theme Integration
- `ShapeUtils.jsx` imports `shapes as shapeColors` from `src/theme/colors.js` for fallback fill/stroke values.
- `SVGSceneRenderer.jsx` imports `shapes as shapeColors` for SVG fallback fill.
- No component in this folder hardcodes hex colour values.

### Positioning semantics reference
- Konva:
	- `x`, `y` = position relative to parent.
	- `offsetX`, `offsetY` = shift drawing origin without changing stored `x/y`.
- SVG:
	- `x`, `y` = absolute glyph placement, with `y` at baseline.
	- `dx`, `dy` = relative shifts from current text position.

### Fix applied in `ShapeUtils.jsx`
- In SVG text renderer, compute width/height the same way as Konva text path.
- Derive equivalent offsets (`offsetX = width/2`, `offsetY = height/2`).
- Render SVG text using origin-adjusted coordinates:
	- `x = shape.x - offsetX`
	- `y = shape.y - offsetY + fontSize * 0.81` (baseline compensation)
- Use consistent anchor behavior with Konva-centered origin assumptions.

### Regression guard
- If Konva text offset strategy changes, update SVG text coordinate mapping at the same time.
- Keep canvas and thumbnail parity checks for text in manual QA.

### `SVGSceneRenderer.jsx`
- Renders scene graph hierarchy as nested SVG `<g>` elements.
- Preserves transform nesting semantics similar to Konva groups.
- Extracts gradient and arrow marker definitions for SVG defs block construction.

## Critical Invariants
- Group/local transform integrity: never overwrite grouped local coordinates with world values unintentionally.
- Parent-child links must stay consistent (`parent` reference + parent `children[]`).
- Root node should remain non-renderable (`type: 'root'`) and stable.
- Ungroup operation must only unpack one level; nested groups must remain intact.

## Integration Points
- `slidesReducer` uses conversion/mutation helpers for figure and graph updates.
- `CanvasArea` relies on render-tree conversion + transform update helpers during interactions.
- Thumbnail/export features depend on SVG renderer parity with Konva transform behavior.

## Maintenance Checklist
- Any schema change must be reflected in:
	- reducer update paths
	- canvas render/mutation logic
	- SVG rendering helpers
- Add tests or manual regression checks for grouped/nested transform operations after utility changes.

## Global API error reporting
- `installApiErrorReporter.js` (installed in `main.jsx` right after `installCsrfFetch`) wraps `fetch`; same-origin 5xx responses and network failures fire a `scisketch:api-error` window event. `components/GlobalApiErrorToast.jsx` (mounted in `main.jsx`) shows one throttled, neutral i18n toast (`common.serverError.*` / `common.networkError.*`) — never server-provided text. 4xx are not reported.
- Opt out per call with `fetch(url, { suppressErrorToast: true })` when the caller already shows its own failure UI.
- `MountOnFirstOpen.jsx` — lazy-modal gate (mounts on first open, keeps state, wraps in `ErrorBoundary` + `Suspense`).
