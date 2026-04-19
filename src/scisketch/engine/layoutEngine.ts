export const DPI = (() => {
  const el = document.createElement("div");
  el.style.width = "1in";
  el.style.position = "absolute";
  el.style.visibility = "hidden";
  document.body.appendChild(el);
  const dpi = el.offsetWidth;
  document.body.removeChild(el);
  console.log("DPI: ", dpi);
  return dpi;
})();
export const GAP = 0.15 * DPI; // 72px

export type LayoutNode = {
  id: string;
  row: number;
  col: number;
  colSpan: number;
  rowSpan: number;
};

export type LayoutState = Record<string, LayoutNode>;

export type AdjacencyMap = Record<string, { right?: string }>;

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

export const isFirstRow    = (node: LayoutNode, ls: LayoutState) => { const b = getGridBounds(ls); return b ? node.row === b.minRow : true; };
export const isLastRow     = (node: LayoutNode, ls: LayoutState) => { const b = getGridBounds(ls); return b ? node.row + node.rowSpan === b.maxRow : true; };
export const isFirstColumn = (node: LayoutNode, ls: LayoutState) => { const b = getGridBounds(ls); return b ? node.col === b.minCol : true; };
export const isLastColumn  = (node: LayoutNode, ls: LayoutState) => { const b = getGridBounds(ls); return b ? node.col + node.colSpan === b.maxCol : true; };

export function computeLayout(
  nodeId: string,
  layoutState: LayoutState,
  colWidth: number,
  rowHeight: number
) {
  const l = layoutState[nodeId];
  if (!l) return { x: 0, y: 0, width: 0, height: 0 };

  // Shift every cell by +GAP so that the 0th row/column gets outer padding.
  // Because calculateColWidth/calculateRowHeight already shrank the usable
  // area by 2*GAP, the last row's bottom edge and last column's right edge
  // will also land exactly GAP pixels inside the canvas boundary.
  const x = GAP + l.col * (colWidth + GAP);
  const y = GAP + l.row * (rowHeight + GAP);

  const width  = l.colSpan * colWidth  + (l.colSpan - 1) * GAP;
  const height = l.rowSpan * rowHeight + (l.rowSpan - 1) * GAP;

  return { x, y, width, height };
}

export function calculateRowHeight(containerHeight: number, numRows: number) {
  // Reserve GAP on the top and bottom edges → usable = containerHeight - 2*GAP
  const usable = containerHeight - 2 * GAP;
  return Math.max(1, (usable - (numRows - 1) * GAP) / numRows);
}

