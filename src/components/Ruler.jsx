import React from "react";
import { Layer, Line, Text, Rect, Group } from "react-konva";

const Ruler = ({ stageRef, canvasOffsetX, canvasOffsetY, baseWidth, baseHeight }) => {
  const stage = stageRef.current;
  if (!stage) return null;

  const scale = stage.scaleX();
  const position = stage.position();
  console.log("position:", position);
  const RULER_WIDTH = 30;
  const RULER_COLOR = "#f5f5f5";
  const TICK_COLOR = "#666";
  const TEXT_COLOR = "#444";

  // Screen dimensions
  const screenWidth = stage.width();
  const screenHeight = stage.height();

  // Convert screen coordinates to world coordinates
  const worldStartX = -position.x / scale;
  const worldStartY = -position.y / scale;
  const worldEndX = worldStartX + screenWidth / scale;
  const worldEndY = worldStartY + screenHeight / scale;

  // Determine appropriate tick spacing based on zoom level
  const getTickSpacing = (scale) => {
    const pixelsPerUnit = scale;
    const targetPixelSpacing = 75;
    const worldSpacing = targetPixelSpacing / pixelsPerUnit;
    
    const magnitude = Math.pow(10, Math.floor(Math.log10(worldSpacing)));
    const normalized = worldSpacing / magnitude;
    
    let niceSpacing;
    if (normalized < 1.5) niceSpacing = 1;
    else if (normalized < 3) niceSpacing = 2;
    else if (normalized < 7) niceSpacing = 5;
    else niceSpacing = 10;
    
    return niceSpacing * magnitude;
  };

  const majorTickSpacing = getTickSpacing(scale);
  const minorTickSpacing = majorTickSpacing / 5;

  // Horizontal ruler elements (fixed at top of screen)
  const horizontalElements = [];
  
  // Ruler background - full width at top of screen
  horizontalElements.push(
    <Rect
      key="h-bg"
      x={worldStartX}
      y={worldStartY}
      width={screenWidth / scale}
      height={RULER_WIDTH / scale}
      fill={RULER_COLOR}
      strokeWidth={1 / scale}
      stroke="#ddd"
      listening={false}
    />
  );

  // Origin line (vertical line at x=0 of canvas)
  if (canvasOffsetX >= worldStartX && canvasOffsetX <= worldEndX) {
    horizontalElements.push(
      <Line
        key="h-origin"
        points={[canvasOffsetX, worldStartY, canvasOffsetX, worldStartY + RULER_WIDTH / scale]}
        stroke="#f44336"
        strokeWidth={2 / scale}
        listening={false}
      />
    );
  }

  // Calculate tick range relative to canvas origin
  const firstTickH = Math.floor((worldStartX - canvasOffsetX) / minorTickSpacing) * minorTickSpacing;
  const lastTickH = Math.ceil((worldEndX - canvasOffsetX) / minorTickSpacing) * minorTickSpacing;

  // Draw horizontal ticks
  for (let tick = firstTickH; tick <= lastTickH; tick += minorTickSpacing) {
    const worldX = canvasOffsetX + tick;
    
    if (worldX < worldStartX || worldX > worldEndX) continue;

    const isMajor = Math.abs(tick % majorTickSpacing) < 0.001;
    const tickHeight = isMajor ? 15 / scale : 8 / scale;
    
    horizontalElements.push(
      <Line
        key={`h-tick-${tick}`}
        points={[
          worldX,
          worldStartY + RULER_WIDTH / scale - tickHeight,
          worldX,
          worldStartY + RULER_WIDTH / scale
        ]}
        stroke={TICK_COLOR}
        strokeWidth={1 / scale}
        listening={false}
      />
    );

    if (isMajor) {
      horizontalElements.push(
        <Text
          key={`h-label-${tick}`}
          x={worldX - 20 / scale}
          y={worldStartY + 5 / scale}
          text={Math.round(tick).toString()}
          fontSize={11 / scale}
          fill={TEXT_COLOR}
          width={40 / scale}
          align="center"
          listening={false}
        />
      );
    }
  }

  // Vertical ruler elements (fixed at left of screen)
  const verticalElements = [];
  
  // Ruler background - full height at left of screen
  verticalElements.push(
    <Rect
      key="v-bg"
      x={worldStartX}
      y={worldStartY}
      width={RULER_WIDTH / scale}
      height={screenHeight / scale}
      fill={RULER_COLOR}
      strokeWidth={1 / scale}
      stroke="#ddd"
      listening={false}
    />
  );

  // Origin line (horizontal line at y=0 of canvas)
  if (canvasOffsetY >= worldStartY && canvasOffsetY <= worldEndY) {
    verticalElements.push(
      <Line
        key="v-origin"
        points={[worldStartX, canvasOffsetY, worldStartX + RULER_WIDTH / scale, canvasOffsetY]}
        stroke="#f44336"
        strokeWidth={2 / scale}
        listening={false}
      />
    );
  }

  // Calculate tick range relative to canvas origin
  const firstTickV = Math.floor((worldStartY - canvasOffsetY) / minorTickSpacing) * minorTickSpacing;
  const lastTickV = Math.ceil((worldEndY - canvasOffsetY) / minorTickSpacing) * minorTickSpacing;

  // Draw vertical ticks
  for (let tick = firstTickV; tick <= lastTickV; tick += minorTickSpacing) {
    const worldY = canvasOffsetY + tick;
    
    if (worldY < worldStartY || worldY > worldEndY) continue;

    const isMajor = Math.abs(tick % majorTickSpacing) < 0.001;
    const tickWidth = isMajor ? 15 / scale : 8 / scale;
    
    verticalElements.push(
      <Line
        key={`v-tick-${tick}`}
        points={[
          worldStartX + RULER_WIDTH / scale - tickWidth,
          worldY,
          worldStartX + RULER_WIDTH / scale,
          worldY
        ]}
        stroke={TICK_COLOR}
        strokeWidth={1 / scale}
        listening={false}
      />
    );

    if (isMajor) {
      verticalElements.push(
        <Text
          key={`v-label-${tick}`}
          x={worldStartX + 2 / scale}
          y={worldY - 6 / scale}
          text={Math.round(tick).toString()}
          fontSize={11 / scale}
          fill={TEXT_COLOR}
          listening={false}
        />
      );
    }
  }

  // Corner square (top-left corner)
  const cornerSquare = (
    <Rect
      key="corner"
      x={worldStartX}
      y={worldStartY}
      width={RULER_WIDTH / scale}
      height={RULER_WIDTH / scale}
      fill={RULER_COLOR}
      strokeWidth={1 / scale}
      stroke="#ddd"
      listening={false}
    />
  );

  console.log(worldStartX, worldStartY, screenWidth, screenHeight, scale);
  return (
    <Layer listening={false}>
      {horizontalElements}
      {verticalElements}
      {cornerSquare}
    </Layer>
  );
};

export default Ruler;