import React from 'react';
import { Circle, Group, Rect, Text, Line } from 'react-konva';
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
  onPlusClick?: (e: any) => void;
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
  isEmpty = false,
  onClick,
  onPlusClick,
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
  const borderEdges = node.properties?.borderEdges || ['top', 'bottom', 'left', 'right'];
  
  const headerBorderColor = node.properties?.headerBorderColor || 'transparent';
  const headerBorderWidth = node.properties?.headerBorderWidth ?? 1;
  const headerBorderEdges = node.properties?.headerBorderEdges || ['top', 'bottom', 'left', 'right'];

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
        stroke={borderEdges.length === 4 ? borderColor : undefined}
        strokeWidth={borderWidth}
        cornerRadius={4}
      />
      {borderEdges.length < 4 && (
        <>
          {borderEdges.includes('top') && <Line points={[0, 0, width, 0]} stroke={borderColor} strokeWidth={borderWidth} />}
          {borderEdges.includes('bottom') && <Line points={[0, height, width, height]} stroke={borderColor} strokeWidth={borderWidth} />}
          {borderEdges.includes('left') && <Line points={[0, 0, 0, height]} stroke={borderColor} strokeWidth={borderWidth} />}
          {borderEdges.includes('right') && <Line points={[width, 0, width, height]} stroke={borderColor} strokeWidth={borderWidth} />}
        </>
      )}
      <Rect
        width={width}
        height={actualHeaderHeight}
        fill={headerColor}
        listening={false}
        cornerRadius={[4, 4, 0, 0]}
      />
      {headerBorderColor !== 'transparent' && headerBorderColor !== 'none' && (
        <>
          {headerBorderEdges.includes('top') && <Line points={[0, 0, width, 0]} stroke={headerBorderColor} strokeWidth={headerBorderWidth} />}
          {headerBorderEdges.includes('bottom') && <Line points={[0, actualHeaderHeight, width, actualHeaderHeight]} stroke={headerBorderColor} strokeWidth={headerBorderWidth} />}
          {headerBorderEdges.includes('left') && <Line points={[0, 0, 0, actualHeaderHeight]} stroke={headerBorderColor} strokeWidth={headerBorderWidth} />}
          {headerBorderEdges.includes('right') && <Line points={[width, 0, width, actualHeaderHeight]} stroke={headerBorderColor} strokeWidth={headerBorderWidth} />}
        </>
      )}
      <Rect
        y={actualHeaderHeight}
        width={width}
        height={bodyHeight}
        fill="transparent"
        stroke={borderEdges.length === 4 ? borderColor : undefined}
        strokeWidth={borderWidth}
        dash={isDefaultBorder && borderWidth === 1 ? [5, 5] : undefined}
        cornerRadius={[0, 0, 4, 4]}
      />
      {isEmpty && bodyHeight > 90 && (
        <Group
          listening={true}
          cursor="pointer"
          onClick={(e) => { e.cancelBubble = true; onPlusClick?.(e); }}
        >
          <Circle
            x={width / 2}
            y={placeholderY}
            radius={14 * invScale}
            fill={brand.surfaceLight}
          />
          <Text
            text="+"
            x={width / 2 - (14 * invScale)}
            y={placeholderY - (14 * invScale)}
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
            y={placeholderY + (22 * invScale)}
            width={width}
            align="center"
            fontSize={12 * invScale}
            fill={brand.primary}
            listening={false}
          />
        </Group>
      )}
      {children}
    </Group>
  );
};

export default SectionNode;
