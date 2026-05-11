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
    draggable: !shape.properties?.locked && !isSelectedInGroup,
    shadowForStrokeEnabled: false,
    onDragStart: (event) => !isSelectedInGroup && handleDragStart(event, shape.id),
    onDragMove: (event) => !isSelectedInGroup && handleDragMove(event, shape.id),
    onDragEnd: () => !isSelectedInGroup && handleDragEnd(),
    onTransformStart: () => handleTransformStart(),
    onTransform: (event) => handleTransform(event, shape.id),
    onTransformEnd: () => handleTransformEnd(),
    onClick: (event) => {
      const isMulti = event.evt.shiftKey || event.evt.ctrlKey || event.evt.metaKey;
      updateSelection((selectionState) => {
        const rootId = getRootGroup(shape.id, groupIdVsParentMap);
        if (!isMulti) {
          selectionState.set(isSelectedInGroup ? rootId : shape.id);
        } else {
          selectionState.toggle(isSelectedInGroup ? rootId : shape.id);
        }
      });
    },
    onMouseEnter: (event) => onHover(shape, isSelectedInGroup, event.target),
    onMouseLeave: onUnhover,
    onContextMenu: (event) => onContextMenu(event, shape.id, isSelectedInGroup),
  };

  return KonvaShapeRenderer.render(shape, commonProps);
});

export default RenderShape;