export function computeAllSectionLayouts(
  layoutState: LayoutState,
  canvasSize: CanvasSize,
  numCols: number,
  numRows: number
): Record<string, RenderedSectionLayout> {
  console.log(numCols, numRows)
  const colWidth = calculateColWidth(canvasSize.width, numCols);
  const rowHeight = calculateRowHeight(canvasSize.height, numRows);
  const layouts: Record<string, RenderedSectionLayout> = {};

  Object.values(layoutState || {}).forEach((node) => {
    const layout = computeLayout(node.id, layoutState, colWidth, rowHeight);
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

export function applySectionInsertion(
  layoutState: LayoutState,
  numCols: number,
  numRows: number,
  insertion: SectionInsertion,
  newSectionId: string
): { layoutState: LayoutState; numCols: number; numRows: number } {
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

  const targetId = insertion.targetId || insertion.targetIds?.[0];
  if (!targetId || !layoutState[targetId]) {
    return applySectionInsertion(layoutState, numCols, numRows, { type: "bottom", outer: true }, newSectionId);
  }

  let next = cloneLayoutState(layoutState);
  let nextNumCols = Math.max(1, numCols);
  let nextNumRows = Math.max(1, numRows);

  if (insertion.type === "left" || insertion.type === "right") {
    while (next[targetId].colSpan < 2 || next[targetId].colSpan % 2 !== 0) {
      next = expandAxisForEvenSplit(next, "x", [targetId]);
      nextNumCols *= 2;
    }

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

  while (next[targetId].rowSpan < 2 || next[targetId].rowSpan % 2 !== 0) {
    next = expandAxisForEvenSplit(next, "y", [targetId]);
    nextNumRows *= 2;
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
  return Math.sqrt(dx * dx + dy * dy);
};

const makePreview = (
  type: SectionInsertionType,
  affectedBounds: { x: number; y: number; width: number; height: number },
  insertion: SectionInsertion,
  targetIds: string[]
): SectionInsertionPreview => {
  const isTargetSplit = !insertion.outer && type !== "empty";

  if (type === "left" || type === "right") {
    const x = isTargetSplit
      ? affectedBounds.x + affectedBounds.width / 2
      : type === "left"
        ? affectedBounds.x
        : affectedBounds.x + affectedBounds.width;
    return {
      type,
      targetIds,
      affectedBounds,
      insertion,
      guideLine: { x1: x, y1: affectedBounds.y, x2: x, y2: affectedBounds.y + affectedBounds.height },
      plusPoint: { x, y: affectedBounds.y + affectedBounds.height / 2 },
    };
  }

  const y = isTargetSplit
    ? affectedBounds.y + affectedBounds.height / 2
    : type === "top"
      ? affectedBounds.y
      : affectedBounds.y + affectedBounds.height;
  return {
    type,
    targetIds,
    affectedBounds,
    insertion,
    guideLine: { x1: affectedBounds.x, y1: y, x2: affectedBounds.x + affectedBounds.width, y2: y },
    plusPoint: { x: affectedBounds.x + affectedBounds.width / 2, y },
  };
};

export function getSectionInsertionIntent(
  pointer: { x: number; y: number } | null,
  renderedSections: RenderedSectionLayout[],
  occupiedBounds?: { x: number; y: number; width: number; height: number } | null
): SectionInsertionPreview | null {
  const fallbackBounds = occupiedBounds || getUnionBounds(renderedSections);
  if (!pointer || !fallbackBounds) return null;

  if (!renderedSections.length) {
    return makePreview("empty", fallbackBounds, { type: "empty" }, []);
  }

  const allIds = renderedSections.map((section) => section.id);
  const edgeZone = Math.max(24, Math.min(64, Math.min(fallbackBounds.width, fallbackBounds.height) * 0.08));
  const isMultiSection = renderedSections.length > 1;
  const withinOccupiedX = pointer.x >= fallbackBounds.x - edgeZone && pointer.x <= fallbackBounds.x + fallbackBounds.width + edgeZone;
  const withinOccupiedY = pointer.y >= fallbackBounds.y - edgeZone && pointer.y <= fallbackBounds.y + fallbackBounds.height + edgeZone;

  if (isMultiSection && withinOccupiedX) {
    if (Math.abs(pointer.y - fallbackBounds.y) <= edgeZone) {
      return makePreview("top", fallbackBounds, { type: "top", targetIds: allIds, outer: true }, allIds);
    }
    if (Math.abs(pointer.y - (fallbackBounds.y + fallbackBounds.height)) <= edgeZone) {
      return makePreview("bottom", fallbackBounds, { type: "bottom", targetIds: allIds, outer: true }, allIds);
    }
  }

  if (isMultiSection && withinOccupiedY) {
    if (Math.abs(pointer.x - fallbackBounds.x) <= edgeZone) {
      return makePreview("left", fallbackBounds, { type: "left", targetIds: allIds, outer: true }, allIds);
    }
    if (Math.abs(pointer.x - (fallbackBounds.x + fallbackBounds.width)) <= edgeZone) {
      return makePreview("right", fallbackBounds, { type: "right", targetIds: allIds, outer: true }, allIds);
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
  return makePreview(type, target, { type, targetId: target.id, targetIds: [target.id] }, [target.id]);
}

export function resizeSection(
  id: string,
  delta: number,
  layoutState: LayoutState,
  adjacency: AdjacencyMap
) {
  if (!layoutState[id]) return layoutState;

  const nextState = { ...layoutState };
  nextState[id] = { ...nextState[id], colSpan: nextState[id].colSpan + delta };

  const neighbor = adjacency[id]?.right;
  if (neighbor && nextState[neighbor]) {
    nextState[neighbor] = {
      ...nextState[neighbor],
      colSpan: Math.max(1, nextState[neighbor].colSpan - delta)
    };
  }

  return nextState;
}

/**
 * Calculates responsive column width based on container width and number of columns.
 * Reserves GAP on the left and right edges → usable = containerWidth - 2*GAP.
 */
export function calculateColWidth(containerWidth: number, numCols: number) {
  const usable = containerWidth - 2 * GAP;
  return Math.max(1, (usable - (numCols - 1) * GAP) / numCols);
}
