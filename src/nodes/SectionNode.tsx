import React from 'react';
import { Circle, Group, Rect, Text } from 'react-konva';
import type { SceneNode } from '../scisketch/scene/sceneGraph';
import { brand } from '../theme/colors';
import { GAP } from '../scisketch/engine/layoutEngine';

interface SectionNodeProps {
  node: SceneNode;
  x: number;
  y: number;
  width: number;
  height: number;
  headerText?: string;
  isEmpty?: boolean;
  onClick?: (e: any) => void;
  children?: React.ReactNode;
  zoom?: number;
}

const SectionNode: React.FC<SectionNodeProps & { headerHeight?: number }> = ({
  node,
  x,
  y,
  width,
  height,
  headerHeight,
  headerText = 'HEADER',
  isEmpty = false,
  onClick,
  children,
  zoom = 100
}) => {
  const invScale = 1 / (zoom / 100);
  const actualHeaderHeight = headerHeight ?? (1 * GAP);

  const bodyHeight = Math.max(0, height - actualHeaderHeight);
  const placeholderY = actualHeaderHeight + Math.max(0, bodyHeight / 2 - 28);
  
  const fillColor = node.properties?.fillColor || '#ffffff';
  let borderColor = node.properties?.borderColor || brand.border; 
  const isDefaultBorder = !node.properties?.borderColor;
  const borderWidth = node.properties?.borderWidth ?? 1;
  const headerColor = node.properties?.headerColor || brand.primary;
  const headerTextColor = node.properties?.headerTextColor || "#ffffff";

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
        stroke={borderColor}
        strokeWidth={borderWidth}
      />
      <Rect
        width={width}
        height={actualHeaderHeight}
        fill={headerColor}
        listening={false}
      />
      <Text
        text={headerText}
        width={width}
        height={actualHeaderHeight}
        align="center"
        verticalAlign="middle"
        fontSize={48}
        fontStyle="bold"
        fill={headerTextColor}
        listening={false}
      />
      <Rect
        y={actualHeaderHeight}
        width={width}
        height={bodyHeight}
        fill="transparent"
        stroke={borderColor}
        strokeWidth={borderWidth}
        dash={isDefaultBorder && borderWidth === 1 ? [5, 5] : undefined}
      />
      {isEmpty && bodyHeight > 90 && (
        <Group listening={false}>
          <Circle
            x={width / 2}
            y={placeholderY}
            radius={14 * invScale}
            fill={brand.surfaceLight}
          />
          <Text
            text="+"
            x={width / 2 - (6 * invScale)}
            y={placeholderY - (11 * invScale)}
            width={12 * invScale}
            height={18 * invScale}
            align="center"
            verticalAlign="middle"
            fontSize={18 * invScale}
            fill={brand.primary}
          />
          <Text
            text="Drag and drop content block"
            x={0}
            y={placeholderY + (22 * invScale)}
            width={width}
            align="center"
            fontSize={12 * invScale}
            fill={brand.primary}
          />
        </Group>
      )}
      {children}
    </Group>
  );
};

export default SectionNode;
