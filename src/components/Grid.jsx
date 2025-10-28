import React, { useMemo } from "react";
import { Line } from "react-konva";

const Grid = ({ stageRef, gridSize = 50 }) => {
  const stage = stageRef.current;
  if (!stage) return null;

  const scale = stage.scaleX();
  const position = stage.position();

  // Convert grid size to scaled coordinate space
  const scaledGridSize = gridSize * scale;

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

    const firstX = Math.floor(startX / gridSize) * gridSize;
    const firstY = Math.floor(startY / gridSize) * gridSize;

    for (let x = firstX; x < endX; x += gridSize) {
      gridLines.push(
        <Line
          key={`v-${x}`}
          points={[x, startY, x, endY]}
          stroke="#e0e0e0"
          strokeWidth={1 / scale} // keeps thickness consistent on zoom
        />
      );
    }

    for (let y = firstY; y < endY; y += gridSize) {
      gridLines.push(
        <Line
          key={`h-${y}`}
          points={[startX, y, endX, y]}
          stroke="#e0e0e0"
          strokeWidth={1 / scale}
        />
      );
    }

    return gridLines;
  }, [startX, startY, endX, endY, gridSize, scale]);

  return <>{lines}</>;
};

export default Grid;