import { useRef, useEffect, useState } from "react";
import {
  Rect,
  Circle,
  Text,
  Transformer,
  Image as KonvaImage,
  Arrow as KonvaArrow,
  Layer,
} from "react-konva";
import useImage from "use-image";
import { ShapeContextMenu } from "../toolbar/ShapeToolbar";
import TransformPanel from "../toolbar/TransformPanel";

export const recalculateShapePositions = (
  layers,
  oldWidth,
  oldHeight,
  newWidth,
  newHeight,
  anchor,
) => {
  // Calculate the delta (difference in canvas size)
  const deltaX = newWidth - oldWidth;
  const deltaY = newHeight - oldHeight;

  // Determine if shapes should shift based on anchor
  const shouldShiftX =
    anchor &&
    (anchor === "top-left" ||
      anchor === "middle-left" ||
      anchor === "bottom-left");

  const shouldShiftY =
    anchor &&
    (anchor === "top-left" ||
      anchor === "top-center" ||
      anchor === "top-right");

  // If anchor doesn't require shifting, return unchanged layers
  if (!shouldShiftX && !shouldShiftY) {
    return layers;
  }

  // Deep clone and update layers
  return layers.map((layer) => ({
    ...layer,
    shapes: layer.shapes.map((shape) => {
      const updatedShape = { ...shape };

      // For arrows/lines with points array - shift points directly (no x,y shift needed)
      if (shape.points && Array.isArray(shape.points)) {
        updatedShape.points = shape.points.map((point, idx) =>
          idx % 2 === 0
            ? point + (shouldShiftX ? deltaX : 0)
            : point + (shouldShiftY ? deltaY : 0),
        );
        // Don't shift x,y for arrows/lines since points are absolute
      } else {
        // For other shapes, update x and y positions
        updatedShape.x = shape.x + (shouldShiftX ? deltaX : 0);
        updatedShape.y = shape.y + (shouldShiftY ? deltaY : 0);
      }

      return updatedShape;
    }),
  }));
};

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
  return (
    <KonvaArrow
      {...commonProps}
      points={shape.points}
      pointerLength={shape.pointerLength}
      pointerWidth={shape.pointerWidth}
    />
  );
};

