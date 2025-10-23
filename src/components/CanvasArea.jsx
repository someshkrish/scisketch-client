import React, { useState, useEffect, useRef } from "react";
import { Stage, Layer, Rect, Circle, Text } from "react-konva";
import initialShapes from "./shapes.json";

const CanvasArea = ({ zoom, setZoom  }) => {
  const stageRef = useRef();
  const [stagePosition, setStagePosition] = useState({ x: 0, y: 0 });

  // Load shapes
  const [shapes, setShapes] = useState(() => {
    const saved = localStorage.getItem("canvasShapes");
    return saved ? JSON.parse(saved) : initialShapes.shapes;
  });

  useEffect(() => {
    localStorage.setItem("canvasShapes", JSON.stringify(shapes));
  }, [shapes]);

  const handleDragEnd = (e, id) => {
    const { x, y } = e.target.position();
    setShapes((prev) =>
      prev.map((shape) => (shape.id === id ? { ...shape, x, y } : shape))
    );
  };

  const handleTransform = (e, id) => {
    const node = e.target;
    setShapes((prev) =>
      prev.map((shape) =>
        shape.id === id
          ? {
              ...shape,
              x: node.x(),
              y: node.y(),
              rotation: node.rotation(),
              scaleX: node.scaleX(),
              scaleY: node.scaleY(),
            }
          : shape
      )
    );
  };

  const renderShape = (shape) => {
    const commonProps = {
      key: shape.id,
      ...shape,
      draggable: true,
      onDragEnd: (e) => handleDragEnd(e, shape.id),
      onTransformEnd: (e) => handleTransform(e, shape.id),
    };

    switch (shape.type) {
      case "rect":
        return <Rect {...commonProps} />;
      case "circle":
        return <Circle {...commonProps} />;
      case "text":
        return <Text {...commonProps} />;
      default:
        return null;
    }
  };

  const baseWidth = 960;
  const baseHeight = 672;
  const scale = zoom / 100;

  // Compute stage size and artboard position
  const stageWidth = window.innerWidth;
  const stageHeight = window.innerHeight;

  // Coordinates to center the artboard in the middle of the screen
  const offsetX = (stageWidth - baseWidth) / 2;
  const offsetY = (stageHeight - baseHeight) / 2;

  // Calculate the center of the viewport as zoom pivot
  const stageCenter = {
    x: stageWidth / 2,
    y: stageHeight / 2,
  };

  return (
    <div className="flex-1 flex items-center justify-center h-screen">
      <Stage
        ref={stageRef}
        width={stageWidth}
        height={stageHeight}
        scaleX={scale}
        scaleY={scale}
        x={stageCenter.x - stageCenter.x * scale}
        y={stageCenter.y - stageCenter.y * scale}
      >
        <Layer>
          {/* Centered gray artboard */}
          <Rect
            x={offsetX}
            y={offsetY}
            width={baseWidth}
            height={baseHeight}
            fill="white"
            cornerRadius={8}
          />
        </Layer>
        <Layer>{shapes.map((shape) => renderShape(shape))}</Layer>
      </Stage>
    </div>
  );
};

export default CanvasArea;