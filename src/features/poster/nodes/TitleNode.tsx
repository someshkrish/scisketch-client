import React from 'react';
import { Circle, Group, Rect, Text, Line } from 'react-konva';
import type { SceneNode } from '@/poster/scene/sceneGraph';
import { brand } from '@/theme/colors';

interface TitleNodeProps {
  node: SceneNode;
  x: number;
  y: number;
  width: number;
  height: number;
  isSelected?: boolean;
  isEmpty?: boolean;
  onClick?: (e: any) => void;
  onPlusClick?: (e: any) => void;
  children?: React.ReactNode;
  zoom?: number;
  isExporting?: boolean;
}

const TitleNode: React.FC<TitleNodeProps> = ({
  node,
  x,
  y,
  width,
  height,
  isSelected = false,
  isEmpty = false,
  onClick,
  onPlusClick,
  children,
  zoom = 100,
  isExporting = false
}) => {
  const invScale = 1 / (zoom / 100);

  const fillColor = node.properties?.fillColor || brand.primary;
  const textColor = node.properties?.textColor || "#ffffff";
  const borderColor = node.properties?.borderColor || brand.border;
  const borderWidth = node.properties?.borderWidth ?? 0;
  const borderEdges = node.properties?.borderEdges || ['top', 'bottom', 'left', 'right'];

  const getEdgePoints = (edge: string, total: number) => {
    const sideName = edge.charAt(0).toUpperCase() + edge.slice(1);
    const insetStartPct = (node.properties?.[`border${sideName}InsetStart`] as number) ?? 0;
    const insetEndPct = (node.properties?.[`border${sideName}InsetEnd`] as number) ?? 0;
    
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
      />
      {isSelected && !isExporting && (
        <Rect
          width={width}
          height={height}
          stroke={brand.slideActive}
          strokeWidth={1}
          listening={false}
        />
      )}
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
      {isEmpty && height > 60 && !isExporting && (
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
