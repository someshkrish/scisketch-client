import {
  calculateColWidth,
  calculateRowHeight,
} from '@/features/poster';

export const POSTER_COMPONENT_MIME = 'application/x-scisketch-component';

export const pointerToWorld = (stage, pointer) => {
  if (!pointer) return null;
  const scaleX = stage.scaleX() || 1;
  const scaleY = stage.scaleY() || 1;
  return {
    x: (pointer.x - stage.x()) / scaleX,
    y: (pointer.y - stage.y()) / scaleY,
  };
};

// Phase 9b -- `stopAtParentId`, when given, halts the climb at the node
// whose *parent* is `stopAtParentId` instead of climbing all the way to the
// outermost group. That's the isolation-mode boundary: while isolated,
// clicking anything under the isolation root should resolve to "the direct
// child of the isolation root that contains this," not the true top-level
// group above it. Omitted (the default), this is the original unconditional
// full climb every pre-9b call site still relies on.
export const getRootGroup = (groupID, groupIdVsParentMap, stopAtParentId = null) => {
  let current = groupID;
  while (groupIdVsParentMap[current] != null) {
    const parent = groupIdVsParentMap[current];
    if (stopAtParentId != null && parent === stopAtParentId) break;
    current = parent;
  }
  return current;
};

export const getDistanceToRect = (point, rect) => {
  const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.width));
  const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.height));
  return Math.sqrt(dx * dx + dy * dy);
};

export const areLayoutStatesEqual = (left, right) => {
  if (left === right) return true;
  const leftState = left || {};
  const rightState = right || {};
  const leftKeys = Object.keys(leftState).sort();
  const rightKeys = Object.keys(rightState).sort();
  if (leftKeys.length !== rightKeys.length) return false;

  for (let index = 0; index < leftKeys.length; index += 1) {
    const leftKey = leftKeys[index];
    const rightKey = rightKeys[index];
    if (leftKey !== rightKey) return false;

    const leftNode = leftState[leftKey] || {};
    const rightNode = rightState[rightKey] || {};
    if (
      leftNode.row !== rightNode.row ||
      leftNode.col !== rightNode.col ||
      leftNode.rowSpan !== rightNode.rowSpan ||
      leftNode.colSpan !== rightNode.colSpan
    ) {
      return false;
    }
  }

  return true;
};

export const summarizeLayoutState = (layoutState) => {
  const entries = Object.entries(layoutState || {});
  return {
    count: entries.length,
    sample: entries.slice(0, 4).map(([id, node]) => ({
      id,
      row: node?.row,
      col: node?.col,
      rowSpan: node?.rowSpan,
      colSpan: node?.colSpan,
    })),
  };
};

export const dataTransferHasPosterComponent = (dataTransfer) => {
  return dataTransfer.types.includes(POSTER_COMPONENT_MIME) || dataTransfer.types.includes('application/json');
};

export const readPosterComponentDrop = (dataTransfer) => {
  const raw = dataTransfer.getData(POSTER_COMPONENT_MIME) || dataTransfer.getData('application/json');
  if (!raw) return null;
  try {
    const payload = JSON.parse(raw);
    return payload?.kind === 'poster-component' ? payload : null;
  } catch {
    return null;
  }
};

export const readComponentTypeFromMime = (dataTransfer) => {
  const encodedType = dataTransfer.types.find((type) => type.startsWith('application/x-scisketch-type-'));
  if (encodedType) return encodedType.replace('application/x-scisketch-type-', '');

  const posterType = dataTransfer.types.find((type) => type.startsWith(POSTER_COMPONENT_MIME + ';type='));
  if (posterType) return posterType.split('=')[1];

  const payload = readPosterComponentDrop(dataTransfer);
  return payload?.componentType || null;
};

export const getDropWorldPosition = (stage, event) => {
  if (!stage) return null;
  stage.setPointersPositions(event);
  const pointer = stage.getPointerPosition();
  if (!pointer) return null;
  const transform = stage.getAbsoluteTransform().copy();
  transform.invert();
  return transform.point(pointer);
};

export const getPosterBlockBodyBounds = (node, renderedLayout) => {
  const headerHeight = node.subType === 'title' ? 0 : (node.properties?.headerHeight || 60);
  const contentMargin = node.properties?.contentMargin ?? 0;
  return {
    x: contentMargin,
    y: headerHeight + contentMargin,
    width: Math.max(0, renderedLayout.width - 2 * contentMargin),
    height: Math.max(0, renderedLayout.height - headerHeight - 2 * contentMargin),
  };
};

export const getRenderedPosterBlockBoundsForLayout = (node, renderedLayout, posterGap, totalCols) => {
  if (!node || !renderedLayout) return renderedLayout;

  const nextLayout = { ...renderedLayout };

  if (node.subType === 'title') {
    const isTopLeftMost = nextLayout.col === 0 && nextLayout.row === 0;
    const isRightMost = nextLayout.col + nextLayout.colSpan >= (totalCols || 1);

    if (isTopLeftMost) {
      nextLayout.x -= posterGap;
      nextLayout.y -= posterGap;
      nextLayout.width += posterGap;
      if (isRightMost) nextLayout.width += posterGap;
      else nextLayout.width += posterGap / 2;
      nextLayout.height += posterGap;
      nextLayout.height += posterGap / 2;
    } else {
      nextLayout.x -= posterGap / 2;
      nextLayout.y -= posterGap / 2;
      nextLayout.width += posterGap;
      nextLayout.height += posterGap;
    }
  }

  const sectionGap = node.properties?.sectionGap;
  if (sectionGap !== undefined) {
    const adjustment = (sectionGap - posterGap) / 2;
    nextLayout.x += adjustment;
    nextLayout.y += adjustment;
    nextLayout.width = Math.max(0, nextLayout.width - 2 * adjustment);
    nextLayout.height = Math.max(0, nextLayout.height - 2 * adjustment);
  }

  return nextLayout;
};

export const getNestedRenderedContentLayouts = (node, renderedLayout, layoutState, space = 'canvas') => {
  const bodyBounds = getPosterBlockBodyBounds(node, renderedLayout);
  const numCols = node.properties?.contentNumCols || 1;
  const numRows = node.properties?.contentNumRows || 1;
  const gap = node.properties?.contentMargin ?? 0;
  const effectiveLayoutState = layoutState || node.properties?.contentLayoutState || {};

  const colWidth = calculateColWidth(bodyBounds.width, numCols, gap);
  const rowHeight = calculateRowHeight(bodyBounds.height, numRows, gap);

  const layouts = {};
  Object.entries(effectiveLayoutState).forEach(([childId, position]) => {
    layouts[childId] = {
      x: (space === 'canvas' ? renderedLayout.x + bodyBounds.x : bodyBounds.x) + position.col * (colWidth + gap),
      y: (space === 'canvas' ? renderedLayout.y + bodyBounds.y : bodyBounds.y) + position.row * (rowHeight + gap),
      width: position.colSpan * colWidth + (position.colSpan - 1) * gap,
      height: position.rowSpan * rowHeight + (position.rowSpan - 1) * gap,
    };
  });
  return layouts;
};