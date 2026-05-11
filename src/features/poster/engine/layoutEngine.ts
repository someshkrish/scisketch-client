export const DPI = (() => {
  // Guard against SSR / headless environments where document.body may be null
  // or the DOM is not yet available (offsetWidth returns 0).
  if (typeof document === 'undefined' || !document.body) return 96;
  try {
    const el = document.createElement("div");
    el.style.width = "1in";
    el.style.position = "absolute";
    el.style.visibility = "hidden";
    document.body.appendChild(el);
    const dpi = el.offsetWidth;
    document.body.removeChild(el);
    // offsetWidth === 0 happens in Docker webpack compilation — fall back to 96
    return dpi > 0 ? dpi : 96;
  } catch {
    return 96;
  }
})();
export const GAP = 0.75 * DPI; // ~72px at 96dpi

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

export function expandAxisForEvenSplit(
  layoutState: LayoutState,
  axis: "x" | "y",
  targetIds: string[]
): LayoutState {
  const targetSet = new Set(targetIds);
  const hasTarget = Object.values(layoutState || {}).some((node) => targetSet.has(node.id));
  if (!hasTarget) return layoutState;

  return Object.fromEntries(
    Object.entries(layoutState || {}).map(([id, node]) => {
      if (axis === "x") {
        return [id, { ...node, col: node.col * 2, colSpan: node.colSpan * 2 }];
      }
      return [id, { ...node, row: node.row * 2, rowSpan: node.rowSpan * 2 }];
    })
  );
}

const cloneLayoutState = (layoutState: LayoutState): LayoutState =>
  Object.fromEntries(Object.entries(layoutState || {}).map(([id, node]) => [id, { ...node }]));

const getOccupiedGridBounds = (layoutState: LayoutState) => {
  const nodes = Object.values(layoutState || {});
  if (!nodes.length) return null;

  const minCol = Math.min(...nodes.map((node) => node.col));
  const maxCol = Math.max(...nodes.map((node) => node.col + node.colSpan));
  const minRow = Math.min(...nodes.map((node) => node.row));
  const maxRow = Math.max(...nodes.map((node) => node.row + node.rowSpan));

  return { minCol, maxCol, minRow, maxRow };
};

