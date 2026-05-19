import React from 'react';
import { Circle, Group, Text } from 'react-konva';

const RenderEmptyCanvas = React.memo(({
  width,
  height,
  invScale,
  brand,
  setFloatingMenu,
  stageRef,
  offsetX,
  offsetY,
}) => (
  <Group
    x={offsetX}
    y={offsetY}
    listening={true}
    onMouseEnter={(event) => {
      const stage = event.target.getStage();
      if (stage) stage.container().style.cursor = 'pointer';
    }}
    onMouseLeave={(event) => {
      const stage = event.target.getStage();
      if (stage) stage.container().style.cursor = 'default';
    }}
    onClick={(event) => {
      event.cancelBubble = true;
      const stage = stageRef.current;
      if (!stage) return;
      const containerRect = stage.container().getBoundingClientRect();
      const pointerPos = stage.getPointerPosition();
      if (!pointerPos) return;
      setFloatingMenu({
        x: containerRect.left + pointerPos.x,
        y: containerRect.top + pointerPos.y,
        nodeId: 'root',
        menuType: 'layout',
      });
    }}
  >
    <Circle x={width / 2} y={height / 2 - (11 * invScale)} radius={14 * invScale} fill={brand.surfaceLight} />
    <Text
      text="+"
      x={width / 2 - (14 * invScale)}
      y={height / 2 - (14 * invScale) - (11 * invScale)}
      width={28 * invScale}
      height={28 * invScale}
      align="center"
      verticalAlign="middle"
      fontSize={18 * invScale}
      fill={brand.primary}
      listening={false}
    />
    <Text
      text="Add or drop Layout component"
      x={0}
      y={height / 2 + (22 * invScale)}
      width={width}
      align="center"
      fontSize={12 * invScale}
      fill={brand.primary}
      listening={false}
    />
  </Group>
));

export default RenderEmptyCanvas;