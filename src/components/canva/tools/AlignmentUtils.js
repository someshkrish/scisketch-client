/* ═══════════════════════════════════════════════════════════
   SciSketch — Shared Alignment Utilities
   ═══════════════════════════════════════════════════════════
   Pure functions for alignment position computation.
   Used by BOTH AlignmentGuides.jsx (visual rendering) and
   SnappingHelper.jsx (snap offset calculation) to ensure
   identical detection logic — no duplication.
   ═══════════════════════════════════════════════════════════ */

/**
 * Get world-coordinate bounds of a Konva node using getClientRect().
 * Handles rotation, scale, and parent transforms correctly —
 * identical to how AlignmentGuides computes shape bounds.
 *
 * @param {object} node  - Konva node
 * @param {object} stage - Konva stage reference
 * @returns {{ left: number, top: number, right: number, bottom: number,
 *             centerX: number, centerY: number, width: number, height: number,
 *             isRotated: boolean }}
 */
export function getShapeWorldBounds(node, stage) {
  const scale = stage.scaleX();
  const box = node.getClientRect();
  const worldX1 = (box.x - stage.x()) / scale;
  const worldY1 = (box.y - stage.y()) / scale;
  const w = box.width / scale;
  const h = box.height / scale;

  const rotation = node.rotation() % 360;
  const isRotated =
    Math.abs(rotation) > 1 && Math.abs(rotation) < 359;

  return {
    left: worldX1,
    top: worldY1,
    right: worldX1 + w,
    bottom: worldY1 + h,
    centerX: worldX1 + w / 2,
    centerY: worldY1 + h / 2,
    width: w,
    height: h,
    isRotated,
  };
}

/**
 * Compute bounding box of multiple nodes in world coords.
 * Uses getClientRect() for accuracy (rotation-safe).
 *
 * @param {object[]} nodes - Konva nodes
 * @param {object} stage  - Konva stage reference
 * @returns {{ left, top, right, bottom, centerX, centerY, width, height }}
 */
export function computeSelectionWorldBounds(nodes, stage) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;

  const individualBounds = [];

  for (const node of nodes) {
    const b = getShapeWorldBounds(node, stage);
    individualBounds.push(b);
    minX = Math.min(minX, b.left);
    minY = Math.min(minY, b.top);
    maxX = Math.max(maxX, b.right);
    maxY = Math.max(maxY, b.bottom);
  }

  const w = maxX - minX;
  const h = maxY - minY;

  return {
    left: minX,
    top: minY,
    right: maxX,
    bottom: maxY,
    centerX: minX + w / 2,
    centerY: minY + h / 2,
    width: w,
    height: h,
    individualBounds,
  };
}

/**
 * Collect all alignment-relevant positions from canvas bounds and other shapes.
 * Returns a flat list of { axis, position, sourceId, sourceType } objects.
 *
 * Both SnappingHelper (for offset calculation) and AlignmentGuides
 * (for visual threshold checking) consume this output, ensuring
 * identical detection geometry.
 *
 * @param {object}   stage         - Konva stage reference
 * @param {string[]} selectedIds   - IDs of selected / dragging shapes
 * @param {object[]} allShapes     - All shapes from scene graph
 * @param {number}   canvasWidth   - Canvas width in world units
 * @param {number}   canvasHeight  - Canvas height in world units
 * @param {number}   canvasOffsetX - Canvas X offset in world units
 * @param {number}   canvasOffsetY - Canvas Y offset in world units
 * @returns {{ canvasPositions: object[], shapePositions: object[],
 *             otherShapeBounds: Map<string, object> }}
 */
export function collectAlignmentPositions(
  stage,
  selectedIds,
  allShapes,
  canvasWidth,
  canvasHeight,
  canvasOffsetX = 0,
  canvasOffsetY = 0,
) {
  const canvasPositions = [];
  const shapePositions = [];
  const otherShapeBounds = new Map(); // id → bounds (reused by callers)

  // ── Canvas edge & center positions ──────────────────────
  const canvasLeft = canvasOffsetX;
  const canvasRight = canvasOffsetX + canvasWidth;
  const canvasTop = canvasOffsetY;
  const canvasBottom = canvasOffsetY + canvasHeight;
  const canvasCenterX = canvasOffsetX + canvasWidth / 2;
  const canvasCenterY = canvasOffsetY + canvasHeight / 2;

  canvasPositions.push(
    { axis: 'x', position: canvasLeft,    sourceId: 'canvas', sourceType: 'canvas', edge: 'left' },
    { axis: 'x', position: canvasRight,   sourceId: 'canvas', sourceType: 'canvas', edge: 'right' },
    { axis: 'x', position: canvasCenterX, sourceId: 'canvas', sourceType: 'canvas', edge: 'centerX' },
    { axis: 'y', position: canvasTop,     sourceId: 'canvas', sourceType: 'canvas', edge: 'top' },
    { axis: 'y', position: canvasBottom,  sourceId: 'canvas', sourceType: 'canvas', edge: 'bottom' },
    { axis: 'y', position: canvasCenterY, sourceId: 'canvas', sourceType: 'canvas', edge: 'centerY' },
  );

  // ── Other shapes' edge & center positions ───────────────
  const selectedSet = new Set(selectedIds);
  const otherShapes = allShapes.filter(s => !selectedSet.has(s.id));

  for (const shape of otherShapes) {
    const shapeNode = stage.findOne(`#${shape.id}`);
    if (!shapeNode) continue;

    // Skip shapes that are descendants of a selected group node
    // (prevents a group from snapping to its own children)
    let isInsideSelectedGroup = false;
    let ancestor = shapeNode.parent;
    while (ancestor) {
      if (ancestor.id && selectedSet.has(ancestor.id())) {
        isInsideSelectedGroup = true;
        break;
      }
      ancestor = ancestor.parent;
    }
    if (isInsideSelectedGroup) continue;

    const bounds = getShapeWorldBounds(shapeNode, stage);
    otherShapeBounds.set(shape.id, bounds);

    shapePositions.push(
      { axis: 'x', position: bounds.left,    sourceId: shape.id, sourceType: 'shape', edge: 'left' },
      { axis: 'x', position: bounds.right,   sourceId: shape.id, sourceType: 'shape', edge: 'right' },
      { axis: 'x', position: bounds.centerX, sourceId: shape.id, sourceType: 'shape', edge: 'centerX' },
      { axis: 'y', position: bounds.top,     sourceId: shape.id, sourceType: 'shape', edge: 'top' },
      { axis: 'y', position: bounds.bottom,  sourceId: shape.id, sourceType: 'shape', edge: 'bottom' },
      { axis: 'y', position: bounds.centerY, sourceId: shape.id, sourceType: 'shape', edge: 'centerY' },
    );
  }

  return { canvasPositions, shapePositions, otherShapeBounds };
}
