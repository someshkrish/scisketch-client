/* ═══════════════════════════════════════════════════════════
   SciSketch — Canvas Snapping Helper
   ═══════════════════════════════════════════════════════════ */

import {
  computeSelectionWorldBounds,
} from './AlignmentUtils';

/* ═══════════════════════════════════════════════════════════
   Snap Threshold Configuration
   ═══════════════════════════════════════════════════════════
   SNAP_THRESHOLD is the PRIMARY constant defining snap sensitivity.
   All snap behavior derives from this single value.
   Modify here to adjust snap "magnetism" globally.
   ═══════════════════════════════════════════════════════════ */

// Primary snap threshold in screen pixels (scales with zoom)
export const SNAP_THRESHOLD = 8;

/* ═══════════════════════════════════════════════════════════
   Derived Configuration
   ═══════════════════════════════════════════════════════════ */

export const SNAP_CONFIG = {
  // Threshold (derived from SNAP_THRESHOLD)
  THRESHOLD_SCREEN_PX: SNAP_THRESHOLD,
  FORCE_JUMP_OFFSET: SNAP_THRESHOLD + 1, // Place object just beyond snap range
  
  // Priority weights
  PRIORITY_RULER: 3,
  PRIORITY_ALIGNMENT: 2,
  PRIORITY_GRID: 1,
  
  // Performance
  MAX_TARGETS_PER_AXIS: 100,     // Cull if more targets
  SNAP_CALC_TIME_BUDGET_MS: 2,   // Log warning if exceeded
};

/* ═══════════════════════════════════════════════════════════
   Type Definitions (JSDoc)
   ═══════════════════════════════════════════════════════════ */

/**
 * @typedef {Object} SnapTarget
 * @property {string} id - Unique identifier (e.g., "grid-v-100")
 * @property {"grid"|"ruler"|"alignment"} type - Target source type
 * @property {"horizontal"|"vertical"} orientation - Line orientation
 * @property {number} position - World coordinate (x for vertical, y for horizontal)
 * @property {number} priority - Priority weight (1-3, higher = more authoritative)
 */

/**
 * @typedef {Object} SnapContext
 * @property {Set<string>} draggingNodeIds - IDs of nodes being dragged
 * @property {SnapEngagement|null} lastSnapX - Most recent X-axis snap
 * @property {SnapEngagement|null} lastSnapY - Most recent Y-axis snap
 * @property {boolean} forceJumpX - True if force-jumped over X snap this frame
 * @property {boolean} forceJumpY - True if force-jumped over Y snap this frame
 * @property {{x: number, y: number}} dragStartPos - Initial world position
 * @property {{x: number, y: number}} prevPos - World position in previous frame
 */

/**
 * @typedef {Object} SnapEngagement
 * @property {string} targetId - ID of engaged snap target
 * @property {number} position - Snap target position (world coords)
 * @property {number} engagedAt - Timestamp when snap engaged
 */

/**
 * @typedef {Object} BoundingBox
 * @property {number} left - Minimum X (world coords)
 * @property {number} right - Maximum X (world coords)
 * @property {number} top - Minimum Y (world coords)
 * @property {number} bottom - Maximum Y (world coords)
 * @property {number} width - right - left
 * @property {number} height - bottom - top
 * @property {number} centerX - left + width/2
 * @property {number} centerY - top + height/2
 */

/**
 * @typedef {Object} SnapOffsetResult
 * @property {number} x - X-axis offset (0 if no snap)
 * @property {number} y - Y-axis offset (0 if no snap)
 * @property {SnapTarget|null} snappedTargetX - Snapped X target
 * @property {SnapTarget|null} snappedTargetY - Snapped Y target
 */

/* ═══════════════════════════════════════════════════════════
   Core Functions
   ═══════════════════════════════════════════════════════════ */

/**
 * Create a new snap context for a drag operation
 * @param {string[]} draggingNodeIds - IDs of nodes being dragged
 * @param {{x: number, y: number}} startPos - Initial world position
 * @returns {SnapContext} Initialized snap context
 */
export function createSnapContext(draggingNodeIds, startPos) {
  return {
    draggingNodeIds: new Set(draggingNodeIds),
    lastSnapX: null,
    lastSnapY: null,
    forceJumpX: false,
    forceJumpY: false,
    dragStartPos: startPos,
    prevPos: startPos,
  };
}

/**
 * Collect all available snap targets from grid, ruler, and alignment guide sources
 * @param {object|null} gridConfig - Grid configuration {gridSize, canvasWidth, canvasHeight, viewport}
 * @param {object|null} rulerConfig - Ruler configuration {guides}
 * @param {object[]|null} alignmentPositions - Pre-computed alignment positions from AlignmentUtils.collectAlignmentPositions()
 * @returns {SnapTarget[]} Array of snap targets
 */
