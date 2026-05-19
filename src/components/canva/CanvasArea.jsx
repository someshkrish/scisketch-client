import { useState, useEffect, useRef } from "react";
import Konva from "konva";
import { Stage, Layer, Rect, Transformer, Group, Line } from "react-konva";
import { formatNumber, fromPx } from "./CanvasSettings";
import { ShapeContextMenu } from "../toolbar/ShapeToolbar";
import { ResizeTooltip } from "../ui/ResizeTooltip";
import { KonvaShapeRenderer } from '../utils/ShapeUtils';
import { sceneGraphToRenderTree, getTopLevelGroup, updateGroupTransform, updateNodeTransform, removeNodeFromSceneGraph, updateNodeProperties, groupSelectedNodes, ungroupOneLevel, addNodeToSceneGraph, arrangeNode, updateNodesProperties, updateNodesTransforms, deleteNodes } from '../utils/SceneGraphUtils';
import { useSelection } from './tools/Selection';
import Ruler from "./tools/Ruler";
import Grid from "./tools/Grid";
import AlignmentGuides from "./tools/AlignmentGuides";
import { createSnapContext, computeSnapOffset, SNAP_CONFIG } from "./tools/SnappingHelper";
import { collectAlignmentPositions } from "./tools/AlignmentUtils";
import TransformPanel from "../toolbar/TransformPanel";
import EditorPanel from "../SideBar/EditorPanel";
import { useMessageBox } from "../ui/MessageBox";
import { useFavorites } from "../utils/useFavorites";
import { canvas as C } from "../../theme/colors";
import { CropUI } from "./CropUI";

// ── Theme Colours (from centralized theme) ─────────────────
const SELECTION_FILL = C.selectionFill;
const SELECTION_STROKE = C.selectionStroke;
const CANVAS_BORDER_GREEN = C.borderGreen;
const ANCHOR_GREEN = C.anchorGreen;
const TRANSFORMER_PRIMARY = C.transformerPrimary;
const TRANSFORMER_GROUP = C.transformerGroup;
const TRANSFORMER_GROUP_DARK = C.transformerGroupDark;
const TRANSFORMER_ACCENT = C.transformerAccent;
const ANCHOR_WHITE = C.anchorWhite;
const INNER_STROKE_WHITE = C.innerStrokeWhite;

const ROTATE_CURSOR = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><path d='M4,20 Q16,6 28,20' fill='none' stroke='black' stroke-width='2'/><path d='M4,20 L8,12 L11,18 Z' fill='black'/><path d='M28,20 L24,12 L21,18 Z' fill='black'/></svg>\") 16 16, auto";

let shapeClipboard = [];