export function findGroupsContainingNode(nodes: RenderedSectionLayout[], seed: RenderedSectionLayout): RenderedSectionLayout[][] {
  const validGroups: RenderedSectionLayout[][] = [];

  const colBounds = Array.from(new Set(nodes.flatMap(s => [s.col, s.col + s.colSpan]))).sort((a, b) => a - b);
  const rowBounds = Array.from(new Set(nodes.flatMap(s => [s.row, s.row + s.rowSpan]))).sort((a, b) => a - b);

  console.log("col Bounds, ", colBounds, " row Bounds ", rowBounds);
  const c1s = colBounds.filter(c => c <= seed.col + 0.001);
  const c2s = colBounds.filter(c => c >= seed.col + seed.colSpan - 0.001);
  const r1s = rowBounds.filter(r => r <= seed.row + 0.001);
  const r2s = rowBounds.filter(r => r >= seed.row + seed.rowSpan - 0.001);
  console.log("c1s ", c1s, " c2s ", c2s, " r1s ", r1s, " r2s ", r2s);

  for (const minCol of c1s) {
    for (const maxCol of c2s) {
      for (const minRow of r1s) {
        for (const maxRow of r2s) {
          const contained = nodes.filter(p =>
            p.col >= minCol - 0.001 && p.col + p.colSpan <= maxCol + 0.001 &&
            p.row >= minRow - 0.001 && p.row + p.rowSpan <= maxRow + 0.001
          );
          console.log("minCol, maxCol, minRow, maxRow ", minCol, maxCol, minRow, maxRow, "contained ", contained);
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
    console.log("contained ", contained);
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

export function applySectionInsertion(
  layoutState: LayoutState,
  numCols: number,
  numRows: number,
  insertion: SectionInsertion,
  newSectionId: string,
  subType: string = "section"
) {
  if (subType === "title") {
    let next = cloneLayoutState(layoutState);
    const hasExistingNodes = Object.keys(next).length > 0;
    // Shift all existing nodes down by 1 row
    Object.keys(next).forEach(id => {
      next[id].row += 1;
    });
    // Add the title at the top spanning all columns
    next[newSectionId] = {
      id: newSectionId,
      col: 0,
      row: 0,
      colSpan: Math.max(1, numCols),
      rowSpan: 1
    };
    return {
      layoutState: next,
      numCols: Math.max(1, numCols),
      numRows: hasExistingNodes ? numRows + 1 : 1
    };
  }

  const existing = Object.values(layoutState || {});

  if (!existing.length || insertion.type === "empty") {
    return {
      layoutState: {
        ...layoutState,
        [newSectionId]: {
          id: newSectionId,
          col: 0,
          row: 0,
          colSpan: 1,
          rowSpan: 1,
        },
      },
      numCols: 1,
      numRows: 1,
    };
  }

  if (insertion.outer) {
    const next = cloneLayoutState(layoutState);
    const bounds = getOccupiedGridBounds(next);
    if (!bounds) {
      return applySectionInsertion(layoutState, numCols, numRows, { type: "empty" }, newSectionId);
    }

    if (insertion.type === "top" || insertion.type === "bottom") {
      const bandSpan = 1;
      if (insertion.type === "top") {
        Object.values(next).forEach((node) => {
          if (node.row >= bounds.minRow) node.row += bandSpan;
        });
      }

      next[newSectionId] = {
        id: newSectionId,
        col: 0,
        row: insertion.type === "top" ? bounds.minRow : bounds.maxRow,
        colSpan: Math.max(1, numCols),
        rowSpan: bandSpan,
      };

      return {
        layoutState: next,
        numCols,
        numRows: Math.max(numRows + bandSpan, bounds.maxRow + bandSpan),
      };
    }

    const bandSpan = 1;
    if (insertion.type === "left") {
      Object.values(next).forEach((node) => {
        if (node.col >= bounds.minCol) node.col += bandSpan;
      });
    }

    next[newSectionId] = {
      id: newSectionId,
      col: insertion.type === "left" ? bounds.minCol : bounds.maxCol,
      row: 0,
      colSpan: bandSpan,
      rowSpan: Math.max(1, numRows),
    };

    return {
      layoutState: next,
      numCols: Math.max(numCols + bandSpan, bounds.maxCol + bandSpan),
      numRows,
    };
  }

  if (insertion.groupOuter && insertion.targetIds?.length) {
    const groupIds = new Set(insertion.targetIds);
    const next = cloneLayoutState(layoutState);

    // Compute grid bounds of ONLY the group panels
    const groupNodes = Object.values(next).filter(n => groupIds.has(n.id));
    const gBounds = getOccupiedGridBounds(
      Object.fromEntries(groupNodes.map(n => [n.id, n]))
    );

    if (!gBounds) return { layoutState, numCols, numRows };

    if (insertion.type === "top" || insertion.type === "bottom") {
      const H = gBounds.maxRow - gBounds.minRow;
      const splitSpan = H / 2;

      for (const node of groupNodes) {
        node.rowSpan = node.rowSpan / 2;
        if (insertion.type === "top") {
          node.row = gBounds.minRow + splitSpan + (node.row - gBounds.minRow) / 2;
        } else {
          node.row = gBounds.minRow + (node.row - gBounds.minRow) / 2;
        }
      }

      next[newSectionId] = {
        id: newSectionId,
        col: gBounds.minCol,
        row: insertion.type === "top" ? gBounds.minRow : gBounds.minRow + splitSpan,
        colSpan: gBounds.maxCol - gBounds.minCol,
        rowSpan: splitSpan,
      };

      return { layoutState: next, numCols, numRows };
    }

    if (insertion.type === "left" || insertion.type === "right") {
      const W = gBounds.maxCol - gBounds.minCol;
      const splitSpan = W / 2;

      for (const node of groupNodes) {
        node.colSpan = node.colSpan / 2;
        if (insertion.type === "left") {
          node.col = gBounds.minCol + splitSpan + (node.col - gBounds.minCol) / 2;
        } else {
          node.col = gBounds.minCol + (node.col - gBounds.minCol) / 2;
        }
      }

      next[newSectionId] = {
        id: newSectionId,
        col: insertion.type === "left" ? gBounds.minCol : gBounds.minCol + splitSpan,
        row: gBounds.minRow,
        colSpan: splitSpan,
        rowSpan: gBounds.maxRow - gBounds.minRow,
      };

      return { layoutState: next, numCols, numRows };
    }
  }

  const targetId = insertion.targetId || insertion.targetIds?.[0];
  if (!targetId || !layoutState[targetId]) {
    return applySectionInsertion(layoutState, numCols, numRows, { type: "bottom", outer: true }, newSectionId);
  }

  let next = cloneLayoutState(layoutState);
  let nextNumCols = Math.max(1, numCols);
  let nextNumRows = Math.max(1, numRows);

  if (insertion.type === "left" || insertion.type === "right") {

    const target = next[targetId];
    const splitSpan = target.colSpan / 2;
    const newCol = insertion.type === "left" ? target.col : target.col + splitSpan;

    next[targetId] = {
      ...target,
      col: insertion.type === "left" ? target.col + splitSpan : target.col,
      colSpan: splitSpan,
    };
    next[newSectionId] = {
      id: newSectionId,
      col: newCol,
      row: target.row,
      colSpan: splitSpan,
      rowSpan: target.rowSpan,
    };

    return { layoutState: next, numCols: nextNumCols, numRows: nextNumRows };
  }

  const target = next[targetId];
  const splitSpan = target.rowSpan / 2;
  const newRow = insertion.type === "top" ? target.row : target.row + splitSpan;

  next[targetId] = {
    ...target,
    row: insertion.type === "top" ? target.row + splitSpan : target.row,
    rowSpan: splitSpan,
  };
  next[newSectionId] = {
    id: newSectionId,
    col: target.col,
    row: newRow,
    colSpan: target.colSpan,
    rowSpan: splitSpan,
  };

  return { layoutState: next, numCols: nextNumCols, numRows: nextNumRows };
}

const getUnionBounds = (sections: RenderedSectionLayout[]) => {
  if (!sections.length) return null;
  console.log("sections ", sections);
  // col: 0
  // colSpan: 1
  // height: 3312
  // id: "section-1777941931107-jyxe2"
  // row: 0
  // rowSpan: 1
  // width: 4464
  // x: 72
  // y: 72
  const minX = Math.min(...sections.map((section) => section.x));
  const minY = Math.min(...sections.map((section) => section.y));
  const maxX = Math.max(...sections.map((section) => section.x + section.width));
  const maxY = Math.max(...sections.map((section) => section.y + section.height));

  console.log({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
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
  console.log("renderedSections ", renderedSections)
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
  const posKey = isVertical ? 'col' : 'row';

  // Compute the minimum pixel size in grid units as a float
  const unitSize = isVertical ? colWidth : rowHeight;
  const minPx = isVertical ? MIN_PANEL_WIDTH_PX : MIN_PANEL_HEIGHT_PX;
  const minSpan = Math.max(0.01, minPx / unitSize);

  // Clamp: positive delta means sideA grows, sideB shrinks
  // sideB panels' spans must not go below minSpan
  const maxGrowA = Math.min(
    ...handle.sideB.map((id) => (next[id]?.[spanKey] ?? 1) - minSpan)
  );
  // Negative delta means sideA shrinks, sideB grows
  const maxShrinkA = Math.min(
    ...handle.sideA.map((id) => (next[id]?.[spanKey] ?? 1) - minSpan)
  );

  const clamped = Math.max(-maxShrinkA, Math.min(maxGrowA, deltaGridUnits));
  if (Math.abs(clamped) < 0.001) return null;

  // Apply: sideA grows/shrinks
  for (const id of handle.sideA) {
    if (!next[id]) continue;
    next[id][spanKey] += clamped;
  }

  // Apply: sideB shrinks/grows and shifts position
  for (const id of handle.sideB) {
    if (!next[id]) continue;
    next[id][posKey] += clamped;
    next[id][spanKey] -= clamped;
  }

  return next;
}

/**
 * Automatically adjusts adjacent nodes to fill the space left by a deleted node.
 * It looks for a direct neighbor that shares the full edge of the deleted area.
 * Priority: Left neighbor expands Right > Above expands Down > Right expands Left > Below expands Up.
 */
export function healLayoutState(layoutState: LayoutState, deletedNode: LayoutNode): LayoutState {
  let next = { ...layoutState };
  delete next[deletedNode.id];

  if (Object.keys(next).length === 0) return next;

  const { col, row, colSpan, rowSpan } = deletedNode;
  const epsilon = 0.001;

  // Helper to check if two ranges overlap
  const overlaps = (s1: number, e1: number, s2: number, e2: number) =>
    s1 < e2 - epsilon && s2 < e1 - epsilon;

  // Helper to check if a proposed expansion collides with any node in the CURRENT 'next'
  const wouldCollide = (newCol: number, newRow: number, newColSpan: number, newRowSpan: number, excludeId: string) => {
    return Object.values(next).some(n =>
      n.id !== excludeId &&
      overlaps(n.col, n.col + n.colSpan, newCol, newCol + newColSpan) &&
      overlaps(n.row, n.row + n.rowSpan, newRow, newRow + newRowSpan)
    );
  };

  /**
   * Try to heal along a specific edge.
   * If 'perfectOnly' is true, only expand neighbors that EXACTLY match the secondary span.
   */
  /**
   * Try to heal along a specific edge.
   * If 'perfectOnly' is true, only expand neighbors that TOGETHER match the entire secondary span.
   */
  const tryHeal = (perfectOnly: boolean) => {
    // Priority: Above -> Down, Below -> Up, Left -> Right, Right -> Left
    // This order prefers vertical column stability for posters.

    const directions = [
      { name: 'Above', axis: 'row', span: 'rowSpan', otherAxis: 'col', otherSpan: 'colSpan', expandDir: 1 },
      { name: 'Below', axis: 'row', span: 'rowSpan', otherAxis: 'col', otherSpan: 'colSpan', expandDir: -1 },
      { name: 'Left', axis: 'col', span: 'colSpan', otherAxis: 'row', otherSpan: 'rowSpan', expandDir: 1 },
      { name: 'Right', axis: 'col', span: 'colSpan', otherAxis: 'row', otherSpan: 'rowSpan', expandDir: -1 },
    ];

    for (const dir of directions) {
      const isVertical = dir.axis === 'row';
      const targetEdge = dir.expandDir === 1 ? (isVertical ? row : col) : (isVertical ? row + rowSpan : col + colSpan);

      const neighbors = Object.values(next).filter(n => {
        const edge = dir.expandDir === 1 ? n[dir.axis] + n[dir.span] : n[dir.axis];
        const isAdjacent = Math.abs(edge - targetEdge) < epsilon && overlaps(n[dir.otherAxis], n[dir.otherAxis] + n[dir.otherSpan], deletedNode[dir.otherAxis], deletedNode[dir.otherAxis] + deletedNode[dir.otherSpan]);
        return isAdjacent;
      });

      if (neighbors.length === 0) continue;

      if (perfectOnly) {
        // Check if the group of neighbors collectively covers the entire otherSpan of the deleted node
        const otherStart = deletedNode[dir.otherAxis];
        const otherEnd = otherStart + deletedNode[dir.otherSpan];

        // Simple coverage check: find min start and max end, and check if there are gaps
        // For posters, we can usually just check if min/max match and sum of spans matches (no overlap assumed in clean grid)
        let minS = Infinity, maxE = -Infinity, sumSpan = 0;
        for (const n of neighbors) {
          minS = Math.min(minS, n[dir.otherAxis]);
          maxE = Math.max(maxE, n[dir.otherAxis] + n[dir.otherSpan]);
          sumSpan += n[dir.otherSpan];
        }

        const isPerfect = Math.abs(minS - otherStart) < epsilon && Math.abs(maxE - otherEnd) < epsilon && Math.abs(sumSpan - deletedNode[dir.otherSpan]) < epsilon;
        if (!isPerfect) continue;
      }

      // If we reach here, we found valid neighbors to expand
      let expanded = false;
      for (const n of neighbors) {
        let nextN = { ...n };
        if (dir.name === 'Above') {
          if (!wouldCollide(n.col, n.row, n.colSpan, n.rowSpan + rowSpan, n.id)) {
            nextN.rowSpan += rowSpan;
            expanded = true;
          }
        } else if (dir.name === 'Below') {
          if (!wouldCollide(n.col, row, n.colSpan, n.rowSpan + rowSpan, n.id)) {
            nextN.row = row;
            nextN.rowSpan += rowSpan;
            expanded = true;
          }
        } else if (dir.name === 'Left') {
          if (!wouldCollide(n.col, n.row, n.colSpan + colSpan, n.rowSpan, n.id)) {
            nextN.colSpan += colSpan;
            expanded = true;
          }
        } else if (dir.name === 'Right') {
          if (!wouldCollide(col, n.row, n.colSpan + colSpan, n.rowSpan, n.id)) {
            nextN.col = col;
            nextN.colSpan += colSpan;
            expanded = true;
          }
        }
        next[n.id] = nextN;
      }
      if (expanded) return true;
    }

    return false;
  };

  // PASS 1: Try perfect matches first (individual or group that fills the boundary)
  if (tryHeal(true)) return next;

  // PASS 2: Try lenient matches
  if (tryHeal(false)) return next;

  return next;
}
