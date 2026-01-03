import React, { useState, useEffect, useRef } from "react";
import Konva from "konva";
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

/* ---------- SAFE SHAPE COMPONENTS ---------- */

const CanvasImage = ({ shape, commonProps }) => {
  const [img] = useImage(shape.url || "", "anonymous");
  return (
    <KonvaImage
      {...commonProps}
      image={img}
      width={shape.width}
      height={shape.height}
    />
  );
};

const CanvasArrow = ({ shape, commonProps }) => (
  <KonvaArrow
    {...commonProps}
    points={shape.points}
    pointerLength={shape.pointerLength || 12}
    pointerWidth={shape.pointerWidth || 12}
  />
);

/* ---------- MAIN CANVAS ---------- */

export default function CanvasArea({ figure, setFigure }) {
  const stageRef = useRef();
  const transformerRef = useRef();
  const artboardRef = useRef();
  const selectionRectRef = useRef();
  const selectionRef = useRef({ x1: 0, y1: 0, x2: 0, y2: 0 });

  const [selectedIds, setSelectedIds] = useState([]);
  const [isSelecting, setIsSelecting] = useState(false);

  if (!figure) return <div>Figure not loaded</div>;

  const layerIndex = 0;
  const shapes = figure.layers?.[layerIndex]?.shapes || [];

  /* ---------- SELECTION ---------- */

  const onMouseDown = (e) => {
    const stage = stageRef.current;
    if (e.target !== stage && e.target !== artboardRef.current) return;

    const p = stage.getPointerPosition();
    selectionRef.current = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    setIsSelecting(true);
  };

  const onMouseMove = () => {
    if (!isSelecting) return;
    const stage = stageRef.current;
    const p = stage.getPointerPosition();

    selectionRef.current.x2 = p.x;
    selectionRef.current.y2 = p.y;

    const x = Math.min(selectionRef.current.x1, p.x);
    const y = Math.min(selectionRef.current.y1, p.y);
    const w = Math.abs(p.x - selectionRef.current.x1);
    const h = Math.abs(p.y - selectionRef.current.y1);

    selectionRectRef.current.visible(true);
    selectionRectRef.current.setAttrs({ x, y, width: w, height: h });
    selectionRectRef.current.getLayer().batchDraw();
  };

  const onMouseUp = () => {
    if (!isSelecting) return;
    setIsSelecting(false);

    const box = selectionRectRef.current.getClientRect();
    const selected = stageRef.current
      .find(".selectable")
      .filter((n) => Konva.Util.haveIntersection(box, n.getClientRect()));

    setSelectedIds(selected.map((n) => n.id()));
    selectionRectRef.current.visible(false);
  };

  /* ---------- TRANSFORM ---------- */

  useEffect(() => {
    const nodes = selectedIds
      .map((id) => stageRef.current.findOne(`#${id}`))
      .filter(Boolean);

    transformerRef.current.nodes(nodes);
    transformerRef.current.getLayer().batchDraw();
  }, [selectedIds]);

  const updateShape = (id, data) => {
    setFigure((prev) => ({
      ...prev,
      layers: prev.layers.map((l, i) =>
        i === layerIndex
          ? { ...l, shapes: l.shapes.map((s) => (s.id === id ? { ...s, ...data } : s)) }
          : l
      ),
    }));
  };

  /* ---------- RENDER SHAPE ---------- */

  const renderShape = (shape) => {
    const commonProps = {
      id: shape.id,
      name: "selectable",
      x: shape.x,
      y: shape.y,
      rotation: shape.rotation || 0,
      draggable: true,
      onClick: () => setSelectedIds([shape.id]),
      onDragEnd: (e) => updateShape(shape.id, e.target.position()),
      onTransformEnd: (e) => {
        const n = e.target;
        updateShape(shape.id, {
          x: n.x(),
          y: n.y(),
          rotation: n.rotation(),
        });
      },
    };

    switch (shape.type) {
      case "rect":
        return <Rect {...commonProps} {...shape} />;
      case "circle":
        return <Circle {...commonProps} {...shape} />;
      case "text":
        return <Text {...commonProps} {...shape} />;
      case "image":
        return <CanvasImage shape={shape} commonProps={commonProps} />;
      case "arrow":
        return <CanvasArrow shape={shape} commonProps={commonProps} />;
      default:
        return null;
    }
  };

  /* ---------- STAGE ---------- */

  return (
    <Stage
      ref={stageRef}
      width={window.innerWidth}
      height={window.innerHeight}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
    >
      {/* Artboard */}
      <Layer>
        <Rect
          ref={artboardRef}
          x={100}
          y={100}
          width={figure.width}
          height={figure.height}
          fill={figure.backgroundColor}
          cornerRadius={8}
        />
      </Layer>

      {/* Shapes */}
      <Layer>
        {shapes.map(renderShape)}
        <Transformer ref={transformerRef} rotateEnabled />
      </Layer>

      {/* Grid */}
      <Layer listening={false}>
        <Grid stageRef={stageRef} gridSize={42} />
      </Layer>

      {/* Selection Box */}
      <Layer>
        <Rect
          ref={selectionRectRef}
          fill="rgba(0,161,255,0.2)"
          stroke="#00A1FF"
          visible={false}
        />
      </Layer>
    </Stage>
  );
}