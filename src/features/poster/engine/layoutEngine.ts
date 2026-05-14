// DPI and GAP are defined in posterConstants.js — import from there.
// This file only contains frontend display logic (computeLayout, computeResizeHandles,
// getSectionInsertionIntent, etc.). The grid mutation algorithms (applySectionInsertion,
// healLayoutState, canDrop) live in scisketch-server: PosterLayoutService.java.

import { DPI, GAP } from '../posterConstants';

export type LayoutNode = {
  id: string;
  row: number;
  col: number;
  colSpan: number;
  rowSpan: number;
};

export type LayoutState = Record<string, LayoutNode>;



export type CanvasSize = {
  width: number;
  height: number;
};

export type RenderedSectionLayout = LayoutNode & {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type SectionInsertionType = "empty" | "left" | "right" | "top" | "bottom";

export type SectionInsertion = {
  type: SectionInsertionType;
  targetId?: string;
  targetIds?: string[];
  outer?: boolean;
  groupOuter?: boolean;
};

export type SectionInsertionPreview = {
  type: SectionInsertionType;
  targetIds: string[];
  guideLine: { x1: number; y1: number; x2: number; y2: number };
  plusPoint: { x: number; y: number };
  affectedBounds: { x: number; y: number; width: number; height: number };
  insertion: SectionInsertion;
};

// ── Grid-boundary utilities ─────────────────────────────────────────────
// Identify whether a node sits on the outermost row/column of the occupied
// grid. Useful for rendering logic that needs to know about edge sections
// (e.g. drawing outer borders, snapping, or conditional styling).

export function getGridBounds(layoutState: LayoutState) {
  const nodes = Object.values(layoutState || {});
  if (!nodes.length) return null;

  return {
    minCol: Math.min(...nodes.map((n) => n.col)),
    maxCol: Math.max(...nodes.map((n) => n.col + n.colSpan)),
    minRow: Math.min(...nodes.map((n) => n.row)),
    maxRow: Math.max(...nodes.map((n) => n.row + n.rowSpan)),
  };
}

export const isFirstRow = (node: LayoutNode, ls: LayoutState) => { const b = getGridBounds(ls); return b ? node.row === b.minRow : true; };
export const isLastRow = (node: LayoutNode, ls: LayoutState) => { const b = getGridBounds(ls); return b ? node.row + node.rowSpan === b.maxRow : true; };
export const isFirstColumn = (node: LayoutNode, ls: LayoutState) => { const b = getGridBounds(ls); return b ? node.col === b.minCol : true; };
export const isLastColumn = (node: LayoutNode, ls: LayoutState) => { const b = getGridBounds(ls); return b ? node.col + node.colSpan === b.maxCol : true; };

export function computeLayout(
  nodeId: string,
  layoutState: LayoutState,
  colWidth: number,
  rowHeight: number,
  gap: number = GAP
) {
  const l = layoutState[nodeId];
  if (!l) return { x: 0, y: 0, width: 0, height: 0 };

  // Shift every cell by +gap so that the 0th row/column gets outer padding.
  // Because calculateColWidth/calculateRowHeight already shrank the usable
  // area by 2*gap, the last row's bottom edge and last column's right edge
  // will also land exactly gap pixels inside the canvas boundary.
  const x = gap + l.col * (colWidth + gap);
  const y = gap + l.row * (rowHeight + gap);

  const width = l.colSpan * colWidth + (l.colSpan - 1) * gap;
  const height = l.rowSpan * rowHeight + (l.rowSpan - 1) * gap;

  return { x, y, width, height };
}

export function calculateRowHeight(containerHeight: number, numRows: number, gap: number = GAP) {
  // Reserve gap on the top and bottom edges → usable = containerHeight - 2*gap
  const usable = containerHeight - 2 * gap;
  return Math.max(1, (usable - (numRows - 1) * gap) / numRows);
}

export function computeAllSectionLayouts(
  layoutState: LayoutState,
  canvasSize: CanvasSize,
  numCols: number,
  numRows: number,
  gap: number = GAP
): Record<string, RenderedSectionLayout> {
  const colWidth = calculateColWidth(canvasSize.width, numCols, gap);
  const rowHeight = calculateRowHeight(canvasSize.height, numRows, gap);
  const layouts: Record<string, RenderedSectionLayout> = {};

  Object.values(layoutState || {}).forEach((node) => {
    const layout = computeLayout(node.id, layoutState, colWidth, rowHeight, gap);
    layouts[node.id] = {
      ...node,
      ...layout,
    };
  });

  return layouts;
}

export function findGroupsContainingNode(nodes: RenderedSectionLayout[], seed: RenderedSectionLayout): RenderedSectionLayout[][] {
  const validGroups: RenderedSectionLayout[][] = [];

  const colBounds = Array.from(new Set(nodes.flatMap(s => [s.col, s.col + s.colSpan]))).sort((a, b) => a - b);
  const rowBounds = Array.from(new Set(nodes.flatMap(s => [s.row, s.row + s.rowSpan]))).sort((a, b) => a - b);

  const c1s = colBounds.filter(c => c <= seed.col + 0.001);
  const c2s = colBounds.filter(c => c >= seed.col + seed.colSpan - 0.001);
  const r1s = rowBounds.filter(r => r <= seed.row + 0.001);
  const r2s = rowBounds.filter(r => r >= seed.row + seed.rowSpan - 0.001);

  for (const minCol of c1s) {
    for (const maxCol of c2s) {
      for (const minRow of r1s) {
        for (const maxRow of r2s) {
          const contained = nodes.filter(p =>
            p.col >= minCol - 0.001 && p.col + p.colSpan <= maxCol + 0.001 &&
            p.row >= minRow - 0.001 && p.row + p.rowSpan <= maxRow + 0.001
          );
          if (contained.length <= 1) continue;

          const area = contained.reduce((sum, p) => sum + (p.colSpan * p.rowSpan), 0);
          const expectedArea = (maxCol - minCol) * (maxRow - minRow);
          if (Math.abs(area - expectedArea) < 0.001) {
            validGroups.push(contained);
          }
        }
      }
    }
  }
  return validGroups;
}

export function findGroupAtEdge(
  renderedSections: RenderedSectionLayout[],
  pointer: { x: number; y: number },
  edgeZone: number,
  groupCycleIndex: number = 0
): { groupIds: string[]; edge: "top" | "bottom" | "left" | "right"; affectedBounds: { x: number; y: number; width: number; height: number } } | null {
  if (renderedSections.length < 2) return null;

  const distances = renderedSections.map(s => ({ section: s, dist: getDistanceToRect(pointer, s) }));
  distances.sort((a, b) => a.dist - b.dist);
  const nearest = distances[0]?.section;

  if (!nearest) return null;

  const validGroups = findGroupsContainingNode(renderedSections, nearest);
  const candidates: any[] = [];

  for (const contained of validGroups) {
    const gBounds = getUnionBounds(contained);
    if (!gBounds) continue;

    const groupPayload = { groupIds: contained.map(c => c.id), affectedBounds: gBounds, panelCount: contained.length, width: gBounds.width, height: gBounds.height };

    if (Math.abs(pointer.y - gBounds.y) <= edgeZone && pointer.x >= gBounds.x && pointer.x <= gBounds.x + gBounds.width) {
      candidates.push({ ...groupPayload, edge: 'top', dist: Math.abs(pointer.y - gBounds.y) });
    }
    if (Math.abs(pointer.y - (gBounds.y + gBounds.height)) <= edgeZone && pointer.x >= gBounds.x && pointer.x <= gBounds.x + gBounds.width) {
      candidates.push({ ...groupPayload, edge: 'bottom', dist: Math.abs(pointer.y - (gBounds.y + gBounds.height)) });
    }
    if (Math.abs(pointer.x - gBounds.x) <= edgeZone && pointer.y >= gBounds.y && pointer.y <= gBounds.y + gBounds.height) {
      candidates.push({ ...groupPayload, edge: 'left', dist: Math.abs(pointer.x - gBounds.x) });
    }
    if (Math.abs(pointer.x - (gBounds.x + gBounds.width)) <= edgeZone && pointer.y >= gBounds.y && pointer.y <= gBounds.y + gBounds.height) {
      candidates.push({ ...groupPayload, edge: 'right', dist: Math.abs(pointer.x - (gBounds.x + gBounds.width)) });
    }
  }

  if (!candidates.length) return null;

  // Filter out candidates that are not perfectly collinear with the nearest edge
  candidates.sort((a, b) => a.dist - b.dist);
  const minDist = candidates[0].dist;
  const tightCandidates = candidates.filter(c => Math.abs(c.dist - minDist) < 0.1);

  // Sort deterministically so cycling order is predictable
  // 1. Largest panel count first
  // 2. Widest footprint
  // 3. Tallest footprint
  tightCandidates.sort((a, b) => {
    if (b.panelCount !== a.panelCount) return b.panelCount - a.panelCount;
    if (Math.abs(b.width - a.width) > 0.1) return b.width - a.width;
    if (Math.abs(b.height - a.height) > 0.1) return b.height - a.height;
    return a.edge.localeCompare(b.edge); // fallback
  });

  const selectedIndex = groupCycleIndex % tightCandidates.length;
  return tightCandidates[selectedIndex];
}

const getUnionBounds = (sections: RenderedSectionLayout[]) => {
  if (!sections.length) return null;
  const minX = Math.min(...sections.map((section) => section.x));
  const minY = Math.min(...sections.map((section) => section.y));
  const maxX = Math.max(...sections.map((section) => section.x + section.width));
  const maxY = Math.max(...sections.map((section) => section.y + section.height));

  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
};

const getDistanceToRect = (
  pointer: { x: number; y: number },
  rect: { x: number; y: number; width: number; height: number }
) => {
  const dx = Math.max(rect.x - pointer.x, 0, pointer.x - (rect.x + rect.width));
  const dy = Math.max(rect.y - pointer.y, 0, pointer.y - (rect.y + rect.height));
  return Math.sqrt(dx * dx + dy * dy); //Pythagoras theorem to find the diagonal distance of right angled triangle
};

const makePreview = (
  type: SectionInsertionType,
  affectedBounds: { x: number; y: number; width: number; height: number },
  insertion: SectionInsertion,
  targetIds: string[],
  clampBounds?: { x: number; y: number; width: number; height: number } | null
): SectionInsertionPreview => {
  const isTargetSplit = !insertion.outer && type !== "empty";

  let result: SectionInsertionPreview;

  if (type === "left" || type === "right") {
    const x = isTargetSplit
      ? affectedBounds.x + affectedBounds.width / 2
      : type === "left"
        ? affectedBounds.x
        : affectedBounds.x + affectedBounds.width;
    result = {
      type,
      targetIds,
      affectedBounds,
      insertion,
      guideLine: { x1: x, y1: affectedBounds.y, x2: x, y2: affectedBounds.y + affectedBounds.height },
      plusPoint: { x, y: affectedBounds.y + affectedBounds.height / 2 },
    };
  } else {
    const y = isTargetSplit
      ? affectedBounds.y + affectedBounds.height / 2
      : type === "top"
        ? affectedBounds.y
        : affectedBounds.y + affectedBounds.height;
    result = {
      type,
      targetIds,
      affectedBounds,
      insertion,
      guideLine: { x1: affectedBounds.x, y1: y, x2: affectedBounds.x + affectedBounds.width, y2: y },
      plusPoint: { x: affectedBounds.x + affectedBounds.width / 2, y },
    };
  }

  // Clamping logic to ensure the guide line never exceeds the intended container (e.g. section body)
  if (clampBounds) {
    result.guideLine.x1 = Math.max(clampBounds.x, Math.min(clampBounds.x + clampBounds.width, result.guideLine.x1));
    result.guideLine.x2 = Math.max(clampBounds.x, Math.min(clampBounds.x + clampBounds.width, result.guideLine.x2));
    result.guideLine.y1 = Math.max(clampBounds.y, Math.min(clampBounds.y + clampBounds.height, result.guideLine.y1));
    result.guideLine.y2 = Math.max(clampBounds.y, Math.min(clampBounds.y + clampBounds.height, result.guideLine.y2));
    result.plusPoint.x = Math.max(clampBounds.x, Math.min(clampBounds.x + clampBounds.width, result.plusPoint.x));
    result.plusPoint.y = Math.max(clampBounds.y, Math.min(clampBounds.y + clampBounds.height, result.plusPoint.y));
  }

  return result;
};

export function getSectionInsertionIntent(
  pointer: { x: number; y: number } | null, // canva position
  renderedSections: RenderedSectionLayout[], // all sections rendered in canva
  occupiedBounds?: { x: number; y: number; width: number; height: number } | null, // explicit fallback
  hasTopTitle?: boolean,
  groupCycleIndex: number = 0 // cyclic fallback
): SectionInsertionPreview | null {
  const fallbackBounds = occupiedBounds || getUnionBounds(renderedSections); // going to be same in all cases for layout components
  if (!pointer || !fallbackBounds) return null;
  if (!renderedSections.length) {
    // affectedBounds : {x: 0, y: 0, width: 4608, height: 3456}
    // guideLine : {x1: 0, y1: 3456, x2: 4608, y2: 3456}
    // insertion : {type: 'empty'}
    // plusPoint : {x: 2304, y: 3456}
    // targetIds : []
    // type : "empty"
    return makePreview("empty", fallbackBounds, { type: "empty" }, [], occupiedBounds);
  }

  const allIds = renderedSections.map((section) => section.id);
  const edgeZone = Math.max(24, Math.min(64, Math.min(fallbackBounds.width, fallbackBounds.height) * 0.08));

  // 1. Group-level outer check
  const groupEdgeZone = Math.max(24, Math.min(48, Math.min(fallbackBounds.width, fallbackBounds.height) * 0.06));
  const groupAttempt = findGroupAtEdge(renderedSections, pointer, groupEdgeZone, groupCycleIndex);
  if (groupAttempt) {
    return makePreview(groupAttempt.edge, groupAttempt.affectedBounds, { type: groupAttempt.edge, targetIds: groupAttempt.groupIds, groupOuter: true, outer: false }, groupAttempt.groupIds, occupiedBounds);
  }

  // 2. Canvas-level outer check
  const isMultiSection = renderedSections.length > 1;
  const withinOccupiedX = pointer.x >= fallbackBounds.x - edgeZone && pointer.x <= fallbackBounds.x + fallbackBounds.width + edgeZone;
  const withinOccupiedY = pointer.y >= fallbackBounds.y - edgeZone && pointer.y <= fallbackBounds.y + fallbackBounds.height + edgeZone;

  if (isMultiSection && withinOccupiedX) {
    if (!hasTopTitle && Math.abs(pointer.y - fallbackBounds.y) <= edgeZone) {
      return makePreview("top", fallbackBounds, { type: "top", targetIds: allIds, outer: true }, allIds, occupiedBounds);
    }
    if (!hasTopTitle && Math.abs(pointer.y - (fallbackBounds.y + fallbackBounds.height)) <= edgeZone) {
      return makePreview("bottom", fallbackBounds, { type: "bottom", targetIds: allIds, outer: true }, allIds, occupiedBounds);
    }
  }

  if (isMultiSection && withinOccupiedY) {
    if (Math.abs(pointer.x - fallbackBounds.x) <= edgeZone) {
      return makePreview("left", fallbackBounds, { type: "left", targetIds: allIds, outer: true }, allIds, occupiedBounds);
    }
    if (Math.abs(pointer.x - (fallbackBounds.x + fallbackBounds.width)) <= edgeZone) {
      return makePreview("right", fallbackBounds, { type: "right", targetIds: allIds, outer: true }, allIds, occupiedBounds);
    }
  }

  const target = renderedSections
    .map((section) => ({ section, distance: getDistanceToRect(pointer, section) }))
    .sort((a, b) => a.distance - b.distance)[0]?.section;

  if (!target) return null;

  const distances = [
    { type: "left" as SectionInsertionType, value: Math.abs(pointer.x - target.x) },
    { type: "right" as SectionInsertionType, value: Math.abs(pointer.x - (target.x + target.width)) },
    { type: "top" as SectionInsertionType, value: Math.abs(pointer.y - target.y) },
    { type: "bottom" as SectionInsertionType, value: Math.abs(pointer.y - (target.y + target.height)) },
  ].sort((a, b) => a.value - b.value);

  const type = distances[0].type;
  return makePreview(type, target, { type, targetId: target.id, targetIds: [target.id] }, [target.id], occupiedBounds);
}

/**
 * Calculates responsive column width based on container width and number of columns.
 * Reserves GAP on the left and right edges → usable = containerWidth - 2*GAP.
 */
export function calculateColWidth(containerWidth: number, numCols: number, gap: number = GAP) {
  const usable = containerWidth - 2 * gap;
  return Math.max(1, (usable - (numCols - 1) * gap) / numCols);
}

// ── Resize Handle Types & Logic ─────────────────────────────────────────

export type HandleOrientation = 'horizontal' | 'vertical';

export type ResizeHandleDescriptor = {
  id: string;                        // unique key: "v-3" or "h-2"
  orientation: HandleOrientation;
  gridLine: number;                  // column boundary (vertical) or row boundary (horizontal)
  sideA: string[];                   // left (vertical) or top (horizontal) panel IDs
  sideB: string[];                   // right (vertical) or bottom (horizontal) panel IDs
  // Pixel-space rendering info (relative to canvas origin, NOT stage):
  x: number;
  y: number;
  length: number;                    // line length in px
};

/**
 * Check if two 1-D ranges [aStart, aEnd) and [bStart, bEnd) overlap.
 */
const rangesOverlap = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  aStart < bEnd && bStart < aEnd;

/**
 * Discovers all interior resize handles between adjacent panels.
 *
 * For each interior column boundary, finds panels on both sides that share
 * overlapping row ranges and groups them into one handle. For each interior
 * row boundary, does the same with column ranges.
 *
 * The handle's pixel extent covers the LARGER of the two sides' union bounds,
 * per the spec.
 */
export function computeResizeHandles(
  layoutState: LayoutState,
  renderedLayouts: Record<string, RenderedSectionLayout>,
  colWidth: number,
  rowHeight: number,
  gap: number = GAP
): ResizeHandleDescriptor[] {
  const nodes = Object.values(layoutState || {});
  if (nodes.length < 2) return [];

  const bounds = getGridBounds(layoutState);
  if (!bounds) return [];

  const handles: ResizeHandleDescriptor[] = [];

  // Collect all unique column boundaries
  const colBoundaries = new Set<number>();
  nodes.forEach((n) => {
    colBoundaries.add(n.col);
    colBoundaries.add(n.col + n.colSpan);
  });
  const innerCols = Array.from(colBoundaries)
    .filter((c) => c > bounds.minCol && c < bounds.maxCol - 0.001)
    .sort((a, b) => a - b);

  // ── Vertical handles (between left/right neighbors) ───────────────
  for (const c of innerCols) {
    const leftPanels = nodes.filter((n) => Math.abs(n.col + n.colSpan - c) < 0.001);
    const rightPanels = nodes.filter((n) => Math.abs(n.col - c) < 0.001);
    if (!leftPanels.length || !rightPanels.length) continue;

    // Find all panels on both sides that have overlapping row ranges.
    // We use a simple union approach: collect all panels that are connected
    // through row-overlap across the boundary into one handle.
    const usedLeft = new Set<string>();
    const usedRight = new Set<string>();

    for (const lp of leftPanels) {
      if (usedLeft.has(lp.id)) continue;

      const group = { left: [lp], right: [] as LayoutNode[] };
      usedLeft.add(lp.id);

      // Find all right panels overlapping with any left panel in the group
      let changed = true;
      while (changed) {
        changed = false;
        for (const rp of rightPanels) {
          if (usedRight.has(rp.id)) continue;
          const overlaps = group.left.some((l) =>
            rangesOverlap(l.row, l.row + l.rowSpan, rp.row, rp.row + rp.rowSpan)
          );
          if (overlaps) {
            group.right.push(rp);
            usedRight.add(rp.id);
            changed = true;
          }
        }
        // Find more left panels overlapping with newly added right panels
        for (const lp2 of leftPanels) {
          if (usedLeft.has(lp2.id)) continue;
          const overlaps = group.right.some((r) =>
            rangesOverlap(lp2.row, lp2.row + lp2.rowSpan, r.row, r.row + r.rowSpan)
          );
          if (overlaps) {
            group.left.push(lp2);
            usedLeft.add(lp2.id);
            changed = true;
          }
        }
      }

      if (!group.right.length) continue;

      // Compute pixel extent and center from rendered layouts
      const allIds = [...group.left, ...group.right].map((n) => n.id);
      const allRendered = allIds.map((id) => renderedLayouts[id]).filter(Boolean);
      if (!allRendered.length) continue;

      const minY = Math.min(...allRendered.map((r) => r.y));
      const maxY = Math.max(...allRendered.map((r) => r.y + r.height));

      // Use actual rendered edges to find the center of the gap
      const leftEdge = Math.max(...group.left.map(n => renderedLayouts[n.id]?.x + renderedLayouts[n.id]?.width || 0));
      const rightEdge = Math.min(...group.right.map(n => renderedLayouts[n.id]?.x || 0));
      const handleX = (leftEdge + rightEdge) / 2;

      // Use a stable ID based on the panels involved rather than the coordinate 'c',
      // which changes during drag and would cause React to remount the component.
      const handleId = `v-${group.left.map(n => n.id).sort().join('_')}-${group.right.map(n => n.id).sort().join('_')}`;

      handles.push({
        id: handleId,
        orientation: 'vertical',
        gridLine: c,
        sideA: group.left.map((n) => n.id),
        sideB: group.right.map((n) => n.id),
        x: handleX,
        y: minY,
        length: maxY - minY,
      });
    }
  }

  // Collect all unique row boundaries
  const rowBoundaries = new Set<number>();
  nodes.forEach((n) => {
    rowBoundaries.add(n.row);
    rowBoundaries.add(n.row + n.rowSpan);
  });
  const innerRows = Array.from(rowBoundaries)
    .filter((r) => r > bounds.minRow && r < bounds.maxRow - 0.001)
    .sort((a, b) => a - b);

  // ── Horizontal handles (between top/bottom neighbors) ─────────────
  for (const r of innerRows) {
    const topPanels = nodes.filter((n) => Math.abs(n.row + n.rowSpan - r) < 0.001);
    const bottomPanels = nodes.filter((n) => Math.abs(n.row - r) < 0.001);
    if (!topPanels.length || !bottomPanels.length) continue;

    const usedTop = new Set<string>();
    const usedBottom = new Set<string>();

    for (const tp of topPanels) {
      if (usedTop.has(tp.id)) continue;

      const group = { top: [tp], bottom: [] as LayoutNode[] };
      usedTop.add(tp.id);

      let changed = true;
      while (changed) {
        changed = false;
        for (const bp of bottomPanels) {
          if (usedBottom.has(bp.id)) continue;
          const overlaps = group.top.some((t) =>
            rangesOverlap(t.col, t.col + t.colSpan, bp.col, bp.col + bp.colSpan)
          );
          if (overlaps) {
            group.bottom.push(bp);
            usedBottom.add(bp.id);
            changed = true;
          }
        }
        for (const tp2 of topPanels) {
          if (usedTop.has(tp2.id)) continue;
          const overlaps = group.bottom.some((b) =>
            rangesOverlap(tp2.col, tp2.col + tp2.colSpan, b.col, b.col + b.colSpan)
          );
          if (overlaps) {
            group.top.push(tp2);
            usedTop.add(tp2.id);
            changed = true;
          }
        }
      }

      if (!group.bottom.length) continue;

      const allIds = [...group.top, ...group.bottom].map((n) => n.id);
      const allRendered = allIds.map((id) => renderedLayouts[id]).filter(Boolean);
      if (!allRendered.length) continue;

      const minX = Math.min(...allRendered.map((r) => r.x));
      const maxX = Math.max(...allRendered.map((r) => r.x + r.width));

      // Use actual rendered edges to find the center of the gap
      const topEdge = Math.max(...group.top.map(n => renderedLayouts[n.id]?.y + renderedLayouts[n.id]?.height || 0));
      const bottomEdge = Math.min(...group.bottom.map(n => renderedLayouts[n.id]?.y || 0));
      const handleY = (topEdge + bottomEdge) / 2;

      // Use a stable ID based on the panels involved
      const handleId = `h-${group.top.map(n => n.id).sort().join('_')}-${group.bottom.map(n => n.id).sort().join('_')}`;

      handles.push({
        id: handleId,
        orientation: 'horizontal',
        gridLine: r,
        sideA: group.top.map((n) => n.id),
        sideB: group.bottom.map((n) => n.id),
        x: minX,
        y: handleY,
        length: maxX - minX,
      });
    }
  }

  return handles;
}

/**
 * Minimum pixel sizes for panels during resize.
 */
export const MIN_PANEL_WIDTH_PX = 80;
export const MIN_PANEL_HEIGHT_PX = 60;

/**
 * Applies a resize drag delta to the layout state.
 *
 * @param layoutState  Current layout state
 * @param handle       The handle being dragged
 * @param deltaGridUnits  How many grid cells to move (+  = sideA grows, sideB shrinks)
 * @param colWidth     Current pixel width of one grid column
 * @param rowHeight    Current pixel height of one grid row
 * @returns  New layout state, or null if delta clamped to 0 (no change)
 */
export function applyHandleResize(
  layoutState: LayoutState,
  handle: ResizeHandleDescriptor,
  deltaGridUnits: number,
  colWidth: number,
  rowHeight: number
): LayoutState | null {
  if (deltaGridUnits === 0) return null;

  const next = Object.fromEntries(
    Object.entries(layoutState).map(([id, node]) => [id, { ...node }])
  );

  const isVertical = handle.orientation === 'vertical';
  const spanKey = isVertical ? 'colSpan' : 'rowSpan';
  const posKey  = isVertical ? 'col'     : 'row';

  // Compute the minimum pixel size in grid units as a float
  const unitSize = isVertical ? colWidth : rowHeight;
  const minPx    = isVertical ? MIN_PANEL_WIDTH_PX : MIN_PANEL_HEIGHT_PX;
  const minSpan  = Math.max(0.1, minPx / unitSize);

  // Canvas boundary: derived from the furthest edge across all nodes.
  // This is the total grid size — no panel may grow past it, and no position may go negative.
  const canvasBound = Math.max(
    ...Object.values(next).map(n => n[posKey] + n[spanKey])
  );

  // How much sideA can grow before any sideB panel hits minSpan.
  const maxGrowA = handle.sideB.length
    ? Math.min(...handle.sideB.map((id) => (next[id]?.[spanKey] ?? 1) - minSpan))
    : 0; // no sideB → can't grow (boundary handle)

  // How much sideA can shrink before any sideA panel hits minSpan.
  const maxShrinkA = handle.sideA.length
    ? Math.min(...handle.sideA.map((id) => (next[id]?.[spanKey] ?? 1) - minSpan))
    : 0; // no sideA → can't shrink (boundary handle)

  // Additionally: sideB panels' positions must not go below 0 (left/top canvas edge).
  const maxShrinkAByPos = handle.sideB.length
    ? Math.min(...handle.sideB.map((id) => next[id]?.[posKey] ?? Infinity))
    : Infinity;

  // Additionally: sideA panels must not grow past the canvas boundary.
  const maxGrowAByBound = handle.sideA.length
    ? Math.min(...handle.sideA.map((id) => canvasBound - (next[id]?.[posKey] ?? 0) - (next[id]?.[spanKey] ?? 1)))
    : 0;

  const clampedGrow   = Math.min(maxGrowA, maxGrowAByBound, deltaGridUnits);
  const clampedShrink = Math.min(maxShrinkA, maxShrinkAByPos, -deltaGridUnits);
  const clamped = deltaGridUnits >= 0
    ? Math.max(0, clampedGrow)
    : -Math.max(0, clampedShrink);

  if (Math.abs(clamped) < 0.001) return null;

  // Apply: sideA grows/shrinks
  for (const id of handle.sideA) {
    if (!next[id]) continue;
    next[id][spanKey] += clamped;
  }

  // Apply: sideB shifts position and shrinks/grows
  for (const id of handle.sideB) {
    if (!next[id]) continue;
    next[id][posKey]  += clamped;
    next[id][spanKey] -= clamped;
  }

  // Safety net: reject the whole result if any panel ended up with a negative or
  // zero span, a negative position, or a position that exceeds the canvas bound.
  // This guards against floating-point drift and unexpected layout states.
  const allValid = Object.values(next).every(n =>
    n.col >= -0.001 && n.row >= -0.001 &&
    n.colSpan > 0.001 && n.rowSpan > 0.001
  );
  if (!allValid) return null;

  return next;
}
