import React, { useState, useEffect, useRef } from "react";
import { Stage, Layer, Rect, Circle, Text, Transformer } from "react-konva";
import initialShapes from "./shapes.json";
import Grid from "./Grid";

const CanvasArea = ({ zoom, setZoom, pivotPoint, setPivotPoint, containerRef, scaleRef, clampStagePosition }) => {
  const stageRef = useRef();
  const canvaRef = useRef();
  const transformerRef = useRef();
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const selectionRectRef = useRef();
  const selectionAreaRef = useRef({ x1: 0, y1: 0, x2: 0, y2: 0 });
  const [isSelecting, setIsSelecting] = useState(false);

  const handleMouseEnter = (id) => setHoveredId(id);
  const handleMouseLeave = () => setHoveredId(null);


  // helper: convert pointer -> world coords (account for stage pan/scale)
  const pointerToWorld = (stage, pointer) => {
    if (!pointer) return null;
    const scaleX = stage.scaleX() || 1;
    const scaleY = stage.scaleY() || 1;
    return {
      x: (pointer.x - stage.x()) / scaleX,
      y: (pointer.y - stage.y()) / scaleY,
    };
  };

  const handleMouseDown = (e) => {
    const stage = stageRef.current;
    if (!stage) return;

    // Start selection only if user clicked on stage itself or on the artboard rect
    const clickedOnEmpty = e.target === stage || e.target === canvaRef.current;
    if (!clickedOnEmpty) return;

    // clear selection when clicking empty area (unless modifier key is pressed)
    if (!(e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey)) {
      setSelectedIds([]);
    }

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    // initialize selection area but DO NOT show the rect yet — wait for actual dragging
    selectionAreaRef.current = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
    setIsSelecting(true);

    const rect = selectionRectRef.current;
    if (rect) {
      rect.visible(false);
      rect.setAttrs({ x: world.x, y: world.y, width: 0, height: 0 });
      rect.getLayer() && rect.getLayer().batchDraw();
    }
  };

  const handleMouseMove = (e) => {
    if (!isSelecting) return;
    const stage = stageRef.current;
    if (!stage) return;

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    selectionAreaRef.current.x2 = world.x;
    selectionAreaRef.current.y2 = world.y;

    const sx = Math.min(selectionAreaRef.current.x1, selectionAreaRef.current.x2);
    const sy = Math.min(selectionAreaRef.current.y1, selectionAreaRef.current.y2);
    const sw = Math.abs(selectionAreaRef.current.x2 - selectionAreaRef.current.x1);
    const sh = Math.abs(selectionAreaRef.current.y2 - selectionAreaRef.current.y1);

    const selectionRect = selectionRectRef.current;
    if (!selectionRect) return;

    // only reveal the selection rectangle after the user has dragged beyond a small threshold
    const threshold = 4; // pixels in world coords
    if (sw < threshold && sh < threshold) {
      selectionRect.visible(false);
      selectionRect.getLayer() && selectionRect.getLayer().batchDraw();
      return;
    }

    selectionRect.visible(true);
    selectionRect.setAttrs({ x: sx, y: sy, width: sw, height: sh });
    selectionRect.getLayer() && selectionRect.getLayer().batchDraw();
  };

  const handleMouseUp = (e) => {
    if (!isSelecting) return;
    setIsSelecting(false);

    const rect = selectionRectRef.current;
    if (!rect) return;

    // if the rect was never shown (user clicked without dragging), treat it as no-selection
    if (!rect.visible()) {
      return;
    }

    const selectionBox = rect.getClientRect();
    const stage = stageRef.current;

    // find all shapes inside selection box
    const selected = stage.find('.selectable').filter((node) => {
      const box = node.getClientRect();
      return Konva.Util.haveIntersection(selectionBox, box);
    });

    setSelectedIds(selected.map((node) => node.id()));

    rect.visible(false);
    rect.setAttrs({ x: 0, y: 0, width: 0, height: 0 });
    rect.getLayer() && rect.getLayer().batchDraw();
  };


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

  useEffect(() => {
    const stage = stageRef.current;
    const nodes = selectedIds
      .map((id) => stage.findOne(`#${id}`))
      .filter(Boolean);

    transformerRef.current.nodes(nodes);
    transformerRef.current.getLayer().batchDraw();
  }, [selectedIds]);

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

  const handleSelect = (e, id) => {
    const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
    
    setSelectedIds((prev) => {
      if (!isMulti) {
        // Single select
        return [id];
      } else {
        // Multi-select toggle
        return prev.includes(id)
          ? prev.filter((sid) => sid !== id)
          : [...prev, id];
      }
    });
  };

  const renderShape = (shape) => {
    const isHovered = hoveredId === shape.id;
    const isSelected = selectedIds.includes(shape.id);

    const commonProps = {
      key: shape.id,
      id: shape.id,
      name: "selectable",
      ...shape,
      draggable: true,
      onDragEnd: (e) => handleDragEnd(e, shape.id),
      onTransformEnd: (e) => handleTransform(e, shape.id),
      onClick: (e) => handleSelect(e, shape.id),
      onMouseEnter: () => handleMouseEnter(shape.id),
      onMouseLeave: handleMouseLeave,
      shadowForStrokeEnabled: false,
    };

    switch (shape.type) {
      case "rect":
        return (
          <Rect
            {...commonProps}
            stroke={isSelected ? "#4A90E2" : isHovered ? "#4A90E2" : "transparent"}
            strokeWidth={isSelected ? 2 : isHovered ? 1.5 : 0}
            opacity={isHovered && !isSelected ? 0.9 : 1}
          />
        );
      case "circle":
        return (
          <Circle
            {...commonProps}
            stroke={isSelected ? "#4A90E2" : isHovered ? "#4A90E2" : "transparent"}
            strokeWidth={isSelected ? 2 : isHovered ? 1.5 : 0}
            opacity={isHovered && !isSelected ? 0.9 : 1}
          />
        );
      case "text":
        return (
          <Text
            {...commonProps}
            stroke={isSelected ? "#4A90E2" : isHovered ? "#4A90E2" : "transparent"}
            strokeWidth={isSelected ? 1 : isHovered ? 0.5 : 0}
          />
        );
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
  
  const gridSize = 42; // same as your gri
  const boundBoxFunc = (oldBox, newBox) => {
      // Snap width/height to nearest grid multiple
      const snappedBox = {
        ...newBox,
        x: Math.round(newBox.x / gridSize) * gridSize,
        y: Math.round(newBox.y / gridSize) * gridSize,
        width: Math.round(newBox.width / gridSize) * gridSize,
        height: Math.round(newBox.height / gridSize) * gridSize,
      };

      // Optional: limit min size
      if (snappedBox.width < gridSize || snappedBox.height < gridSize) {
        return oldBox;
      }

      return snappedBox;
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
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >

        {/* Centered gray artboard */}
        <Layer>
          <Rect
            x={offsetX}
            y={offsetY}
            width={baseWidth}
            height={baseHeight}
            fill="white"
            cornerRadius={8}
            ref={canvaRef}
          />
        </Layer>

        {/* Shapes Layer */}
        <Layer>
          {shapes.map((shape) => renderShape(shape))}
          <Transformer
            ref={transformerRef}
            rotateEnabled={true}
            borderStroke="#4A90E2"
            borderStrokeWidth={1.5}
            anchorStroke="#4A90E2"
            anchorFill="#4A90E2"
            anchorSize={6}
            anchorCornerRadius={3}
            // boundBoxFunc={boundBoxFunc}
          />  
        </Layer>

        {/* Grid Layer */}
        <Layer listening={false}>
          <Grid stageRef={stageRef} gridSize={gridSize} />
        </Layer>

        {/* Selection Rectangle */}
        <Layer>
          <Rect
            ref={selectionRectRef}
            fill="rgba(0,161,255,0.2)"
            stroke="#00A1FF"
            visible={false}
          />
        </Layer>
      </Stage>
    </div>
  );
};

export default CanvasArea;