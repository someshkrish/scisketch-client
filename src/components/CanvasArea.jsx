// /mnt/data/CanvasArea.jsx
import React, { useState, useEffect, useRef } from "react";
import Konva from "konva";
import { Stage, Layer, Rect, Circle, Text, Transformer, Image as KonvaImage, Arrow as KonvaArrow} from "react-konva";
import initialShapes from "./shapes.json";
import Grid from "./Grid";
import useImage from "use-image";
import Ruler from "./Ruler";

const CanvasImage = ({ shape, commonProps }) => {
  const [img] = useImage(shape.url, "anonymous");
  // pass width/height via props if present
  return (
    <KonvaImage
      {...commonProps}
      image={img}
      width={shape.width}
      height={shape.height}
    />
  );
};

const CanvasArrow = ({ shape, commonProps }) => {
  return <KonvaArrow {...commonProps} points={shape.points} pointerLength={shape.pointerLength} pointerWidth={shape.pointerWidth} />;
};

const CanvasArea = ({ figure, setFigure, zoom, setZoom, pivotPoint, setPivotPoint, containerRef, scaleRef, clampStagePosition, pivotParamsRef, showGrid, showRuler, showGuidelines, STAGE_WIDTH, STAGE_HEIGHT, gridSize }) => {
  const stageRef = useRef();
  const canvaRef = useRef();
  const transformerRef = useRef();
  const selectionRectRef = useRef();

  const [hoveredId, setHoveredId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const selectionAreaRef = useRef({ x1: 0, y1: 0, x2: 0, y2: 0 });
  const [isSelecting, setIsSelecting] = useState(false);

  const stageCenter = { x: STAGE_WIDTH / 2, y: STAGE_HEIGHT / 2 };
  const initialX = stageCenter.x - stageCenter.x * (scaleRef.current || 1);
  const initialY = stageCenter.y - stageCenter.y * (scaleRef.current || 1);
  const [stagePosition, setStagePosition] = useState({ x: initialX, y: initialY });

  const pointerToWorld = (stage, pointer) => {
    if (!pointer) return null;
    const scaleX = stage.scaleX() || 1;
    const scaleY = stage.scaleY() || 1;
    return {
      x: (pointer.x - stage.x()) / scaleX,
      y: (pointer.y - stage.y()) / scaleY,
    };
  };

  const handleMouseEnter = (id) => setHoveredId(id);
  const handleMouseLeave = () => setHoveredId(null);

  const handleMouseDown = (e) => {
    const stage = stageRef.current;
    if (!stage) return;
    const clickedOnEmpty = e.target === stage || e.target === canvaRef.current;
    if (!clickedOnEmpty) return;
    if (!(e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey)) {
      setSelectedIds([]);
    }

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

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

    const threshold = 4;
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
    if (!rect.visible()) return;

    const selectionBox = rect.getClientRect();
    const stage = stageRef.current;

    const selected = stage.find('.selectable').filter((node) => {
      const box = node.getClientRect();
      return Konva.Util.haveIntersection(selectionBox, box);
    });

    setSelectedIds(selected.map((node) => node.id()));

    rect.visible(false);
    rect.setAttrs({ x: 0, y: 0, width: 0, height: 0 });
    rect.getLayer() && rect.getLayer().batchDraw();
  };

  useEffect(() => {
    console.log("Zoom changed:", zoom, " Pivot Point:", pivotPoint);
    const newScale = zoom / 100;
    const oldScale = scaleRef.current || 1;
    const scaleRatio = newScale / oldScale;

    scaleRef.current = newScale;
    
    setStagePosition((prev) => {
      if(pivotParamsRef.current != null && pivotParamsRef.current.reset === true) {
        return clampStagePosition({ x: 0, y: 0 });
      }
      const newX = pivotPoint.x - ((pivotPoint.x - prev.x) * scaleRatio);
      const newY = pivotPoint.y - ((pivotPoint.y - prev.y) * scaleRatio);
      return clampStagePosition({ x: newX, y: newY });
    });
  }, [zoom, pivotPoint]);

  // Wheel: PAN (non-ctrl) and ZOOM (ctrl/meta) — do both here so we use stage pointer reliably
  useEffect(() => {
    const container = containerRef && containerRef.current;
    if (!container) return;

    const handleWheel = (e) => {
      // If ctrl/meta -> zoom. Else -> pan.
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();

        // Use stage pointer position if available (gives coordinates relative to stage)
        const stage = stageRef.current;
        let pivot = null;
        if (stage) {
          const pointer = stage.getPointerPosition();
          if (pointer) {
            // pointer is already in stage coords (screen pos relative to stage)
            pivot = pointer;
          }
        }

        // Fallback: compute pointer relative to container
        if (!pivot) {
          const rect = container.getBoundingClientRect();
          const clientX = typeof e.clientX === "number" ? e.clientX : rect.left + rect.width / 2;
          const clientY = typeof e.clientY === "number" ? e.clientY : rect.top + rect.height / 2;
          pivot = {
            x: clientX - rect.left,
            y: clientY - rect.top,
          };
        }

        setZoom((prevZoom) => {
          const delta = e.deltaY > 0 ? -1 : 1;
          const factor = delta > 0 ? 1.08 : 1 / 1.08;
          const newZoom = prevZoom * factor;
          return Math.min(1000, Math.max(10, newZoom));
        });

        // set pivot in container/stage coordinates for the zoom effect to consume
        setPivotPoint(pivot);
        return;
      }

      e.preventDefault();
      const panSpeed = 1 / ((scaleRef.current/1.5) || 1);
      setStagePosition((prev) => {
        const deltaX = e.deltaX * panSpeed;
        const deltaY = e.deltaY * panSpeed;
        console.log("Panning clamping");
        return clampStagePosition({
          x: prev.x - deltaX,
          y: prev.y - deltaY,
        },);
      });
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, []);

 // Guard: prevent crashes if figure is missing
 if (!figure) {
   return <div style={{ color: "red" }}>Canvas error: missing figure data</div>;
 }

 const layerIndex = 0;

 // Always derive shapes safely
 const shapes =
   (Array.isArray(figure?.layers?.[layerIndex]?.shapes)
     ? figure.layers[layerIndex].shapes
     : Array.isArray(figure?.shapes)
     ? figure.shapes
     : []) || [];

 // Update shape position inside figure
 const handleDragEnd = (e, id) => {
   const { x, y } = e.target.position();

   setFigure((prevFigure) => {
     const layers = prevFigure.layers ?? [];

     // Layered structure
     if (layers[layerIndex]?.shapes) {
       const updatedLayers = [...layers];
       updatedLayers[layerIndex] = {
         ...updatedLayers[layerIndex],
         shapes: updatedLayers[layerIndex].shapes.map((shape) =>
           shape.id === id ? { ...shape, x, y } : shape
         ),
       };
       return { ...prevFigure, layers: updatedLayers };
     }

     // Flat structure fallback
     if (Array.isArray(prevFigure.shapes)) {
       return {
         ...prevFigure,
         shapes: prevFigure.shapes.map((shape) =>
           shape.id === id ? { ...shape, x, y } : shape
         ),
       };
     }

     return prevFigure;
   });
 };

  useEffect(() => {
      const stage = stageRef.current;
      if (!stage || !transformerRef.current) return;

      const nodes = selectedIds.map((id) => stage.findOne(`#${id}`)).filter(Boolean);
      transformerRef.current.nodes(nodes);
      const trLayer = transformerRef.current.getLayer();
      if (trLayer) trLayer.batchDraw();
    }, [selectedIds]);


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
      if (!isMulti) return [id];
      return prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id];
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
      case "image":
      case "img":
          return <CanvasImage commonProps={commonProps} shape={shape} />;

      case "arrow":
          return (
            <CanvasArrow
              commonProps={{
                ...commonProps,
                stroke: shape.stroke || selectionStroke,
                strokeWidth: shape.strokeWidth ?? selectionStrokeWidth,
              }}
              shape={shape}
            />
          );

      default:
          return null;
    }
  };

  const baseWidth = 960;
  const baseHeight = 672;

  // world coordinates of canvas top-left corner
  const offsetX = (STAGE_WIDTH - baseWidth) / 2;
  const offsetY = (STAGE_HEIGHT - baseHeight) / 2;


  // --- Export / Import figure JSON ---
    const saveFigureToLocalStorage = () => {
      localStorage.setItem("biorender-figure", JSON.stringify(figure));
      alert("Figure saved to localStorage.");
    };

    const loadFigureFromLocalStorage = () => {
      const saved = localStorage.getItem("biorender-figure");
      if (saved) {
        setFigure(JSON.parse(saved));
        alert("Figure loaded from localStorage.");
      } else {
        alert("No saved figure found in localStorage.");
      }
    };

    const exportFigureJSON = () => {
      const data = JSON.stringify(figure, null, 2);
      const blob = new Blob([data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${figure.id || "figure"}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };

    const importFigureJSON = (file) => {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const parsed = JSON.parse(evt.target.result);
          setFigure(parsed);
        } catch (err) {
          alert("Invalid JSON file.");
        }
      };
      reader.readAsText(file);
    };


  return (
    <div
      className="flex-1 flex items-center justify-center h-screen relative z-0"
      ref={containerRef}
      style={{ overflow: "hidden" }}
    >
      {/* {showRuler && containerRef.current && (
      <Ruler 
        stageRef={stageRef}
        canvasOffsetX={offsetX}
        canvasOffsetY={offsetY}
        containerRef={containerRef}
      />
    )} */}

      {/**
       * The x and y properties control the translation of content 
       * INSIDE the stage, not the stage's position relative to 
       * its parent container.
       * 
       * The stage element itself is always positioned at the 
       * top-left corner of the container (fixed via CSS).
       * 
       * When x=0, y=0: Content renders with no translation
       * (world origin at stage top-left)
       * 
       * As we pan or zoom: We update x/y to translate the content,
       * creating the visual effect of moving the canvas.
       */}
      <Stage
        width={STAGE_WIDTH}
        height={STAGE_HEIGHT}
        ref={stageRef}
        style={{ background: "transparent" }}
        scaleX={scaleRef.current}
        scaleY={scaleRef.current}
        x={stagePosition.x}
        y={stagePosition.y}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <Layer>
          <Rect x={offsetX} y={offsetY} width={baseWidth} height={baseHeight} fill="white" ref={canvaRef} />
        </Layer>

        <Layer>
          {shapes.map((shape) => renderShape(shape))}
          <Transformer ref={transformerRef} rotateEnabled={true} borderStroke="#4A90E2" borderStrokeWidth={1.5} anchorStroke="#4A90E2" anchorFill="#4A90E2" anchorSize={6} anchorCornerRadius={3} />
        </Layer>

        {
          showGrid &&
          <Layer listening={false}>
            <Grid stageRef={stageRef} gridSize={gridSize} canvasOffsetX={offsetX} canvasOffsetY={offsetY}/>
          </Layer>
        }

        {/* {
          showRuler &&
          <Ruler 
            stageRef={stageRef}
            canvasOffsetX={offsetX}
            canvasOffsetY={offsetY}
            baseWidth={baseWidth}
            baseHeight={baseHeight}
          />
        } */}
          <Ruler 
            stageRef={stageRef}
            canvasOffsetX={offsetX}
            canvasOffsetY={offsetY}
            baseWidth={baseWidth}
            baseHeight={baseHeight}
          />
          {/* <Ruler
            stageRef={stageRef}
            stagePosition={stagePosition}
            scale={scaleRef.current}
            canvasOffsetX={offsetX}
            canvasOffsetY={offsetY}
            baseWidth={baseWidth}
            baseHeight={baseHeight}
          /> */}

        <Layer>
          <Rect ref={selectionRectRef} fill="rgba(0,161,255,0.2)" stroke="#00A1FF" visible={false} />
        </Layer>
      </Stage>
    </div>
  );
};

export default CanvasArea;