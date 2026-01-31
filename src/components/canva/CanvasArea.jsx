import { useState, useEffect, useRef } from "react";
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
import { formatNumber, fromPx } from "./CanvasSettings";
import { ShapeContextMenu } from "../toolbar/ShapeToolbar";
import { ResizeTooltip } from "../ui/ResizeTooltip";
import { recalculateShapePositions } from "./Shapes";
import Shapes from "./Shapes";
import Ruler from "./tools/Ruler";
import Grid from "./tools/Grid";
import AlignmentGuides from "./tools/AlignmentGuides";
import TransformPanel from "../toolbar/TransformPanel";

const CanvasArea = ({
  figure,
  setFigure,
  viewport,
  viewportOffsetRef,
  zoom,
  setZoom,
  containerRef,
  scaleRef,
  pivotWorldRef,
  showGrid,
  showRuler,
  setShowRuler,
  showGuidelines,
  gridSize,
  setCanvasSize,
  canvasSize,
  isCanvasSizeEditing,
  setStagePosition,
  stagePosition,
  setCanvaSettingInputState,
}) => {
  const stageRef = useRef();
  const canvaRef = useRef();
  const transformerRef = useRef();
  const canvaTransformerRef = useRef();
  const canvaTransformerLRef = useRef();
  const selectionRectRef = useRef();
  const selectionAreaRef = useRef({ x1: 0, y1: 0, x2: 0, y2: 0 });
  const viewportRef = useRef(viewport);
  const canvaDimensionsRef = useRef({
    width: canvasSize.widthPx,
    height: canvasSize.heightPx,
  });
  const lockAspectRatioRef = useRef(false);
  const canvaDimensionsUnitRef = useRef("px");
  const rulerPrevStateRef = useRef(false);
  const activeTransformerRef = useRef(null);

  const [contextMenu, setContextMenu] = useState(null);
  const [showTransformPanel, setShowTransformPanel] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isSelecting, setIsSelecting] = useState(false);
  const [guides, setGuides] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(10 / 7);
  const [resizeTooltip, setResizeTooltip] = useState(null);
  const [shapes, setShapes] = useState([]);

  /************************************************************************************************************************/
  /*******************************           CANVA CORE UTILS                 *********************************************/
  const offsetX = 0;
  const offsetY = 0;

  /* -------------------------------
   * Center world initially
   * ------------------------------- */
  useEffect(() => {
    if (!viewport.w || !viewport.h) return;

    const scale = scaleRef.current;
    viewportRef.current = viewport;
    setStagePosition({
      x: viewport.w / 2 - (canvaDimensionsRef?.current.width / 2) * scale,
      y: viewport.h / 2 - (canvaDimensionsRef?.current.height / 2) * scale,
    });
  }, [viewport.w, viewport.h]);

  /* -------------------------------
   * Zoom logic (world-accurate)
   * ------------------------------- */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const oldScale = scaleRef.current;
    const newScale = zoom / 100;
    scaleRef.current = newScale;

    setStagePosition((prev) => {
      const pivot = pivotWorldRef.current;
      if (!pivot) {
        return {
          x:
            viewport.w / 2 - (canvaDimensionsRef?.current.width / 2) * newScale,
          y:
            viewport.h / 2 -
            (canvaDimensionsRef?.current.height / 2) * newScale,
        };
      }

      return clampStagePosition({
        x: pivot.screenX - pivot.worldX * newScale,
        y: pivot.screenY - pivot.worldY * newScale,
      });
    });
  }, [zoom]);

  /* -------------------------------
   * Wheel: zoom + pan
   * ------------------------------- */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e) => {
      e.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;

      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const scale = scaleRef.current;
      pivotWorldRef.current = {
        worldX: (pointer.x - stage.x()) / scale,
        worldY: (pointer.y - stage.y()) / scale,
        screenX: pointer.x,
        screenY: pointer.y,
      };

      if (e.ctrlKey || e.metaKey) {
        setZoom((z) =>
          Math.min(1000, Math.max(10, z * (e.deltaY > 0 ? 0.92 : 1.08))),
        );
      } else {
        setStagePosition((p) =>
          clampStagePosition({
            x: p.x - e.deltaX,
            y: p.y - e.deltaY,
          }),
        );
      }
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, []);

  const clampStagePosition = (pos) => {
    const scale = scaleRef.current || 1;
    const scaledOffsetX = viewportOffsetRef.current.offsetX * scale;
    const scaledOffsetY = viewportOffsetRef.current.offsetY * scale;
    const scaledCanvasWidth = canvaDimensionsRef?.current.width * scale;
    const scaledCanvasHeight = canvaDimensionsRef?.current.height * scale;

    const minXOffsetbound =
      viewportRef.current.w - scaledOffsetX - scaledCanvasWidth;
    const maxXOffsetbound = scaledOffsetX;

    const minYOffsetbound =
      viewportRef.current.h - scaledOffsetY - scaledCanvasHeight;
    const maxYOffsetbound = scaledOffsetY;

    return {
      x: Math.max(minXOffsetbound, Math.min(maxXOffsetbound, pos.x)),
      y: Math.max(minYOffsetbound, Math.min(maxYOffsetbound, pos.y)),
    };
  };

  /************************************************************************************************************************/

  /************************************************************************************************************************/
  /*******************************           CANVA RESIZE UTILS                 *********************************************/
  useEffect(() => {
    canvaDimensionsRef.current = {
      width: canvasSize.widthPx,
      height: canvasSize.heightPx,
    };
  }, [canvasSize.widthPx, canvasSize.heightPx]);

  useEffect(() => {
    lockAspectRatioRef.current = canvasSize.lockAspect;
  }, [canvasSize.lockAspect]);

  useEffect(() => {
    canvaDimensionsUnitRef.current = canvasSize.unit;
  }, [canvasSize.unit]);

  useEffect(() => {
    if (isCanvasSizeEditing) {
      if (!canvaRef.current) return;
      canvaTransformerRef.current?.nodes([canvaRef.current]);
      canvaTransformerRef.current?.getLayer()?.batchDraw();

      canvaTransformerLRef.current?.nodes([canvaRef.current]);
      canvaTransformerLRef.current?.getLayer()?.batchDraw();
    } else {
      canvaTransformerRef.current?.nodes([]);
      canvaTransformerRef.current?.getLayer()?.batchDraw();

      canvaTransformerLRef.current?.nodes([]);
      canvaTransformerLRef.current?.getLayer()?.batchDraw();
    }
  }, [isCanvasSizeEditing]);

  const boundBoxFunc = (oldBox, newBox) => {
    const { x, y } = stageRef.current.getPointerPosition();
    const isOut = x < 0 || y < 0;
    const node = canvaTransformerRef.current.nodes()[0];

    // minimum validation, out of the screen validation and flipping validation (width / height becomes negative) is done
    if (
      isOut ||
      (newBox.width / scaleRef.current).toFixed(5) < 90 ||
      (newBox.height / scaleRef.current).toFixed(5) < 90 ||
      node.height() < 0 ||
      node.width() < 0
    ) {
      stageRef.current.container().style.cursor = "default";
      // removes the active transformer state, this prevents the active curson picking the opposite transformer like
      // when moving from middle right to middle left, when middle right stops some when the cursor would grab middle left and resize the node
      requestAnimationFrame(() => {
        canvaTransformerRef.current?.stopTransform();
        canvaTransformerLRef.current?.stopTransform();
        stageRef.current.batchDraw();
      });
      return oldBox;
    }

    return newBox;
  };

  const setCanvaSizeOnTransform = (node, newWidth, newHeight) => {
    const deltaWidth = newWidth - node.width();
    const deltaHeight = newHeight - node.height();

    const activeAnchor = activeTransformerRef.current;

    const xShiftNeeded =
      activeAnchor == "middle-left" ||
      activeAnchor == "top-left" ||
      activeAnchor == "bottom-left";
    const yShiftNeeded =
      activeAnchor == "top-center" ||
      activeAnchor == "top-left" ||
      activeAnchor == "top-right";

    if (xShiftNeeded) {
      node.x(node.x() + deltaWidth);
    }

    if (yShiftNeeded) {
      node.y(node.y() + deltaHeight);
    }

    node.width(newWidth);
    node.height(newHeight);
    node.scaleX(1);
    node.scaleY(1);

    // Store old dimensions before updating
    const oldWidth = canvasSize.widthPx;
    const oldHeight = canvasSize.heightPx;

    // Update stage position
    setStagePosition((prev) => ({
      x: xShiftNeeded ? prev.x - deltaWidth * scaleRef.current : prev.x,
      y: yShiftNeeded ? prev.y - deltaHeight * scaleRef.current : prev.y,
    }));

    // Update canvas size AND recalculate shape positions immediately
    setCanvasSize((prev) => ({
      ...prev,
      widthPx: newWidth,
      heightPx: newHeight,
    }));

    // Update shapes based on anchor
    setFigure((prevFigure) => {
      if (!prevFigure?.layers) return prevFigure;

      const updatedLayers = recalculateShapePositions(
        prevFigure.layers,
        oldWidth,
        oldHeight,
        newWidth,
        newHeight,
        activeAnchor, // Pass the anchor here!
      );

      return {
        ...prevFigure,
        layers: updatedLayers,
      };
    });

    setResizeTooltip({
      width: Number(
        formatNumber(
          fromPx(newWidth, canvaDimensionsUnitRef.current).toFixed(2),
        ),
      ),
      height: Number(
        formatNumber(
          fromPx(newHeight, canvaDimensionsUnitRef.current).toFixed(2),
        ),
      ),
      unit: canvaDimensionsUnitRef.current,
      x: Math.max(0, stageRef.current.getPointerPosition().x),
      y: Math.max(0, stageRef.current.getPointerPosition().y),
    });
  };

  const handleCanvasTransform = (e) => {
    const node = e.target;
    const newWidth = node.width() * node.scaleX();
    const newHeight = node.height() * node.scaleY();

    // Needed to update the width and height input fields in canvasetting panel
    setCanvaSettingInputState((prev) => ({
      widthPx: newWidth,
      heightPx: newHeight,
    }));

    // Ruler would be hidden during transform
    if (showRuler) {
      rulerPrevStateRef.current = true;
      setShowRuler(false);
    }

    setResizeTooltip({
      width: Number(
        formatNumber(
          fromPx(newWidth, canvaDimensionsUnitRef.current).toFixed(2),
        ),
      ),
      height: Number(
        formatNumber(
          fromPx(newHeight, canvaDimensionsUnitRef.current).toFixed(2),
        ),
      ),
      unit: canvaDimensionsUnitRef.current,
      x: Math.max(0, stageRef.current.getPointerPosition().x),
      y: Math.max(0, stageRef.current.getPointerPosition().y),
    });
  };

  const handleCanvasTransformStart = (e) => {
    const node = e.target;

    const transformer = canvaTransformerRef.current;
    const activeAnchor = transformer.getActiveAnchor();
    activeTransformerRef.current = activeAnchor; // to prevent stage offset mis calculation

    if (lockAspectRatioRef.current) {
      setAspectRatio(node.width() / node.height());
    }

    setResizeTooltip({
      width: Number(
        formatNumber(
          fromPx(node.width(), canvaDimensionsUnitRef.current).toFixed(2),
        ),
      ),
      height: Number(
        formatNumber(
          fromPx(node.height(), canvaDimensionsUnitRef.current).toFixed(2),
        ),
      ),
      unit: canvaDimensionsUnitRef.current,
      x: Math.max(0, stageRef.current.getPointerPosition().x),
      y: Math.max(0, stageRef.current.getPointerPosition().y),
    });
  };

  const handleCanvasTransformEnd = (e) => {
    const node = e.target;
    let newWidth = node.width() * node.scaleX();
    let newHeight = node.height() * node.scaleY();
    const transformer = canvaTransformerRef.current;
    const activeAnchor = transformer.getActiveAnchor();

    if (
      activeAnchor === "top-right" ||
      activeAnchor === "top-left" ||
      activeAnchor === "bottom-left" ||
      activeAnchor === "bottom-right"
    ) {
      setCanvasSize((prev) => ({
        ...prev,
        lockAspect: false,
      }));
      lockAspectRatioRef.current = false;
    }

    if (lockAspectRatioRef.current) {
      if (activeAnchor === "middle-left" || activeAnchor === "middle-right") {
        newHeight = newWidth / aspectRatio;
        if (newHeight < 90) {
          newHeight = 90;
          newWidth = newHeight * aspectRatio;
        }
      } else if (
        activeAnchor === "top-center" ||
        activeAnchor === "bottom-center"
      ) {
        newWidth = newHeight * aspectRatio;
        if (newWidth < 90) {
          newWidth = 90;
          newHeight = newWidth / aspectRatio;
        }
      }
    }

    setCanvaSizeOnTransform(node, newWidth, newHeight);
    setResizeTooltip(null);
    setShowRuler(
      rulerPrevStateRef.current == null ? showRuler : rulerPrevStateRef.current,
    );

    // ruler renders origin point (0,0) based on stage position
    // on transforming from top-left, top-middle, top-right, middle-left or bottom-left when stage position get's adjusted resize won't happen, so disabling ruler during transform
    rulerPrevStateRef.current = null;

    // on high speed cursor action for eg. from righ to left the active transformer getting changed to middle-right to middle-left which in turn changes stage position
    activeTransformerRef.current = null;
  };
  /************************************************************************************************************************/

  /************************************************************************************************************************/
  /*******************************           CANVA MOUSE EVENTS                 *********************************************/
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
    setContextMenu(null);
    const stage = stageRef.current;
    if (!stage) return;
    const clickedOnEmpty = e.target === stage || e.target === canvaRef.current;
    if (!clickedOnEmpty) return;
    if (!(e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey)) {
      setSelectedIds([]);
      setShowTransformPanel(false);
    }

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    selectionAreaRef.current = {
      x1: world.x,
      y1: world.y,
      x2: world.x,
      y2: world.y,
    };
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

    const sx = Math.min(
      selectionAreaRef.current.x1,
      selectionAreaRef.current.x2,
    );
    const sy = Math.min(
      selectionAreaRef.current.y1,
      selectionAreaRef.current.y2,
    );
    const sw = Math.abs(
      selectionAreaRef.current.x2 - selectionAreaRef.current.x1,
    );
    const sh = Math.abs(
      selectionAreaRef.current.y2 - selectionAreaRef.current.y1,
    );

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

    const selected = stage.find(".selectable").filter((node) => {
      const box = node.getClientRect();
      return Konva.Util.haveIntersection(selectionBox, box);
    });

    setSelectedIds(selected.map((node) => node.id()));

    rect.visible(false);
    rect.setAttrs({ x: 0, y: 0, width: 0, height: 0 });
    rect.getLayer() && rect.getLayer().batchDraw();
  };
  /************************************************************************************************************************/

  const cameraKey = `${stagePosition.x},${stagePosition.y},${scaleRef.current}`; // To re-render ruler so that origin in ruler shifts correctly
  return (
    <div
      className="flex-1 flex items-center justify-center h-screen relative"
      ref={containerRef}
      style={{ overflow: "hidden" }}
    >
      {showRuler && containerRef.current && (
        <Ruler
          stageRef={stageRef}
          containerRef={containerRef}
          cameraKey={cameraKey}
          guides={guides}
          setGuides={setGuides}
        />
      )}

      {resizeTooltip && (
        <ResizeTooltip data={resizeTooltip} containerRef={containerRef} />
      )}

      <Stage
        width={viewport.w}
        height={viewport.h}
        ref={stageRef}
        scaleX={scaleRef.current}
        scaleY={scaleRef.current}
        x={stagePosition.x}
        y={stagePosition.y}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <Layer>
          <Rect
            x={offsetX}
            y={offsetY}
            width={canvaDimensionsRef?.current.width}
            height={canvaDimensionsRef?.current.height}
            fill="white"
            ref={canvaRef}
            onTransformEnd={(e) => handleCanvasTransformEnd(e)}
            onTransformStart={(e) => handleCanvasTransformStart(e)}
            onTransform={(e) => handleCanvasTransform(e)}
          />
          <Transformer
            listening={true}
            ref={canvaTransformerRef}
            rotateEnabled={false}
            enabledAnchors={[
              "top-left",
              "top-center",
              "top-right",
              "middle-right",
              "middle-left",
              "bottom-left",
              "bottom-center",
              "bottom-right",
            ]}
            borderStroke="#6FCF97"
            borderStrokeWidth={1}
            borderStrokeOpacity={0.8}
            borderDash={activeTransformerRef.current != null ? [4, 4] : null}
            anchorFill="#2F8F6A"
            anchorCornerRadius={1}
            keepRatio={false}
            anchorStroke="transparent"
            flipEnabled={false}
            onMouseOver={(e) => {
              setResizeTooltip({
                width: Number(
                  formatNumber(
                    fromPx(
                      canvaDimensionsRef?.current.width,
                      canvaDimensionsUnitRef.current,
                    ).toFixed(2),
                  ),
                ),
                height: Number(
                  formatNumber(
                    fromPx(
                      canvaDimensionsRef?.current.height,
                      canvaDimensionsUnitRef.current,
                    ).toFixed(2),
                  ),
                ),
                unit: canvaDimensionsUnitRef.current,
                x: Math.max(0, stageRef.current.getPointerPosition().x),
                y: Math.max(0, stageRef.current.getPointerPosition().y),
              });
            }}
            boundBoxFunc={boundBoxFunc}
            onMouseLeave={(e) => {
              setResizeTooltip(null);
            }}
            anchorStyleFunc={(anchor) => {
              if (anchor.hasName("top-center")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(13);
                anchor.offsetY(5);
              } else if (anchor.hasName("bottom-center")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(13);
                anchor.offsetY(0);
              } else if (anchor.hasName("middle-right")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(0);
                anchor.offsetY(13);
              } else if (anchor.hasName("middle-left")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(5);
                anchor.offsetY(13);
              } else if (anchor.hasName("top-left")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(5);
                anchor.offsetY(5);
              }
              // Top-right corner (L-shape)
              else if (anchor.hasName("top-right")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(0);
                anchor.offsetY(5);
              }
              // Bottom-left corner (L-shape)
              else if (anchor.hasName("bottom-left")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(5);
                anchor.offsetY(21);
              }
              // Bottom-right corner (L-shape)
              else if (anchor.hasName("bottom-right")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(0);
                anchor.offsetY(21);
              }
            }}
          />
          <Transformer // inactive transformer for L-shape corners
            ref={canvaTransformerLRef}
            listening={false}
            rotateEnabled={false}
            enabledAnchors={[
              "top-left",
              "top-right",
              "bottom-left",
              "bottom-right",
            ]}
            borderEnabled={false}
            anchorFill="#2F8F6A"
            anchorCornerRadius={1}
            anchorStroke="transparent"
            flipEnabled={false}
            anchorStyleFunc={(anchor) => {
              if (anchor.hasName("top-left")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(5);
                anchor.offsetY(5);
              }
              // Top-right corner
              else if (anchor.hasName("top-right")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(21);
                anchor.offsetY(5);
              }
              // Bottom-left corner
              else if (anchor.hasName("bottom-left")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(5);
                anchor.offsetY(0);
              }
              // Bottom-right corner
              else if (anchor.hasName("bottom-right")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(21);
                anchor.offsetY(0);
              }
            }}
          />
        </Layer>

        <Shapes
          shapes={shapes}
          setShapes={setShapes}
          figure={figure}
          setFigure={setFigure}
          stageRef={stageRef}
          isDragging={isDragging}
          setIsDragging={setIsDragging}
          selectedIds={selectedIds}
          setSelectedIds={setSelectedIds}
          contextMenu={contextMenu}
          setContextMenu={setContextMenu}
          showTransformPanel={showTransformPanel}
          setShowTransformPanel={setShowTransformPanel}
          transformerRef={transformerRef}
          containerRef={containerRef}
          zoom={zoom}
        />

        {showGuidelines && (
          <AlignmentGuides
            stageRef={stageRef}
            selectedIds={selectedIds}
            allShapes={shapes}
            canvasWidth={canvaDimensionsRef?.current.width}
            canvasHeight={canvaDimensionsRef?.current.height}
            canvasOffsetX={offsetX}
            canvasOffsetY={offsetY}
            snapThreshold={0.5}
            enabled={showGuidelines}
          />
        )}

        {showGrid && (
          <Layer listening={false}>
            <Grid
              stageRef={stageRef}
              gridSize={gridSize}
              canvasOffsetX={offsetX}
              canvasOffsetY={offsetY}
            />
          </Layer>
        )}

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