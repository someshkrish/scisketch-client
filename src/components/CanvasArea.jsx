import React, { useState, useEffect, useRef } from "react";
import { Stage, Layer, Rect, Circle, Text } from "react-konva";
import initialShapes from "./shapes.json";
import Grid from "./Grid";

const CanvasArea = ({ zoom, setZoom, pivotPoint, setPivotPoint, containerRef, scaleRef, clampStagePosition }) => {
  const stageRef = useRef();

  // Initialize with the centered position for scale = 1
  const stageCenter = {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  };
  
  // Calculate initial offset for centering the stage at current scale
  const initialX = stageCenter.x - stageCenter.x * scaleRef.current;
  const initialY = stageCenter.y - stageCenter.y * scaleRef.current;

  // Now, stagePosition will hold the actual translation/pan offsets
  const [stagePosition, setStagePosition] = useState({ 
      x: initialX, 
      y: initialY 
  });
  
  // Update stagePosition when zoom changes to maintain centering/pivot
  useEffect(() => {
    const newScale = zoom / 100;
    const oldScale = scaleRef.current || 1;
    // console.log("Old Scale:", oldScale, "New Scale:", newScale);
    const scaleRatio = newScale / oldScale;
    
    // New X = Pivot X - ((Pivot X - Old X) * Scale Ratio)
    const newX = pivotPoint.x - ((pivotPoint.x - stagePosition.x) * scaleRatio);
    // New Y = Pivot Y - ((Pivot Y - Old Y) * Scale Ratio)
    const newY = pivotPoint.y - ((pivotPoint.y - stagePosition.y) * scaleRatio);

    scaleRef.current = newScale;
    setStagePosition((prev) => {
      return clampStagePosition({
        x: newX,
        y: newY
      })
    });
  }, [zoom]);


  // --- Panning Logic using Wheel Event ---
  useEffect(() => {
    const handleWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        return; 
      }
      
      e.preventDefault(); // Prevent page scroll
      const panSpeed = 1 / scaleRef.current;
      setStagePosition((prev) => {
        const deltaX = e.deltaX * panSpeed;
        const deltaY = e.deltaY * panSpeed;
        return clampStagePosition({
          x: prev.x - deltaX, // Trackpad horizontal scroll
          y: prev.y - deltaY, // Trackpad vertical scroll
        });
      });
    };

    const container = containerRef.current;
    if(!container) return;

    container.addEventListener("wheel", handleWheel, { passive: false });

    return () => container.removeEventListener("wheel", handleWheel); // callback function to clean up the event listener
  }, scaleRef, containerRef); // Re-run effect if scale/zoom changes to update panSpeed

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
    // const gridSize = 50;
    // const newX = snapToGrid(e.target.x(), gridSize);
    // const newY = snapToGrid(e.target.y(), gridSize);
    // e.target.position({ x: newX, y: newY }); 
  };

  // ... (handleTransform and renderShape remain the same) ...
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
  

  // Compute stage size and artboard position
  const stageWidth = window.innerWidth;
  const stageHeight = window.innerHeight;

  // Coordinates to center the artboard in the middle of the screen
  const offsetX = (stageWidth - baseWidth) / 2;
  const offsetY = (stageHeight - baseHeight) / 2;


  const snapToGrid = (value, gridSize) => {
    return Math.round(value / gridSize) * gridSize;
  };

  return (
    <div className="flex-1 flex items-center justify-center h-screen relative z-0" ref={containerRef} style={{ overflow: 'hidden' }}>
      <Stage
        ref={stageRef}
        width={stageWidth}
        height={stageHeight}
        scaleX={scaleRef.current}
        scaleY={scaleRef.current}
        // Apply the pan offsets
        x={stagePosition.x} 
        y={stagePosition.y}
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

        <Layer listening={false}>
          <Grid stageRef={stageRef} gridSize={50} />
        </Layer>
      </Stage>
    </div>
  );
};

export default CanvasArea;