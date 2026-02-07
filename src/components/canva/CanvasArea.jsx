import { useState, useEffect, useRef } from "react";
import Konva from "konva";
import { Stage, Layer, Rect, Circle, Text, Transformer, Image as KonvaImage, Arrow as KonvaArrow, Group as KonvaGroup } from "react-konva";
import { formatNumber, fromPx} from "./CanvasSettings";
import { ShapeContextMenu } from "../toolbar/ShapeToolbar";
import { ResizeTooltip } from "../ui/ResizeTooltip";
import { KonvaShapeRenderer, findInFigure, updateShapeInFigure } from '../utils/ShapeUtils';
import Ruler from "./tools/Ruler";
import Grid from "./tools/Grid";
import AlignmentGuides from "./tools/AlignmentGuides";
import TransformPanel from "../toolbar/TransformPanel";

const GROUP_TRANSFORMER_COLOR = "#5B8FD1";
const GROUP_TRANSFORMER_ANCHOR = "#3B6FB1";

const CanvasArea = ({
  figure,
  setFigure,
  viewport,
  viewportOffsetRef,
  zoom,
  canvaColour,
  activeSlide,
  setDimensions,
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
  setFigurePositionsOnAllSlides,
  createGroup,
  updateGroupChildren,
}) => {
  const stageRef = useRef();
  const canvaRef = useRef();
  const transformerRef = useRef();
  const hoverTransformerRef = useRef();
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
  const draggingTransformerRef = useRef(null);

  const [toolbarPos, setToolbarPos] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [showEditPanel, setShowEditPanel] = useState(false);
  const [showTransformPanel, setShowTransformPanel] = useState(false);
  const pendingTransformPanelRef = useRef(false);
  const frozenTransformPosRef = useRef(null);
  const [transformPanelTick, setTransformPanelTick] = useState(0);
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isSelecting, setIsSelecting] = useState(false);
  const [guides, setGuides] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(10 / 7);
  const [resizeTooltip, setResizeTooltip] = useState(null);
  const [groupStack, setGroupStack] = useState([]);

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
  /*******************************           CANVA RESIZE UTILS                 *******************************************/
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

    // Update figure position based on active anchor in all slides
    setFigurePositionsOnAllSlides(newWidth, newHeight, activeAnchor);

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
  /*******************************            OBJECT SELECTION                  *******************************************/

  const pointerToWorld = (stage, pointer) => {
    if (!pointer) return null;
    const scaleX = stage.scaleX() || 1;
    const scaleY = stage.scaleY() || 1;
    return {
      x: (pointer.x - stage.x()) / scaleX,
      y: (pointer.y - stage.y()) / scaleY,
    };
  };

  const getCurrentLevelFigure = () => {
    if (!figure || !Array.isArray(figure)) return [];
    if (groupStack.length === 0) return figure;
    const group = findInFigure(figure, groupStack[0]);
    return group?.type === "group" ? (group.children || []) : [];
  };

  const setCurrentLevelFigure = (newItems) => {
    if (groupStack.length === 0) {
      setFigure(activeSlide.id, newItems);
    } else {
      updateGroupChildren(groupStack[0], newItems);
    }
  };

  const handleMouseDown = (e) => {
    setContextMenu(null);
    const stage = stageRef.current;
    if (!stage) return;
    const clickedOnEmpty = e.target === stage || e.target === canvaRef.current;
    if (clickedOnEmpty) {
      if (groupStack.length > 0) {
        setGroupStack([]);
        setSelectedIds([]);
        setShowTransformPanel(false);
      }
      if (!(e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey)) {
        setSelectedIds([]);
        setShowTransformPanel(false);
      }
    }
    if (!clickedOnEmpty) return;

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

    let selected = stage.find(".selectable").filter((node) => {
      const box = node.getClientRect();
      return Konva.Util.haveIntersection(selectionBox, box);
    });

    if (groupStack.length > 0) {
      const groupNode = stage.findOne(`#${groupStack[0]}`);
      if (groupNode) {
        selected = selected.filter((node) => {
          let p = node;
          while (p) {
            if (p.id() === groupStack[0]) return true;
            p = p.getParent();
          }
          return false;
        });
      }
    }

    setSelectedIds(selected.map((node) => node.id()));

    rect.visible(false);
    rect.setAttrs({ x: 0, y: 0, width: 0, height: 0 });
    rect.getLayer() && rect.getLayer().batchDraw();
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
        if (groupStack.length > 0) {
          setGroupStack((prev) => prev.slice(0, -1));
          setSelectedIds([]);
        } else {
          setSelectedIds([]);
          setShowTransformPanel(false);
          setContextMenu(null);
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "g") {
        e.preventDefault();
        if (selectedIds.length >= 2 && createGroup) {
          createGroup(selectedIds, groupStack.length > 0 ? groupStack[0] : null);
          setSelectedIds([]);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [groupStack, selectedIds, createGroup]);

  /************************************************************************************************************************/

  /************************************************************************************************************************/
  /*******************************            OBJECT RENDER UILS                *******************************************/

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !transformerRef.current) return;
    if (isDragging) return;

    const nodes = selectedIds
      .map((id) => stage.findOne(`#${id}`))
      .filter((node) => node && !node.attrs.locked); // prevents locked object from moving

    transformerRef.current.nodes(nodes);
    transformerRef.current.getLayer()?.batchDraw();
  }, [selectedIds, isDragging]);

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

  // Update shape position inside figure for single select and multi select, sync b/w canva and thumbnail
  const syncShapePosition = (e, id) => {
    const stage = stageRef.current;
    if (!stage) return;

    const applyPositionToShape = (shape, node) => {
      if (shape.type === "text") return { ...shape, x: node.x(), y: node.y() };
      if (shape.type === "group") return { ...shape, x: node.x(), y: node.y() };
      const { width, height } = getNodeBox(node, shape);
      return { ...shape, x: node.x() - width / 2, y: node.y() - height / 2 };
    };

    if (groupStack.length > 0) {
      const currentGroup = findInFigure(figure, groupStack[0]);
      const children = currentGroup?.type === "group" ? (currentGroup.children || []) : [];
      if (selectedIds.length > 1 && selectedIds.includes(id)) {
        const newChildren = children.map((shape) => {
          if (!selectedIds.includes(shape.id)) return shape;
          const node = stage.findOne(`#${shape.id}`);
          if (!node) return shape;
          return applyPositionToShape(shape, node);
        });
        updateGroupChildren(groupStack[0], newChildren);
      } else {
        const node = e.target;
        const newChildren = children.map((shape) =>
          shape.id === id ? applyPositionToShape(shape, node) : shape
        );
        updateGroupChildren(groupStack[0], newChildren);
      }
      return;
    }

    if (selectedIds.length > 1 && selectedIds.includes(id)) {
      let newFigure = activeSlide.figure;
      for (const shapeId of selectedIds) {
        const node = stage.findOne(`#${shapeId}`);
        if (!node) continue;
        const shape = findInFigure(activeSlide.figure, shapeId);
        if (!shape) continue;
        const updates = shape.type === "text" || shape.type === "group"
          ? { x: node.x(), y: node.y() }
          : { x: node.x() - (getNodeBox(node, shape).width / 2), y: node.y() - (getNodeBox(node, shape).height / 2) };
        newFigure = updateShapeInFigure(newFigure, shapeId, updates);
      }
      setFigure(activeSlide.id, newFigure);
    } else {
      const node = e.target;
      const shape = findInFigure(activeSlide.figure, id);
      let updates;
      if (shape?.type === "text" || shape?.type === "group") {
        updates = { x: node.x(), y: node.y() };
      } else {
        const { width, height } = getNodeBox(node, shape || {});
        updates = { x: node.x() - width / 2, y: node.y() - height / 2 };
      }
      setFigure(activeSlide.id, updateShapeInFigure(activeSlide.figure, id, updates));
    }
  };

  const handleTransform = (e, id) => {
    const node = e.target;
    const currentLevel = getCurrentLevelFigure();
    const shape = currentLevel.find((s) => s.id === id);
    const { width, height } = getNodeBox(node, shape || {});
    const updates = (shape?.type === "text" || shape?.type === "group")
      ? { x: node.x(), y: node.y(), rotation: node.rotation(), scaleX: node.scaleX(), scaleY: node.scaleY() }
      : { x: node.x() - width / 2, y: node.y() - height / 2, rotation: node.rotation(), scaleX: node.scaleX(), scaleY: node.scaleY() };
    if (groupStack.length > 0) {
      const currentGroup = findInFigure(figure, groupStack[0]);
      const children = currentGroup?.type === "group" ? (currentGroup.children || []) : [];
      const newChildren = children.map((s) => (s.id === id ? { ...s, ...updates } : s));
      updateGroupChildren(groupStack[0], newChildren);
    } else {
      setFigure(activeSlide.id, updateShapeInFigure(activeSlide.figure, id, updates));
    }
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
    const stage = stageRef.current;
    if (groupStack.length > 0 && stage) {
      const node = stage.findOne(`#${id}`);
      let insideCurrentGroup = false;
      if (node) {
        let p = node;
        while (p) {
          if (p.id() === groupStack[0]) {
            insideCurrentGroup = true;
            break;
          }
          p = p.getParent();
        }
      }
      if (!insideCurrentGroup) {
        setGroupStack([]);
      }
    }
    const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
    setSelectedIds((prev) => {
      if (!isMulti) return [id];
      return prev.includes(id)
        ? prev.filter((sid) => sid !== id)
        : [...prev, id];
    });
    hoverTransformerRef.current.nodes([]);
  };

  const handleGroupDblClick = (e, groupId) => {
    e.cancelBubble = true;
    if (selectedIds.length === 1 && selectedIds[0] === groupId) {
      setGroupStack((prev) => [...prev, groupId]);
      setSelectedIds([]);
    }
  };

  const renderShape = (shape) => {
    if (shape.type === "group") {
      const groupCommonProps = {
        id: shape.id,
        name: "selectable",
        x: shape.x,
        y: shape.y,
        draggable: !shape.locked,
        listening: true,
        onDragStart: (e) => handleDragStart(e, shape.id),
        onDragMove: (e) => {
          if (draggingTransformerRef.current && isDragging && selectedIds.includes(shape.id)) {
            const selectedNodes = selectedIds
              .map((nodeId) => stageRef.current.findOne(`#${nodeId}`))
              .filter((n) => n);
            if (selectedNodes.length > 0) {
              draggingTransformerRef.current.nodes(selectedNodes);
              draggingTransformerRef.current.getLayer().batchDraw();
            }
          }
          syncShapePosition({ target: e.target }, shape.id);
        },
        onDragEnd: () => {
          setIsDragging(false);
          hoverTransformerRef.current.nodes([]);
          hoverTransformerRef.current.getLayer().batchDraw();
          if (draggingTransformerRef.current) draggingTransformerRef.current.nodes([]);
        },
        onClick: (e) => handleSelect(e, shape.id),
        onDblClick: (e) => handleGroupDblClick(e, shape.id),
        onMouseEnter: (e) => {
          setHoveredId(shape.id);
          document.body.style.cursor = shape.locked ? "not-allowed" : "move";
          const node = e.target;
          if (selectedIds?.length === 0 || (selectedIds?.length === 1 && !selectedIds.includes(shape.id)) || selectedIds?.length > 1) {
            hoverTransformerRef.current.nodes([node]);
            hoverTransformerRef.current.getLayer().batchDraw();
          }
        },
        onMouseLeave: () => {
          setHoveredId(null);
          document.body.style.cursor = "default";
          hoverTransformerRef.current.nodes([]);
          hoverTransformerRef.current.getLayer().batchDraw();
        },
        onContextMenu: (e) => {
          e.evt.preventDefault();
          setSelectedIds([shape.id]);
          setContextMenu({ x: e.evt.clientX, y: e.evt.clientY });
        },
      };
      return (
        <KonvaGroup key={shape.id} {...groupCommonProps}>
          {(shape.children || []).map((child) => renderShape(child))}
        </KonvaGroup>
      );
    }

    // Extract fill separately to prevent gradient objects from being spread
    const { fill, ...shapeWithoutFill } = shape;

    const commonProps = {
      // key: shape.id,
      id: shape.id,
      name: "selectable",
      ...shapeWithoutFill, // Spread everything except fill
      // Add fill back only if it's a string
      ...(typeof fill === "string" && { fill }),
      draggable: !shape.locked,
      shadowForStrokeEnabled: false,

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

        const node = e.target;
        if (shape.type === "text") {
          syncShapePosition(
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
        syncShapePosition(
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

      onDragEnd: () => {
        setIsDragging(false);
        hoverTransformerRef.current.nodes([]);
        hoverTransformerRef.current.getLayer().batchDraw();
        if (draggingTransformerRef.current) {
          draggingTransformerRef.current.nodes([]);
        }
      },

      onTransformEnd: (e) => handleTransform(e, shape.id),

      onClick: (e) => handleSelect(e, shape.id),

      onMouseEnter: (e) => {
        setHoveredId(shape.id);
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
        setHoveredId(null);
        document.body.style.cursor = "default";
        hoverTransformerRef.current.nodes([]);
        hoverTransformerRef.current.getLayer().batchDraw();
      },

      onContextMenu: (e) => {
        e.evt.preventDefault();
        setSelectedIds([shape.id]);
        setContextMenu({
          x: e.evt.clientX,
          y: e.evt.clientY,
        });
      },
    };

    // Use the shared renderer!
    return KonvaShapeRenderer.render(shape, commonProps);
  };

  /************************************************************************************************************************/

  /************************************************************************************************************************/
  /*******************************              OBJECT EDIT UILS                *******************************************/
  // Guard: prevent crashes if figure is missing
  if (!figure) {
    return (
      <div style={{ color: "red" }}>Canvas error: missing figure data</div>
    );
  }

  // Current level: root figure or group's children when editing inside a group
  const shapes = getCurrentLevelFigure();
  const selectedShape =
    selectedIds.length === 1
      ? shapes.find((s) => s.id === selectedIds[0])
      : null;
  const isSelectedGroup = selectedShape?.type === "group";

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

    const scale = scaleRef.current;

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

    // open transform panel exactly once
    if (pendingTransformPanelRef.current) {
      pendingTransformPanelRef.current = false;
      frozenTransformPosRef.current = clampToViewport(pos);
      setShowTransformPanel(true);
    }
  }, [selectedIds, zoom, stagePosition, transformPanelTick]);

  const handleUpdateShape = (updates) => {
    if (!selectedShape) return;
    if (groupStack.length > 0) {
      const currentGroup = findInFigure(figure, groupStack[0]);
      const children = currentGroup?.type === "group" ? (currentGroup.children || []) : [];
      const newChildren = children.map((s) =>
        s.id === selectedShape.id ? { ...s, ...updates } : s
      );
      updateGroupChildren(groupStack[0], newChildren);
    } else {
      setFigure(
        activeSlide.id,
        updateShapeInFigure(activeSlide.figure, selectedShape.id, updates),
      );
    }
  };

  const handleArrange = (type) => {
    if (!selectedShape) return;
    const currentShapes = [...getCurrentLevelFigure()];
    const idx = currentShapes.findIndex((s) => s.id === selectedShape.id);
    if (idx === -1) return;

    const [shape] = currentShapes.splice(idx, 1);
    if (type === "front") currentShapes.push(shape);
    if (type === "back") currentShapes.unshift(shape);
    if (type === "forward") currentShapes.splice(idx + 1, 0, shape);
    if (type === "backward") currentShapes.splice(Math.max(idx - 1, 0), 0, shape);

    setCurrentLevelFigure(currentShapes);
  };

  const getShapeCenter = (shape) => {
    if (shape.radius) {
      // circle
      return {
        cx: shape.x,
        cy: shape.y,
      };
    }

    return {
      cx: shape.x + (shape.width || 0) / 2,
      cy: shape.y + (shape.height || 0) / 2,
    };
  };

  const handleFlip = (dir) => {
    if (!selectedShape) return;

    setFigure(
      activeSlide.id,
      activeSlide.figure.map((s) => {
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
    );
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
    const currentShapes = getCurrentLevelFigure();
    const newShapes = currentShapes.map((shape) => (predicate(shape) ? { ...shape, locked } : shape));
    setCurrentLevelFigure(newShapes);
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

      case "delete": {
        const currentShapes = getCurrentLevelFigure();
        setCurrentLevelFigure(currentShapes.filter((s) => s.id !== selectedShape.id));
        setContextMenu(null);
        break;
      }

      case "transform":
        pendingTransformPanelRef.current = true;

        transformerRef.current?.getLayer()?.batchDraw();
        setTransformPanelTick((t) => t + 1);
        break;

      default:
        console.log(action);
    }
  };
  /************************************************************************************************************************/

  const cameraKey = `${stagePosition.x},${stagePosition.y},${scaleRef.current}`; // To re-render ruler so that origin in ruler shifts correctly
  
  const handleDrop = (e) => {
    e.preventDefault();
    const data = e.dataTransfer.getData("application/json");
    if (!data) return;

    try {
        const shape = JSON.parse(data);
        const stage = stageRef.current;
        if (stage) {
            stage.setPointersPositions(e);
            const pointer = stage.getPointerPosition();
            
            if (pointer) {
                 const transform = stage.getAbsoluteTransform().copy();
                 transform.invert();
                 const pos = transform.point(pointer);
                 
                 shape.x = pos.x - (shape.width / 2);
                 shape.y = pos.y - (shape.height / 2);
            }
        }

        setFigure(activeSlide.id, [...figure, shape]);
    } catch (err) {
        console.error("Failed to drop shape", err);
    }
  };

  return (
    <div
      className="flex-1 flex items-center justify-center h-screen relative"
      ref={containerRef}
      style={{ overflow: "hidden" }}
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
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
            fill={canvaColour}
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

        <Layer>
          {figure?.map((shape) => renderShape(shape))}
          <Transformer
            ref={transformerRef}
            visible={!isDragging}
            rotateEnabled={true}
            borderStroke={isSelectedGroup ? GROUP_TRANSFORMER_COLOR : "#4CAF8E"}
            borderStrokeWidth={1.5}
            borderStrokeOpacity={0.9}
            anchorSize={7}
            anchorFill={isSelectedGroup ? GROUP_TRANSFORMER_ANCHOR : "#4CAF8E"}
            anchorStroke="#ffffff"
            anchorStrokeWidth={1}
            anchorCornerRadius={4}
            innerStroke="rgba(255,255,255,0.6)"
            rotateAnchorOffset={18}
            rotateAnchorStroke={isSelectedGroup ? GROUP_TRANSFORMER_ANCHOR : "#2F8F6A"}
            rotateAnchorFill={isSelectedGroup ? GROUP_TRANSFORMER_ANCHOR : "#2F8F6A"}
            anchorStyleFunc={(anchor) => {
              const strokeColor = isSelectedGroup ? GROUP_TRANSFORMER_COLOR : "#4CAF8E";
              const fillColor = isSelectedGroup ? GROUP_TRANSFORMER_ANCHOR : "#4CAF8E";
              if (anchor.hasName("top-center") || anchor.hasName("bottom-center")) {
                anchor.width(16);
                anchor.height(4);
                anchor.offsetX(8);
                anchor.offsetY(2);
                anchor.fill("#ffffff");
                anchor.stroke(strokeColor);
                anchor.strokeWidth(1);
                anchor.cornerRadius(2);
              }
              if (anchor.hasName("middle-left") || anchor.hasName("middle-right")) {
                anchor.width(4);
                anchor.height(16);
                anchor.offsetX(2);
                anchor.offsetY(8);
                anchor.fill("#ffffff");
                anchor.stroke(strokeColor);
                anchor.strokeWidth(1);
                anchor.cornerRadius(2);
              }
              if (anchor.hasName("top-left") || anchor.hasName("top-right") || anchor.hasName("bottom-left") || anchor.hasName("bottom-right")) {
                anchor.width(7);
                anchor.height(7);
                anchor.offsetX(3.5);
                anchor.offsetY(3.5);
                anchor.fill(fillColor);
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
    </div>
  );
};;

export default CanvasArea;