export function collectSnapTargets(gridConfig, rulerConfig, alignmentPositions) {
  const targets = [];
  
  // Collect grid targets
  if (gridConfig) {
    const { gridSize, canvasOffsetX, canvasOffsetY, viewport } = gridConfig;
    
    // Generate vertical grid lines (snap X positions)
    const firstX = canvasOffsetX + Math.floor((viewport.startX - canvasOffsetX) / gridSize) * gridSize;
    for (let x = firstX; x < viewport.endX; x += gridSize) {
      targets.push({
        id: `grid-v-${x}`,
        type: 'grid',
        orientation: 'vertical',
        position: x,
        priority: SNAP_CONFIG.PRIORITY_GRID,
      });
    }
    
    // Generate horizontal grid lines (snap Y positions)
    const firstY = canvasOffsetY + Math.floor((viewport.startY - canvasOffsetY) / gridSize) * gridSize;
    for (let y = firstY; y < viewport.endY; y += gridSize) {
      targets.push({
        id: `grid-h-${y}`,
        type: 'grid',
        orientation: 'horizontal',
        position: y,
        priority: SNAP_CONFIG.PRIORITY_GRID,
      });
    }
  }
  
  // Collect ruler targets
  if (rulerConfig && rulerConfig.guides) {
    for (const guide of rulerConfig.guides) {
      if (guide.type === 'h') {
        // 'h' type = dragged from top ruler = stores worldX = vertical line (snaps X)
        targets.push({
          id: `ruler-v-${guide.id}`,
          type: 'ruler',
          orientation: 'vertical',
          position: guide.position,
          priority: SNAP_CONFIG.PRIORITY_RULER,
        });
      } else if (guide.type === 'v') {
        // 'v' type = dragged from left ruler = stores worldY = horizontal line (snaps Y)
        targets.push({
          id: `ruler-h-${guide.id}`,
          type: 'ruler',
          orientation: 'horizontal',
          position: guide.position,
          priority: SNAP_CONFIG.PRIORITY_RULER,
        });
      }
    }
  }
  
  // Convert pre-computed alignment positions to snap targets
  // (positions come from AlignmentUtils.collectAlignmentPositions — shared with AlignmentGuides)
  if (alignmentPositions) {
    for (const pos of alignmentPositions) {
      targets.push({
        id: `align-${pos.sourceId}-${pos.edge}`,
        type: 'alignment',
        orientation: pos.axis === 'x' ? 'vertical' : 'horizontal',
        position: pos.position,
        priority: SNAP_CONFIG.PRIORITY_ALIGNMENT,
      });
    }
  }
  
  return targets;
}

/**
 * Compute snap offset for dragged node(s)
 * @param {object[]} draggingNodes - Konva nodes being dragged
 * @param {{x: number, y: number}} worldPos - Current cursor world position
 * @param {object} sceneGraph - Active slide scene graph
 * @param {SnapContext} snapContext - Drag operation snap state (mutated)
 * @param {object} snapConfig - Runtime config with zoom-adjusted thresholds
 * @param {object} stage - Konva stage reference (for getClientRect-based bounds)
 * @returns {{x: number, y: number, snappedTargetX: object|null, snappedTargetY: object|null}}
 */
