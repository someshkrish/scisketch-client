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
import Grid from "./Grid";

/* ---------------------- SAFE COMPONENTS ---------------------- */

const CanvasImage = ({ shape, commonProps }) => {
  if (!shape) return null;
  const [img] = useImage(shape.url || "", "anonymous");

  const w = Number.isFinite(shape.width) ? shape.width : 100;
  const h = Number.isFinite(shape.height) ? shape.height : 100;

  return (
    <KonvaImage
      key={shape.id}
      {...commonProps}
      image={img}
      width={w}
      height={h}
    />
  );
};

const CanvasArrow = ({ shape, commonProps }) => {
  if (!shape || !shape.points || !Array.isArray(shape.points)) return null;
  return (
    <KonvaArrow
      key={shape.id}
      {...commonProps}
      points={shape.points}
      pointerLength={shape.pointerLength || 8}
      pointerWidth={shape.pointerWidth || 8}
      stroke={typeof shape.stroke === "string" ? shape.stroke : commonProps.stroke}
    />
  );
};

/* ---------------------- MAIN CANVAS ---------------------- */

export default function CanvasArea({ figure, setFigure }) {
  const stageRef = useRef();
  const artboardRef = useRef();
  const transformerRef = useRef();
  const selectionRectRef = useRef();
  const selectionAreaRef = useRef({ x1: 0, y1: 0, x2: 0, y2: 0 });

  const [hoveredId, setHoveredId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isSelecting, setIsSelecting] = useState(false);

  // If figure is missing, render a safe placeholder to avoid crashes
  if (!figure) {
    return <div style={{ color: "red" }}>Canvas error: missing figure data</div>;
  }

  const layerIndex = 0;

  // Support both figure.layers[0].shapes and top-level figure.shapes
  const shapes =
    (Array.isArray(figure?.layers?.[layerIndex]?.shapes)
      ? figure.layers[layerIndex].shapes
      : Array.isArray(figure?.shapes)
      ? figure.shapes
      : []) || [];

  /* ---------------------- SELECTION HANDLERS ---------------------- */

  const handleMouseDown = (e) => {
    const clickedOnEmpty =
      e.target === e.target.getStage() || e.target === artboardRef.current;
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

    const selRect = selectionRectRef.current;
    if (!selRect) return;

    selRect.visible(true);
    selRect.setAttrs({ x: sx, y: sy, width: sw, height: sh });
    selRect.getLayer().batchDraw();
  };

  const handleMouseUp = () => {
    if (!isSelecting) return;
    setIsSelecting(false);

    const selRect = selectionRectRef.current;
    if (!selRect) return;

    const selBox = selRect.getClientRect();
    const stage = stageRef.current;
    if (!stage) return;

    const selectedNodes = stage.find(".selectable").filter((node) => {
      return Konva.Util.haveIntersection(selBox, node.getClientRect());
    });

    setSelectedIds(selectedNodes.map((n) => n.id()));

    selRect.visible(false).width(0).height(0);
    selRect.getLayer().batchDraw();
  };

  /* ---------------------- TRANSFORMER ---------------------- */

  useEffect(() => {
    if (!transformerRef.current || !stageRef.current) return;

    const nodes = selectedIds
      .map((id) => stageRef.current.findOne(`#${id}`))
      .filter(Boolean);

    transformerRef.current.nodes(nodes);
    transformerRef.current.getLayer()?.batchDraw();
  }, [selectedIds]);

  /* ---------------------- SAFE UPDATE (handles layers OR top-level shapes) ---------------------- */

  const updateShape = (id, update) => {
    setFigure((prev) => {
      if (!prev) return prev;

      // Update layers structure if present
      if (Array.isArray(prev.layers)) {
        const nextLayers = prev.layers.map((ly, li) =>
          li === layerIndex
            ? {
                ...ly,
                shapes: Array.isArray(ly.shapes)
                  ? ly.shapes.map((s) => (s.id === id ? { ...s, ...update } : s))
                  : ly.shapes,
              }
            : ly
        );
        return { ...prev, layers: nextLayers };
      }

      // Otherwise update top level shapes
      if (Array.isArray(prev.shapes)) {
        return {
          ...prev,
          shapes: prev.shapes.map((s) => (s.id === id ? { ...s, ...update } : s)),
        };
      }

      // If neither exists, return prev unchanged
      return prev;
    });
  };

  /* ---------------------- DRAG / TRANSFORM HANDLERS ---------------------- */

  const handleDragEnd = (e, id) => {
    const pos = e.target.position();
    const x = Number.isFinite(pos.x) ? pos.x : 0;
    const y = Number.isFinite(pos.y) ? pos.y : 0;
    updateShape(id, { x, y });
  };

  const handleTransformEnd = (e, id) => {
    const node = e.target;
    // debug logging (user requested)
    const shape = shapes.find((s) => s?.id === id);
    console.groupCollapsed?.(`transformEnd: ${id}`);
    console.log("shape from figure:", shape);
    try {
      // log node geometry methods (they may exist on different node types)
      const nodeWidth = typeof node.width === "function" ? node.width() : undefined;
      const nodeHeight = typeof node.height === "function" ? node.height() : undefined;
      const nodeRadius = typeof node.radius === "function" ? node.radius() : undefined;
      const sx = typeof node.scaleX === "function" ? node.scaleX() : (node.scaleX ?? 1);
      const sy = typeof node.scaleY === "function" ? node.scaleY() : (node.scaleY ?? 1);

      console.log("node.width():", nodeWidth);
      console.log("node.height():", nodeHeight);
      console.log("node.radius():", nodeRadius);
      console.log("node.scaleX():", sx);
      console.log("node.scaleY():", sy);
      console.log("node.x(), node.y(), rotation:", node.x(), node.y(), node.rotation());

      // If shape is missing from figure, just update transform without writing sizes
      if (!shape) {
        console.warn("shape not found in figure; applying safe transform only");
        node.scaleX?.(1);
        node.scaleY?.(1);
        updateShape(id, {
          x: Number.isFinite(node.x()) ? node.x() : undefined,
          y: Number.isFinite(node.y()) ? node.y() : undefined,
          rotation: Number.isFinite(node.rotation()) ? node.rotation() : undefined,
        });
        console.groupEnd?.();
        return;
      }

      const type = (shape.type || "").toLowerCase();

      const resetScale = () => {
        if (typeof node.scaleX === "function") node.scaleX(1);
        else node.scaleX = 1;
        if (typeof node.scaleY === "function") node.scaleY(1);
        else node.scaleY = 1;
      };

      // RECT / IMAGE / TEXT: convert scale -> width/height
      if (type === "rect" || type === "image" || type === "text") {
        const rawW = Number.isFinite(nodeWidth) ? nodeWidth : Number.isFinite(shape.width) ? shape.width : null;
        const rawH = Number.isFinite(nodeHeight) ? nodeHeight : Number.isFinite(shape.height) ? shape.height : null;

        const newW = Number.isFinite(rawW) ? rawW * (sx || 1) : null;
        const newH = Number.isFinite(rawH) ? rawH * (sy || 1) : null;

        console.log("computed newW, newH:", newW, newH);

        resetScale();

        const update = {
          x: Number.isFinite(node.x()) ? node.x() : shape.x,
          y: Number.isFinite(node.y()) ? node.y() : shape.y,
          rotation: Number.isFinite(node.rotation()) ? node.rotation() : shape.rotation,
        };

        if (Number.isFinite(newW)) update.width = newW;
        if (Number.isFinite(newH)) update.height = newH;

        console.log("update to apply:", update);
        updateShape(id, update);
        console.groupEnd?.();
        return;
      }

      // CIRCLE: convert scale -> radius
      if (type === "circle") {
        const rawR = Number.isFinite(nodeRadius) ? nodeRadius : Number.isFinite(shape.radius) ? shape.radius : null;
        const newR = Number.isFinite(rawR) ? rawR * (sx || 1) : null;

        console.log("computed newRadius:", newR);

        resetScale();

        const update = {
          x: Number.isFinite(node.x()) ? node.x() : shape.x,
          y: Number.isFinite(node.y()) ? node.y() : shape.y,
          rotation: Number.isFinite(node.rotation()) ? node.rotation() : shape.rotation,
        };

        if (Number.isFinite(newR)) update.radius = newR;

        console.log("update to apply (circle):", update);
        updateShape(id, update);
        console.groupEnd?.();
        return;
      }

      // Arrow or unknown: only apply transform (no size change)
      console.log("unknown/arrow type: applying only position/rotation");
      resetScale();
      updateShape(id, {
        x: Number.isFinite(node.x()) ? node.x() : shape.x,
        y: Number.isFinite(node.y()) ? node.y() : shape.y,
        rotation: Number.isFinite(node.rotation()) ? node.rotation() : shape.rotation,
      });
    } catch (err) {
      console.error("transformEnd: unexpected error", err);
    } finally {
      console.groupEnd?.();
    }
  };

  const handleSelect = (e, id) => {
    const multi = e.evt.shiftKey || e.evt.metaKey || e.evt.ctrlKey;
    setSelectedIds((prev) =>
      !multi ? [id] : prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  /* ---------------------- RENDER SHAPES (safe) ---------------------- */

  const renderShape = (shape) => {
    if (!shape || !shape.id || !shape.type) return null;

    const isHovered = hoveredId === shape.id;
    const isSelected = selectedIds.includes(shape.id);

    const strokeColor = isSelected ? "#4A90E2" : isHovered ? "#4A90E2" : (typeof shape.stroke === "string" ? shape.stroke : "transparent");
    const strokeWidth = isSelected ? 2 : isHovered ? 1.5 : (Number.isFinite(shape.strokeWidth) ? shape.strokeWidth : 0);

    const commonProps = {
      id: shape.id,
      name: "selectable",
      x: Number.isFinite(shape.x) ? shape.x : 0,
      y: Number.isFinite(shape.y) ? shape.y : 0,
      rotation: Number.isFinite(shape.rotation) ? shape.rotation : 0,
      draggable: shape.draggable !== false,
      onDragEnd: (e) => handleDragEnd(e, shape.id),
      onTransformEnd: (e) => handleTransformEnd(e, shape.id),
      onClick: (e) => handleSelect(e, shape.id),
      onTap: (e) => handleSelect(e, shape.id),
      onMouseEnter: () => setHoveredId(shape.id),
      onMouseLeave: () => setHoveredId(null),
    };

    switch ((shape.type || "").toLowerCase()) {
      case "rect": {
        if (!Number.isFinite(shape.width) || !Number.isFinite(shape.height)) return null;
        return (
          <Rect
            key={shape.id}
            {...commonProps}
            width={shape.width}
            height={shape.height}
            fill={typeof shape.fill === "string" ? shape.fill : "#ccc"}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            cornerRadius={shape.cornerRadius || 0}
          />
        );
      }

      case "circle": {
        if (!Number.isFinite(shape.radius)) return null;
        return (
          <Circle
            key={shape.id}
            {...commonProps}
            radius={shape.radius}
            fill={typeof shape.fill === "string" ? shape.fill : "#ccc"}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
          />
        );
      }

      case "text": {
        if (typeof shape.text !== "string") return null;
        return (
          <Text
            key={shape.id}
            {...commonProps}
            text={shape.text}
            fontSize={shape.fontSize || 16}
            fontFamily={shape.fontFamily || "Arial"}
            fill={typeof shape.fill === "string" ? shape.fill : "black"}
          />
        );
      }

      case "image":
        return <CanvasImage key={shape.id} shape={shape} commonProps={commonProps} />;

      case "arrow":
        return (
          <CanvasArrow
            key={shape.id}
            shape={shape}
            commonProps={{
              ...commonProps,
              stroke: strokeColor,
              strokeWidth,
            }}
          />
        );

      default:
        return null;
    }
  };

  /* ---------------------- STAGE DIMENSIONS ---------------------- */

  const stageWidth = window.innerWidth;
  const stageHeight = window.innerHeight;

  const baseWidth = Number.isFinite(figure?.width) ? figure.width : 960;
  const baseHeight = Number.isFinite(figure?.height) ? figure.height : 672;

  const offsetX = (stageWidth - baseWidth) / 2;
  const offsetY = (stageHeight - baseHeight) / 2;

  /* ---------------------- RENDER ---------------------- */

  return (
    <div style={{ width: "100%", height: "100vh", position: "relative" }}>
      <Stage
        ref={stageRef}
        width={stageWidth}
        height={stageHeight}
        onMouseDown={(e) => {
          handleMouseDown(e);
          if (e.target === stageRef.current) setSelectedIds([]);
        }}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        {/* artboard */}
        <Layer>
          <Rect
            x={offsetX}
            y={offsetY}
            width={baseWidth}
            height={baseHeight}
            fill={typeof figure?.backgroundColor === "string" ? figure.backgroundColor : "white"}
            cornerRadius={8}
            ref={artboardRef}
          />
        </Layer>

        {/* shapes */}
        <Layer>{shapes.map((s) => renderShape(s))}</Layer>

        {/* grid */}
        <Layer listening={false}>
          <Grid stageRef={stageRef} gridSize={42} />
        </Layer>

        {/* selection rect */}
        <Layer>
          <Rect
            ref={selectionRectRef}
            fill="rgba(0,161,255,0.18)"
            stroke="#00A1FF"
            visible={false}
          />
        </Layer>

        {/* transformer */}
        <Layer>
          <Transformer
            ref={transformerRef}
            rotateEnabled={true}
            borderStroke="#4A90E2"
            anchorFill="#4A90E2"
            anchorSize={6}
          />
        </Layer>
      </Stage>
    </div>
  );
}
