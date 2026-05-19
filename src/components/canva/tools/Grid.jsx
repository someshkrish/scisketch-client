import { useMemo } from "react";
import { Line } from "react-konva";
import { grid as gridColors } from '../../../theme/colors';

const Grid = ({ stageRef, gridSize, canvasOffsetX, canvasOffsetY}) => {
  const stage = stageRef.current;
  if (!stage) return null;

  const scale = stage.scaleX();
  const position = stage.position();

  // Determine visible area of the screen in world coordinates
  const viewWidth = stage.width() / scale;
  const viewHeight = stage.height() / scale;

  const startX = -position.x / scale - viewWidth / 2;
  const startY = -position.y / scale - viewHeight / 2;

  // Add buffer to avoid redraw gaps during fast pan/zoom
  const endX = startX + viewWidth * 2;
  const endY = startY + viewHeight * 2;

  const lines = useMemo(() => {
    const gridLines = [];
    const firstX = canvasOffsetX + Math.floor((startX - canvasOffsetX) / gridSize) * gridSize;
    const firstY = canvasOffsetY + Math.floor((startY - canvasOffsetY) / gridSize) * gridSize;
    for (let x = firstX; x < endX; x += gridSize) {
      gridLines.push(
        <Line
          key={`v-${x}`}
          points={[x, startY, x, endY]}
          stroke={gridColors.stroke}
          strokeWidth={1 / scale} // keeps thickness consistent on zoom
        />
      );
    }

    for (let y = firstY; y < endY; y += gridSize) {
      gridLines.push(
        <Line
          key={`h-${y}`}
          points={[startX, y, endX, y]}
          stroke={gridColors.stroke}
          strokeWidth={1 / scale}
        />
      );
    }

    return gridLines;
  }, [startX, startY, endX, endY, gridSize, scale]);

  return <>{lines}</>;
};

export default Grid;