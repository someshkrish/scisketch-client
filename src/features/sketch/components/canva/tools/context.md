# Canvas Tools Context

**Purpose**: Utilities and helpers for canvas interactions

## Overview

This folder contains specialized tools that enhance canvas editing capabilities:
- Grid rendering and snap target generation
- Ruler guides with drag-and-drop positioning
- Alignment guidelines for shape-to-shape positioning
- **Snapping system** for magnetic alignment (NEW)
- Selection helpers and measurement tools
- **PDB Snapshots**: Captured via `pdb/ProteinViewerModal.jsx` and inserted as Konva `Image` nodes.

## Snapping System (SnappingHelper.jsx)

### Purpose

Provides magnetic snapping behavior for canvas objects (single nodes, multi-selections, groups) to grid lines, ruler guides, and alignment guides during drag operations.

### Key Concepts

**Snap Targets**: Lines or points on the canvas that attract shape edges:
- **Grid lines**: Generated from grid configuration  
- **Ruler guides**: User-placed vertical/horizontal guides
- **Alignment guides**: Dynamic guides from shape-to-shape relationships

**Snap Threshold**: Distance within which snapping engages (default 8px screen space, scales with zoom)

**Force-Move Jump**: When user drags forcefully past a snap point (>threshold), object "jumps over" by placing it threshold+1 pixels beyond the snap position

**Priority Ordering**: When multiple targets are within threshold, snap to highest priority:
1. Ruler guides (priority 3) - user-placed, most authoritative
2. Alignment guides (priority 2) - contextual shape relationships
3. Grid lines (priority 1) - background grid

### Configuration

**SNAP_THRESHOLD** (8px): Primary constant controlling snap sensitivity - modify at module top in `SnappingHelper.jsx`

All snap behavior derives from this single value:
- Snap engagement: within SNAP_THRESHOLD distance
- Force-jump placement: at target + SNAP_THRESHOLD + 1

### Core Functions

#### `createSnapContext(draggingNodeIds, startPos)`
Factory for snap state per drag operation. Tracks last snaps, force-jump flags, and drag progression.

#### `collectSnapTargets(gridConfig, rulerConfig, alignmentConfig)`
Gathers all available snap targets from enabled sources. Returns filtered array based on viewport and feature toggles.

#### `computeSnapOffset(draggingNodes, worldPos, sceneGraph, snapContext, snapConfig)`
Main algorithm: finds nearest snap target per axis, handles force-jump detection, returns offset to apply.

#### `computeBoundingBox(nodes, sceneGraph)`
Computes axis-aligned bounding box for single node, multi-selection, or group. Used to determine snap candidate edges (left, right, top, bottom).

### Integration Points

**CanvasArea.jsx**: 
- `handleDragStart`: Initialize snap context
- `handleDragMove`: Compute snap offset, apply to node position before scene graph update
- `handleDragEnd`: Clear snap context and visual feedback

**Grid.jsx**: Exposes grid line positions (via gridSize, canvas dimensions)

**Ruler.jsx**: Exposes ruler guide positions (via guides state)

**AlignmentGuides.jsx**: Exposes active alignment guide positions

### Performance

**Target**: <2ms snap calculations per frame, 60fps maintained

**Optimizations**:
- Spatial culling: filter targets to viewport bounds + margin
- Axis separation: only check vertical targets for X-axis, horizontal for Y-axis
- Early exit: stop searching after highest-priority snap found
- Cached guide positions: read from existing component state, don't recalculate

### Snap Behavior Details

**Bidirectional Snapping**: Snap works in all directions (no directional restrictions)

**Force-Move Override**: 
- User drags shape to snap point → snaps
- User continues dragging forcefully (>8px past snap) → shape jumps to 9px beyond snap position
- User drags back toward snap point from any direction → snapping re-engages normally

**Multi-Selection**: 
- Snaps unified bounding box of all selected nodes
- Maintains relative positions of selected shapes
- Applies snap offset equally to all nodes

**Grouped Objects**:
- When dragging a group, the group's own children are excluded from snap targets
- `collectAlignmentPositions` walks each candidate shape's Konva parent chain; if any ancestor's ID is in the selected set, the shape is skipped
- This prevents self-snapping (group snapping to its own children at distance ~0)
- Groups snap to canvas edges, grid, rulers, and other non-member shapes normally

**Zoom Awareness**:
- Threshold scales with zoom: `thresholdWorld = SNAP_THRESHOLD / zoomFactor`
- Maintains consistent screen-space feel at all zoom levels (10%-1000%)

### Visual Feedback

Active snap targets can be highlighted using:
- `canvasGuide` color (#4CAF8E) from theme/colors.js
- Pass active snap target IDs to Grid/Ruler components for highlighting
- Or render overlay lines in SnappingHelper (future enhancement)

## AlignmentUtils.js

### Group-Aware Target Filtering

`collectAlignmentPositions` is the shared utility consumed by both `SnappingHelper.jsx` (offset calculation) and `AlignmentGuides.jsx` (visual rendering). It walks each candidate shape's Konva parent chain to detect whether the shape lives inside a selected group. If so, the shape is excluded from alignment/snap targets. This single check covers all snap and guide scenarios for grouped objects.

## Dependencies

- **SceneGraphUtils**: Coordinate transforms, bounds calculations
- **theme/colors.js**: Canvas tool colors (using existing canvasGuide color)
- **React Konva**: Node position manipulation during drag

## Testing

See `specs/001-canvas-snap-guides/quickstart.md` for:
- Manual test scenarios (5 test cases)
- Performance profiling with Chrome DevTools
- Debug logging examples
- Edge case validation

## Related Docs

- Feature spec: `specs/001-canvas-snap-guides/spec.md`
- Research: `specs/001-canvas-snap-guides/research.md`
- Data model: `specs/001-canvas-snap-guides/data-model.md`
- API contracts: `specs/001-canvas-snap-guides/contracts/component-contracts.md`
