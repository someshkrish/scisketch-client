import React, { useState, useEffect } from 'react';
import { Group, Line, Rect } from 'react-konva';
import { canvas as C } from '@/theme/colors';
import type { ResizeHandleDescriptor } from '@/poster/engine/layoutEngine';

interface ResizeHandleProps {
  handle: ResizeHandleDescriptor;
  offsetX?: number;
  offsetY?: number;
  onDragStart: (handle: ResizeHandleDescriptor, e: any) => void;
  onDragMove?: (handle: ResizeHandleDescriptor, e: any) => void;
  onDragEnd?: (handle: ResizeHandleDescriptor, e: any) => void;
  zoom: number;
}

const PILL_WIDTH = 16;
const PILL_HEIGHT = 5;
const PILL_CORNER_RADIUS = 2.5;
const HIT_ZONE = 12; // invisible hit area wider than the visible line

const ResizeHandle: React.FC<ResizeHandleProps> = ({
  handle,
  offsetX = 0,
  offsetY = 0,
  onDragStart,
  onDragMove,
  onDragEnd,
  zoom
}) => {
  const scale = zoom / 100;
  const invScale = 1 / scale;

  const isVertical = handle.orientation === 'vertical';

  const sPILL_WIDTH = PILL_WIDTH * invScale;
  const sPILL_HEIGHT = PILL_HEIGHT * invScale;
  const sPILL_CORNER_RADIUS = PILL_CORNER_RADIUS * invScale;
  const sHIT_ZONE = HIT_ZONE * invScale;

  const [localHovered, setLocalHovered] = useState(false);
  const [localDragging, setLocalDragging] = useState(false);

  useEffect(() => {
    if (localDragging) {
      const handleMouseMove = (event: MouseEvent) => onDragMove?.(handle, event);
      const handleMouseUp = (event: MouseEvent) => {
        setLocalDragging(false);
        onDragEnd?.(handle, event);
      };
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [handle, localDragging, onDragEnd, onDragMove]);

  // Color states
  const isActive = localHovered || localDragging;
  const lineColor = isActive
    ? C.resizeHandleHover
    : C.resizeHandleRest;

  const lineWidth = 2 * invScale;
  const opacity = isActive ? 1 : 0.6;

  // Position — handle descriptor gives canvas-relative coords; we add stage offset
  const hx = handle.x + offsetX;
  const hy = handle.y + offsetY;

  // Line endpoints
  const points = isVertical
    ? [hx, hy, hx, hy + handle.length]
    : [hx, hy, hx + handle.length, hy];

  // Pill position (centered on line)
  const pillX = isVertical
    ? hx - sPILL_HEIGHT / 2
    : hx + handle.length / 2 - sPILL_WIDTH / 2;
  const pillY = isVertical
    ? hy + handle.length / 2 - sPILL_WIDTH / 2
    : hy - sPILL_HEIGHT / 2;
  const pillW = isVertical ? sPILL_HEIGHT : sPILL_WIDTH;
  const pillH = isVertical ? sPILL_WIDTH : sPILL_HEIGHT;

  // Hit zone (invisible wider rect for easier mouse targeting)
  const hitX = isVertical ? hx - sHIT_ZONE / 2 : hx;
  const hitY = isVertical ? hy : hy - sHIT_ZONE / 2;
  const hitW = isVertical ? sHIT_ZONE : handle.length;
  const hitH = isVertical ? handle.length : sHIT_ZONE;

  // Cursor
  const cursor = isVertical ? 'col-resize' : 'row-resize';

  return (
    <Group name="export-ignore resize-handle" opacity={opacity}>
      {/* Invisible hit zone */}
      <Rect
        x={hitX}
        y={hitY}
        width={hitW}
        height={hitH}
        fill="transparent"
        onMouseEnter={(e) => {
          setLocalHovered(true);
          const stage = e.target.getStage();
          if (stage) {
            const container = stage.container();
            container.style.cursor = cursor;
          }
        }}
        onMouseLeave={(e) => {
          setLocalHovered(false);
          const stage = e.target.getStage();
          if (stage) {
            const container = stage.container();
            container.style.cursor = 'default';
          }
        }}
        onMouseDown={(e) => {
          setLocalDragging(true);
          e.cancelBubble = true;
          onDragStart(handle, e);
        }}
      />

      {/* Visible line */}
      <Line
        points={points}
        stroke={lineColor}
        strokeWidth={lineWidth}
        listening={false}
      />

      {/* Pill indicator */}
      <Rect
        x={pillX}
        y={pillY}
        width={pillW}
        height={pillH}
        fill={C.resizeHandlePill}
        stroke={lineColor}
        strokeWidth={1.5 * invScale}
        cornerRadius={sPILL_CORNER_RADIUS}
        listening={false}
        shadowColor="rgba(0,0,0,0.12)"
        shadowBlur={4 * invScale}
        shadowOffsetY={1 * invScale}
      />


    </Group>
  );
};

export default ResizeHandle;
