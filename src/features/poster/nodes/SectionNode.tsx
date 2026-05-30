import React from 'react';
import { Circle, Group, Rect, Text, Line } from 'react-konva';
import type { SceneNode } from '@/features/poster/scene/sceneGraph';
import { brand } from '@/theme/colors';
import { GAP } from '@/features/poster/posterConstants';

interface SectionNodeProps {
  node: SceneNode;
  x: number;
  y: number;
  width: number;
  height: number;
  headerHeight?: number;
  isSelected?: boolean;
  isEmpty?: boolean;
  onClick?: (e: any) => void;
  onPlusClick?: (e: any) => void;
  children?: React.ReactNode;
  zoom?: number;
  isExporting?: boolean;
}

const SectionNode: React.FC<SectionNodeProps> = ({
  node,
  x,
  y,
  width,
  height,
  headerHeight,
  isSelected = false,
  isEmpty = false,
  onClick,
  onPlusClick,
  children,
  zoom = 100,
  isExporting = false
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

  const getEdgePoints = (side: 'top' | 'bottom' | 'left' | 'right', total: number, isHeader = false) => {
    const propPrefix = isHeader ? 'headerBorder' : 'border';
    const sideName = side.charAt(0).toUpperCase() + side.slice(1);
    const insetStartProp = `${propPrefix}${sideName}InsetStart`;
    const insetEndProp = `${propPrefix}${sideName}InsetEnd`;

    // Default to 0 inset if not specified
    const insetStartPct = (node.properties?.[insetStartProp] as number) ?? 0;
    const insetEndPct = (node.properties?.[insetEndProp] as number) ?? 0;

    const start = (insetStartPct / 100) * total;
    const end = total - (insetEndPct / 100) * total;

    return { start, end };
  };

  const hasCustomBorders = ['top', 'bottom', 'left', 'right'].some(side =>
    node.properties?.[`border${side.charAt(0).toUpperCase() + side.slice(1)}InsetStart`] !== undefined ||
    node.properties?.[`border${side.charAt(0).toUpperCase() + side.slice(1)}InsetEnd`] !== undefined
  );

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
        fill="rgba(0,0,0,0.001)"
      />
      <Rect
        width={width}
        height={height}
        fill={fillColor}
        stroke={borderEdges.length === 4 && !hasCustomBorders ? borderColor : undefined}
        strokeWidth={borderWidth}
        cornerRadius={4}
      />
      {(borderEdges.length < 4 || hasCustomBorders) && (
        <>
          {borderEdges.includes('top') && (() => {
            const { start, end } = getEdgePoints('top', width);
            return <Line points={[start, 0, end, 0]} stroke={borderColor} strokeWidth={borderWidth} />;
          })()}
          {borderEdges.includes('bottom') && (() => {
            const { start, end } = getEdgePoints('bottom', width);
            return <Line points={[start, height, end, height]} stroke={borderColor} strokeWidth={borderWidth} />;
          })()}
          {borderEdges.includes('left') && (() => {
            const { start, end } = getEdgePoints('left', height);
            return <Line points={[0, start, 0, end]} stroke={borderColor} strokeWidth={borderWidth} />;
          })()}
          {borderEdges.includes('right') && (() => {
            const { start, end } = getEdgePoints('right', height);
            return <Line points={[width, start, width, end]} stroke={borderColor} strokeWidth={borderWidth} />;
          })()}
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
          {headerBorderEdges.includes('top') && (() => {
            const { start, end } = getEdgePoints('top', width, true);
            return <Line points={[start, 0, end, 0]} stroke={headerBorderColor} strokeWidth={headerBorderWidth} />;
          })()}
          {headerBorderEdges.includes('bottom') && (() => {
            const { start, end } = getEdgePoints('bottom', width, true);
            return <Line points={[start, actualHeaderHeight, end, actualHeaderHeight]} stroke={headerBorderColor} strokeWidth={headerBorderWidth} />;
          })()}
          {headerBorderEdges.includes('left') && (() => {
            const { start, end } = getEdgePoints('left', actualHeaderHeight, true);
            return <Line points={[0, start, 0, end]} stroke={headerBorderColor} strokeWidth={headerBorderWidth} />;
          })()}
          {headerBorderEdges.includes('right') && (() => {
            const { start, end } = getEdgePoints('right', actualHeaderHeight, true);
            return <Line points={[width, start, width, end]} stroke={headerBorderColor} strokeWidth={headerBorderWidth} />;
          })()}
        </>
      )}
      <Rect
        y={actualHeaderHeight}
        width={width}
        height={bodyHeight}
        fill="transparent"
        stroke={borderEdges.length === 4 && !hasCustomBorders && !(isExporting && isDefaultBorder) ? borderColor : undefined}
        strokeWidth={borderWidth}
        dash={isDefaultBorder && borderWidth === 1 && !isExporting ? [5, 5] : undefined}
        cornerRadius={[0, 0, 4, 4]}
      />
      {isSelected && !isExporting && (
        <Rect
          width={width}
          height={height}
          stroke={brand.slideActive}
          strokeWidth={1}
          cornerRadius={4}
          listening={false}
        />
      )}
      {isEmpty && bodyHeight > 90 && !isExporting && (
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
