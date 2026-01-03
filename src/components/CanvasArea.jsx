import React, { useState, useEffect, useRef } from "react";
import {
  Stage,
  Layer,
  Rect,
  Circle,
  Text,
  Transformer,
  Image as KonvaImage,
  Arrow as KonvaArrow,
} from "react-konva";
import useImage from "use-image";
import initialFigure from "./shapes.json"; 
import Grid from "./Grid";

/*
  CanvasArea.jsx
  - Supports figure JSON structure:
    { id, name, width, height, backgroundColor, layers: [{ id, name, shapes: [...] }] }
  - Supports shape types: image, rect, circle, text, arrow
  - Gradients: circle.fill as object => applied as linear gradient
  - Save / Load full figure to localStorage
  - Multi-select + Transformer + marquee selection + pan/zoom usage as in your code
*/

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

const CanvasArea = ({
  zoom,
  setZoom,
  pivotPoint,
  setPivotPoint,
  containerRef,
  scaleRef,
  clampStagePosition,
}) => {
  const stageRef = useRef();
  const artboardRef = useRef();
  const transformerRef = useRef();
  const selectionRectRef = useRef();
  const selectionAreaRef = useRef({ x1: 0, y1: 0, x2: 0, y2: 0 });

  const [hoveredId, setHoveredId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isSelecting, setIsSelecting] = useState(false);

  // Load figure from localStorage or initialFigure
  const [figure, setFigure] = useState(() => {
    const saved = localStorage.getItem("biorender-figure");
    return saved ? JSON.parse(saved) : initialFigure;
  });

  // We'll manage shapes as a convenience pointer to first layer (common use-case).
  // If you need multi-layer editing later, adapt to target specific layer.
  const layerIndex = 0;
  const shapes = figure?.layers?.[layerIndex]?.shapes ?? [];

  useEffect(() => {
    localStorage.setItem("biorender-figure", JSON.stringify(figure));
  }, [figure]);

  // Stage center and initial pan for scale=1
  const stageCenter = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const [stagePosition, setStagePosition] = useState({
    x: stageCenter.x - stageCenter.x * (scaleRef.current || 1),
    y: stageCenter.y - stageCenter.y * (scaleRef.current || 1),
  });

  // update stagePosition on zoom change to keep pivot anchored
  useEffect(() => {
    const newScale = zoom / 100;
    const oldScale = scaleRef.current || 1;
    const scaleRatio = newScale / oldScale;

    const newX = pivotPoint.x - (pivotPoint.x - stagePosition.x) * scaleRatio;
    const newY = pivotPoint.y - (pivotPoint.y - stagePosition.y) * scaleRatio;

    scaleRef.current = newScale;
    setStagePosition(() => clampStagePosition({ x: newX, y: newY }));
  }, [zoom]);

  // Wheel-based panning (no ctrl/meta)
  useEffect(() => {
    const handleWheel = (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();

      const panSpeed = 1 / (scaleRef.current || 1);
      setStagePosition((prev) =>
        clampStagePosition({
          x: prev.x - e.deltaX * panSpeed,
          y: prev.y - e.deltaY * panSpeed,
        })
      );
    };

    const container = containerRef.current;
    if (!container) return;
    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, [scaleRef, containerRef]);

  // --- Marquee selection handlers ---
  const handleMouseDown = (e) => {
    // start selection only when clicking on empty artboard (artboardRef) or stage
    const clickedOnEmpty = e.target === e.target.getStage() || e.target === artboardRef.current;
    if (!clickedOnEmpty) return;

    const pos = e.target.getStage().getPointerPosition();
    selectionAreaRef.current = { x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y };
    setIsSelecting(true);
  };

  const handleMouseMove = (e) => {
    if (!isSelecting) return;
    const pos = e.target.getStage().getPointerPosition();
    selectionAreaRef.current.x2 = pos.x;
    selectionAreaRef.current.y2 = pos.y;

    const sx = Math.min(selectionAreaRef.current.x1, selectionAreaRef.current.x2);
    const sy = Math.min(selectionAreaRef.current.y1, selectionAreaRef.current.y2);
    const sw = Math.abs(selectionAreaRef.current.x2 - selectionAreaRef.current.x1);
    const sh = Math.abs(selectionAreaRef.current.y2 - selectionAreaRef.current.y1);

    const selectionRect = selectionRectRef.current;
    if (!selectionRect) return;
    selectionRect.visible(true);
    selectionRect.setAttrs({ x: sx, y: sy, width: sw, height: sh });
    selectionRect.getLayer().batchDraw();
  };

  const handleMouseUp = (e) => {
    if (!isSelecting) return;
    setIsSelecting(false);

    const selectionBox = selectionRectRef.current.getClientRect();
    const stage = stageRef.current;

    const selected = stage.find(".selectable").filter((node) => {
      const box = node.getClientRect();
      return Konva.Util.haveIntersection(selectionBox, box);
    });

    setSelectedIds(selected.map((n) => n.id()));

    selectionRectRef.current.visible(false).width(0).height(0).getLayer().batchDraw();
  };

  // Transformer nodes update
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !transformerRef.current) return;

    const nodes = selectedIds.map((id) => stage.findOne(`#${id}`)).filter(Boolean);
    transformerRef.current.nodes(nodes);
    const trLayer = transformerRef.current.getLayer();
    if (trLayer) trLayer.batchDraw();
  }, [selectedIds]);

  // Update shape on drag/transform
  const updateShape = (id, update) => {
    setFigure((prev) => {
      const next = { ...prev };
      if (!next.layers || !next.layers[layerIndex]) return prev;
      next.layers = next.layers.map((ly, li) =>
        li === layerIndex
          ? {
              ...ly,
              shapes: ly.shapes.map((s) => (s.id === id ? { ...s, ...update } : s)),
            }
          : ly
      );
      return next;
    });
  };

  const handleDragEnd = (e, id) => {
    const { x, y } = e.target.position();
    updateShape(id, { x, y });
  };

  const handleTransformEnd = (e, id) => {
    const node = e.target;
    // Some nodes (arrow) don't have scale; handle generically
    const update = {
      x: node.x(),
      y: node.y(),
      rotation: node.rotation(),
    };
    if (typeof node.scaleX === "function") {
      // Konva nodes
      update.scaleX = node.scaleX();
      update.scaleY = node.scaleY();
    }
    if (node.width && node.height) {
      update.width = node.width();
      update.height = node.height();
    }
    updateShape(id, update);
  };

  // Single / multi select
  const handleSelect = (e, id) => {
    const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
    setSelectedIds((prev) =>
      !isMulti ? [id] : prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id]
    );
  };

  // click outside to deselect
  const onStageClick = (e) => {
    if (e.target === stageRef.current) {
      setSelectedIds([]);
    }
  };

  // Render each shape
  const renderShape = (shape) => {
    const isHovered = hoveredId === shape.id;
    const isSelected = selectedIds.includes(shape.id);

    const commonProps = {
      key: shape.id,
      id: shape.id,
      name: "selectable",
      x: shape.x,
      y: shape.y,
      rotation: shape.rotation || 0,
      draggable: shape.draggable !== false,
      onDragEnd: (e) => handleDragEnd(e, shape.id),
      onTransformEnd: (e) => handleTransformEnd(e, shape.id),
      onClick: (e) => handleSelect(e, shape.id),
      onTap: (e) => handleSelect(e, shape.id),
      onMouseEnter: () => setHoveredId(shape.id),
      onMouseLeave: () => setHoveredId(null),
      // visual selection stroke is applied below per type
      shadowForStrokeEnabled: false,
    };

    const selectionStroke = isSelected ? "#4A90E2" : isHovered ? "#4A90E2" : "transparent";
    const selectionStrokeWidth = isSelected ? 2 : isHovered ? 1.5 : 0;

    switch ((shape.type || "").toLowerCase()) {
      case "rect":
        return (
          <Rect
            {...commonProps}
            width={shape.width}
            height={shape.height}
            fill={shape.fill || "transparent"}
            stroke={shape.stroke || selectionStroke}
            strokeWidth={shape.strokeWidth ?? selectionStrokeWidth}
            cornerRadius={shape.cornerRadius || 0}
            opacity={shape.opacity ?? 1}
            scaleX={shape.scaleX || 1}
            scaleY={shape.scaleY || 1}
          />
        );

      case "circle": {
        // support gradient fill object
        if (shape.fill && typeof shape.fill === "object" && shape.fill.type === "linear-gradient") {
          return (
            <Circle
              {...commonProps}
              radius={shape.radius}
              fillLinearGradientStartPoint={{
                x: shape.fill.startPoint?.[0] ?? 0,
                y: shape.fill.startPoint?.[1] ?? 0,
              }}
              fillLinearGradientEndPoint={{
                x: shape.fill.endPoint?.[0] ?? 0,
                y: shape.fill.endPoint?.[1] ?? shape.radius * 2 ?? 100,
              }}
              fillLinearGradientColorStops={shape.fill.colorStops ?? [0, "white", 1, "black"]}
              stroke={shape.stroke || selectionStroke}
              strokeWidth={shape.strokeWidth ?? selectionStrokeWidth}
              scaleX={shape.scaleX || 1}
              scaleY={shape.scaleY || 1}
            />
          );
        }

        return (
          <Circle
            {...commonProps}
            radius={shape.radius}
            fill={shape.fill || "transparent"}
            stroke={shape.stroke || selectionStroke}
            strokeWidth={shape.strokeWidth ?? selectionStrokeWidth}
            scaleX={shape.scaleX || 1}
            scaleY={shape.scaleY || 1}
          />
        );
      }

      case "text":
        return (
          <Text
            {...commonProps}
            text={shape.text || ""}
            fontSize={shape.fontSize || 16}
            fontFamily={shape.fontFamily || "Arial"}
            fill={shape.fill || "black"}
            fontStyle={shape.fontStyle || ""}
            align={shape.align || "left"}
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

  // Stage sizing and artboard centering
  const baseWidth = figure.width || 960;
  const baseHeight = figure.height || 672;
  const stageWidth = window.innerWidth;
  const stageHeight = window.innerHeight;
  const offsetX = (stageWidth - baseWidth) / 2;
  const offsetY = (stageHeight - baseHeight) / 2;
  const gridSize = 42;

  return (
    <div style={{ width: "100%", height: "100vh", position: "relative" }} ref={containerRef}>
      {/* Simple toolbar for import/export/save/load */}
      <div style={{ position: "absolute", top: 70, left: 8, zIndex: 10, display: "flex", gap: 8 }}>
        <button onClick={saveFigureToLocalStorage}>Save</button>
        <button onClick={loadFigureFromLocalStorage}>Load</button>
        <button onClick={exportFigureJSON}>Export JSON</button>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#eee", padding: "6px 8px", borderRadius: 6 }}>
          Import JSON
          <input
            type="file"
            accept="application/json"
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) importFigureJSON(e.target.files[0]);
              e.target.value = null;
            }}
          />
        </label>
      </div>

      <Stage
        ref={stageRef}
        width={stageWidth}
        height={stageHeight}
        scaleX={scaleRef.current}
        scaleY={scaleRef.current}
        x={stagePosition.x}
        y={stagePosition.y}
        onMouseDown={(e) => {
          handleMouseDown(e);
          onStageClick(e);
        }}
        onClick={onStageClick}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        {/* background / artboard */}
        <Layer>
          <Rect
            x={offsetX}
            y={offsetY}
            width={baseWidth}
            height={baseHeight}
            fill={figure.backgroundColor || "white"}
            cornerRadius={8}
            ref={artboardRef}
          />
        </Layer>

        {/* shapes layer - currently only editing layerIndex */}
        <Layer>
          {shapes.map((s) => {
            // shift shape coordinates by artboard offset if figures use artboard-local coordinates
            // We assume shapes coordinates are absolute stage coordinates in your JSON. If they are artboard-local,
            // apply x + offsetX, y + offsetY here.
            return renderShape({ ...s });
          })}

          <Transformer
            ref={transformerRef}
            rotateEnabled={true}
            borderStroke="#4A90E2"
            borderStrokeWidth={1.5}
            anchorStroke="#4A90E2"
            anchorFill="#4A90E2"
            anchorSize={6}
            anchorCornerRadius={3}
          />
        </Layer>

        {/* grid */}
        <Layer listening={false}>
          <Grid stageRef={stageRef} gridSize={gridSize} />
        </Layer>

        {/* selection rectangle */}
        <Layer>
          <Rect ref={selectionRectRef} fill="rgba(0,161,255,0.18)" stroke="#00A1FF" visible={false} />
        </Layer>
      </Stage>
    </div>
  );
};

export default CanvasArea;