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
- `addNodeToSceneGraph`, `removeNodeFromSceneGraph`
- `reorderChildren`
- `groupSelectedNodes` (mixed group + individual grouping)
- `ungroupOneLevel` (single-level unpack)

### Group/selection helpers
- `getTopLevelGroup`: finds root-level owning group for a node.
- `getGroupNodes`: returns all leaf nodes in a group subtree.
- `groupSelectedNodes`: creates a new parent group while preserving world transforms.
- `ungroupOneLevel`: removes a selected group and promotes its direct children to parent.

### Coordinate math
- `localToWorld` recursively composes parent transforms.
- Used to avoid corrupting local transforms when reading/writing grouped nodes.

## Rendering Helpers

### `ShapeUtils.jsx`
- `KonvaShapeRenderer`: runtime shape renderer for canvas editing.
- `SVGShapeRenderer`: export/thumbnail renderer for SVG output.
- `GradientUtils`: shared gradient parsing for both render targets.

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
