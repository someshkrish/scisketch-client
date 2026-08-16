import React from 'react';

import { getRootGroup } from '../canvasAreaUtils';

const RenderShape = React.memo(({
  shape,
  isSelectedInGroup,
  handlers,
  onHover,
  onUnhover,
  onContextMenu,
  updateSelection,
  groupIdVsParentMap,
  isolationRootId = null,
  KonvaShapeRenderer,
}) => {
  const {
    handleDragStart,
    handleDragMove,
    handleDragEnd,
    handleTransform,
    handleTransformStart,
    handleTransformEnd,
  } = handlers;

  const { name, fill, ...shapeWithoutFill } = shape;

  const commonProps = {
    id: shape.id,
    name: 'selectable',
    objectName: name,
    ...shapeWithoutFill,
    ...(typeof fill === 'string' && { fill }),
    draggable: !shape.locked && !isSelectedInGroup,
    shadowForStrokeEnabled: false,
    onDragStart: (event) => !isSelectedInGroup && handleDragStart(event, shape.id),
    onDragMove: (event) => !isSelectedInGroup && handleDragMove(event, shape.id),
    onDragEnd: () => !isSelectedInGroup && handleDragEnd(),
    onTransformStart: () => handleTransformStart(),
    onTransform: (event) => handleTransform(event, shape.id),
    onTransformEnd: () => handleTransformEnd(),
    onClick: (event) => {
      // Phase 9b -- without this, the click bubbles to every ancestor
      // Group's own onClick (RenderGroup below), each of which
      // independently resolves and overwrites the selection; the outermost
      // one always wins last. Harmless pre-9b (every level happened to
      // resolve to the same outermost group anyway), but wrong now that
      // isolation makes the correct target depend on *which* node was
      // actually clicked. This shape's own resolution is already complete
      // and self-contained, so nothing upstream needs the event.
      event.cancelBubble = true;
      const isMulti = event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey;
      updateSelection((selectionState) => {
        const rootId = getRootGroup(shape.id, groupIdVsParentMap, isolationRootId);
        if (!isMulti) {
          selectionState.set(isSelectedInGroup ? rootId : shape.id);
        } else {
          selectionState.toggle(isSelectedInGroup ? rootId : shape.id);
        }
      });
    },
    onMouseEnter: (event) => onHover(shape, isSelectedInGroup, event.target),
    onMouseLeave: onUnhover,
    onContextMenu: (event) => {
      // Phase 9b -- same bubbling problem as onClick above: without this,
      // right-clicking a direct child of the isolation root also fires the
      // isolation root's own onContextMenu via bubbling, which unconditionally
      // resolves to the whole group and overwrites this shape's selection.
      event.cancelBubble = true;
      onContextMenu(event, shape.id, isSelectedInGroup);
    },
  };

  return KonvaShapeRenderer.render(shape, commonProps);
});

export default RenderShape;