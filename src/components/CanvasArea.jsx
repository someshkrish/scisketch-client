import React, { useState, useEffect, useRef } from "react";
import { Stage, Layer, Rect, Circle, Text } from "react-konva";
import initialShapes from "./shapes.json";

const CanvasArea = ({ zoom, setZoom, pivotPoint, setPivotPoint, containerRef, scaleRef }) => {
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
    
    // console.log("Pivot Point:", [pivotPoint.x, pivotPoint.y, stagePosition.x, stagePosition.y, scaleRatio]);
    // New X = Pivot X - ((Pivot X - Old X) * Scale Ratio)
    const newX = pivotPoint.x - ((pivotPoint.x - stagePosition.x) * scaleRatio);
    // New Y = Pivot Y - ((Pivot Y - Old Y) * Scale Ratio)
    const newY = pivotPoint.y - ((pivotPoint.y - stagePosition.y) * scaleRatio);
    
    setStagePosition({
      x: newX,
      y: newY
    });
    scaleRef.current = newScale;
  }, [zoom]);


  // --- Panning Logic using Wheel Event ---
  useEffect(() => {
    const handleWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        return; 
      }
      
      e.preventDefault(); // Prevent page scroll
      const panSpeed = 1 / scaleRef.current;
      // setStagePosition((prev) => {
      //   const deltaX = e.deltaX * panSpeed;
      //   const deltaY = e.deltaY * panSpeed;
        
      //   return {
      //     x: prev.x - deltaX, // Trackpad horizontal scroll
      //     y: prev.y - deltaY, // Trackpad vertical scroll
      //   };
      // });

      setStagePosition((prev) => {
        const deltaX = e.deltaX * panSpeed;
        const deltaY = e.deltaY * panSpeed;
        
        let newX = prev.x - deltaX;
        let newY = prev.y - deltaY;

        /* * 🚀 Panning Constraint Logic 🚀
         * * The constraints should ensure the scaled content (including the artboard) 
         * doesn't move completely out of the viewport.
         * * We'll focus on constraining the ARTBOARD itself, as this matches the visual 
         * limitation suggested by the scrollbars in the image.
         */

        const stageW = window.innerWidth;
        const stageH = window.innerHeight;
        const currentScale = scaleRef.current;

        // 1. Calculate the minimum and maximum X/Y stage translation offsets
        //    to keep the scaled artboard visible within the viewport.
        
        // Define the bounds of the scaled artboard's content:
        // Artboard top-left corner is at (offsetX, offsetY) on the Konva stage (scale=1).
        // Artboard bottom-right corner is at (offsetX + baseWidth, offsetY + baseHeight).

        // Max X (Pan Left): Stop when the scaled artboard's right edge hits the viewport left edge.
        const scaledArtboardRight = (offsetX + baseWidth) * currentScale;
        const maxX = stageW - scaledArtboardRight;
        
        // Min X (Pan Right): Stop when the scaled artboard's left edge hits the viewport right edge.
        const scaledArtboardLeft = offsetX * currentScale;
        const minX = -scaledArtboardLeft;

        // Note: These constraints are complex and highly dependent on Konva's coordinate system.
        // A simpler approach is to limit pan to roughly the bounds of the stage itself,
        // allowing a small buffer (e.g., 20% of the screen size) past the edge.

        // Simple Constraint: Don't allow the viewport to show excessive empty space.
        const buffer = stageW * 0.2; // 20% buffer
        const minPanX = -stageW * currentScale + buffer;
        const maxPanX = stageW - buffer;
        
        const minPanY = -stageH * currentScale + buffer;
        const maxPanY = stageH - buffer;
        
        // Clamp the new pan position
        newX = Math.min(maxPanX, Math.max(minPanX, newX));
        newY = Math.min(maxPanY, Math.max(minPanY, newY));

        return {
          ...prev, 
          x: newX,
          y: newY, 
        };
      });
    };

    const container = containerRef.current;
    if(!container) return;

    container.addEventListener("wheel", handleWheel, { passive: false });

    return () => container.removeEventListener("wheel", handleWheel); // callback function to clean up the event listener
  }, [scaleRef.current], containerRef); // Re-run effect if scale/zoom changes to update panSpeed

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
      </Stage>
    </div>
  );
};

export default CanvasArea;