import React from 'react';
import { Circle, Group, Rect, Text } from 'react-konva';
import type { SceneNode } from '../scisketch/scene/sceneGraph';
import { brand } from '../theme/colors';

interface TitleNodeProps {
  node: SceneNode;
  x: number;
  y: number;
  width: number;
  height: number;
  isEmpty?: boolean;
  onClick?: (e: any) => void;
  children?: React.ReactNode;
}

const TitleNode: React.FC<TitleNodeProps> = ({
  node,
  x,
  y,
  width,
  height,
  isEmpty = false,
  onClick,
  children
}) => {
  const fillColor = node.properties?.fillColor || brand.primary;

  return (
    <Group 
      id={node.id} 
      name="selectable poster-section" 
      x={x} y={y} 
      onClick={onClick}
      onMouseEnter={(e) => {
        const container = e.target.getStage().container();
        container.style.cursor = 'pointer';
      }}
      onMouseLeave={(e) => {
        const container = e.target.getStage().container();
        container.style.cursor = 'default';
      }}
    >
      <Rect
        width={width}
        height={height}
        fill={fillColor}
      />
      {isEmpty && height > 60 && (
        <Group listening={false}>
          <Circle
            x={width / 2}
            y={height / 2 - 15}
            radius={18}
            fill="white"
          />
          <Text
            text="+"
            x={width / 2 - 8}
            y={height / 2 - 28}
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
            y={height / 2 + 10}
            width={width}
            align="center"
            fontSize={14}
            fill="white"
          />
        </Group>
      )}
      {children}
    </Group>
  );
};

export default TitleNode;
