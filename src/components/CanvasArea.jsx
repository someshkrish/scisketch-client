import React, { useState, useEffect, useRef } from "react";
import { Stage, Layer, Rect, Circle, Text } from "react-konva";
import initialShapes from "./shapes.json";

const CanvasArea = ({ zoom, setZoom }) => {
  const stageRef = useRef();
  const containerRef = useRef();

  // Initialize with the centered position for scale = 1
  const stageCenter = {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  };
  const scale = zoom / 100;
  
  // Calculate initial offset for centering the stage at current scale
  const initialX = stageCenter.x - stageCenter.x * scale;
  const initialY = stageCenter.y - stageCenter.y * scale;

  // Now, stagePosition will hold the actual translation/pan offsets
  const [stagePosition, setStagePosition] = useState({ 
      x: initialX, 
      y: initialY 
  });
  
  // Update stagePosition when zoom changes to maintain centering/pivot
  useEffect(() => {
     // Recalculate the initial offset based on the new scale
     const newScale = zoom / 100;
     const newX = stageCenter.x - stageCenter.x * newScale;
     const newY = stageCenter.y - stageCenter.y * newScale;
     
     // Note: A more advanced implementation might adjust stagePosition 
     // to keep the *center* of the viewport stable during zoom.
     // For this basic pan, we just reset the offsets related to scaling.
     setStagePosition((prev) => ({
         x: newX + (prev.x - (stageCenter.x - stageCenter.x * (prev.scale || 1))), // Keep the *pan* difference
         y: newY + (prev.y - (stageCenter.y - stageCenter.y * (prev.scale || 1))), // Keep the *pan* difference
         scale: newScale // Store the scale to calculate the pan difference
     }));
  }, [zoom]);


  // --- Panning Logic using Wheel Event ---
  useEffect(() => {
    const handleWheel = (e) => {
      // Panning: only scroll when Ctrl/Cmd is NOT pressed (i.e., not zooming)
      if (e.ctrlKey || e.metaKey) {
        return; 
      }
      
      e.preventDefault(); // Prevent page scroll
      
      // Adjust pan speed: higher scale (zoomed in) means slower pan in viewport coordinates
      const panSpeed = 1 / scale; 

      setStagePosition((prev) => {
        const deltaX = e.deltaX * panSpeed;
        const deltaY = e.deltaY * panSpeed;
        
        return {
          x: prev.x - deltaX, // Trackpad horizontal scroll
          y: prev.y - deltaY, // Trackpad vertical scroll
        };
      });
    };

    const container = containerRef.current;
    if(!container) return;

    // Attach to the container element for better control, 
    // or keep on window if you want scrolling outside the canvas bounds to affect it.
    // For now, attaching to the window.
    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, [scale], containerRef); // Re-run effect if scale/zoom changes to update panSpeed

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

  return (
    <div className="flex-1 flex items-center justify-center h-screen relative z-0" ref={containerRef}>
      <Stage
        ref={stageRef}
        width={stageWidth}
        height={stageHeight}
        scaleX={scale}
        scaleY={scale}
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
      </Stage>
    </div>
  );
};

export default CanvasArea;