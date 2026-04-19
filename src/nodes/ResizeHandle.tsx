import React from 'react';
import { Group, Line, Rect, Text } from 'react-konva';
import { canvas as C } from '../theme/colors';
import type { ResizeHandleDescriptor } from '../scisketch/engine/layoutEngine';

interface ResizeHandleProps {
  handle: ResizeHandleDescriptor;
  isHovered: boolean;
  isDragging: boolean;
  tooltipText?: string;
  offsetX?: number;
  offsetY?: number;
  onDragStart: (handle: ResizeHandleDescriptor, e: any) => void;
  onMouseEnter: (handle: ResizeHandleDescriptor) => void;
  onMouseLeave: () => void;
}

const PILL_WIDTH = 20;
const PILL_HEIGHT = 8;
const PILL_CORNER_RADIUS = 4;
const HIT_ZONE = 12; // invisible hit area wider than the visible line

const TOOLTIP_PADDING_X = 8;
const TOOLTIP_PADDING_Y = 4;
const TOOLTIP_FONT_SIZE = 11;
const TOOLTIP_OFFSET = 16;

const ResizeHandle: React.FC<ResizeHandleProps> = ({
  handle,
  isHovered,
  isDragging,
  tooltipText,
  offsetX = 0,
  offsetY = 0,
  onDragStart,
  onMouseEnter,
  onMouseLeave,
}) => {
  const isVertical = handle.orientation === 'vertical';

  // Color states
  const lineColor = isDragging
    ? C.resizeHandleActive
    : isHovered
      ? C.resizeHandleHover
      : C.resizeHandleRest;

  const lineWidth = isDragging ? 3 : isHovered ? 2.5 : 2;

  // Position — handle descriptor gives canvas-relative coords; we add stage offset
  const hx = handle.x + offsetX;
  const hy = handle.y + offsetY;

  // Line endpoints
  const points = isVertical
    ? [hx, hy, hx, hy + handle.length]
    : [hx, hy, hx + handle.length, hy];

  // Pill position (centered on line)
  const pillX = isVertical
    ? hx - PILL_HEIGHT / 2
    : hx + handle.length / 2 - PILL_WIDTH / 2;
  const pillY = isVertical
    ? hy + handle.length / 2 - PILL_WIDTH / 2
    : hy - PILL_HEIGHT / 2;
  const pillW = isVertical ? PILL_HEIGHT : PILL_WIDTH;
  const pillH = isVertical ? PILL_WIDTH : PILL_HEIGHT;

  // Hit zone (invisible wider rect for easier mouse targeting)
  const hitX = isVertical ? hx - HIT_ZONE / 2 : hx;
  const hitY = isVertical ? hy : hy - HIT_ZONE / 2;
  const hitW = isVertical ? HIT_ZONE : handle.length;
  const hitH = isVertical ? handle.length : HIT_ZONE;

  // Cursor
  const cursor = isVertical ? 'col-resize' : 'row-resize';

  // Tooltip position
  const tooltipX = isVertical
    ? hx + TOOLTIP_OFFSET
    : hx + handle.length / 2;
  const tooltipY = isVertical
    ? hy + handle.length / 2
    : hy - TOOLTIP_OFFSET - 24;

  return (
    <Group name="export-ignore resize-handle">
      {/* Invisible hit zone */}
      <Rect
        x={hitX}
        y={hitY}
        width={hitW}
        height={hitH}
        fill="transparent"
        onMouseEnter={(e) => {
          const stage = e.target.getStage();
          if (stage) {
            const container = stage.container();
            container.style.cursor = cursor;
          }
          onMouseEnter(handle);
        }}
        onMouseLeave={(e) => {
          const stage = e.target.getStage();
          if (stage) {
            const container = stage.container();
            container.style.cursor = 'default';
          }
          onMouseLeave();
        }}
        onMouseDown={(e) => {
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
        strokeWidth={1.5}
        cornerRadius={PILL_CORNER_RADIUS}
        listening={false}
        shadowColor="rgba(0,0,0,0.12)"
        shadowBlur={4}
        shadowOffsetY={1}
      />

      {/* Drag tooltip */}
      {isDragging && tooltipText && (
        <Group listening={false}>
          <Rect
            x={tooltipX - TOOLTIP_PADDING_X}
            y={tooltipY - TOOLTIP_PADDING_Y}
            width={tooltipText.length * 7 + TOOLTIP_PADDING_X * 2}
            height={TOOLTIP_FONT_SIZE + TOOLTIP_PADDING_Y * 2}
            fill={C.resizeTooltipBg}
            cornerRadius={4}
            shadowColor="rgba(0,0,0,0.15)"
            shadowBlur={6}
            shadowOffsetY={2}
          />
          <Text
            x={tooltipX}
            y={tooltipY}
            text={tooltipText}
            fontSize={TOOLTIP_FONT_SIZE}
            fontFamily="Inter, system-ui, sans-serif"
            fill={C.resizeTooltipText}
          />
        </Group>
      )}
    </Group>
  );
};

export default ResizeHandle;
