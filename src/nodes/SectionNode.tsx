import React from 'react';
import { Circle, Group, Rect, Text } from 'react-konva';
import type { SceneNode } from '../scisketch/scene/sceneGraph';
import { brand } from '../theme/colors';

interface SectionNodeProps {
  node: SceneNode;
  x: number;
  y: number;
  width: number;
  height: number;
  headerText?: string;
  isEmpty?: boolean;
  children?: React.ReactNode;
}

const HEADER_HEIGHT = 24;

const SectionNode: React.FC<SectionNodeProps> = ({
  node,
  x,
  y,
  width,
  height,
  headerText = 'HEADER',
  isEmpty = false,
  children
}) => {
  const bodyHeight = Math.max(0, height - HEADER_HEIGHT);
  const placeholderY = HEADER_HEIGHT + Math.max(0, bodyHeight / 2 - 28);

  return (
    <Group id={node.id} name="selectable poster-section" x={x} y={y}>
      <Rect
        width={width}
        height={height}
        fill="white"
        listening={false}
      />
      <Rect
        width={width}
        height={HEADER_HEIGHT}
        fill={brand.primary}
        listening={false}
      />
      <Text
        text={headerText}
        width={width}
        height={HEADER_HEIGHT}
        align="center"
        verticalAlign="middle"
        fontSize={10}
        fontStyle="bold"
        fill="#ffffff"
        listening={false}
      />
      <Rect
        y={HEADER_HEIGHT}
        width={width}
        height={bodyHeight}
        fill="white"
        stroke={brand.border}
        strokeWidth={1}
        dash={[5, 5]}
        listening={false}
      />
      {isEmpty && bodyHeight > 90 && (
        <Group listening={false}>
          <Circle
            x={width / 2}
            y={placeholderY}
            radius={18}
            fill={brand.surfaceLight}
          />
          <Text
            text="+"
            x={width / 2 - 8}
            y={placeholderY - 15}
            width={16}
            height={24}
            align="center"
            verticalAlign="middle"
            fontSize={24}
            fill={brand.primary}
          />
          <Text
            text="Drag and drop content block"
            x={0}
            y={placeholderY + 30}
            width={width}
            align="center"
            fontSize={14}
            fill={brand.primary}
          />
        </Group>
      )}
      {children}
    </Group>
  );
};

export default SectionNode;