export function computeSnapOffset(
  draggingNodes,
  worldPos,
  sceneGraph,
  snapContext,
  snapConfig,
  stage
) {
  const startTime = performance.now();
  
  // Compute bounding box using getClientRect — same method as AlignmentGuides
  const bbox = stage
    ? computeSelectionWorldBounds(draggingNodes, stage)
    : computeBoundingBox(draggingNodes, sceneGraph);
  
  // Collect all snap targets (alignment positions are pre-computed via AlignmentUtils)
  const targets = collectSnapTargets(
    snapConfig.gridConfig,
    snapConfig.rulerConfig,
    snapConfig.alignmentPositions
  );
  
  // Snap candidates: edges and center of bounding box
  const snapCandidatesX = [bbox.left, bbox.right, bbox.centerX];
  const snapCandidatesY = [bbox.top, bbox.bottom, bbox.centerY];
  
  // Find best snap for X-axis (vertical targets)
  let bestSnapX = null;
  let minDistX = Infinity;
  
  // Canvas edge target IDs — object center should NOT snap to these
  const isCanvasEdge = (id) =>
    id === 'align-canvas-left' || id === 'align-canvas-right' ||
    id === 'align-canvas-top'  || id === 'align-canvas-bottom';

  const verticalTargets = targets.filter(t => t.orientation === 'vertical');
  for (const target of verticalTargets) {
    // For canvas edges, only check object edges (left/right), skip center
    const candidates = isCanvasEdge(target.id)
      ? [snapCandidatesX[0], snapCandidatesX[1]]
      : snapCandidatesX;
    for (const candidateX of candidates) {
      const distance = Math.abs(candidateX - target.position);
      if (distance < snapConfig.thresholdWorldPx) {
        // Within threshold - check if better than current best
        const isBetter = distance < minDistX || (distance === minDistX && target.priority > (bestSnapX?.priority || 0));
        if (isBetter) {
          bestSnapX = target;
          minDistX = distance;
        }
      }
    }
  }
  
  // Find best snap for Y-axis (horizontal targets)
  let bestSnapY = null;
  let minDistY = Infinity;
  
  const horizontalTargets = targets.filter(t => t.orientation === 'horizontal');
  for (const target of horizontalTargets) {
    // For canvas edges, only check object edges (top/bottom), skip center
    const candidates = isCanvasEdge(target.id)
      ? [snapCandidatesY[0], snapCandidatesY[1]]
      : snapCandidatesY;
    for (const candidateY of candidates) {
      const distance = Math.abs(candidateY - target.position);
      if (distance < snapConfig.thresholdWorldPx) {
        const isBetter = distance < minDistY || (distance === minDistY && target.priority > (bestSnapY?.priority || 0));
        if (isBetter) {
          bestSnapY = target;
          minDistY = distance;
        }
      }
    }
  }
  
  // Compute snap offsets
  let offsetX = 0;
  let offsetY = 0;
  
  if (bestSnapX) {
    // Snap X: find which candidate (left, right, center) was closest
    const distLeft = Math.abs(bbox.left - bestSnapX.position);
    const distRight = Math.abs(bbox.right - bestSnapX.position);
    const distCenter = Math.abs(bbox.centerX - bestSnapX.position);
    const minDist = Math.min(distLeft, distRight, distCenter);
    if (minDist === distCenter) {
      offsetX = bestSnapX.position - bbox.centerX;
    } else if (minDist === distLeft) {
      offsetX = bestSnapX.position - bbox.left;
    } else {
      offsetX = bestSnapX.position - bbox.right;
    }
  }
  
  if (bestSnapY) {
    // Snap Y: find which candidate (top, bottom, center) was closest
    const distTop = Math.abs(bbox.top - bestSnapY.position);
    const distBottom = Math.abs(bbox.bottom - bestSnapY.position);
    const distCenter = Math.abs(bbox.centerY - bestSnapY.position);
    const minDist = Math.min(distTop, distBottom, distCenter);
    if (minDist === distCenter) {
      offsetY = bestSnapY.position - bbox.centerY;
    } else if (minDist === distTop) {
      offsetY = bestSnapY.position - bbox.top;
    } else {
      offsetY = bestSnapY.position - bbox.bottom;
    }
  }
  
  // Update snap context (for US4 force-jump, currently just tracking)
  if (snapContext) {
    if (bestSnapX) {
      snapContext.lastSnapX = {
        targetId: bestSnapX.id,
        position: bestSnapX.position,
        engagedAt: performance.now(),
      };
    } else {
      snapContext.lastSnapX = null;
    }
    
    if (bestSnapY) {
      snapContext.lastSnapY = {
        targetId: bestSnapY.id,
        position: bestSnapY.position,
        engagedAt: performance.now(),
      };
    } else {
      snapContext.lastSnapY = null;
    }
    
    snapContext.prevPos = { x: worldPos.x + offsetX, y: worldPos.y + offsetY };
  }
  
  // Performance logging
  const elapsed = performance.now() - startTime;
  if (elapsed > snapConfig.snapCalcTimeBudgetMs) {
    console.warn(`[Snapping] Calculation exceeded budget: ${elapsed.toFixed(2)}ms > ${snapConfig.snapCalcTimeBudgetMs}ms`);
  }
  
  return {
    x: offsetX,
    y: offsetY,
    snappedTargetX: bestSnapX,
    snappedTargetY: bestSnapY,
  };
}

/**
 * Compute axis-aligned bounding box for node(s)
 * @param {object[]} nodes - Konva nodes
 * @param {object} sceneGraph - Scene graph for bounds lookup
 * @returns {BoundingBox} Bounding box with {left, right, top, bottom, width, height, centerX, centerY}
 */
export function computeBoundingBox(nodes, sceneGraph) {
  if (!nodes || nodes.length === 0) {
    return {
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      width: 0,
      height: 0,
      centerX: 0,
      centerY: 0,
    };
  }

  if (nodes.length === 1) {
    // Single node - use its world bounds directly
    const node = nodes[0];
    const x = node.x();
    const y = node.y();
    const width = node.width() * node.scaleX();
    const height = node.height() * node.scaleY();
    
    return {
      left: x,
      right: x + width,
      top: y,
      bottom: y + height,
      width: width,
      height: height,
      centerX: x + width / 2,
      centerY: y + height / 2,
    };
  }
  
  // Multi-selection: union of all node bounds
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  
  for (const node of nodes) {
    const x = node.x();
    const y = node.y();
    const width = node.width() * node.scaleX();
    const height = node.height() * node.scaleY();
    
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x + width);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y + height);
  }
  
  const width = maxX - minX;
  const height = maxY - minY;
  
  return {
    left: minX,
    right: maxX,
    top: minY,
    bottom: maxY,
    width: width,
    height: height,
    centerX: minX + width / 2,
    centerY: minY + height / 2,
  };
}