const CanvasArea = ({
  activeSlide,
  setSceneGraph,
  viewport,
  viewportOffsetRef,
  zoom,
  canvaColour,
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
  enableSnapping,
  snapToGrid,
  snapToRuler,
  snapToGuidelines,
  setCanvasSize,
  canvasSize,
  isCanvasSizeEditing,
  setStagePosition,
  stagePosition,
  setCanvaSettingInputState,
  setFigurePositionsOnAllSlides,
  stageRef: externalStageRef
}) => {
  const internalStageRef = useRef();
  const stageRef = externalStageRef ?? internalStageRef;
  console.log("CanvasArea: externalStageRef received =", externalStageRef);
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
  const snapContextRef = useRef(null); // NEW: Snap context for drag operations
  const dragHistoryStartRef = useRef(null);
  const dragChangedRef = useRef(false);
  const transformHistoryStartRef = useRef(null);
  const transformChangedRef = useRef(false);
  const transformActiveRef = useRef(false);
  const latestSceneGraphRef = useRef(activeSlide?.sceneGraph || null);

  const [contextMenu, setContextMenu] = useState(null);
  const [showTransformPanel, setShowTransformPanel] = useState(false);
  const [showEditorPanel, setShowEditorPanel] = useState(false);
  const [cropMode, setCropMode] = useState(null); // { shape } when cropping
  const cropUIRef = useRef(null);
  const pendingTransformPanelRef = useRef(false);
  const frozenTransformPosRef = useRef(null);
  const [transformPanelTick, setTransformPanelTick] = useState(0);
  const [hoveredId, setHoveredId] = useState(null);
  const [hoveredGroupId, setHoveredGroupId] = useState(null);

  // ── Freehand drawing ────────────────────────────────────────
  const [drawMode, setDrawMode] = useState('select'); // 'select' | 'pencil' | 'brush'
  const drawModeRef = useRef('select');
  const isDrawingFreehandRef = useRef(false);
  const freehandPointsRef = useRef([]);
  const freehandLineRef = useRef(null);
  const freehandLayerRef = useRef(null);

  // ── Text mode ────────────────────────────────────────────────
  const [textMode, setTextMode] = useState(false);
  const textModeRef = useRef(false);
  const [textInput, setTextInput] = useState(null); // { x, y, worldX, worldY }
  const [textValue, setTextValue] = useState('');
  const textareaRef = useRef(null);

  // Selection manager using custom hook
  const getTransformInPlaceUpdates = (konvaNode, updates) => {
    // If explicit physical bounds are provided (e.g., from CropUI), do not reverse-engineer the center!
    if (updates.x !== undefined || updates.y !== undefined) {
      return updates;
    }

    const localBox = konvaNode.getClientRect({ skipTransform: true, skipStroke: true });
    // Center point in local un-transformed space
    const localCx = localBox.x + localBox.width / 2;
    const localCy = localBox.y + localBox.height / 2;

    const oldX = konvaNode.x();
    const oldY = konvaNode.y();
    const oldRot = konvaNode.rotation() * Math.PI / 180;
    const oldSx = konvaNode.scaleX();
    const oldSy = konvaNode.scaleY();
    const offX = konvaNode.offsetX();
    const offY = konvaNode.offsetY();

    // lcx/lcy = Absolute canvas coordinates of the logical center of the shape
    const lcx = oldX + (localCx - offX) * oldSx * Math.cos(oldRot) - (localCy - offY) * oldSy * Math.sin(oldRot);
    const lcy = oldY + (localCx - offX) * oldSx * Math.sin(oldRot) + (localCy - offY) * oldSy * Math.cos(oldRot);

    // After applying new dimensions, the physical width might logically change
    const newBoxWidth = updates.width !== undefined ? updates.width : konvaNode.width();
    const newBoxHeight = updates.height !== undefined ? updates.height : konvaNode.height();

    // The new local center is assumed to expand from localBox.x, localBox.y
    const newLocalCx = localBox.x + newBoxWidth / 2;
    const newLocalCy = localBox.y + newBoxHeight / 2;

    const newOffX = (offX === localCx) ? newLocalCx : offX;
    const newOffY = (offY === localCy) ? newLocalCy : offY;

    const nrot = (updates.rotation !== undefined ? updates.rotation : konvaNode.rotation()) * Math.PI / 180;
    const nsx = updates.scaleX !== undefined ? updates.scaleX : oldSx;
    const nsy = updates.scaleY !== undefined ? updates.scaleY : oldSy;

    // Shift x, y so that the local center stays perfectly mapped to lcx/lcy
    const nx = lcx - (newLocalCx - newOffX) * nsx * Math.cos(nrot) + (newLocalCy - newOffY) * nsy * Math.sin(nrot);
    const ny = lcy - (newLocalCx - newOffX) * nsx * Math.sin(nrot) - (newLocalCy - newOffY) * nsy * Math.cos(nrot);

    return { ...updates, x: nx, y: ny };
  };

  const selection = useSelection(activeSlide?.sceneGraph);
  const [selectionTick, setSelectionTick] = useState(0);

  const [isSelecting, setIsSelecting] = useState(false);
  const [guides, setGuides] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(10 / 7);
  const [resizeTooltip, setResizeTooltip] = useState(null);
  const [activeSnapTargets, setActiveSnapTargets] = useState({ x: null, y: null }); // NEW: Active snap targets for visual feedback

  // Imperative toast notifications
  const { showMessage, MessageBoxPortal } = useMessageBox();

  // Connect to favorites system
  const { addFavorite } = useFavorites();

  // Convert sceneGraph to render tree (groups + shapes)
  const renderTree = activeSlide?.sceneGraph
    ? sceneGraphToRenderTree(activeSlide.sceneGraph)
    : [];

  // Helper functions for selection management
  const selectedIds = selection.getNodeIds();
  const selectedGroupId = selection.getPrimaryGroupId();

  const updateSelection = (callback) => {
    callback(selection);
    setSelectionTick(t => t + 1);
  };

  const cloneSceneGraphSnapshot = (sceneGraph) => {
    if (!sceneGraph) return null;
    if (typeof structuredClone === "function") return structuredClone(sceneGraph);
    return JSON.parse(JSON.stringify(sceneGraph));
  };

  const pushSceneGraphUpdate = (nextSceneGraph, options = {}) => {
    if (!activeSlide?.id || !nextSceneGraph) return;
    latestSceneGraphRef.current = nextSceneGraph;
    setSceneGraph(activeSlide.id, nextSceneGraph, options);
  };

  useEffect(() => {
    latestSceneGraphRef.current = activeSlide?.sceneGraph || null;
  }, [activeSlide?.sceneGraph]);

  // Flush selection on slide change or when entering canvas edit mode
  useEffect(() => {
    if (selection) {
      updateSelection(s => s.clear());
      setShowTransformPanel(false);
    }
  }, [activeSlide?.id, isCanvasSizeEditing]);

  /************************************************************************************************************************/
  /*******************************           CANVA CORE UTILS                 *********************************************/
  const offsetX = 0;
  const offsetY = 0;

  /* Center world initially */
  useEffect(() => {
    if (!viewport.w || !viewport.h) return;

    const scale = scaleRef.current;
    viewportRef.current = viewport;
    setStagePosition({
      x: viewport.w / 2 - (canvaDimensionsRef?.current.width / 2) * scale,
      y: viewport.h / 2 - (canvaDimensionsRef?.current.height / 2) * scale,
    });
  }, [viewport.w, viewport.h]);

  /* Zoom logic */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const newScale = zoom / 100;
    scaleRef.current = newScale;

    setStagePosition((prev) => {
      const pivot = pivotWorldRef.current;
      if (!pivot) {
        return {
          x: viewport.w / 2 - (canvaDimensionsRef?.current.width / 2) * newScale,
          y: viewport.h / 2 - (canvaDimensionsRef?.current.height / 2) * newScale,
        };
      }

      return clampStagePosition({
        x: pivot.screenX - pivot.worldX * newScale,
        y: pivot.screenY - pivot.worldY * newScale,
      });
    });
  }, [zoom]);

  /* Wheel: zoom + pan */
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

    const minXOffsetbound = viewportRef.current.w - scaledOffsetX - scaledCanvasWidth;
    const maxXOffsetbound = scaledOffsetX;
    const minYOffsetbound = viewportRef.current.h - scaledOffsetY - scaledCanvasHeight;
    const maxYOffsetbound = scaledOffsetY;

    return {
      x: Math.max(minXOffsetbound, Math.min(maxXOffsetbound, pos.x)),
      y: Math.max(minYOffsetbound, Math.min(maxYOffsetbound, pos.y)),
    };
  };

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

    if (
      isOut ||
      (newBox.width / scaleRef.current).toFixed(5) < 90 ||
      (newBox.height / scaleRef.current).toFixed(5) < 90 ||
      node.height() < 0 ||
      node.width() < 0
    ) {
      stageRef.current.container().style.cursor = "default";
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

    if (xShiftNeeded) node.x(node.x() + deltaWidth);
    if (yShiftNeeded) node.y(node.y() + deltaHeight);

    node.width(newWidth);
    node.height(newHeight);
    node.scaleX(1);
    node.scaleY(1);

    setStagePosition((prev) => ({
      x: xShiftNeeded ? prev.x - deltaWidth * scaleRef.current : prev.x,
      y: yShiftNeeded ? prev.y - deltaHeight * scaleRef.current : prev.y,
    }));

    setCanvasSize((prev) => ({
      ...prev,
      widthPx: newWidth,
      heightPx: newHeight,
    }));

    setFigurePositionsOnAllSlides(newWidth, newHeight, activeAnchor);

    setResizeTooltip({
      width: Number(formatNumber(fromPx(newWidth, canvaDimensionsUnitRef.current).toFixed(2))),
      height: Number(formatNumber(fromPx(newHeight, canvaDimensionsUnitRef.current).toFixed(2))),
      unit: canvaDimensionsUnitRef.current,
      x: Math.max(0, stageRef.current.getPointerPosition().x),
      y: Math.max(0, stageRef.current.getPointerPosition().y),
    });
  };

  const handleCanvasTransform = (e) => {
    const node = e.target;
    const newWidth = node.width() * node.scaleX();
    const newHeight = node.height() * node.scaleY();

    setCanvaSettingInputState({ widthPx: newWidth, heightPx: newHeight });

    if (showRuler) {
      rulerPrevStateRef.current = true;
      setShowRuler(false);
    }

    setResizeTooltip({
      width: Number(formatNumber(fromPx(newWidth, canvaDimensionsUnitRef.current).toFixed(2))),
      height: Number(formatNumber(fromPx(newHeight, canvaDimensionsUnitRef.current).toFixed(2))),
      unit: canvaDimensionsUnitRef.current,
      x: Math.max(0, stageRef.current.getPointerPosition().x),
      y: Math.max(0, stageRef.current.getPointerPosition().y),
    });
  };

  const handleCanvasTransformStart = (e) => {
    const node = e.target;
    const transformer = canvaTransformerRef.current;
    const activeAnchor = transformer.getActiveAnchor();
    activeTransformerRef.current = activeAnchor;

    if (lockAspectRatioRef.current) {
      setAspectRatio(node.width() / node.height());
    }

    setResizeTooltip({
      width: Number(formatNumber(fromPx(node.width(), canvaDimensionsUnitRef.current).toFixed(2))),
      height: Number(formatNumber(fromPx(node.height(), canvaDimensionsUnitRef.current).toFixed(2))),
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
      setCanvasSize((prev) => ({ ...prev, lockAspect: false }));
      lockAspectRatioRef.current = false;
    }

    if (lockAspectRatioRef.current) {
      if (activeAnchor === "middle-left" || activeAnchor === "middle-right") {
        newHeight = newWidth / aspectRatio;
        if (newHeight < 90) {
          newHeight = 90;
          newWidth = newHeight * aspectRatio;
        }
      } else if (activeAnchor === "top-center" || activeAnchor === "bottom-center") {
        newWidth = newHeight * aspectRatio;
        if (newWidth < 90) {
          newWidth = 90;
          newHeight = newWidth / aspectRatio;
        }
      }
    }

    setCanvaSizeOnTransform(node, newWidth, newHeight);
    setResizeTooltip(null);
    setShowRuler(rulerPrevStateRef.current == null ? showRuler : rulerPrevStateRef.current);
    rulerPrevStateRef.current = null;
    activeTransformerRef.current = null;
  };

  /************************************************************************************************************************/
  /*******************************            OBJECT SELECTION                  *******************************************/

  // ── Text mode helpers ────────────────────────────────────────
  const commitTextInput = (val, pos) => {
    const value = (val !== undefined ? val : textValue).trim();
    const position = pos || textInput;
    setTextInput(null);
    setTextValue('');
    if (!value || !position || !activeSlide?.sceneGraph) return;
    const newId = `text-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const shape = {
      id: newId,
      type: 'text',
      x: position.worldX,
      y: position.worldY,
      text: value,
      fontSize: 18,
      fontFamily: 'Arial',
      fill: '#232323',
      width: 300,
      align: 'left',
      opacity: 1,
      rotation: 0,
    };
    const sg = latestSceneGraphRef.current;
    if (!sg) return;
    const next = addNodeToSceneGraph(sg, shape);
    pushSceneGraphUpdate(next, { trackHistory: true, historyLabel: 'add-text' });
    updateSelection(s => s.set(newId));
  };

  const pointerToWorld = (stage, pointer) => {
    const scaleX = stage.scaleX() || 1;
    const scaleY = stage.scaleY() || 1;
    return {
      x: (pointer.x - stage.x()) / scaleX,
      y: (pointer.y - stage.y()) / scaleY,
    };
  };

  const handleMouseDown = (e) => {
    window.dispatchEvent(new CustomEvent('canvas-mousedown'));
    setContextMenu(null);
    const stage = stageRef.current;
    if (!stage) return;
    const clickedOnEmpty = e.target === stage || e.target === canvaRef.current;

    // ── Text mode ─────────────────────────────────────────
    if (textModeRef.current) {
      const pointer = stage.getPointerPosition();
      const world = pointerToWorld(stage, pointer);
      if (!world) return;
      // If there's an existing text input, commit it first
      if (textInput) {
        commitTextInput();
        return;
      }
      // Use native event clientX/Y for fixed-position overlay (viewport coords)
      const clientX = e.evt?.clientX ?? pointer.x;
      const clientY = e.evt?.clientY ?? pointer.y;
      setTextInput({ screenX: clientX, screenY: clientY, worldX: world.x, worldY: world.y });
      setTextValue('');
      setTimeout(() => textareaRef.current?.focus(), 50);
      return;
    }

    // ── Freehand drawing mode ─────────────────────────────
    if (drawModeRef.current === 'pencil' || drawModeRef.current === 'brush') {
      const pointer = stage.getPointerPosition();
      const world = pointerToWorld(stage, pointer);
      if (!world) return;
      isDrawingFreehandRef.current = true;
      freehandPointsRef.current = [world.x, world.y];
      if (freehandLineRef.current) {
        const strokeColor = drawModeRef.current === 'brush' ? '#3b82f6' : '#232323';
        const strokeW = drawModeRef.current === 'brush' ? 8 : 3;
        freehandLineRef.current.setAttrs({ points: [world.x, world.y], stroke: strokeColor, strokeWidth: strokeW, visible: true });
        freehandLayerRef.current?.batchDraw();
      }
      return;
    }

    if (!clickedOnEmpty) return;
    if (!(e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey)) {
      updateSelection(s => s.clear());
      setShowTransformPanel(false);
    }

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    if (isCanvasSizeEditing) return;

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
    // ── Freehand drawing ────────────────────────────────────
    if (isDrawingFreehandRef.current) {
      const stage = stageRef.current;
      if (!stage) return;
      const pointer = stage.getPointerPosition();
      const world = pointerToWorld(stage, pointer);
      if (!world) return;
      freehandPointsRef.current = [...freehandPointsRef.current, world.x, world.y];
      if (freehandLineRef.current) {
        freehandLineRef.current.points(freehandPointsRef.current);
        freehandLayerRef.current?.batchDraw();
      }
      return;
    }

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

  // Updated handleMouseUp function for group-aware box selection
  // Replace the existing handleMouseUp in your CanvasArea component
  const handleMouseUp = (e) => {
    // ── Finalize freehand drawing ───────────────────────────
    if (isDrawingFreehandRef.current) {
      isDrawingFreehandRef.current = false;
      const pts = freehandPointsRef.current;
      if (freehandLineRef.current) {
        freehandLineRef.current.visible(false);
        freehandLayerRef.current?.batchDraw();
      }
      if (pts.length >= 4) {
        const sg = latestSceneGraphRef.current;
        if (sg) {
          const newId = `freehand-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const strokeColor = drawModeRef.current === 'brush' ? '#3b82f6' : '#232323';
          const strokeW = drawModeRef.current === 'brush' ? 8 : 3;
          const shape = {
            id: newId,
            type: 'freehand',
            points: pts,
            x: 0,
            y: 0,
            stroke: strokeColor,
            strokeWidth: strokeW,
            opacity: 1,
            scaleX: 1,
            scaleY: 1,
          };
          const next = addNodeToSceneGraph(sg, shape);
          setSceneGraph(activeSlide?.id, next);
          requestAnimationFrame(() => updateSelection(s => s.set(newId)));
        }
      }
      freehandPointsRef.current = [];
      return;
    }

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

    // Get IDs of intersected nodes
    const intersectedNodeIds = selected.map((node) => node.id());

    // Find root groups for all intersected nodes
    const rootGroupsToSelect = new Set();
    const individualNodesToSelect = new Set();

    intersectedNodeIds.forEach((nodeId) => {
      console.log(nodeId);
      // Check if this node belongs to a group by looking up in groupIdVsParentMap
      // or use getTopLevelGroup if available
      let rootGroupId = null;

      // Option 1: Use the groupIdVsParentMap (built during rendering)
      // Walk up to find the root group
      let current = nodeId;
      while (groupIdVsParentMap[current] != null) {
        current = groupIdVsParentMap[current];
      }

      // If we found a parent (i.e., current is different from nodeId), this is a group
      if (current !== nodeId && groupIdVsParentMap[current] === null) {
        rootGroupId = current;
      }

      // Option 2: Fallback to sceneGraph lookup
      if (!rootGroupId) {
        rootGroupId = getTopLevelGroup(activeSlide.sceneGraph, nodeId);
      }

      if (rootGroupId) {
        // Node is in a group - select the entire root group
        rootGroupsToSelect.add(rootGroupId);
      } else {
        // Node is not in a group - select individually
        individualNodesToSelect.add(nodeId);
      }
    });

    // Combine root groups and individual nodes
    const finalSelection = [
      ...Array.from(rootGroupsToSelect),
      ...Array.from(individualNodesToSelect)
    ];

    updateSelection(s => s.set(finalSelection));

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
    // Previously EditorPanel closed on any selection change. We now keep the
    // editor open until explicitly closed by the user to match UX expectations.
    // Keep effect here for reference but do not auto-close.
    // setShowEditorPanel(false);
  }, [selectedIds.join(",")]);

  // Listen for draw mode changes from sidebar
  useEffect(() => {
    drawModeRef.current = drawMode;
  }, [drawMode]);

  // Listen for text mode toggle from sidebar
  useEffect(() => {
    textModeRef.current = textMode;
  }, [textMode]);

  useEffect(() => {
    const handler = (e) => {
      const mode = e.detail?.mode;
      if (mode) setDrawMode(prev => prev === mode ? 'select' : mode);
    };
    window.addEventListener('set-draw-mode', handler);
    return () => window.removeEventListener('set-draw-mode', handler);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      const active = e.detail?.active;
      if (active !== undefined) {
        setTextMode(active);
        if (!active) { setTextInput(null); setTextValue(''); }
      } else {
        setTextMode(prev => !prev);
        setTextInput(null);
        setTextValue('');
      }
    };
    window.addEventListener('set-text-mode', handler);
    return () => window.removeEventListener('set-text-mode', handler);
  }, []);
  const getMovableSelectionIds = (sceneGraph, selectedNodeIds = []) => {
    if (!sceneGraph?.nodes || !sceneGraph.root) return [];

    const selectedSet = new Set(
      selectedNodeIds.filter((id) => {
        const node = sceneGraph.nodes[id];
        return node && node.type !== "root";
      }),
    );

    const hasSelectedAncestor = (nodeId) => {
      let current = sceneGraph.nodes[nodeId];
      while (current?.parent && current.parent !== sceneGraph.root) {
        if (selectedSet.has(current.parent)) return true;
        current = sceneGraph.nodes[current.parent];
      }
      return false;
    };

    return Array.from(selectedSet).filter((id) => !hasSelectedAncestor(id));
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const target = e.target;
      const isTypingTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;

      if (isTypingTarget) return;

      if (e.key === "Escape") {
        if (textMode) {
          setTextMode(false);
          setTextInput(null);
          setTextValue('');
          window.dispatchEvent(new CustomEvent('set-text-mode', { detail: { active: false } }));
          return;
        }
        if (drawMode !== 'select') {
          setDrawMode('select');
          return;
        }
        updateSelection(s => s.clear());
        setShowTransformPanel(false);
        setContextMenu(null);
        setShowEditorPanel(false);
        return;
      }

      // P = pencil, B = brush, T = text, V = select (back to select mode)
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'p' || e.key === 'P') { setDrawMode(m => m === 'pencil' ? 'select' : 'pencil'); return; }
        if (e.key === 'b' || e.key === 'B') { setDrawMode(m => m === 'brush' ? 'select' : 'brush'); return; }
        if (e.key === 't' || e.key === 'T') { setTextMode(m => !m); return; }
        if (e.key === 'v' || e.key === 'V') { setDrawMode('select'); setTextMode(false); return; }

        // Delete / Backspace — delete selected shapes
        if (e.key === 'Delete' || e.key === 'Backspace') {
          const sg = latestSceneGraphRef.current;
          if (!sg) return;
          const currentSelection = selection.getNodeIds();
          if (!currentSelection.length) return;
          e.preventDefault();
          let updatedSg = sg;
          const toDelete = getMovableSelectionIds(sg, currentSelection);
          toDelete.forEach(id => {
            updatedSg = removeNodeFromSceneGraph(updatedSg, id);
          });
          setSceneGraph(activeSlide?.id, updatedSg);
          updateSelection(s => s.clear());
          setShowTransformPanel(false);
          setShowEditorPanel(false);
          return;
        }
      }

      const isPrimaryModifierPressed = e.ctrlKey || e.metaKey;
      const nudgeByKey = {
        ArrowUp: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
      };
      const nudgeDelta = nudgeByKey[e.key];

      if (nudgeDelta) {
        const sg = activeSlide?.sceneGraph;
        if (!sg) return;

        const currentSelection = selection.getNodeIds();
        if (!currentSelection.length) return;

        const nudgeStep = e.shiftKey ? 10 : 1;
        const dx = nudgeDelta.x * nudgeStep;
        const dy = nudgeDelta.y * nudgeStep;
        const movableIds = getMovableSelectionIds(sg, currentSelection).filter((id) => !sg.nodes[id]?.properties?.locked);
        if (!movableIds.length) return;

        let updatedSceneGraph = sg;
        movableIds.forEach((id) => {
          const node = updatedSceneGraph.nodes[id];
          if (!node || node.type === "root") return;

          const nextPosition = {
            x: (node.transform?.x || 0) + dx,
            y: (node.transform?.y || 0) + dy,
          };

          if (node.type === "group") {
            updatedSceneGraph = updateGroupTransform(updatedSceneGraph, id, nextPosition);
          } else {
            updatedSceneGraph = updateNodeTransform(updatedSceneGraph, id, nextPosition);
          }
        });

        e.preventDefault();
        pushSceneGraphUpdate(updatedSceneGraph, {
          trackHistory: true,
          historyBeforeSceneGraph: sg,
          historyLabel: "nudge",
        });
        setTransformPanelTick((t) => t + 1);
        return;
      }

      if (!isPrimaryModifierPressed) return;
      if ((e.key || "").toLowerCase() !== "g") return;

      const sg = activeSlide?.sceneGraph;
      if (!sg) return;

      const currentSelection = selection.getNodeIds();
      if (!currentSelection.length) return;

      const selectedGroupIds = currentSelection.filter((id) => sg.nodes[id]?.type === "group");

      if (currentSelection.length === 1 && selectedGroupIds.length === 1) {
        const ungrouped = ungroupOneLevel(sg, selectedGroupIds[0]);
        if (!ungrouped) return;

        e.preventDefault();
        pushSceneGraphUpdate(ungrouped.sceneGraph, {
          trackHistory: true,
          historyBeforeSceneGraph: sg,
          historyLabel: "ungroup",
        });
        if (ungrouped.unpackedNodeIds?.length) {
          updateSelection((s) => s.set(ungrouped.unpackedNodeIds));
        } else {
          updateSelection((s) => s.clear());
        }
        setShowTransformPanel(false);
        setContextMenu(null);
        hoverTransformerRef.current?.nodes([]);
        hoverTransformerRef.current?.getLayer()?.batchDraw();

        showMessage({
          type: "info",
          title: "Group dissolved",
          message: `Ungrouped "${selectedGroupIds[0].slice(0, 8)}…" — objects are now independent.`,
          duration: 2500,
          position: "bottom-center",
        });
        return;
      }

      if (currentSelection.length < 2) return;

      const grouped = groupSelectedNodes(sg, currentSelection);
      if (!grouped) return;

      e.preventDefault();
      pushSceneGraphUpdate(grouped.sceneGraph, {
        trackHistory: true,
        historyBeforeSceneGraph: sg,
        historyLabel: "group",
      });
      updateSelection((s) => s.set(grouped.newGroupId));
      setShowTransformPanel(false);
      setContextMenu(null);
      hoverTransformerRef.current?.nodes([]);
      hoverTransformerRef.current?.getLayer()?.batchDraw();

      showMessage({
        type: "success",
        title: "Grouped!",
        message: `${currentSelection.length} objects joined as "${grouped.newGroupId.slice(0, 8)}…"`,
        duration: 2500,
        position: "bottom-center",
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSlide, selection, showMessage, drawMode, textMode, setSceneGraph]);

  /************************************************************************************************************************/
  /*******************************            OBJECT RENDER UTILS                *******************************************/
  const groupIdVsParentMap = {};
  const getRootGroup = (groupID) => {
    let current = groupID;
    while (groupIdVsParentMap[current] != null) {
      current = groupIdVsParentMap[current];
    }
    return current;
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !transformerRef.current) return;
    if (isDragging) return;

    const nodes = selectedIds
      .map((id) => stage.findOne(`#${id}`))
      .filter((node) => node && !node.attrs.locked);

    transformerRef.current.nodes(nodes);
    transformerRef.current.getLayer()?.batchDraw();
  }, [selectionTick, isDragging]);

  const handleDragMove = (e, id, type = "node") => {
    // Compute snap offset before updating scene graph
    const node = e.target;
    if (enableSnapping && node && snapContextRef.current) {
      // Collect selected nodes for snapping
      const currentSelectedIds = selection.getNodeIds();
      const selectedNodes = currentSelectedIds
        .map((nodeId) => stageRef.current.findOne(`#${nodeId}`))
        .filter((n) => n);

      if (selectedNodes.length > 0) {
        // Prepare viewport info for grid target collection
        const stage = stageRef.current;
        const scale = stage.scaleX();
        const position = stage.position();
        const viewWidth = stage.width() / scale;
        const viewHeight = stage.height() / scale;
        const startX = -position.x / scale - viewWidth / 2;
        const startY = -position.y / scale - viewHeight / 2;
        const endX = startX + viewWidth * 2;
        const endY = startY + viewHeight * 2;

        // Build runtime snap config
        const runtimeConfig = {
          ...SNAP_CONFIG,
          enableGridSnap: enableSnapping && snapToGrid && showGrid,
          enableRulerSnap: enableSnapping && snapToRuler && showRuler,
          enableAlignmentSnap: enableSnapping && snapToGuidelines && showGuidelines,
          thresholdWorldPx: SNAP_CONFIG.THRESHOLD_SCREEN_PX / scale,
          snapCalcTimeBudgetMs: SNAP_CONFIG.SNAP_CALC_TIME_BUDGET_MS,
          gridConfig: (enableSnapping && snapToGrid && showGrid) ? {
            gridSize,
            canvasOffsetX: offsetX,
            canvasOffsetY: offsetY,
            viewport: { startX, startY, endX, endY },
          } : null,
          rulerConfig: (enableSnapping && snapToRuler && showRuler) ? {
            guides: guides,
          } : null,
          // Alignment positions computed via shared AlignmentUtils (same logic as AlignmentGuides rendering)
          alignmentPositions: (enableSnapping && snapToGuidelines && showGuidelines) ? (() => {
            const { canvasPositions, shapePositions } = collectAlignmentPositions(
              stage,
              Array.from(currentSelectedIds),
              shapes,
              canvaDimensionsRef?.current.width,
              canvaDimensionsRef?.current.height,
              offsetX,
              offsetY,
            );
            return [...canvasPositions, ...shapePositions];
          })() : null,
        };

        // Compute snap offset (pass stage for getClientRect-based bounds)
        const worldPos = { x: node.x(), y: node.y() };
        const snapResult = computeSnapOffset(
          selectedNodes,
          worldPos,
          activeSlide.sceneGraph,
          snapContextRef.current,
          runtimeConfig,
          stage
        );

        // Apply snap offset to all selected nodes
        if (snapResult.x !== 0 || snapResult.y !== 0) {
          selectedNodes.forEach((n) => {
            n.x(n.x() + snapResult.x);
            n.y(n.y() + snapResult.y);
          });
        }

        // Update active snap targets for visual feedback (only if changed)
        const newTargets = {
          x: snapResult.snappedTargetX,
          y: snapResult.snappedTargetY,
        };
        // Only update state if targets actually changed to prevent re-render loop
        if (newTargets.x?.id !== activeSnapTargets.x?.id ||
          newTargets.y?.id !== activeSnapTargets.y?.id) {
          setActiveSnapTargets(newTargets);
        }
      }
    }

    // Update dragging transformer position
    if (
      draggingTransformerRef.current &&
      isDragging &&
      selection.hasNode(id)
    ) {
      if (draggingTransformerRef.current && stageRef.current) {
        const currentSelectedIds = selection.getNodeIds();
        const selectedNodes = currentSelectedIds
          .map((nodeId) => stageRef.current.findOne(`#${nodeId}`))
          .filter((node) => node);

        if (selectedNodes.length > 0) {
          draggingTransformerRef.current.nodes(selectedNodes);
          draggingTransformerRef.current.getLayer().batchDraw();
        }
      }
    }

    let sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    selection.getNodeIds().forEach(nodeId => {
      const konvaNode = stageRef.current.findOne(`#${nodeId}`);
      if (!konvaNode) return;

      if (type === "group") {
        sceneGraph = updateGroupTransform(sceneGraph, nodeId, {
          x: konvaNode.x(),
          y: konvaNode.y()
        });
      } else {
        sceneGraph = updateNodeTransform(sceneGraph, nodeId, {
          x: konvaNode.x(),
          y: konvaNode.y()
        });
      }
    });
    dragChangedRef.current = true;
    pushSceneGraphUpdate(sceneGraph, { trackHistory: false });
  };

  const handleDragStart = (e, id) => {

    if (!selection.hasNode(id)) selection.set(id);
    setIsDragging(true);
    dragHistoryStartRef.current = cloneSceneGraphSnapshot(activeSlide?.sceneGraph);
    dragChangedRef.current = false;

    // NEW: Initialize snap context for this drag operation
    const node = e.target;
    if (node) {
      const selectedIds = Array.from(selection.getNodeIds());
      snapContextRef.current = createSnapContext(selectedIds, { x: node.x(), y: node.y() });
    }

    // Attach ALL selected nodes to dragging transformer
    if (draggingTransformerRef.current && stageRef.current) {
      const currentSelectedIds = selection.getNodeIds();
      const selectedNodes = currentSelectedIds
        .map((nodeId) => stageRef.current.findOne(`#${nodeId}`))
        .filter((node) => node);

      if (selectedNodes.length > 0) {
        draggingTransformerRef.current.nodes(selectedNodes);
        draggingTransformerRef.current.getLayer().batchDraw();
      }
    }
  };

  const handleDragEnd = () => {
    setIsDragging(false);

    // Clear snap context and visual feedback
    snapContextRef.current = null;
    setActiveSnapTargets({ x: null, y: null });

    hoverTransformerRef.current.nodes([]);
    hoverTransformerRef.current.getLayer().batchDraw();
    if (draggingTransformerRef.current) {
      draggingTransformerRef.current.nodes([]);
    }

    if (
      dragChangedRef.current &&
      dragHistoryStartRef.current &&
      latestSceneGraphRef.current
    ) {
      pushSceneGraphUpdate(latestSceneGraphRef.current, {
        trackHistory: true,
        historyBeforeSceneGraph: dragHistoryStartRef.current,
        historyLabel: "move",
      });
    }

    dragHistoryStartRef.current = null;
    dragChangedRef.current = false;
  };

  const handleTransformStart = () => {
    if (transformActiveRef.current) return;
    transformActiveRef.current = true;
    transformHistoryStartRef.current = cloneSceneGraphSnapshot(activeSlide?.sceneGraph);
    transformChangedRef.current = false;
  };

  const handleTransformEnd = () => {
    if (!transformActiveRef.current) return;
    transformActiveRef.current = false;

    if (
      transformChangedRef.current &&
      transformHistoryStartRef.current &&
      latestSceneGraphRef.current
    ) {
      let sceneGraph = latestSceneGraphRef.current;

      selection.getNodeIds().forEach(nodeId => {
        const konvaNode = stageRef.current.findOne(`#${nodeId}`);
        if (!konvaNode) return;

        const type = sceneGraph.nodes[nodeId]?.type;
        if (type === 'image' || type === 'img' || type === 'svg' || type === 'rect') {
          const newWidth = Math.max(5, konvaNode.width() * konvaNode.scaleX());
          const newHeight = Math.max(5, konvaNode.height() * konvaNode.scaleY());

          // Physically rewrite node memory so the Canvas keeps it natively baked after drag
          konvaNode.width(newWidth);
          konvaNode.height(newHeight);
          konvaNode.scaleX(1);
          konvaNode.scaleY(1);

          sceneGraph = updateNodeProperties(sceneGraph, nodeId, {
            width: newWidth,
            height: newHeight
          });

          sceneGraph = updateNodeTransform(sceneGraph, nodeId, {
            x: konvaNode.x(),
            y: konvaNode.y(),
            rotation: konvaNode.rotation(),
            scaleX: 1,
            scaleY: 1
          });
        }
      });

      pushSceneGraphUpdate(sceneGraph, {
        trackHistory: true,
        historyBeforeSceneGraph: transformHistoryStartRef.current,
        historyLabel: "transform",
      });
    }

    transformHistoryStartRef.current = null;
    transformChangedRef.current = false;
  };

  const handleTransform = (e, id, type = "node") => {
    let sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;

    selection.getNodeIds().forEach(nodeId => {
      const konvaNode = stageRef.current.findOne(`#${nodeId}`);
      if (!konvaNode) return;
      if (type === "group") {
        sceneGraph = updateGroupTransform(sceneGraph, nodeId, {
          x: konvaNode.x(),
          y: konvaNode.y(),
          rotation: konvaNode.rotation(),
          scaleX: konvaNode.scaleX(),
          scaleY: konvaNode.scaleY()
        });
      } else {
        sceneGraph = updateNodeTransform(sceneGraph, nodeId, {
          x: konvaNode.x(),
          y: konvaNode.y(),
          rotation: konvaNode.rotation(),
          scaleX: konvaNode.scaleX(),
          scaleY: konvaNode.scaleY()
        });
      }
    });
    transformChangedRef.current = true;
    pushSceneGraphUpdate(sceneGraph, { trackHistory: false });
  };

  // Render a single shape
  const renderShape = (shape, parentGroupId = null) => {
    // console.log("rendering shape", shape.id, "in group", parentGroupId);
    const { name, fill, ...shapeWithoutFill } = shape;

    const commonProps = {
      id: shape.id,
      name: "selectable",
      objectName: name,
      ...shapeWithoutFill,
      ...(typeof fill === "string" && { fill }),
      draggable: !shape.locked && !parentGroupId, // Only draggable if not in a group
      shadowForStrokeEnabled: false,

      onDragStart: (e) => !parentGroupId && handleDragStart(e, shape.id),
      onDragMove: (e) => !parentGroupId && handleDragMove(e, shape.id),
      onDragEnd: () => !parentGroupId && handleDragEnd(),

      onTransformStart: () => handleTransformStart(),
      onTransform: (e) => handleTransform(e, shape.id),
      onTransformEnd: () => handleTransformEnd(),
      onClick: (e) => {
        const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
        updateSelection((s) => {
          if (!isMulti) {
            if (parentGroupId != null) {
              s.set(getRootGroup(parentGroupId));
            } else {
              s.set(shape.id);
            }
          } else {
            s.toggle(targetId);
          }
        });
        setSelectionTick(t => t + 1);
        hoverTransformerRef.current.nodes([]);
      },

      onMouseEnter: (e) => {
        setHoveredId(shape.id);
        document.body.style.cursor = shape.locked ? "not-allowed" : "move";
        const node = e.target;
        if (parentGroupId != null && ((selectedIds != null && !selectedIds.includes(getRootGroup(parentGroupId))) || selectedIds.length > 1)) {
          const selectedNodes = stageRef.current.findOne(`#${getRootGroup(parentGroupId)}`);
          hoverTransformerRef.current.nodes([selectedNodes]);
          hoverTransformerRef.current.getLayer().batchDraw();
          setHoveredGroupId(selectedNodes);
        } else if (
          parentGroupId == null &&
          (selectedIds == null ||
            selectedIds.length == 0 ||
            (selectedIds.length == 1 && !selectedIds.includes(shape.id)) ||
            selectedIds.length > 1)
        ) {
          hoverTransformerRef.current.nodes([node]);
          hoverTransformerRef.current.getLayer().batchDraw();
        }
      },

      onMouseLeave: () => {
        setHoveredId(null);
        setHoveredGroupId(null);
        document.body.style.cursor = "default";
        hoverTransformerRef.current.nodes([]);
        hoverTransformerRef.current.getLayer().batchDraw();
      },

      onContextMenu: (e) => {
        e.evt.preventDefault();
        updateSelection((s) => {
          if (parentGroupId != null) {
            s.set(getRootGroup(parentGroupId));
          } else {
            s.set(shape.id);
          }
        });
        setContextMenu({ x: e.evt.clientX, y: e.evt.clientY });
      },
    };
    return KonvaShapeRenderer.render(shape, commonProps);
  };

  useEffect(() => {
    // Force transformer UI sync when properties continuously stream from headers
    if (transformerRef.current) {
      transformerRef.current.getLayer()?.batchDraw();
    }
  }, [selectedIds.join(","), activeSlide?.sceneGraph]);

  // Render a group with its children
  const renderGroup = (groupNode, parent = null) => {
    const groupTransform = groupNode.transform;

    return (
      <Group
        key={groupNode.id}
        id={groupNode.id}
        name="group"
        type="group"
        x={groupTransform.x}
        y={groupTransform.y}
        rotation={groupTransform.rotation || 0}
        scaleX={groupTransform.scaleX || 1}
        scaleY={groupTransform.scaleY || 1}
        draggable={!groupNode.properties?.locked && !parent} // Only draggable if not locked and not nested
        onDragStart={(e) => handleDragStart(e, groupNode.id)}
        onDragEnd={handleDragEnd}
        onDragMove={(e) => handleDragMove(e, groupNode.id, "group")}
        onTransformStart={handleTransformStart}
        onTransform={(e) => handleTransform(e, groupNode.id, "group")}
        onTransformEnd={handleTransformEnd}
      >
        {groupNode.children.map((child) => {
          if (child.type === 'group') {
            groupIdVsParentMap[child.id] = groupNode.id;
            return renderGroup(child, groupNode.id);
          } else {
            return renderShape(child.shape, groupNode.id);
          }
        })}
      </Group>
    );
  };

  // Render the entire scene
  const renderScene = () => {
    return renderTree.map((item) => {
      if (item.type === 'group') {
        groupIdVsParentMap[item.id] = null; // Top-level groups have no parent
        return renderGroup(item);
      } else {
        return renderShape(item.shape);
      }
    });
  };

  /************************************************************************************************************************/
  /*******************************              OBJECT EDIT UTILS                *******************************************/

  if (!renderTree) {
    return <div style={{ color: "red" }}>Canvas error: missing sceneGraph data</div>;
  }

  // For context menu and transform panel, we need to get the flat list of shapes
  const getAllShapes = (tree) => {
    const shapes = [];
    tree.forEach(item => {
      if (item.type === 'group') {
        const collectFromGroup = (group) => {
          group.children.forEach(child => {
            if (child.type === 'group') {
              collectFromGroup(child);
            } else {
              shapes.push(child.shape);
            }
          });
        };
        collectFromGroup(item);
      } else {
        shapes.push(item.shape);
      }
    });
    return shapes;
  };

  const shapes = getAllShapes(renderTree);
  const selectedShape = selectedIds.length === 1 ? shapes.find((s) => s.id === selectedIds[0]) : null;

  const clampToViewport = (pos, panelWidth = 320, panelHeight = 260) => {
    const padding = 8;
    return {
      x: Math.max(panelWidth / 2 + padding, Math.min(viewport.w - panelWidth / 2 - padding, pos.x)),
      y: Math.max(padding, Math.min(viewport.h - panelHeight - padding, pos.y)),
    };
  };

  useEffect(() => {
    const stage = stageRef.current;
    const transformer = transformerRef.current;
    const container = containerRef.current;

    if (!stage || !transformer || !container || selection.isEmpty() || isDragging) {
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

    if (pendingTransformPanelRef.current) {
      pendingTransformPanelRef.current = false;
      frozenTransformPosRef.current = clampToViewport(pos);
      setShowTransformPanel(true);
    }
  }, [selectionTick, zoom, stagePosition, transformPanelTick, selectedIds.join(","), isDragging]);

  const handleUpdateShape = (updates) => {
    // Support multi-selection: apply property updates to all movable selected ids
    const sg = activeSlide.sceneGraph;
    if (!sg) return;

    const beforeSceneGraph = sg;

    // Determine target node ids: if multiple selected, apply to movable top-level nodes
    const targetIds = selectedIds.length > 1
      ? getMovableSelectionIds(sg, selectedIds).filter((id) => !sg.nodes[id]?.properties?.locked)
      : (selectedShape ? [selectedShape.id] : []);

    if (!targetIds.length) return;

    let nextSceneGraph = sg;

    targetIds.forEach(id => {
      const node = stageRef.current.findOne('#' + id);
      const isGroup = nextSceneGraph.nodes[id].type === "group";
      if (!node && !isGroup) return;

      let transformUpdates = {};
      let propUpdates = {};

      // Calculate in-place rotation/scale 
      const inPlace = node ? getTransformInPlaceUpdates(node, updates) : updates;

      for (const [k, v] of Object.entries(inPlace)) {
        if (["x", "y", "rotation", "scaleX", "scaleY"].includes(k)) {
          transformUpdates[k] = v;
        } else {
          propUpdates[k] = v;
        }
      }

      if (Object.keys(transformUpdates).length > 0) {
        if (isGroup) {
          nextSceneGraph = updateGroupTransform(nextSceneGraph, id, transformUpdates);
        } else {
          nextSceneGraph = updateNodeTransform(nextSceneGraph, id, transformUpdates);
        }
      }

      if (Object.keys(propUpdates).length > 0) {
        nextSceneGraph = updateNodeProperties(nextSceneGraph, id, propUpdates);
      }
    });

    pushSceneGraphUpdate(nextSceneGraph, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: "update-properties",
    });
  };

  const handleArrange = (type) => {
    const sg = activeSlide.sceneGraph;
    const targetIds = selectedIds.length > 1 ? getMovableSelectionIds(sg, selectedIds) : [selectedShape ? (getTopLevelGroup(sg, selectedShape.id) || selectedShape.id) : null];
    if (!targetIds || !targetIds.length) return;

    let next = sg;
    // For multi-select, we perform arrange for each targetId in order
    targetIds.forEach((tid) => {
      if (!tid) return;
      next = arrangeNode(next, tid, type);
    });

    pushSceneGraphUpdate(next, {
      trackHistory: true,
      historyBeforeSceneGraph: sg,
      historyLabel: "arrange",
    });
  };

  const handleFlip = (dir) => {
    const sg = activeSlide.sceneGraph;
    if (!sg) return;

    const targetIds = selectedIds.length > 1 ? getMovableSelectionIds(sg, selectedIds) : (selectedShape ? [selectedShape.id] : []);
    if (!targetIds.length) return;

    let next = sg;
    targetIds.forEach((id) => {
      const node = next.nodes[id];
      if (!node) return;

      if (node.type === 'arrow' || node.type === 'line') {
        // arrow/line flipping is handled at properties.points
        const points = node.properties?.points || [0, 0, 100, 100];
        const newPoints = flipArrowPoints(points, dir);
        next = updateNodeProperties(next, id, { points: newPoints });
      } else if (node.type !== 'circle') {
        const konvaNode = stageRef.current.findOne('#' + id);
        const oldSx = konvaNode ? konvaNode.scaleX() : (node.transform?.scaleX || 1);
        const oldSy = konvaNode ? konvaNode.scaleY() : (node.transform?.scaleY || 1);

        const sx = oldSx * (dir === 'horizontal' ? -1 : 1);
        const sy = oldSy * (dir === 'vertical' ? -1 : 1);

        const inPlace = konvaNode ? getTransformInPlaceUpdates(konvaNode, { scaleX: sx, scaleY: sy }) : { scaleX: sx, scaleY: sy };
        next = updateNodeTransform(next, id, inPlace);
      }
    });

    pushSceneGraphUpdate(next, {
      trackHistory: true,
      historyBeforeSceneGraph: sg,
      historyLabel: "flip",
    });
  };

  const flipArrowPoints = (points, dir) => {
    if (!Array.isArray(points) || points.length === 0) return points;
    const xs = points.filter((_, i) => i % 2 === 0);
    const ys = points.filter((_, i) => i % 2 === 1);

    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;

    return points.map((p, i) => {
      if (dir === "horizontal" && i % 2 === 0) return cx - (p - cx);
      if (dir === "vertical" && i % 2 === 1) return cy - (p - cy);
      return p;
    });
  };

  const updateLock = (predicate, locked) => {
    const beforeSceneGraph = activeSlide.sceneGraph;
    let sceneGraph = activeSlide.sceneGraph;
    shapes.forEach(shape => {
      if (predicate(shape)) {
        sceneGraph = updateNodeProperties(sceneGraph, shape.id, { locked });
      }
    });
    pushSceneGraphUpdate(sceneGraph, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: "lock-toggle",
    });
  };

  const handleAction = (action) => {
    if (!selectedShape && action !== "lockAll" && action !== "unlockAll") return;

    switch (action) {
      case "editPanel":
        setContextMenu(null);
        setShowEditorPanel(true);
        break;
      case "ai":
        showMessage({ type: "info", message: `AI Assistant is coming soon!`, duration: 2000, position: "bottom-center" });
        break;
      case "favorite": {
        if (selectedShape) {
          if (addFavorite(selectedShape)) {
            showMessage({ type: "success", message: `Added to Favorites`, duration: 2000, position: "bottom-center" });
          }
        } else if (selectedIds.length > 0) {
          let added = 0;
          selectedIds.forEach(id => {
            const node = activeSlide.sceneGraph.nodes[id];
            if (node && addFavorite(node)) {
              added++;
            }
          });
          if (added > 0) {
            showMessage({ type: "success", message: `Added ${added} item(s) to Favorites`, duration: 2000, position: "bottom-center" });
          }
        }
        break;
      }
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
        {
          const beforeSceneGraph = activeSlide.sceneGraph;
          let sceneGraph = activeSlide.sceneGraph;
          shapes.forEach((shape) => {
            sceneGraph = updateNodeProperties(sceneGraph, shape.id, {
              locked: shape.id !== selectedShape.id,
            });
          });
          pushSceneGraphUpdate(sceneGraph, {
            trackHistory: true,
            historyBeforeSceneGraph: beforeSceneGraph,
            historyLabel: "lock-toggle",
          });
        }
        break;
      case "lockSelected":
        updateLock((s) => selectedIds.includes(s.id), true);
        break;
      case "unlockSelected":
        updateLock((s) => selectedIds.includes(s.id), false);
        break;
      case "delete": {
        const sg = activeSlide.sceneGraph;
        if (selectedIds.length > 0) {
          let updatedSg = sg;
          selectedIds.forEach((id) => {
            updatedSg = removeNodeFromSceneGraph(updatedSg, id);
          });
          pushSceneGraphUpdate(updatedSg, {
            trackHistory: true,
            historyBeforeSceneGraph: sg,
            historyLabel: "delete-objects",
          });
          updateSelection(s => s.clear());
        }
        else if (selectedShape) {
          const groupId = getTopLevelGroup(sg, selectedShape.id);
          const nodeToDelete = groupId || selectedShape.id;
          let updatedSg = removeNodeFromSceneGraph(sg, nodeToDelete);
          const groupNode = updatedSg.nodes[groupId];
          if (groupNode && groupNode.children && groupNode.children.length === 0) {
            updatedSg = removeNodeFromSceneGraph(updatedSg, groupId);
          }
          pushSceneGraphUpdate(updatedSg, {
            trackHistory: true,
            historyBeforeSceneGraph: sg,
            historyLabel: "delete-object",
          });
          updateSelection(s => s.clear());
        }
        break;
      }
      case "transform":
        pendingTransformPanelRef.current = true;
        transformerRef.current?.getLayer()?.batchDraw();
        setTransformPanelTick((t) => t + 1);
        break;
      case "duplicate": {
        const sg = activeSlide.sceneGraph;
        if (!sg) return;
        const targetIds = selectedIds.length > 0 ? getMovableSelectionIds(sg, selectedIds) : (selectedShape ? [selectedShape.id] : []);
        if (!targetIds.length) return;

        let next = sg;
        const newSelectedIds = [];
        targetIds.forEach(id => {
          const node = next.nodes[id];
          if (!node || node.properties?.locked) return;
          const newId = `${node.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          newSelectedIds.push(newId);
          const cloned = {
            ...node.properties,
            id: newId,
            type: node.type,
            x: (node.transform?.x ?? node.properties?.x ?? 0) + 20,
            y: (node.transform?.y ?? node.properties?.y ?? 0) + 20,
            rotation: node.transform?.rotation ?? node.properties?.rotation ?? 0,
            scaleX: node.transform?.scaleX ?? node.properties?.scaleX ?? 1,
            scaleY: node.transform?.scaleY ?? node.properties?.scaleY ?? 1,
          };
          next = addNodeToSceneGraph(next, cloned);
        });

        pushSceneGraphUpdate(next, { historyLabel: "duplicate" });
        if (newSelectedIds.length) {
          // Defer selection update so new nodes are rendered first
          requestAnimationFrame(() => {
            updateSelection(s => s.set(newSelectedIds));
          });
        }
        break;
      }
      case "copy": {
        const sg = activeSlide.sceneGraph;
        if (!sg) return;
        const targetIds = selectedIds.length > 0 ? getMovableSelectionIds(sg, selectedIds) : (selectedShape ? [selectedShape.id] : []);
        if (!targetIds.length) return;

        shapeClipboard = targetIds.map(id => {
          const node = sg.nodes[id];
          return {
            ...node.properties,
            type: node.type,
            x: node.properties?.x ?? 0,
            y: node.properties?.y ?? 0,
            rotation: node.properties?.rotation ?? 0,
            scaleX: node.properties?.scaleX ?? 1,
            scaleY: node.properties?.scaleY ?? 1,
          };
        });
        showMessage({ type: "info", message: `Copied ${shapeClipboard.length} item(s)`, duration: 2000, position: "bottom-center" });
        break;
      }
      case "cut": {
        const sg = activeSlide.sceneGraph;
        if (!sg) return;
        const targetIds = selectedIds.length > 0 ? getMovableSelectionIds(sg, selectedIds) : (selectedShape ? [selectedShape.id] : []);
        if (!targetIds.length) return;

        shapeClipboard = targetIds.map(id => {
          const node = sg.nodes[id];
          return {
            ...node.properties,
            type: node.type,
            x: node.properties?.x ?? 0,
            y: node.properties?.y ?? 0,
            rotation: node.properties?.rotation ?? 0,
            scaleX: node.properties?.scaleX ?? 1,
            scaleY: node.properties?.scaleY ?? 1,
          };
        });

        let updatedSg = sg;
        targetIds.forEach(id => {
          updatedSg = removeNodeFromSceneGraph(updatedSg, id);
        });

        pushSceneGraphUpdate(updatedSg, { historyLabel: "cut", historyBeforeSceneGraph: sg, trackHistory: true });
        updateSelection(s => s.clear());
        showMessage({ type: "info", message: `Cut ${shapeClipboard.length} item(s)`, duration: 2000, position: "bottom-center" });
        break;
      }
      case "paste": {
        if (!shapeClipboard || !shapeClipboard.length) {
          showMessage({ type: "warning", message: "Clipboard is empty", duration: 2000, position: "bottom-center" });
          return;
        }
        const sg = activeSlide.sceneGraph;
        if (!sg) return;

        let next = sg;
        const newSelectedIds = [];
        shapeClipboard.forEach(item => {
          const newId = `${item.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          newSelectedIds.push(newId);
          const cloned = {
            ...item,
            id: newId,
            x: item.x + 20,
            y: item.y + 20,
          };
          next = addNodeToSceneGraph(next, cloned);
          // Shift clipboard location for next time user hits Paste
          item.x += 20;
          item.y += 20;
        });

        pushSceneGraphUpdate(next, { historyLabel: "paste", historyBeforeSceneGraph: sg, trackHistory: true });
        updateSelection(s => s.set(newSelectedIds));
        break;
      }
      case "selectAll": {
        const sg = activeSlide?.sceneGraph;
        if (!sg) return;
        // Select all non-root, non-locked nodes
        const allIds = Object.keys(sg.nodes).filter(id => {
          const node = sg.nodes[id];
          return node && node.type !== 'root' && node.type !== 'group' && !node.properties?.locked;
        });
        if (allIds.length > 0) {
          updateSelection(s => s.set(allIds));
          setSelectionTick(t => t + 1);
          showMessage({ type: "info", message: `Selected ${allIds.length} item(s)`, duration: 2000, position: "bottom-center" });
        }
        break;
      }
      case "selectSameType": {
        const sg = activeSlide?.sceneGraph;
        if (!sg || !selectedShape) return;
        const targetType = selectedShape.type;
        // Select all nodes of the same type that are not locked
        const sameTypeIds = Object.keys(sg.nodes).filter(id => {
          const node = sg.nodes[id];
          return node && node.type === targetType && !node.properties?.locked;
        });
        if (sameTypeIds.length > 0) {
          updateSelection(s => s.set(sameTypeIds));
          setSelectionTick(t => t + 1);
          showMessage({ type: "info", message: `Selected ${sameTypeIds.length} ${targetType}(s)`, duration: 2000, position: "bottom-center" });
        }
        break;
      }
      default:
        // Handle Alignments
        if (action.startsWith('align-')) {
          const alignType = action.split('-')[1];
          const sg = activeSlide.sceneGraph;
          const targetIds = selectedIds.length > 0 ? getMovableSelectionIds(sg, selectedIds) : (selectedShape ? [selectedShape.id] : []);

          if (!targetIds.length || !transformerRef.current) return;

          const box = transformerRef.current.getClientRect();
          let referenceBounds = { minX: box.x, minY: box.y, maxX: box.x + box.width, maxY: box.y + box.height };

          let nextSg = sg;

          if (selectedIds.length === 1 && (sg.nodes[selectedIds[0]]?.type === 'image' || sg.nodes[selectedIds[0]]?.type === 'img')) {
            let alignUpdates = {};
            switch (alignType) {
              case 'left': alignUpdates.imageAlign = 'left'; break;
              case 'right': alignUpdates.imageAlign = 'right'; break;
              case 'center': alignUpdates.imageAlign = 'center'; break;
              case 'top': alignUpdates.imageVAlign = 'top'; break;
              case 'bottom': alignUpdates.imageVAlign = 'bottom'; break;
              case 'middle': alignUpdates.imageVAlign = 'middle'; break;
            }
            nextSg = updateNodeProperties(nextSg, selectedIds[0], alignUpdates);
          } else {
            targetIds.forEach(id => {
              const node = nextSg.nodes[id];
              if (!node) return;

              // Konva nodes use center-based origins conceptually, but x/y often represent top-left based on offset caching. 
              // We use simple delta calculations based on the node's current absolute position vs the group bounding box.
      const nodeBox = stageRef.current.findOne('#' + id)?.getClientRect() || { x: node.transform?.x || 0, y: node.transform?.y || 0, width: node.width || 0, height: node.height || 0 };

              let dx = 0;
              let dy = 0;

              if (alignType === 'left') dx = referenceBounds.minX - nodeBox.x;
              if (alignType === 'right') dx = referenceBounds.maxX - (nodeBox.x + nodeBox.width);
              if (alignType === 'center') dx = (referenceBounds.minX + referenceBounds.maxX) / 2 - (nodeBox.x + nodeBox.width / 2);
              if (alignType === 'top') dy = referenceBounds.minY - nodeBox.y;
              if (alignType === 'bottom') dy = referenceBounds.maxY - (nodeBox.y + nodeBox.height);
              if (alignType === 'middle') dy = (referenceBounds.minY + referenceBounds.maxY) / 2 - (nodeBox.y + nodeBox.height / 2);

              if (dx !== 0 || dy !== 0) {
                nextSg = updateNodeTransform(nextSg, id, {
                  x: (node.transform?.x || 0) + dx / scaleRef.current,
                  y: (node.transform?.y || 0) + dy / scaleRef.current
                });
              }
            });
          }

          pushSceneGraphUpdate(nextSg, {
            trackHistory: true,
            historyBeforeSceneGraph: sg,
            historyLabel: `align-${alignType}`,
          });
        } else {
          console.log(action);
        }
    }
  };

  /************************************************************************************************************************/

  const cameraKey = `${stagePosition.x},${stagePosition.y},${scaleRef.current}`;

  const handleDrop = async (e) => {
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

      // Pre-parse SVG layers if dragged from panel
      if (shape.type === 'image' && shape.url?.endsWith('.svg') && !shape.layers) {
         try {
             const response = await fetch(shape.url);
             const svgText = await response.text();
             const { extractSVGLayers } = await import('../utils/svgColors.js');
             const layers = extractSVGLayers(svgText);
             
             if (layers && layers.length > 0) {
                 shape.layers = layers;
                 shape.colorOverrides = {};
                 shape.svgSource = svgText;
             }
         } catch(err) {
             console.error("Failed to parse dragged SVG", err);
         }
      }

      const beforeSceneGraph = activeSlide.sceneGraph;
      const nextSceneGraph = addNodeToSceneGraph(beforeSceneGraph, shape);
      pushSceneGraphUpdate(nextSceneGraph, {
        trackHistory: true,
        historyBeforeSceneGraph: beforeSceneGraph,
        historyLabel: "add-object",
      });

      // Dispatch canvas-mousedown event to close the Icons/Templates panel after successful drop
      window.dispatchEvent(new CustomEvent('canvas-mousedown'));
    } catch (err) {
      console.error("Failed to drop shape", err);
    }
  };

  const handleUpdateTransform = (nodeId, updates) => {
    if (!activeSlide?.sceneGraph) return;
    const node = stageRef.current.findOne('#' + nodeId);
    const inPlace = node ? getTransformInPlaceUpdates(node, updates) : updates;

    pushSceneGraphUpdate(updateNodeTransform(activeSlide.sceneGraph, nodeId, inPlace), { historyLabel: "transform" });
  };

  const handleUpdateProperties = (nodeId, updates) => {
    if (!activeSlide?.sceneGraph) return;
    pushSceneGraphUpdate(updateNodeProperties(activeSlide.sceneGraph, nodeId, updates), { historyLabel: "properties" });
  };

  const handleDuplicate = (nodeId) => {
    const sceneGraph = activeSlide?.sceneGraph;
    if (!sceneGraph) return;
    const node = sceneGraph.nodes[nodeId];
    if (!node) return;
    const newId = `${node.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const cloned = {
      ...node.properties,
      id: newId,
      type: node.type,
      x: (node.transform?.x ?? 0) + 20,
      y: (node.transform?.y ?? 0) + 20,
      rotation: node.transform?.rotation ?? 0,
      scaleX: node.transform?.scaleX ?? 1,
      scaleY: node.transform?.scaleY ?? 1,
    };
    pushSceneGraphUpdate(addNodeToSceneGraph(sceneGraph, cloned), { historyLabel: "duplicate" });
    // Defer selection update so the new node is rendered first
    requestAnimationFrame(() => {
      updateSelection(s => s.set([newId]));
    });
  };

  const handleDelete = (nodeId) => {
    if (!activeSlide?.sceneGraph) return;
    pushSceneGraphUpdate(deleteNodes(activeSlide.sceneGraph, [nodeId]), { historyLabel: "delete" });
    updateSelection(s => s.clear());
  };

  const handleEditorArrange = (nodeId, operation) => {
    if (!activeSlide?.sceneGraph) return;
    pushSceneGraphUpdate(arrangeNode(activeSlide.sceneGraph, nodeId, operation), { historyLabel: "arrange" });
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

      {resizeTooltip && <ResizeTooltip data={resizeTooltip} containerRef={containerRef} />}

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
        style={{ cursor: textMode ? 'text' : drawMode === 'pencil' ? 'crosshair' : drawMode === 'brush' ? 'cell' : undefined }}
        style={{ cursor: textMode ? 'text' : drawMode === 'pencil' ? 'crosshair' : drawMode === 'brush' ? 'cell' : undefined }}
      >
        <Layer>
          <Rect
            x={offsetX}
            y={offsetY}
            width={canvaDimensionsRef?.current.width}
            height={canvaDimensionsRef?.current.height}
            fill={canvaColour}
            ref={canvaRef}
            onTransformEnd={handleCanvasTransformEnd}
            onTransformStart={handleCanvasTransformStart}
            onTransform={handleCanvasTransform}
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
            borderStroke={CANVAS_BORDER_GREEN}
            borderStrokeWidth={1}
            borderStrokeOpacity={0.8}
            borderDash={activeTransformerRef.current != null ? [4, 4] : null}
            anchorFill={ANCHOR_GREEN}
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
              } else if (anchor.hasName("top-right")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(0);
                anchor.offsetY(5);
              } else if (anchor.hasName("bottom-left")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(5);
                anchor.offsetY(21);
              } else if (anchor.hasName("bottom-right")) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(0);
                anchor.offsetY(21);
              }
            }}
          />
          <Transformer
            ref={canvaTransformerLRef}
            listening={false}
            rotateEnabled={false}
            enabledAnchors={["top-left", "top-right", "bottom-left", "bottom-right"]}
            borderEnabled={false}
            anchorFill={ANCHOR_GREEN}
            anchorCornerRadius={1}
            anchorStroke="transparent"
            flipEnabled={false}
            anchorStyleFunc={(anchor) => {
              if (anchor.hasName("top-left")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(5);
                anchor.offsetY(5);
              } else if (anchor.hasName("top-right")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(21);
                anchor.offsetY(5);
              } else if (anchor.hasName("bottom-left")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(5);
                anchor.offsetY(0);
              } else if (anchor.hasName("bottom-right")) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(21);
                anchor.offsetY(0);
              }
            }}
          />
        </Layer>

        <Layer listening={!isCanvasSizeEditing}>
          {renderScene()}
          <Transformer
            ref={transformerRef}
            visible={!isDragging}
            rotateEnabled={selectedShape?.type !== 'circle'}
            rotationSnaps={[0, 90, 180, 270, 360, -90, -180, -270, -360]}
            rotationSnapTolerance={5}
            rotateAnchorCursor={ROTATE_CURSOR}
            borderStroke={selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY}
            borderStrokeWidth={1.5}
            borderStrokeOpacity={0.9}
            padding={5}
            anchorSize={7}
            anchorFill={selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY}
            anchorStroke={ANCHOR_WHITE}
            anchorStrokeWidth={1}
            anchorCornerRadius={4}
            innerStroke={INNER_STROKE_WHITE}
            rotateAnchorOffset={18}
            rotateAnchorStroke={selectedGroupId ? TRANSFORMER_GROUP_DARK : ANCHOR_GREEN}
            rotateAnchorFill={selectedGroupId ? TRANSFORMER_GROUP_DARK : ANCHOR_GREEN}
            anchorStyleFunc={(anchor) => {
              if (anchor.hasName("top-center") || anchor.hasName("bottom-center")) {
                anchor.width(16);
                anchor.height(4);
                anchor.offsetX(8);
                anchor.offsetY(2);
                anchor.fill(ANCHOR_WHITE);
                anchor.stroke(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.strokeWidth(1);
                anchor.cornerRadius(2);
              }

              if (anchor.hasName("middle-left") || anchor.hasName("middle-right")) {
                anchor.width(4);
                anchor.height(16);
                anchor.offsetX(2);
                anchor.offsetY(8);
                anchor.fill(ANCHOR_WHITE);
                anchor.stroke(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.strokeWidth(1);
                anchor.cornerRadius(2);
              }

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
                anchor.fill(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.stroke(ANCHOR_WHITE);
                anchor.strokeWidth(1);
                anchor.cornerRadius(3.5);
              }
            }}
          />
          <Transformer
            ref={draggingTransformerRef}
            visible={isDragging}
            rotateEnabled={false}
            enabledAnchors={[]}
            borderEnabled={true}
            borderStroke={TRANSFORMER_ACCENT}
            borderStrokeWidth={2}
            borderStrokeOpacity={0.7}
            borderDash={[]}
            padding={5}
            listening={false}
          />
          <Transformer
            ref={hoverTransformerRef}
            rotateEnabled={false}
            enabledAnchors={[]}
            borderEnabled={true}
            borderStroke={hoveredGroupId ? TRANSFORMER_GROUP : TRANSFORMER_ACCENT}
            borderStrokeWidth={1.5}
            borderStrokeOpacity={0.9}
            borderDash={[]}
            padding={5}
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
            fill={SELECTION_FILL}
            stroke={SELECTION_STROKE}
            visible={false}
          />
        </Layer>

        {/* Freehand drawing Layer */}
        <Layer ref={freehandLayerRef} listening={false}>
          <Line
            ref={freehandLineRef}
            points={[]}
            stroke="#232323"
            strokeWidth={3}
            tension={0.4}
            lineCap="round"
            lineJoin="round"
            visible={false}
          />
        </Layer>

        {/* Crop UI Layer */}
        {cropMode && cropMode.shape && (
          <Layer>
            <CropUI
              ref={cropUIRef}
              shape={cropMode.shape}
              stageRef={stageRef}
              onApply={(result) => {
                if (result) {
                  handleUpdateShape({
                    crop: result.crop,
                    x: result.x,
                    y: result.y,
                    width: result.width,
                    height: result.height
                  });
                }
                setCropMode(null);
              }}
            />
          </Layer>
        )}
      </Stage>

      {/* Draw mode toolbar */}
      {(drawMode === 'pencil' || drawMode === 'brush') && (
        <div className="fixed z-50 flex items-center gap-2 bg-white/90 backdrop-blur rounded-xl shadow-lg px-3 py-2"
          style={{ left: '50%', bottom: '24px', transform: 'translateX(-50%)' }}>
          <span className="text-xs text-gray-700 font-medium">{drawMode === 'pencil' ? '✏️ Pencil' : '🖌️ Brush'} Mode</span>
          <span className="text-xs text-gray-400">Press <kbd className="bg-gray-100 px-1 rounded text-xs">Esc</kbd> to exit</span>
          <button className="ml-2 px-3 py-1 bg-gray-100 text-gray-600 text-xs rounded hover:bg-gray-200 transition"
            onClick={() => setDrawMode('select')}>Exit</button>
        </div>
      )}

      {/* Text mode — bottom banner */}
      {textMode && !textInput && (
        <div className="fixed z-50 flex items-center gap-2 bg-indigo-50 border border-indigo-200 rounded-xl shadow-lg px-4 py-2"
          style={{ left: '50%', bottom: '24px', transform: 'translateX(-50%)' }}>
          <span className="text-base">🖊️</span>
          <span className="text-xs text-indigo-700 font-medium">Text Mode — Click anywhere on the canvas to add text</span>
          <span className="text-xs text-indigo-400">Press <kbd className="bg-indigo-100 px-1 rounded text-xs">Esc</kbd> to exit</span>
          <button className="ml-2 px-3 py-1 bg-indigo-100 text-indigo-600 text-xs rounded hover:bg-indigo-200 transition"
            onClick={() => { setTextMode(false); setTextInput(null); setTextValue(''); window.dispatchEvent(new CustomEvent('set-text-mode', { detail: { active: false } })); }}>
            Exit
          </button>
        </div>
      )}

      {/* Floating text input overlay — appears where user clicked */}
      {textInput && (
        <div className="fixed z-[9999]" style={{ left: textInput.screenX, top: textInput.screenY }}>
          <div className="bg-white rounded-xl shadow-2xl border-2 border-indigo-400 overflow-hidden"
            style={{ minWidth: 220 }}>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 border-b border-indigo-200">
              <span className="text-xs text-indigo-500 font-medium">🖊️ Text</span>
              <span className="text-[10px] text-indigo-300 ml-auto">Ctrl+Enter to add · Esc to cancel</span>
            </div>
            <textarea
              ref={textareaRef}
              value={textValue}
              onChange={e => setTextValue(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setTextInput(null);
                  setTextValue('');
                  return;
                }
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  commitTextInput();
                }
              }}
              placeholder="Type your text here..."
              rows={3}
              className="w-full px-3 py-2 text-gray-800 focus:outline-none resize-y"
              style={{ fontSize: 16, fontFamily: 'Arial, sans-serif', minHeight: 72, maxHeight: 300 }}
              autoFocus
            />
            <div className="flex gap-2 px-3 py-2 bg-gray-50 border-t border-gray-100">
              <button
                className="flex-1 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 transition shadow"
                onMouseDown={e => { e.preventDefault(); commitTextInput(); }}
              >✓ Add Text</button>
              <button
                className="px-3 py-1.5 bg-gray-100 text-gray-500 text-xs rounded-lg hover:bg-gray-200 transition"
                onMouseDown={e => { e.preventDefault(); setTextInput(null); setTextValue(''); }}
              >✕</button>
            </div>
          </div>
        </div>
      )}

      {/* Crop mode controls */}
      {cropMode && (
        <div className="fixed z-50 flex gap-2 bg-white rounded-lg shadow-lg p-2"
          style={{ left: '50%', bottom: '80px', transform: 'translateX(-50%)' }}>
          <button className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors"
            onClick={() => { cropUIRef.current?.applyCrop?.(); }}>
            Apply Crop
          </button>
          <button className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors"
            onClick={() => setCropMode(null)}>
            Cancel
          </button>
        </div>
      )}

      {contextMenu && selectedShape && (
        <ShapeContextMenu
          position={contextMenu}
          onClose={() => setContextMenu(null)}
          selectedShape={selectedShape}
          onUpdateShape={handleUpdateShape}
          onArrange={handleArrange}
          onFlip={handleFlip}
          onCrop={(a) => {
            if (a === 'shape') {
              // Enter crop mode — show the CropUI overlay for the selected image
              setContextMenu(null);
              if (selectedShape) {
                const node = activeSlide?.sceneGraph?.nodes?.[selectedShape.id];
                const cropShape = node
                  ? {
                      ...selectedShape,
                      x: node.transform?.x ?? selectedShape.x ?? 0,
                      y: node.transform?.y ?? selectedShape.y ?? 0,
                      width: node.properties?.width ?? selectedShape.width ?? 100,
                      height: node.properties?.height ?? selectedShape.height ?? 100,
                      crop: node.properties?.crop ?? selectedShape.crop,
                    }
                  : selectedShape;
                setCropMode({ shape: cropShape });
              }
            } else if (a && a.crop) {
              // Apply crop result
              handleUpdateShape({
                crop: a.crop,
                x: a.x,
                y: a.y,
                width: a.width,
                height: a.height
              });
            }
          }}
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

      {showEditorPanel && selectedShape && (
        <EditorPanel
          selectedElement={selectedShape}
          selectionIds={selectedIds}
          sceneGraph={activeSlide?.sceneGraph}
          updateTransform={handleUpdateTransform}
          updateProperties={handleUpdateProperties}
          onArrange={handleEditorArrange}
          onFlip={handleFlip}
          onDelete={handleDelete}
          onDuplicate={handleDuplicate}
          onClose={() => setShowEditorPanel(false)}
        />
      )}

      <MessageBoxPortal />
    </div>
  );
};

export default CanvasArea;