const Shapes = ({
  shapes,
  setShapes,
  figure,
  setFigure,
  stageRef,
  isDragging,
  setIsDragging,
  selectedIds,
  setSelectedIds,
  contextMenu,
  setContextMenu,
  showTransformPanel,
  setShowTransformPanel,
  transformerRef,
  containerRef,
  zoom
}) => {
  const hoverTransformerRef = useRef();
  const draggingTransformerRef = useRef(null);

  const [toolbarPos, setToolbarPos] = useState(null);
  const [showEditPanel, setShowEditPanel] = useState(false);
  const pendingTransformPanelRef = useRef(false);
  const frozenTransformPosRef = useRef(null);
  const [transformPanelTick, setTransformPanelTick] = useState(0);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !transformerRef.current) return;
    if (isDragging) return;

    const nodes = selectedIds
      .map((id) => stage.findOne(`#${id}`))
      .filter((node) => node && !node.attrs.locked); // 🔥 IMPORTANT

    transformerRef.current.nodes(nodes);
    transformerRef.current.getLayer()?.batchDraw();
  }, [selectedIds, isDragging]);

  const handleTransform = (e, id) => {
    const node = e.target;

    setFigure((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => ({
        ...l,
        shapes: l.shapes.map((s) => {
          if (s.id !== id) return s;

          return {
            ...s,
            x: node.x() - (s.width || 0) / 2,
            y: node.y() - (s.height || 0) / 2,
            rotation: node.rotation(),
            scaleX: node.scaleX(),
            scaleY: node.scaleY(),
          };
        }),
      })),
    }));
  };

  const getNodeBox = (node, shape) => {
    if (shape.type === "text") {
      return {
        width: node.width(),
        height: node.height(),
      };
    }

    return {
      width: shape.width || 0,
      height: shape.height || 0,
    };
  };

  const handleSelect = (e, id) => {
    const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
    setSelectedIds((prev) => {
      if (!isMulti) return [id];
      return prev.includes(id)
        ? prev.filter((sid) => sid !== id)
        : [...prev, id];
    });
    hoverTransformerRef.current.nodes([]);
  };

  const handleDragStart = (e, id) => {
    if (!selectedIds.includes(id)) {
      setSelectedIds([id]);
    }
    setIsDragging(true);
    // Attach ALL selected nodes to dragging transformer
    if (draggingTransformerRef.current && stageRef.current) {
      const selectedNodes = selectedIds
        .map((nodeId) => stageRef.current.findOne(`#${nodeId}`))
        .filter((node) => node);

      if (selectedNodes.length > 0) {
        draggingTransformerRef.current.nodes(selectedNodes);
        draggingTransformerRef.current.getLayer().batchDraw();
      }
    }
  };

  const handleDragEnd = (e, id) => {
    setIsDragging(false);
    const { x, y } = e.target.position();

    setFigure((prevFigure) => {
      const layers = prevFigure.layers ?? [];

      if (layers[layerIndex]?.shapes) {
        const updatedLayers = [...layers];
        updatedLayers[layerIndex] = {
          ...updatedLayers[layerIndex],
          shapes: updatedLayers[layerIndex].shapes.map((shape) =>
            shape.id === id ? { ...shape, x, y } : shape,
          ),
        };
        return { ...prevFigure, layers: updatedLayers };
      }

      if (Array.isArray(prevFigure.shapes)) {
        return {
          ...prevFigure,
          shapes: prevFigure.shapes.map((shape) =>
            shape.id === id ? { ...shape, x, y } : shape,
          ),
        };
      }

      return prevFigure;
    });
  };

  const renderShape = (shape) => {
    const supportsBox = ["rect", "image", "img"].includes(shape.type);
    const { id, ...konvaProps } = shape;

    const width = supportsBox ? Number(shape.width) || 0 : 0;
    const height = supportsBox ? Number(shape.height) || 0 : 0;

    const commonProps = {
      id: shape.id,
      name: "selectable",

      ...shape,

      ...(supportsBox && {
        x: shape.x + width / 2,
        y: shape.y + height / 2,

        offsetX: width / 2,
        offsetY: height / 2,
      }),

      draggable: !shape.locked,

      onDragStart: (e) => handleDragStart(e, shape.id),

      onDragMove: (e) => {
        // Update dragging transformer position
        if (
          draggingTransformerRef.current &&
          isDragging &&
          selectedIds.includes(shape.id)
        ) {
          const selectedNodes = selectedIds
            .map((nodeId) => stageRef.current.findOne(`#${nodeId}`))
            .filter((node) => node);

          if (selectedNodes.length > 0) {
            draggingTransformerRef.current.nodes(selectedNodes);
            draggingTransformerRef.current.getLayer().batchDraw();
          }
        }
      },

      onDragEnd: (e) => {
        const node = e.target;
        setIsDragging(false);
        hoverTransformerRef.current.nodes([]);
        hoverTransformerRef.current.getLayer().batchDraw();
        if (draggingTransformerRef.current) {
          draggingTransformerRef.current.nodes([]);
        }

        if (shape.type === "text") {
          handleDragEnd(
            {
              target: {
                position: () => ({
                  x: node.x(),
                  y: node.y(),
                }),
              },
            },
            shape.id,
          );
          return;
        }

        const { width, height } = getNodeBox(node, shape);

        handleDragEnd(
          {
            target: {
              position: () => ({
                x: node.x() - width / 2,
                y: node.y() - height / 2,
              }),
            },
          },
          shape.id,
        );
      },

      onTransformEnd: (e) => handleTransform(e, shape.id),

      onClick: (e) => handleSelect(e, shape.id),

      onMouseEnter: (e) => {
        document.body.style.cursor = shape.locked ? "not-allowed" : "move";
        const node = e.target;

        if (
          selectedIds == null ||
          selectedIds.length == 0 ||
          (selectedIds.length == 1 && !selectedIds.includes(shape.id)) ||
          selectedIds.length > 1
        ) {
          hoverTransformerRef.current.nodes([node]);
          hoverTransformerRef.current.getLayer().batchDraw();
        }
      },

      onMouseLeave: () => {
        document.body.style.cursor = "default";
        hoverTransformerRef.current.nodes([]);
        hoverTransformerRef.current.getLayer().batchDraw();
      },

      shadowForStrokeEnabled: false,

      onContextMenu: (e) => {
        e.evt.preventDefault();
        setSelectedIds([shape.id]);
        setContextMenu({
          x: e.evt.clientX,
          y: e.evt.clientY,
        });
      },
    };

    const getArrowBBox = (points) => {
      const xs = points.filter((_, i) => i % 2 === 0);
      const ys = points.filter((_, i) => i % 2 === 1);

      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);

      return {
        width: maxX - minX,
        height: maxY - minY,
        offsetX: (minX + maxX) / 2,
        offsetY: (minY + maxY) / 2,
      };
    };

    switch (shape.type) {
      case "rect":
        return <Rect key={id} {...commonProps} stroke={"transparent"} />;

      case "circle":
        const radius = Number(shape.radius);

        if (!Number.isFinite(radius)) return null;

        return (
          <Circle
            key={id}
            {...commonProps}
            radius={radius}
            fill={typeof shape.fill === "string" ? shape.fill : "#000"}
            stroke={"transparent"}
          />
        );

      case "text": {
        const textValue = typeof shape.text === "string" ? shape.text : "";

        const fontSize = Number.isFinite(Number(shape.fontSize))
          ? Number(shape.fontSize)
          : 16;

        const fill = typeof shape.fill === "string" ? shape.fill : "#000";

        const textWidth =
          Number(shape.width) || textValue.length * fontSize * 0.6;
        const textHeight = fontSize;

        return (
          <Text
            key={id}
            {...commonProps}
            text={textValue}
            fontSize={fontSize}
            fill={fill}
            align={shape.align || "left"}
            offsetX={textWidth / 2}
            offsetY={textHeight / 2}
            stroke={undefined}
          />
        );
      }
      case "image":
      case "img":
        return <CanvasImage key={id} commonProps={commonProps} shape={shape} />;

      case "arrow":
        const bbox = getArrowBBox(shape.points);
        return (
          <CanvasArrow
            key={id}
            commonProps={{
              ...commonProps,
              offsetX: bbox.offsetX,
              offsetY: bbox.offsetY,
              rotation: shape.rotation || 0,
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

  useEffect(() => {
    const onMouseDown = (e) => {
      if (!e.target.closest(".transform-panel")) {
        setShowTransformPanel(false);
      }
    };

    if (showTransformPanel) {
      window.addEventListener("mousedown", onMouseDown);
    }

    return () => window.removeEventListener("mousedown", onMouseDown);
  }, [showTransformPanel]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedIds([]);
        setShowTransformPanel(false);
        setContextMenu(null);
      }
    };

    // Always derive shapes safely
    setShapes(
      Array.isArray(figure?.layers?.[layerIndex]?.shapes)
        ? [...figure.layers[layerIndex].shapes]
        : Array.isArray(figure?.shapes)
          ? [...figure.shapes]
          : []
    );

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  //  // Guard: prevent crashes if figure is missing
  //  if (!figure) {
  //    return <div style={{ color: "red" }}>Canvas error: missing figure data</div>;
  //  }

  const layerIndex = 0;

  const selectedShape =
    selectedIds.length === 1
      ? shapes.find((s) => s.id === selectedIds[0])
      : null;

  const clampToViewport = (pos, panelWidth = 320, panelHeight = 260) => {
    const padding = 8;

    return {
      x: Math.max(
        panelWidth / 2 + padding,
        Math.min(viewport.w - panelWidth / 2 - padding, pos.x),
      ),
      y: Math.max(padding, Math.min(viewport.h - panelHeight - padding, pos.y)),
    };
  };

  useEffect(() => {
    const stage = stageRef.current;
    const transformer = transformerRef.current;
    const container = containerRef.current;

    if (!stage || !transformer || !container || selectedIds.length === 0) {
      setToolbarPos(null);
      return;
    }

    const box = transformer.getClientRect();
    if (!box || box.width === 0 || box.height === 0) return;

    const scale = zoom / 100;

    const centerX = stage.x() + (box.x + box.width / 2) * scale;

    const aboveY = stage.y() + box.y * scale - 56;

    const belowY = stage.y() + (box.y + box.height) * scale + 12;

    const containerRect = container.getBoundingClientRect();

    let finalY = aboveY;
    if (aboveY < containerRect.top + 8) {
      finalY = belowY;
    }

    const pos = { x: centerX, y: finalY };
    setToolbarPos(pos);

    // ✅ open transform panel exactly once
    if (pendingTransformPanelRef.current) {
      pendingTransformPanelRef.current = false;
      frozenTransformPosRef.current = clampToViewport(pos);
      setShowTransformPanel(true);
    }
  }, [selectedIds, zoom, transformPanelTick]);

  const handleUpdateShape = (updates) => {
    setFigure((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => ({
        ...l,
        shapes: l.shapes.map((s) =>
          s.id === selectedShape.id ? { ...s, ...updates } : s,
        ),
      })),
    }));
  };

  const handleArrange = (type) => {
    setFigure((prev) => {
      const layers = [...prev.layers];
      const layer = layers[0];

      const idx = layer.shapes.findIndex((s) => s.id === selectedShape.id);
      if (idx === -1) return prev;

      const [shape] = layer.shapes.splice(idx, 1);

      if (type === "front") layer.shapes.push(shape);
      if (type === "back") layer.shapes.unshift(shape);
      if (type === "forward") layer.shapes.splice(idx + 1, 0, shape);
      if (type === "backward")
        layer.shapes.splice(Math.max(idx - 1, 0), 0, shape);

      return { ...prev, layers };
    });
  };

  const handleFlip = (dir) => {
    if (!selectedShape) return;

    setFigure((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => ({
        ...l,
        shapes: l.shapes.map((s) => {
          if (s.id !== selectedShape.id) return s;

          // 🏹 Arrow flip
          if (s.type === "arrow") {
            return {
              ...s,
              points: flipArrowPoints(s.points, dir),
            };
          }

          // 🔵 Circle → do nothing
          if (s.type === "circle") {
            return s;
          }

          // 📦 Rect / Image / Text
          return {
            ...s,
            scaleX: dir === "horizontal" ? -(s.scaleX || 1) : s.scaleX,
            scaleY: dir === "vertical" ? -(s.scaleY || 1) : s.scaleY,
          };
        }),
      })),
    }));
  };

  const flipArrowPoints = (points, dir) => {
    const xs = points.filter((_, i) => i % 2 === 0);
    const ys = points.filter((_, i) => i % 2 === 1);

    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;

    return points.map((p, i) => {
      if (dir === "horizontal" && i % 2 === 0) {
        return cx - (p - cx);
      }
      if (dir === "vertical" && i % 2 === 1) {
        return cy - (p - cy);
      }
      return p;
    });
  };

  const handleCrop = (action) => {
    console.log("Crop:", action);
  };

  const updateLock = (predicate, locked) => {
    setFigure((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => ({
        ...l,
        shapes: l.shapes.map((s) => (predicate(s) ? { ...s, locked } : s)),
      })),
    }));
  };

  const handleAction = (action) => {
    if (!selectedShape && action !== "lockAll" && action !== "unlockAll")
      return;

    switch (action) {
      case "editPanel":
        setShowEditPanel(true);
        setContextMenu(null);
        break;

      case "lock":
        updateLock((s) => s.id === selectedShape.id, true);
        break;

      case "unlock":
        updateLock((s) => s.id === selectedShape.id, false);
        break;

      case "lockAll":
        updateLock(() => true, true);
        break;

      case "unlockAll":
        updateLock(() => true, false);
        break;

      case "lockOthers":
        updateLock((s) => s.id !== selectedShape.id, true);
        updateLock((s) => s.id === selectedShape.id, false);
        break;

      case "lockSelected":
        updateLock((s) => selectedIds.includes(s.id), true);
        break;

      case "unlockSelected":
        updateLock((s) => selectedIds.includes(s.id), false);
        break;

      case "delete":
        setFigure((prev) => ({
          ...prev,
          layers: prev.layers.map((l) => ({
            ...l,
            shapes: l.shapes.filter((s) => s.id !== selectedShape.id),
          })),
        }));
        break;

      case "transform":
        pendingTransformPanelRef.current = true;

        transformerRef.current?.getLayer()?.batchDraw();
        setTransformPanelTick((t) => t + 1);
        break;

      default:
        console.log(action);
    }
  };

  return (
    <>
      <Layer>
        {shapes?.map((shape) => renderShape(shape))}
        <Transformer
          ref={transformerRef}
          visible={!isDragging}
          rotateEnabled={true}
          /* --- Border --- */
          borderStroke="#4CAF8E"
          borderStrokeWidth={1.5}
          borderStrokeOpacity={0.9}
          /* --- Default anchor styling (corners) --- */
          anchorSize={7}
          anchorFill="#4CAF8E"
          anchorStroke="#ffffff"
          anchorStrokeWidth={1}
          anchorCornerRadius={4}
          innerStroke="rgba(255,255,255,0.6)"
          /* --- Rotation handle --- */
          rotateAnchorOffset={18}
          rotateAnchorStroke="#2F8F6A"
          rotateAnchorFill="#2F8F6A"
          anchorStyleFunc={(anchor) => {
            // ---- EDGE RESIZE HANDLES (white pills) ----
            if (
              anchor.hasName("top-center") ||
              anchor.hasName("bottom-center")
            ) {
              anchor.width(16);
              anchor.height(4);
              anchor.offsetX(8);
              anchor.offsetY(2);
              anchor.fill("#ffffff");
              anchor.stroke("#4CAF8E");
              anchor.strokeWidth(1);
              anchor.cornerRadius(2);
            }
            if (
              anchor.hasName("middle-left") ||
              anchor.hasName("middle-right")
            ) {
              anchor.width(4);
              anchor.height(16);
              anchor.offsetX(2);
              anchor.offsetY(8);
              anchor.fill("#ffffff");
              anchor.stroke("#4CAF8E");
              anchor.strokeWidth(1);
              anchor.cornerRadius(2);
            }
            // ---- CORNER HANDLES (smaller dots) ----
            if (
              anchor.hasName("top-left") ||
              anchor.hasName("top-right") ||
              anchor.hasName("bottom-left") ||
              anchor.hasName("bottom-right")
            ) {
              anchor.width(7);
              anchor.height(7);
              anchor.offsetX(3.5);
              anchor.offsetY(3.5);
              anchor.fill("#4CAF8E");
              anchor.stroke("#ffffff");
              anchor.strokeWidth(1);
              anchor.cornerRadius(3.5);
            }
          }}
        />
        {/* Dragging transformer - shown only during dragging */}
        <Transformer
          ref={draggingTransformerRef}
          visible={isDragging}
          rotateEnabled={false}
          enabledAnchors={[]}
          borderEnabled={true}
          borderStroke="#356BFF"
          borderStrokeWidth={2}
          borderStrokeOpacity={0.7}
          borderDash={[]}
          listening={false}
        />
        {/* Hover transformer - unchanged */}
        <Transformer
          ref={hoverTransformerRef}
          rotateEnabled={false}
          enabledAnchors={[]}
          borderEnabled={true}
          borderStroke="#356BFF"
          borderStrokeWidth={1.5}
          borderStrokeOpacity={0.9}
          borderDash={[]}
          listening={false}
          shouldOverdrawWholeArea={false}
        />
      </Layer>

      {contextMenu && selectedShape && (
        <ShapeContextMenu
          position={contextMenu}
          onClose={() => setContextMenu(null)}
          selectedShape={selectedShape}
          onUpdateShape={handleUpdateShape}
          onArrange={handleArrange}
          onFlip={handleFlip}
          onCrop={(a) => console.log("Crop", a)}
          onAction={handleAction}
        />
      )}

      {showTransformPanel && selectedShape && frozenTransformPosRef.current && (
        <TransformPanel
          shape={selectedShape}
          position={{
            x: frozenTransformPosRef.current.x,
            y: frozenTransformPosRef.current.y + 44,
          }}
          onUpdate={handleUpdateShape}
          onClose={() => setShowTransformPanel(false)}
        />
      )}
    </>
  );
};

export default Shapes;
