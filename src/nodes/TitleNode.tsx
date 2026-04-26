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
  onPlusClick?: (e: any) => void;
  children?: React.ReactNode;
  zoom?: number;
}

const TitleNode: React.FC<TitleNodeProps> = ({
  node,
  x,
  y,
  width,
  height,
  isEmpty = false,
  onClick,
  onPlusClick,
  children,
  zoom = 100
}) => {
  const invScale = 1 / (zoom / 100);

  const fillColor = node.properties?.fillColor || brand.primary;
  const textColor = node.properties?.textColor || "#ffffff";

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
        stroke={node.properties?.borderColor}
        strokeWidth={node.properties?.borderWidth ?? 0}
      />
      {isEmpty && height > 60 && (
        <Group
          listening={true}
          cursor="pointer"
          onClick={(e) => { e.cancelBubble = true; onPlusClick?.(e); }}
        >
          <Circle
            x={width / 2}
            y={height / 2 - (11 * invScale)}
            radius={14 * invScale}
            fill="white"
          />
          <Text
            text="+"
            x={width / 2 - (14 * invScale)}
            y={height / 2 - (11 * invScale) - (14 * invScale)}
            width={28 * invScale}
            height={28 * invScale}
            align="center"
            verticalAlign="middle"
            fontSize={18 * invScale}
            fill={brand.primary}
            listening={false}
          />
          <Text
            text="Drag and drop content block"
            x={0}
            y={height / 2 + (8 * invScale)}
            width={width}
            align="center"
            fontSize={12 * invScale}
            fill={textColor}
            listening={false}
          />
        </Group>
      )}
      {children}
    </Group>
  );
};

export default TitleNode;
