import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Konva from "konva";
import { Stage, Layer, Rect, Transformer, Group, Line, Circle, Text, Image } from "react-konva";
import useImage from "use-image";
import { formatNumber, fromPx } from "./CanvasSettings";
import { ShapeContextMenu } from "@/components/toolbar";
import { ResizeTooltip, useMessageBox } from '@/ui';
import { 
  KonvaShapeRenderer, 
  sceneGraphToRenderTree, 
  getTopLevelGroup, 
  updateGroupTransform, 
  updateNodeTransform, 
  removeNodeFromSceneGraph, 
  updateNodeProperties, 
  groupSelectedNodes, 
  ungroupOneLevel, 
  addNodeToSceneGraph 
} from '@/utils';
import { 
  useSelection, 
  Ruler, 
  Grid, 
  AlignmentGuides, 
  createSnapContext, 
  computeSnapOffset, 
  SNAP_CONFIG, 
  collectAlignmentPositions 
} from './tools';
import { TransformPanel } from '@/components/toolbar';
import { brand, canvas as C } from '@/theme/colors';

// SciSketch Imports
import {
  computeAllSectionLayouts,
  getSectionInsertionIntent,
  computeResizeHandles,
  applyHandleResize,
  calculateColWidth,
  calculateRowHeight,
  GAP,
} from '@/poster/engine/layoutEngine';
import SectionNode from '@/poster/nodes/SectionNode';
import TitleNode from '@/poster/nodes/TitleNode';
import ImageNode from '@/poster/nodes/ImageNode';
import TextNode from '@/poster/nodes/TextNode';
import ResizeHandle from '@/poster/nodes/ResizeHandle';
import InPlaceEditor from '@/components/poster/InPlaceEditor';
import FloatingContentMenu from '@/components/poster/FloatingContentMenu';

const POSTER_COMPONENT_MIME = "application/x-scisketch-component";
const GAP_REDUCER = 0.5; // Gap is reduced to half for titles

//  Theme Colours (from centralized theme) 
const SELECTION_FILL          = C.selectionFill;
const SELECTION_STROKE        = C.selectionStroke;
const CANVAS_BORDER_GREEN     = C.borderGreen;
const ANCHOR_GREEN            = C.anchorGreen;
const TRANSFORMER_PRIMARY     = C.transformerPrimary;
const TRANSFORMER_GROUP       = C.transformerGroup;
const TRANSFORMER_GROUP_DARK  = C.transformerGroupDark;
const TRANSFORMER_ACCENT      = C.transformerAccent;
const ANCHOR_WHITE            = C.anchorWhite;
const INNER_STROKE_WHITE      = C.innerStrokeWhite;

const ROTATE_CURSOR = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><path d='M4,20 Q16,6 28,20' fill='none' stroke='black' stroke-width='2'/><path d='M4,20 L8,12 L11,18 Z' fill='black'/><path d='M28,20 L24,12 L21,18 Z' fill='black'/></svg>\") 16 16, auto";

const CanvasBackgroundImage = ({ url, width, height, x, y }) => {
  const [image] = useImage(url, 'anonymous');
  if (!image) return null;
  return (
    <Image 
      image={image} 
      width={width} 
      height={height} 
      x={x} 
      y={y} 
      listening={false} 
      name="export-ignore-but-maybe-not" 
    />
  );
};

const CanvasArea = ({
  selectedBrush,
  onBrushComplete,
  mode = 'illustration',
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
  onRegisterCapture,
  onAddSection,
  onInsertSection,
  onResizeLayout,
  onInsertContent,
  onResizeContentLayout,
  onAttachCaption,
  onSelectionChange,
  isPreviewing,
  isAdjusting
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
  const snapContextRef = useRef(null); // NEW: Snap context for drag operations
  const dragHistoryStartRef = useRef(null);
  const dragChangedRef = useRef(false);
  const transformHistoryStartRef = useRef(null);
  const transformChangedRef = useRef(false);
  const transformActiveRef = useRef(false);
  const latestSceneGraphRef = useRef(activeSlide?.sceneGraph || null);

  const [contextMenu, setContextMenu] = useState(null);
  const [showTransformPanel, setShowTransformPanel] = useState(false);
  const pendingTransformPanelRef = useRef(false);
  const frozenTransformPosRef = useRef(null);
  const [transformPanelTick, setTransformPanelTick] = useState(0);
  const [hoveredId, setHoveredId] = useState(null);
  const [hoveredGroupId, setHoveredGroupId] = useState(null);
  
  // Selection manager using custom hook
  const selection = useSelection(activeSlide?.sceneGraph);
  const [selectionTick, setSelectionTick] = useState(0);
  
  const selectedIds = selection?.getNodeIds() || [];
  const isPosterComponentSelected = selectedIds.some(id => {
    const n = activeSlide.sceneGraph.nodes[id];
    return n?.subType === 'header' || n?.subType === 'section' || n?.subType === 'title';
  });
  const [isSelecting, setIsSelecting] = useState(false);
  const [editingNodeLayout, setEditingNodeLayout] = useState(null);
  const [editingNodeProps, setEditingNodeProps] = useState(null);
  const [guides, setGuides] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(10 / 7);
  const [resizeTooltip, setResizeTooltip] = useState(null);
  const [floatingMenu, setFloatingMenu] = useState(null); // { x, y, nodeId, menuType }
  const [activeSnapTargets, setActiveSnapTargets] = useState({ x: null, y: null }); // NEW: Active snap targets for visual feedback
  const [isDrawingBrush, setIsDrawingBrush] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState([]);
  const [previewPoint, setPreviewPoint] = useState(null);
  const [posterInsertionPreview, setPosterInsertionPreview] = useState(null);
  
  const [groupCycleIndex, setGroupCycleIndex] = useState(0);
  const [editingNodeId, setEditingNodeId] = useState(null);
  const hiddenInputRef = useRef(null);
  const groupCycleIndexRef = useRef(0);
  const lastModifierRef = useRef({ ctrl: false, meta: false });
  const lastDragHoverPosRef = useRef(null);
  const currentDragComponentTypeRef = useRef(null);
  const triggerPreviewUpdateRef = useRef(null);

  // Resize handle dragging state

  const [previewLayoutState, setPreviewLayoutState] = useState(null);
  const previewLayoutStateRef = useRef(null);
  const resizeDragRef = useRef(null);
  const imageCaptionResizeRef = useRef(null);

  // Imperative toast notifications
  const { showMessage, MessageBoxPortal } = useMessageBox();

  // In-place editing state
  const [editingNode, setEditingNode] = useState(null);

  // Convert sceneGraph to render tree (groups + shapes)
  const renderTree = activeSlide?.sceneGraph 
    ? sceneGraphToRenderTree(activeSlide.sceneGraph)
    : [];

  const selectedGroupId = selection.getPrimaryGroupId();
  
  const updateSelection = (callback) => {
    callback(selection);
    setSelectionTick(t => t + 1);
    onSelectionChange?.(selection.getNodeIds());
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

  const handleUpdateNodeProperties = (nodeId, properties, options = {}) => {
    const beforeSceneGraph = activeSlide.sceneGraph;
    const nextSceneGraph = updateNodeProperties(beforeSceneGraph, nodeId, properties);
    pushSceneGraphUpdate(nextSceneGraph, {
      trackHistory: options.trackHistory ?? true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: options.historyLabel || "update-properties",
    });
  };

  // Thumbnail Export helper
  useEffect(() => {
    if (onRegisterCapture) {
      onRegisterCapture(() => {
        const stage = stageRef.current;
        if (!stage) return null;

        const oldScaleX = stage.scaleX();
        const oldScaleY = stage.scaleY();
        const oldPos = stage.position();

        const ignored = stage.find('.export-ignore');
        ignored.forEach(node => node.hide());
        if (selectionRectRef.current) selectionRectRef.current.hide();

        stage.scale({ x: 1, y: 1 });
        stage.position({ x: 0, y: 0 });

        const pixelRatio = 400 / (canvaDimensionsRef.current?.width || 960);
        
        try {
          // Add a tiny delay to ensure Konva finishes layout before capture
          const dataUrl = stage.toDataURL({
            x: offsetX,
            y: offsetY,
            width: canvaDimensionsRef.current?.width || 960,
            height: canvaDimensionsRef.current?.height || 672,
            pixelRatio: pixelRatio,
            mimeType: 'image/png'
          });

          return dataUrl;
        } finally {
          stage.scale({ x: oldScaleX, y: oldScaleY });
          stage.position(oldPos);
          ignored.forEach(node => node.show());
          stage.draw(); // Flush restore updates
        }
      });
    }
  }, [onRegisterCapture, offsetX, offsetY, canvaDimensionsRef]);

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
      height: Number(formatNumber(node.height(), canvaDimensionsUnitRef.current).toFixed(2)),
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

  const pointerToWorld = (stage, pointer) => {
    if (!pointer) return null;
    const scaleX = stage.scaleX() || 1;
    const scaleY = stage.scaleY() || 1;
    return {
      x: (pointer.x - stage.x()) / scaleX,
      y: (pointer.y - stage.y()) / scaleY,
    };
  };

  
  const handleDblClick = (e) => {
    if (isDrawingBrush) {
      finalizeBrushDrawing();
    }
  };
  
  const handleMouseDown = (e) => {
    setContextMenu(null);
    const stage = stageRef.current;
    if (!stage) return;
    const clickedOnEmpty = e.target === stage || e.target === canvaRef.current;
    if (!clickedOnEmpty) return;
    if (!(e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey)) {
      updateSelection(s => s.clear());
      setShowTransformPanel(false);
    }

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;
    // Handle Biological Brush drawing
    if (selectedBrush) {
      if (isDrawingBrush) {
        setDrawingPoints([...drawingPoints, world.x, world.y]);
      } else {
        setIsDrawingBrush(true);
        setDrawingPoints([world.x, world.y]);
        setPreviewPoint({ x: world.x, y: world.y });
      }
      return;
    }

    if (isCanvasSizeEditing) return; // Prevent selection rectangle if canvas size editing is active
    if (mode === 'poster') return; // Disable selection rectangle in poster canvas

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
    const stage = stageRef.current;
    if (!stage) return;

    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    if (isDrawingBrush) {
      setPreviewPoint({ x: world.x, y: world.y });
      return;
    }
    if (!isSelecting) return;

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

  const finalizeBrushDrawing = () => {
    if (drawingPoints.length < 4) {
      setIsDrawingBrush(false);
      setDrawingPoints([]);
      setPreviewPoint(null);
      return;
    }

    const newShape = {
      id: `brush-${Date.now()}`,
      type: "pattern-line",
      points: drawingPoints,
      spacing: selectedBrush.spacing || 30,
      iconUrl: selectedBrush.iconUrl,
      iconWidth: 30,
      iconHeight: 30,
      tension: selectedBrush.tension || 0.5,
      x: 0,
      y: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    };

    const beforeSceneGraph = activeSlide.sceneGraph;
    const nextSceneGraph = addNodeToSceneGraph(beforeSceneGraph, newShape);
    pushSceneGraphUpdate(nextSceneGraph, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: "add-brush",
    });

    if (onBrushComplete) {
      onBrushComplete();
    }

    setIsDrawingBrush(false);
    setDrawingPoints([]);
    setPreviewPoint(null);
  };

  // Updated handleMouseUp function for group-aware box selection
  // Replace the existing handleMouseUp in your CanvasArea component
  const handleMouseUp = (e) => {
    if (isDrawingBrush) {
      return; // Wait for enter or double click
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

  const releaseResizeDrag = () => {
    if (resizeDragRef.current) {
      if (previewLayoutStateRef.current) {
          if (resizeDragRef.current.parentId) {
              onResizeContentLayout?.(resizeDragRef.current.parentId, previewLayoutStateRef.current);
          } else if (onResizeLayout) {
              onResizeLayout(previewLayoutStateRef.current);
          }
      }
      resizeDragRef.current = null;
      setPreviewLayoutState(null);
      previewLayoutStateRef.current = null;
      document.body.style.cursor = 'default';
      setIsDragging(false);
    }
  };

  const releaseImageCaptionResize = () => {
    if (imageCaptionResizeRef.current) {
      const { nodeId, currentHeight } = imageCaptionResizeRef.current;
      handleUpdateNodeProperties(nodeId, { captionHeight: currentHeight });
      imageCaptionResizeRef.current = null;
      setIsDragging(false);
      document.body.style.cursor = 'default';
    }
  };

  const handleStageMouseUp = (e) => {
    if (resizeDragRef.current) {
      releaseResizeDrag();
      return;
    }
    if (imageCaptionResizeRef.current) {
      releaseImageCaptionResize();
      return;
    }
    handleMouseUp(e);
  };

  useEffect(() => {
    const onWindowMouseUp = () => {
      releaseResizeDrag();
    };
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => window.removeEventListener('mouseup', onWindowMouseUp);
  }, [previewLayoutState, onResizeLayout]);

  const handleStageMouseMove = (e) => {
    if (resizeDragRef.current) {
      e.evt.preventDefault();
      const pointer = stageRef.current.getPointerPosition();
      if (!pointer) return;

      const transform = stageRef.current.getAbsoluteTransform().copy();
      transform.invert();
      const worldPos = transform.point(pointer);

      const dragInfo = resizeDragRef.current;
      const { handle, startPos, startLayoutState, colWidth, rowHeight, gap } = dragInfo;

      const isVertical = handle.orientation === 'vertical';
      
      const deltaPx = isVertical ? (worldPos.x - startPos.x) : (worldPos.y - startPos.y);
      const unitSize = isVertical ? (colWidth + gap) : (rowHeight + gap);
      
      const deltaGridUnits = deltaPx / unitSize;

      const nextState = applyHandleResize(
        startLayoutState,
        handle,
        deltaGridUnits,
        colWidth,
        rowHeight
      );

      const finalState = nextState || startLayoutState;
      setPreviewLayoutState(finalState);
      previewLayoutStateRef.current = finalState;
      
      // Update tooltip
      const newDeltas = Math.abs(deltaGridUnits);
      const isShrink = (isVertical && deltaGridUnits < 0) || (!isVertical && deltaGridUnits < 0);
      setResizeTooltip(Math.abs(deltaGridUnits) < 0.01 ? null : `${isShrink ? '-' : '+'}${newDeltas.toFixed(2)} units`);
      return;
    }

    if (imageCaptionResizeRef.current) {
      e.evt.preventDefault();
      const pointer = stageRef.current.getPointerPosition();
      if (!pointer) return;

      const transform = stageRef.current.getAbsoluteTransform().copy();
      transform.invert();
      const worldPos = transform.point(pointer);

      const { startY, startHeight, nodeId } = imageCaptionResizeRef.current;
      const dy = worldPos.y - startY;
      
      const newHeight = Math.max(10, startHeight - dy);
      imageCaptionResizeRef.current.currentHeight = newHeight;
      
      handleUpdateNodeProperties(nodeId, { captionHeight: newHeight }, { trackHistory: false });
      return;
    }
    handleMouseMove(e);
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
        if (isDrawingBrush) {
          setIsDrawingBrush(false);
          setDrawingPoints([]);
          return;
        }
        updateSelection(s => s.clear());
        setShowTransformPanel(false);
        setContextMenu(null);
        return;
      }
      if (e.key === "Enter" && isDrawingBrush) {
        finalizeBrushDrawing();
        return;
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
          message: `Ungrouped "${selectedGroupIds[0].slice(0, 8)}"  objects are now independent.`,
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
        message: `${currentSelection.length} objects joined as "${grouped.newGroupId.slice(0, 8)}"`,
        duration: 2500,
        position: "bottom-center",
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSlide, selection, showMessage, isDrawingBrush, drawingPoints]);

  /************************************************************************************************************************/
  /*******************************            OBJECT RENDER UTILS                *******************************************/
  const groupIdVsParentMap = {};
  const getRootGroup = (groupID) => {
    let current = groupID;
    while (groupIdVsParentMap[current]!=null) {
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

  const handleDragMove = (e, id, type="node") => {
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
    const nodeIdsToUpdate = type === "group" ? [id] : selection.getNodeIds();
    nodeIdsToUpdate.forEach(nodeId => {
      const konvaNode = stageRef.current.findOne(`#${nodeId}`);
      if (!konvaNode) return;

      if(type==="group") {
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

    if(!selection.hasNode(id)) selection.set(id);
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
      pushSceneGraphUpdate(latestSceneGraphRef.current, {
        trackHistory: true,
        historyBeforeSceneGraph: transformHistoryStartRef.current,
        historyLabel: "transform",
      });
    }

    transformHistoryStartRef.current = null;
    transformChangedRef.current = false;
  };

  const handleTransform = (e, id, type="node") => {
    let sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;

    const nodeIdsToUpdate = type === "group" ? [id] : selection.getNodeIds();
    nodeIdsToUpdate.forEach(nodeId => {
      const konvaNode = stageRef.current.findOne(`#${nodeId}`);
      if (!konvaNode) return;
      if(type==="group") {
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
            if (parentGroupId != null) {
              s.toggle(getRootGroup(parentGroupId));
            } else {
              s.toggle(shape.id);
            }
          }
        });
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
          if(parentGroupId != null) {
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
        onDragMove={(e) => handleDragMove(e, groupNode.id,"group")}
        onTransformStart={handleTransformStart}
        onTransform={(e) => handleTransform(e, groupNode.id,"group")}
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

  const getPosterCanvasSize = () => ({
    width: canvaDimensionsRef?.current.width || 800,
    height: canvaDimensionsRef?.current.height || 600,
  });

  const getPosterContentBounds = () => {
    const { width, height } = getPosterCanvasSize();

    return {
      x: offsetX,
      y: offsetY,
      width,
      height,
    };
  };

  const canvasSections = useMemo(() => {
    const posterGap = activeSlide?.settings?.gap ?? GAP;

    // Only use previewLayoutState for root if we are dragging a root handle.
    // If we're resizing nested content, root sections should stay in their original positions.
    const isRootResize = resizeDragRef.current && !resizeDragRef.current.parentId;
    const rootState = isRootResize ? previewLayoutState : (activeSlide?.layoutState || {});

    return computeAllSectionLayouts(
      rootState,
      getPosterCanvasSize(),
      activeSlide?.numCols || 1,
      activeSlide?.numRows || 1,
      posterGap
    );
  }, [activeSlide, previewLayoutState]);

  const getPosterBlockHeaderHeight = (node) => {
    if (node?.subType === 'title') return 0;
    const hasHeader = (node?.children || []).some(
      childId => activeSlide?.sceneGraph?.nodes?.[childId]?.subType === 'header'
    );
    if (!hasHeader) return 0;
    return node?.properties?.headerHeight ?? activeSlide?.settings?.headerHeight ?? (0.75 * DPI);
  };

  const getPosterBlockBodyBounds = (node, renderedParent) => {
    const headerHeight = getPosterBlockHeaderHeight(node);
    return {
      x: renderedParent.x,
      y: renderedParent.y + headerHeight,
      width: renderedParent.width,
      height: Math.max(0, renderedParent.height - headerHeight),
      headerHeight,
    };
  };

  const getNestedRenderedContentLayouts = (
    node,
    renderedParent,
    layoutStateOverride = null,
    coordinateSpace = 'local'
  ) => {
    if (!node || !renderedParent) return {};

    const contentGap = node.properties?.contentMargin ?? 0;
    const contentNumCols = node.properties?.contentNumCols || 1;
    const contentNumRows = node.properties?.contentNumRows || 1;
    const contentLayoutState = layoutStateOverride || node.properties?.contentLayoutState || {};
    const bodyBounds = getPosterBlockBodyBounds(node, renderedParent);

    const baseLayouts = computeAllSectionLayouts(
      contentLayoutState,
      { width: bodyBounds.width, height: bodyBounds.height },
      contentNumCols,
      contentNumRows,
      contentGap
    );

    const result = Object.fromEntries(
      Object.entries(baseLayouts)
        .filter(([id]) => !id.endsWith('-header')) // Filter out header nodes from insertion targets
        .map(([id, layout]) => {
          if (coordinateSpace === 'world') {
            // World = Stage Space (includes offsetX/offsetY)
            return [id, { ...layout, x: layout.x + bodyBounds.x + offsetX, y: layout.y + bodyBounds.y + offsetY }];
          }
          if (coordinateSpace === 'canvas') {
            // Canvas = Poster Space (relative to canvas 0,0, NO offsets)
            return [id, { ...layout, x: layout.x + bodyBounds.x, y: layout.y + bodyBounds.y }];
          }
          const headerHeight = getPosterBlockHeaderHeight(node);
          return [id, { ...layout, x: layout.x, y: layout.y + headerHeight }];
        })
    );
    return result;
  };

  const findCaptionTargetImageId = (parentNode, renderedParent, canvasPos) => {
    if (!parentNode || !renderedParent) return null;

    const nestedRendered = getNestedRenderedContentLayouts(parentNode, renderedParent, null, 'canvas');
    const imageNodes = Object.entries(nestedRendered)
      .filter(([id]) => activeSlide.sceneGraph.nodes[id]?.subType === 'imageContainer')
      .map(([id, layout]) => ({ id, ...layout }));

    // Proximity check for caption targets
    const target = imageNodes.find(img => {
      const dist = getDistanceToRect(canvasPos, img);
      return dist < 40; // 40px snap zone
    });

    return target?.id || null;
  };

  const getPosterInsertionPreview = (worldPos, cycleIndex = 0, componentType = null) => {
    const canvasPos = { x: worldPos.x - offsetX, y: worldPos.y - offsetY };
    const allRenderedCanvas = Object.values(canvasSections);
    
    // Normalize componentType to lowercase for robust matching
    const normalizedType = componentType?.toLowerCase();
    
    const isContentComponent = ['header', 'text', 'imagecontainer', 'caption'].includes(normalizedType);
    const isLayoutComponent = ['section', 'title'].includes(normalizedType);

    if (isContentComponent) {
        const hoveredSection = allRenderedCanvas.find(section => {
            const node = activeSlide?.sceneGraph?.nodes[section.id];
            if (!node || (node.subType !== 'section' && node.subType !== 'title')) return false;

            const bodyBounds = getPosterBlockBodyBounds(node, section);
            const isHoveringBody = canvasPos.x >= section.x && canvasPos.x <= section.x + section.width &&
                                   canvasPos.y >= bodyBounds.y && canvasPos.y <= bodyBounds.y + bodyBounds.height;
            return isHoveringBody;
        });

        if (hoveredSection) {
            const node = activeSlide?.sceneGraph?.nodes[hoveredSection.id];
            if (node?.subType === 'section' || node?.subType === 'title') {
                const bodyBounds = getPosterBlockBodyBounds(node, hoveredSection);

                if (normalizedType === 'caption') {
                  const imageId = findCaptionTargetImageId(node, hoveredSection, canvasPos);
                  if (!imageId) return null;
                }

                const nestedRendered = Object.values(
                  getNestedRenderedContentLayouts(node, hoveredSection, null, 'canvas')
                );
                console.log("[Insertion] nestedRendered count:", nestedRendered.length, "items:", nestedRendered);

                const intent = getSectionInsertionIntent(
                    canvasPos,
                    nestedRendered,
                    {
                      x: bodyBounds.x,
                      y: bodyBounds.y,
                      width: bodyBounds.width,
                      height: bodyBounds.height,
                    },
                    false, // hasTopTitle is false for nested
                    cycleIndex
                );
                
                return intent ? { ...intent, parentId: node.id } : null;
            }
        }

        return null;
    }

    // Only layout components (section/title) reach here — content components returned null above.
    // If componentType is something unknown or null, return null (no preview for non-poster drags).
    if (!isLayoutComponent) return null;

    let hasTopTitle = false;

    // Layout components show global canvas splits between existing sections
    const renderedSectionsForIntent = allRenderedCanvas.filter(section => {
        const node = activeSlide?.sceneGraph?.nodes[section.id];
        const isTopTitle = node?.subType === 'title' && section.row < 0.01;
        if (isTopTitle) hasTopTitle = true;
        return !isTopTitle;
    });

    let explicitFallback = null;
    if (!renderedSectionsForIntent.length && allRenderedCanvas.length > 0) {
      // Use the whole poster bounds as fallback
      const { width, height } = getPosterCanvasSize();
      explicitFallback = { x: 0, y: 0, width, height };
    } else if (!allRenderedCanvas.length) {
      explicitFallback = getPosterContentBounds();
    }

    return getSectionInsertionIntent(
      canvasPos,
      renderedSectionsForIntent,
      explicitFallback,
      hasTopTitle,
      cycleIndex
    );
  };

  triggerPreviewUpdateRef.current = () => {
    if (lastDragHoverPosRef.current) {
      const preview = getPosterInsertionPreview(lastDragHoverPosRef.current, groupCycleIndex, currentDragComponentTypeRef.current);
      setPosterInsertionPreview(preview?.type === "empty" ? null : preview);
    }
  };

  // Render a poster layout block (section or title) and its children
  const renderPosterLayoutBlock = (node) => {
    const posterGap = activeSlide?.settings?.gap ?? GAP;
    const renderedLayout = canvasSections[node.id];
    let layout = renderedLayout ? { ...renderedLayout } : {
      ...getPosterContentBounds(),
      col: 0,
      row: 0,
      colSpan: activeSlide?.numCols || 1,
      rowSpan: activeSlide?.numRows || 1,
    };

    // Add stage offsets for rendering
    layout.x += offsetX;
    layout.y += offsetY;

    // Apply custom Title gap logic
    if (node.subType === 'title') {
      const isTopLeftMost = layout.col === 0 && layout.row === 0;
      const isRightMost = layout.col + layout.colSpan >= (activeSlide?.numCols || 1);

      if (isTopLeftMost) {
        // Strip top, left, and (if spans all) right gaps
        layout.x -= posterGap;
        layout.y -= posterGap;
        layout.width += posterGap; // expansion for left
        if (isRightMost) layout.width += posterGap; // expansion for right
        else layout.width += posterGap / 2; // expansion into internal gap
        
        layout.height += posterGap; // expansion for top
        layout.height += posterGap / 2; // expansion for bottom
      } else {
        // Normal Title: expansion by posterGap/2 on all sides
        layout.x -= posterGap / 2;
        layout.y -= posterGap / 2;
        layout.width += posterGap;
        layout.height += posterGap;
      }
    }
    
    // Apply individual Section Gap override
    const sectionGap = node.properties?.sectionGap;
    if (sectionGap !== undefined) {
      const adjustment = (sectionGap - posterGap) / 2;
      layout.x += adjustment;
      layout.y += adjustment;
      layout.width = Math.max(0, layout.width - 2 * adjustment);
      layout.height = Math.max(0, layout.height - 2 * adjustment);
    }

    const childNodes = (node.children || [])
      .map(childId => activeSlide.sceneGraph.nodes[childId])
      .filter(Boolean);
    
    const headerNode = node.subType === 'title'
      ? null
      : childNodes.find(childNode => childNode.subType === 'header');

    const contentLayoutState = node.properties?.contentLayoutState || {};
    const contentMargin = node.properties?.contentMargin ?? 0;
    const headerHeight = getPosterBlockHeaderHeight(node);
    const currentPreviewState = (resizeDragRef.current?.parentId === node.id) ? previewLayoutState : null;
    const renderedContent = getNestedRenderedContentLayouts(node, layout, currentPreviewState, 'local');

    const onBlockClick = (e) => {
      e.cancelBubble = true;
      const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
      updateSelection((s) => {
        if (!isMulti) {
          s.set(node.id);
        } else {
          s.toggle(node.id);
        }
      });
    };

    const onPlusClick = (e, menuType = 'content') => {
      e.cancelBubble = true;
      // Convert Konva stage position to screen (viewport) coordinates
      const stage = stageRef.current;
      if (!stage) return;
      const stageContainer = stage.container();
      const containerRect = stageContainer.getBoundingClientRect();
      // e.target is the Konva shape; get its absolute position on stage
      const pointerPos = stage.getPointerPosition();
      if (!pointerPos) return;
      const screenX = containerRect.left + pointerPos.x;
      const screenY = containerRect.top  + pointerPos.y;
      setFloatingMenu({ x: screenX, y: screenY, nodeId: node.id, menuType });
    };

    const Component = node.subType === 'title' ? TitleNode : SectionNode;

    return (
      <Component
        key={node.id}
        node={node}
        isEmpty={Object.keys(contentLayoutState).length === 0}
        onClick={onBlockClick}
        onPlusClick={onPlusClick}
        zoom={zoom}
        headerHeight={headerHeight}
        isSelected={selectedIds.includes(node.id)}
        {...layout}
      >
        {/* Render Header if present */}
        {headerNode && (
          <TextNode
            key={headerNode.id}
            id={headerNode.id}
            subType="header"
            x={0}
            y={0}
            width={layout.width}
            height={headerHeight}
            text={headerNode.properties?.text || "HEADER"}
            fontSize={headerNode.properties?.fontSize}
            fontWeight={headerNode.properties?.fontWeight}
            fontFamily={headerNode.properties?.fontFamily}
            textColor={headerNode.properties?.textColor || node.properties?.headerTextColor || "#ffffff"}
            backgroundFill={node.properties?.headerColor || "transparent"}
            textAlign={headerNode.properties?.textAlign}
            verticalAlign={headerNode.properties?.verticalAlign}
            lineHeight={headerNode.properties?.lineHeight}
            fontStyle={headerNode.properties?.fontStyle}
            textDecoration={headerNode.properties?.textDecoration}
            onUpdateText={(text) => handleUpdateNodeProperties(headerNode.id, { text })}
            paddingLeft={headerNode.properties?.paddingLeft}
            paddingRight={headerNode.properties?.paddingRight}
            paddingTop={headerNode.properties?.paddingTop}
            paddingBottom={headerNode.properties?.paddingBottom}
            onStartEdit={() => {
              setEditingNodeId(headerNode.id);
              setEditingNodeLayout({
                x: layout.x,
                y: layout.y,
                width: layout.width,
                height: headerHeight
              });
              setEditingNodeProps({
                fontSize: headerNode.properties?.fontSize || 48,
                fontFamily: headerNode.properties?.fontFamily || 'Roboto',
                fontWeight: headerNode.properties?.fontWeight || 'bold',
                fontStyle: headerNode.properties?.fontStyle,
                textDecoration: headerNode.properties?.textDecoration,
                textAlign: headerNode.properties?.textAlign || 'center',
                verticalAlign: headerNode.properties?.verticalAlign || 'middle',
                lineHeight: headerNode.properties?.lineHeight || 1,
                textColor: headerNode.properties?.textColor || node.properties?.headerTextColor || "#ffffff",
                backgroundFill: node.properties?.headerColor || "transparent",
                paddingLeft: headerNode.properties?.paddingLeft ?? 10,
                paddingRight: headerNode.properties?.paddingRight ?? 10,
                paddingTop: headerNode.properties?.paddingTop ?? 10,
                paddingBottom: headerNode.properties?.paddingBottom ?? 10,
              });
            }}
            isSelected={selectedIds.includes(headerNode.id)}
            isEditing={editingNodeId === headerNode.id}
            onClick={(e) => {
                e.cancelBubble = true;
                const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
                updateSelection((s) => {
                    if (!isMulti) s.set(headerNode.id);
                    else s.toggle(headerNode.id);
                });
            }}
            zoom={zoom}
          />
        )}

        {/* Render Nested Content Blocks */}
        {Object.entries(renderedContent).map(([childId, childLayout]) => {
          const childNode = activeSlide.sceneGraph.nodes[childId];
          if (!childNode) return null;

          if (childNode.subType === 'imageContainer') {
            const captionNode = childNode.children
                .map(id => activeSlide.sceneGraph.nodes[id])
                .find(n => n?.subType === 'caption');

            const invScale = 1 / (zoom / 100);
            const captionSpacingTop = contentMargin / 2;
            const hasCaption = !!captionNode;
            
            const captionHeight = captionNode?.properties?.captionHeight ?? (42 * invScale);
            const imageAreaHeight = hasCaption
                ? Math.max(1, childLayout.height - captionHeight - captionSpacingTop)
                : childLayout.height;

            return (
              <Group key={childNode.id} x={childLayout.x} y={childLayout.y}>
                <ImageNode
                  id={childNode.id}
                  fillColor={childNode.properties?.fillColor}
                  url={childNode.properties?.url}
                  imageScale={childNode.properties?.imageScale}
                  imageOffsetX={childNode.properties?.imageOffsetX}
                  imageOffsetY={childNode.properties?.imageOffsetY}
                  objectFit={childNode.properties?.objectFit}
                  width={childLayout.width}
                  height={imageAreaHeight}
                  isSelected={selectedIds.includes(childNode.id) && !isPreviewing}
                  zoom={zoom}
                  onUpdateProperties={(props) => handleUpdateNodeProperties(childNode.id, props)}
                  onAttachCaption={() => onAttachCaption?.(childNode.id)}
                  hasCaption={hasCaption}
                  onClick={(e) => {
                    e.cancelBubble = true;
                    const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
                    updateSelection((s) => {
                        if (!isMulti) s.set(childNode.id);
                        else s.toggle(childNode.id);
                    });
                  }}
                />
                
                {hasCaption && (
                  <>
                    {!isPreviewing && (
                      <ResizeHandle
                        handle={{
                            id: `caption-resize-${captionNode.id}`,
                            orientation: 'horizontal',
                            gridLine: 0,
                            sideA: [childNode.id],
                            sideB: [captionNode.id],
                            x: 0,
                            y: imageAreaHeight + (captionSpacingTop / 2),
                            length: childLayout.width
                        }}
                        zoom={zoom}
                        onDragStart={() => {
                            const pointer = stageRef.current.getPointerPosition();
                            const transform = stageRef.current.getAbsoluteTransform().copy().invert();
                            const worldPos = transform.point(pointer);
                            imageCaptionResizeRef.current = {
                                nodeId: captionNode.id,
                                startY: worldPos.y,
                                startHeight: captionHeight
                            };
                            setIsDragging(true);
                        }}
                    />
                    )}
                    <Group y={imageAreaHeight + captionSpacingTop}>
                        <TextNode
                          id={captionNode.id}
                          subType="caption"
                          width={childLayout.width}
                          height={captionHeight}
                          isSelected={selectedIds.includes(captionNode.id) && !isPreviewing}
                          text={captionNode.properties?.text}
                          fontSize={captionNode.properties?.fontSize}
                          fontWeight={captionNode.properties?.fontWeight}
                          fontFamily={captionNode.properties?.fontFamily}
                          textColor={captionNode.properties?.textColor}
                          backgroundFill={captionNode.properties?.backgroundFill}
                          textAlign={captionNode.properties?.textAlign}
                          verticalAlign={captionNode.properties?.verticalAlign}
                          lineHeight={captionNode.properties?.lineHeight}
                          fontStyle={captionNode.properties?.fontStyle}
                          textDecoration={captionNode.properties?.textDecoration}
                          onUpdateText={(text) => handleUpdateNodeProperties(captionNode.id, { text })}
                          paddingLeft={captionNode.properties?.paddingLeft}
                          paddingRight={captionNode.properties?.paddingRight}
                          paddingTop={captionNode.properties?.paddingTop}
                          paddingBottom={captionNode.properties?.paddingBottom}
                          onStartEdit={() => {
                            setEditingNodeId(captionNode.id);
                            setEditingNodeLayout({
                              x: layout.x + childLayout.x,
                              y: layout.y + childLayout.y + imageAreaHeight + captionSpacingTop,
                              width: childLayout.width,
                              height: captionHeight
                            });
                            setEditingNodeProps({
                              fontSize: captionNode.properties?.fontSize || 24,
                              fontFamily: captionNode.properties?.fontFamily || 'Roboto',
                              fontWeight: captionNode.properties?.fontWeight || 'bold',
                              fontStyle: captionNode.properties?.fontStyle,
                              textDecoration: captionNode.properties?.textDecoration,
                              textAlign: captionNode.properties?.textAlign || 'left',
                              verticalAlign: captionNode.properties?.verticalAlign || 'top',
                              lineHeight: captionNode.properties?.lineHeight || 1,
                              textColor: captionNode.properties?.textColor || brand.primary,
                              backgroundFill: captionNode.properties?.backgroundFill,
                              paddingLeft: captionNode.properties?.paddingLeft ?? 10,
                              paddingRight: captionNode.properties?.paddingRight ?? 10,
                              paddingTop: captionNode.properties?.paddingTop ?? 10,
                              paddingBottom: captionNode.properties?.paddingBottom ?? 10,
                            });
                          }}
                          isSelected={selectedIds.includes(captionNode.id)}
                          isEditing={editingNodeId === captionNode.id}
                          onClick={(e) => {
                              e.cancelBubble = true;
                              const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
                              updateSelection((s) => {
                                  if (!isMulti) s.set(captionNode.id);
                                  else s.toggle(captionNode.id);
                              });
                          }}
                          zoom={zoom}
                        />
                    </Group>
                  </>
                )}
              </Group>
            );
          }

          if (childNode.subType === 'text') {
            return (
              <TextNode
                key={childNode.id}
                id={childNode.id}
                subType="text"
                x={childLayout.x}
                y={childLayout.y}
                width={childLayout.width}
                height={childLayout.height}
                text={childNode.properties?.text}
                fontSize={childNode.properties?.fontSize}
                fontWeight={childNode.properties?.fontWeight}
                fontFamily={childNode.properties?.fontFamily}
                textColor={childNode.properties?.textColor}
                backgroundFill={childNode.properties?.backgroundFill}
                textAlign={childNode.properties?.textAlign}
                verticalAlign={childNode.properties?.verticalAlign}
                lineHeight={childNode.properties?.lineHeight}
                fontStyle={childNode.properties?.fontStyle}
                textDecoration={childNode.properties?.textDecoration}
                onUpdateText={(text) => handleUpdateNodeProperties(childNode.id, { text })}
                paddingLeft={childNode.properties?.paddingLeft}
                paddingRight={childNode.properties?.paddingRight}
                paddingTop={childNode.properties?.paddingTop}
                paddingBottom={childNode.properties?.paddingBottom}
                onStartEdit={() => {
                  setEditingNodeId(childNode.id);
                  setEditingNodeLayout({
                    x: layout.x + childLayout.x,
                    y: layout.y + childLayout.y,
                    width: childLayout.width,
                    height: childLayout.height
                  });
                  setEditingNodeProps({
                    fontSize: childNode.properties?.fontSize || 30,
                    fontFamily: childNode.properties?.fontFamily || 'Roboto',
                    fontWeight: childNode.properties?.fontWeight || 'bold',
                    fontStyle: childNode.properties?.fontStyle,
                    textDecoration: childNode.properties?.textDecoration,
                    textAlign: childNode.properties?.textAlign || 'left',
                    verticalAlign: childNode.properties?.verticalAlign || 'top',
                    lineHeight: childNode.properties?.lineHeight || 1.15,
                    textColor: childNode.properties?.textColor || brand.primary,
                    backgroundFill: childNode.properties?.backgroundFill,
                    paddingLeft: childNode.properties?.paddingLeft ?? 10,
                    paddingRight: childNode.properties?.paddingRight ?? 10,
                    paddingTop: childNode.properties?.paddingTop ?? 10,
                    paddingBottom: childNode.properties?.paddingBottom ?? 10,
                  });
                }}
                isSelected={selectedIds.includes(childNode.id)}
                isEditing={editingNodeId === childNode.id}
                onClick={(e) => {
                    e.cancelBubble = true;
                    const isMulti = e.evt.shiftKey || e.evt.ctrlKey || e.evt.metaKey;
                    updateSelection((s) => {
                        if (!isMulti) s.set(childNode.id);
                        else s.toggle(childNode.id);
                    });
                }}
                zoom={zoom}
              />
            );
          }
          return null;
        })}
      </Component>
    );
  };

  // Render the entire scene
  const renderScene = () => {
    if (mode === 'poster') {
      const rootNode = activeSlide.sceneGraph?.nodes[activeSlide.sceneGraph.root];
      if (!rootNode) return null;

      if ((rootNode.children || []).length === 0) {
        // Render Empty Canvas Placeholder
        const width = canvaDimensionsRef.current.width;
        const height = canvaDimensionsRef.current.height;
        const invScale = 1 / (zoom / 100);
        
        return (
          <Group
            x={offsetX}
            y={offsetY}
            listening={true}
            onMouseEnter={(e) => {
              const stage = e.target.getStage();
              if (stage) stage.container().style.cursor = 'pointer';
            }}
            onMouseLeave={(e) => {
              const stage = e.target.getStage();
              if (stage) stage.container().style.cursor = 'default';
            }}
            onClick={(e) => {
              e.cancelBubble = true;
              const stage = stageRef.current;
              if (!stage) return;
              const stageContainer = stage.container();
              const containerRect = stageContainer.getBoundingClientRect();
              const pointerPos = stage.getPointerPosition();
              if (!pointerPos) return;
              const screenX = containerRect.left + pointerPos.x;
              const screenY = containerRect.top  + pointerPos.y;
              setFloatingMenu({ x: screenX, y: screenY, nodeId: 'root', menuType: 'layout' });
            }}
          >
            <Circle
              x={width / 2}
              y={height / 2 - (11 * invScale)}
              radius={14 * invScale}
              fill={brand.surfaceLight}
            />
            <Text
              text="+"
              x={width / 2 - (14 * invScale)}
              y={height / 2 - (14 * invScale) - (11 * invScale)}
              width={28 * invScale}
              height={28 * invScale}
              align="center"
              verticalAlign="middle"
              fontSize={18 * invScale}
              fill={brand.primary}
              listening={false}
            />
            <Text
              text="Add or drop Layout component"
              x={0}
              y={height / 2 + (22 * invScale)}
              width={width}
              align="center"
              fontSize={12 * invScale}
              fill={brand.primary}
              listening={false}
            />
          </Group>
        );
      }

      return (rootNode.children || []).map(nodeId => {
        const node = activeSlide.sceneGraph.nodes[nodeId];
        if (node.subType === 'section' || node.subType === 'title') {
          return renderPosterLayoutBlock(node);
        }
        return null;
      });
    }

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

    if (!stage || !transformer || !container || selection.isEmpty()) {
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
  }, [selectionTick, zoom, stagePosition, transformPanelTick]);

  const handleUpdateShapeNoHistory = (updates) => {
    console.log("BIO_BRUSH_ACTIVE_FIX_v3", updates);
    if (!selectedShape) return;
    const nextSceneGraph = updateNodeProperties(activeSlide.sceneGraph, selectedShape.id, updates);
    pushSceneGraphUpdate(nextSceneGraph, {
      trackHistory: false,
    });
  };

  const handleUpdateShape = (updates) => {
    if (!selectedShape) return;
    const beforeSceneGraph = activeSlide.sceneGraph;
    let sceneGraph = activeSlide.sceneGraph;
    sceneGraph = updateNodeProperties(sceneGraph, selectedShape.id, updates);
    pushSceneGraphUpdate(sceneGraph, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: "update-properties",
    });
  };

  const handleArrange = (type) => {
    const sg = activeSlide.sceneGraph;
    const rootNode = sg.nodes[sg.root];
    const children = [...rootNode.children];

    const targetId = getTopLevelGroup(sg, selectedShape.id) || selectedShape.id;
    const idx = children.indexOf(targetId);
    if (idx === -1) return;

    children.splice(idx, 1);

    if (type === "front") children.push(targetId);
    if (type === "back") children.unshift(targetId);
    if (type === "forward") children.splice(Math.min(idx + 1, children.length), 0, targetId);
    if (type === "backward") children.splice(Math.max(idx - 1, 0), 0, targetId);

    pushSceneGraphUpdate({
      ...sg,
      nodes: {
        ...sg.nodes,
        [sg.root]: { ...rootNode, children }
      }
    }, {
      trackHistory: true,
      historyBeforeSceneGraph: sg,
      historyLabel: "arrange",
    });
  };

  const handleFlip = (dir) => {
    if (!selectedShape) return;

    let updates = {};
    if (selectedShape.type === "arrow") {
      const points = selectedShape.points || [];
      updates.points = flipArrowPoints(points, dir);
    } else if (selectedShape.type !== "circle") {
      updates = {
        scaleX: dir === "horizontal" ? -(selectedShape.scaleX || 1) : selectedShape.scaleX,
        scaleY: dir === "vertical" ? -(selectedShape.scaleY || 1) : selectedShape.scaleY,
      };
    }

    handleUpdateShape(updates);
  };

  const flipArrowPoints = (points, dir) => {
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
        const nodeToDelete = selectedShape.id;
        const groupId = getTopLevelGroup(sg, nodeToDelete);

        if (groupId) {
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
        } else {
          pushSceneGraphUpdate(removeNodeFromSceneGraph(sg, nodeToDelete), {
            trackHistory: true,
            historyBeforeSceneGraph: sg,
            historyLabel: "delete-object",
          });
        }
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

  const cameraKey = `${stagePosition.x},${stagePosition.y},${scaleRef.current}`;

  const dataTransferHasPosterComponent = (dataTransfer) => {
    const types = Array.from(dataTransfer?.types || []);
    return types.includes(POSTER_COMPONENT_MIME);
  };

  // Extract componentType from dataTransfer.types (readable during dragover unlike getData)
  const readComponentTypeFromMime = (dataTransfer) => {
    const types = Array.from(dataTransfer?.types || []);
    const typeEntry = types.find(t => t.startsWith('application/x-scisketch-type-'));
    if (!typeEntry) return null;
    const rawType = typeEntry.replace('application/x-scisketch-type-', '');
    // Map normalized types back to their proper casing used in the codebase
    const typeMap = { imagecontainer: 'imageContainer' };
    return typeMap[rawType] || rawType;
  };

  const readPosterComponentDrop = (dataTransfer) => {
    const raw = dataTransfer.getData(POSTER_COMPONENT_MIME) || dataTransfer.getData("application/json");
    if (!raw) return null;

    try {
      const payload = JSON.parse(raw);
      return payload?.kind === "poster-component" ? payload : null;
    } catch {
      return null;
    }
  };

  const getDropWorldPosition = (e) => {
    const stage = stageRef.current;
    if (!stage) return null;

    stage.setPointersPositions(e);
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;

    const transform = stage.getAbsoluteTransform().copy();
    transform.invert();
    return transform.point(pointer);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (mode === 'poster' && isCanvasSizeEditing) return;
    setPosterInsertionPreview(null);

    const posterComponent = mode === 'poster'
      ? readPosterComponentDrop(e.dataTransfer)
      : null;

    if (posterComponent?.componentType === 'section' || posterComponent?.componentType === 'title') {
      const worldPos = getDropWorldPosition(e);
      const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current) || posterInsertionPreview;
      const insertion = preview?.insertion || { type: "empty" };
      if (onInsertSection) {
        onInsertSection(insertion, { subType: posterComponent.componentType });
      } else {
        onAddSection?.(null, null, { subType: posterComponent.componentType });
      }
      return;
    }

    if (['header', 'text', 'imageContainer', 'caption'].includes(posterComponent?.componentType)) {
        const worldPos = getDropWorldPosition(e);
        const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current, posterComponent.componentType);

        if (posterComponent.componentType === 'caption') {
            const parentId = preview?.parentId;
            const renderedParent = canvasSections[parentId];
            const parentNode = parentId ? activeSlide.sceneGraph.nodes[parentId] : null;
            const canvasPos = { x: worldPos.x - offsetX, y: worldPos.y - offsetY };
            const imageId = findCaptionTargetImageId(parentNode, renderedParent, canvasPos);
            if (imageId && onAttachCaption) {
                onAttachCaption(imageId);
            }
            return;
        }

        const insertion = preview?.insertion || { type: "empty" };
        const parentId = preview?.parentId;

        if (parentId && onInsertContent) {
            onInsertContent(parentId, posterComponent.componentType, insertion);
        }
        return;
    }

    const data = e.dataTransfer.getData("application/json");
    if (!data) return;

    try {
      const shape = JSON.parse(data);
      const pos = getDropWorldPosition(e);

      if (pos) {
        shape.x = pos.x - (shape.width / 2);
        shape.y = pos.y - (shape.height / 2);
      }

      const beforeSceneGraph = activeSlide.sceneGraph;
      const nextSceneGraph = addNodeToSceneGraph(beforeSceneGraph, shape);
      pushSceneGraphUpdate(nextSceneGraph, {
        trackHistory: true,
        historyBeforeSceneGraph: beforeSceneGraph,
        historyLabel: "add-object",
      });
    } catch (err) {
      console.error("Failed to drop shape", err);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (mode === 'poster' && isCanvasSizeEditing) {
      e.dataTransfer.dropEffect = "none";
      return;
    }
    if (mode === 'poster' && dataTransferHasPosterComponent(e.dataTransfer)) {
      e.dataTransfer.dropEffect = "copy";
      
      // Since HTML5 DnD completely blocks `keydown` events in most browsers, 
      // we observe the modifier key states directly from the continuous dragover events.
      // Simply tapping "Ctrl" or "Cmd" will cycle through the candidates seamlessly!
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      if (isCtrlOrCmd !== lastModifierRef.current.ctrl) {
        if (isCtrlOrCmd) {
          groupCycleIndexRef.current += 1;
          setGroupCycleIndex(groupCycleIndexRef.current); // trigger react side-effects
        }
        lastModifierRef.current.ctrl = isCtrlOrCmd;
      }
      
      const worldPos = getDropWorldPosition(e);
      lastDragHoverPosRef.current = worldPos;
      
      // NOTE: dataTransfer.getData() is locked during dragover (browser security).
      // Read the componentType from our custom MIME type encoding instead.
      const componentType = readComponentTypeFromMime(e.dataTransfer);
      currentDragComponentTypeRef.current = componentType;
      
      const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current, componentType);
      setPosterInsertionPreview(preview?.type === "empty" ? null : preview);
    }
  };

  const handleDragLeave = (e) => {
    if (mode === 'poster' && isCanvasSizeEditing) return;
    const nextTarget = e.relatedTarget;
    if (!nextTarget || !e.currentTarget.contains(nextTarget)) {
      setPosterInsertionPreview(null);
      currentDragComponentTypeRef.current = null;
    }
  };

  const renderPosterInsertionPreview = () => {
    if (mode !== 'poster' || !posterInsertionPreview) {
      return null;
    }

    // Don't show empty preview for global, but allow it for nested sections
    if (posterInsertionPreview.type === "empty" && !posterInsertionPreview.parentId) {
      return null;
    }

    return (
      <Group name="export-ignore" listening={false} x={offsetX} y={offsetY}>
        <Rect
          {...posterInsertionPreview.affectedBounds}
          fill={brand.surfaceLight}
          opacity={0.35}
        />
        <Line
          points={[
            posterInsertionPreview.guideLine.x1,
            posterInsertionPreview.guideLine.y1,
            posterInsertionPreview.guideLine.x2,
            posterInsertionPreview.guideLine.y2,
          ]}
          stroke={brand.accent}
          strokeWidth={2 / (zoom / 100)}
        />
        <Circle
          x={posterInsertionPreview.plusPoint.x}
          y={posterInsertionPreview.plusPoint.y}
          radius={9 / (zoom / 100)}
          fill={brand.slideActive}
        />
        <Text
          text="+"
          x={posterInsertionPreview.plusPoint.x - (5 / (zoom / 100))}
          y={posterInsertionPreview.plusPoint.y - (8 / (zoom / 100))}
          width={10 / (zoom / 100)}
          height={14 / (zoom / 100)}
          align="center"
          verticalAlign="middle"
          fill={brand.white}
          fontSize={14 / (zoom / 100)}
          fontStyle="bold"
        />
      </Group>
    );
  };

  const handleResizeDragStart = (handle, e, parentId = null) => {
    const pointer = stageRef.current.getPointerPosition();
    const transform = stageRef.current.getAbsoluteTransform().copy();
    transform.invert();
    const startPos = transform.point(pointer);
    
    let startLayoutState, colWidth, rowHeight, gap;
    
    if (parentId) {
        const parent = activeSlide.sceneGraph.nodes[parentId];
        startLayoutState = parent.properties?.contentLayoutState || {};
        
        // Find rendered parent bounds (Canvas Space)
        const renderedParent = canvasSections[parentId];
        if (!renderedParent) return;

        const bodyBounds = getPosterBlockBodyBounds(parent, renderedParent);
        let effectiveWidth = bodyBounds.width;
        let effectiveHeight = bodyBounds.height;

        // Title nodes have their visual bounds expanded by gap; replicate that here
        if (parent.subType === 'title') {
            const pg = activeSlide?.settings?.gap ?? GAP;
            const isTopLeftMost = renderedParent.col === 0 && renderedParent.row === 0;
            const isRightMost = renderedParent.col + renderedParent.colSpan >= (activeSlide?.numCols || 1);
            if (isTopLeftMost) {
                effectiveWidth += pg + (isRightMost ? pg : pg / 2);
                effectiveHeight += pg + pg / 2;
            } else {
                effectiveWidth += pg;
                effectiveHeight += pg;
            }
        }

        const contentGap = parent.properties?.contentMargin ?? 0;
        colWidth = calculateColWidth(effectiveWidth, parent.properties?.contentNumCols || 1, contentGap);
        rowHeight = calculateRowHeight(effectiveHeight, parent.properties?.contentNumRows || 1, contentGap);
        gap = contentGap;
    } else {
        startLayoutState = activeSlide.layoutState;
        const posterGap = activeSlide?.settings?.gap ?? GAP;
        colWidth = calculateColWidth(activeSlide.width, activeSlide.numCols, posterGap);
        rowHeight = calculateRowHeight(activeSlide.height, activeSlide.numRows, posterGap);
        gap = posterGap;
    }

    resizeDragRef.current = {
      handle,
      startPos,
      startLayoutState,
      colWidth,
      rowHeight,
      parentId,
      gap
    };
    
    setIsDragging(true);
  };

  const renderResizeHandles = () => {
    if (isPreviewing) return null;
    if (mode !== 'poster' || isCanvasSizeEditing || !activeSlide?.layoutState) return null;
    
    const allHandles = [];

    // 1. Root Poster Handles
    if (Object.keys(canvasSections).length) {
        const posterGap = activeSlide?.settings?.gap ?? GAP;
        const colWidth = calculateColWidth(activeSlide.width, activeSlide.numCols, posterGap);
        const rowHeight = calculateRowHeight(activeSlide.height, activeSlide.numRows, posterGap);

        const rootHandles = computeResizeHandles(
            (!resizeDragRef.current?.parentId ? previewLayoutState : null) || activeSlide.layoutState,
            canvasSections,
            colWidth,
            rowHeight,
            posterGap
        );
        allHandles.push(...rootHandles.map(h => ({ ...h, parentId: null })));
    }

    // 2. Nested Handles for Sections/Titles
    const posterGap = activeSlide?.settings?.gap ?? GAP;

    Object.values(activeSlide.sceneGraph.nodes).forEach(node => {
        if (node.subType === 'section' || node.subType === 'title') {
            const contentLayoutState = node.properties?.contentLayoutState || {};
            if (Object.keys(contentLayoutState).length < 2) return;

            const renderedParentCanvas = canvasSections[node.id];
            if (!renderedParentCanvas) return;

            // For title nodes, renderPosterLayoutBlock applies gap-expansion to the visual bounds
            // (e.g. top-left title shifts x/y by -posterGap and grows width/height accordingly).
            // We must replicate that expansion here so handles align with the visual content area.
            let effectiveParentCanvas = { ...renderedParentCanvas };
            if (node.subType === 'title') {
                const isTopLeftMost = renderedParentCanvas.col === 0 && renderedParentCanvas.row === 0;
                const isRightMost = renderedParentCanvas.col + renderedParentCanvas.colSpan >= (activeSlide?.numCols || 1);

                if (isTopLeftMost) {
                    effectiveParentCanvas.x -= posterGap;
                    effectiveParentCanvas.y -= posterGap;
                    effectiveParentCanvas.width += posterGap;
                    effectiveParentCanvas.width += isRightMost ? posterGap : posterGap / 2;
                    effectiveParentCanvas.height += posterGap;
                    effectiveParentCanvas.height += posterGap / 2;
                } else {
                    effectiveParentCanvas.x -= posterGap / 2;
                    effectiveParentCanvas.y -= posterGap / 2;
                    effectiveParentCanvas.width += posterGap;
                    effectiveParentCanvas.height += posterGap;
                }
            }

            const contentMargin = node.properties?.contentMargin ?? 0;
            const bodyBounds = getPosterBlockBodyBounds(node, effectiveParentCanvas);

            const contentNumCols = node.properties?.contentNumCols || 1;
            const contentNumRows = node.properties?.contentNumRows || 1;

            const renderedContentCanvas = getNestedRenderedContentLayouts(
                node,
                effectiveParentCanvas,
                (resizeDragRef.current?.parentId === node.id ? previewLayoutState : null) || contentLayoutState,
                'canvas'
            );

            const nestedHandles = computeResizeHandles(
                (resizeDragRef.current?.parentId === node.id ? previewLayoutState : null) || contentLayoutState,
                renderedContentCanvas,
                calculateColWidth(bodyBounds.width, contentNumCols, contentMargin),
                calculateRowHeight(bodyBounds.height, contentNumRows, contentMargin),
                contentMargin
            );

            allHandles.push(...nestedHandles.map(h => ({ ...h, parentId: node.id })));
        }
    });

    return allHandles.map(handle => (
      <ResizeHandle
        key={`${handle.parentId || 'root'}-${handle.id}`}
        handle={handle}
        offsetX={offsetX}
        offsetY={offsetY}
        onDragStart={(h, e) => handleResizeDragStart(h, e, handle.parentId)}
        zoom={zoom}
      />
    ));
  };

  return (
    <div
      className="flex-1 flex items-center justify-center h-screen relative"
      ref={containerRef}
      style={{ overflow: "hidden" }}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      {showRuler && containerRef.current && (
        <Ruler
          stageRef={stageRef}
          containerRef={containerRef}
          cameraKey={cameraKey}
          guides={guides}
          setGuides={setGuides}
          unit={canvasSize?.unit || "px"}
        />
      )}

      {resizeTooltip && <ResizeTooltip data={resizeTooltip} containerRef={containerRef} />}

      {floatingMenu && (() => {
        if (floatingMenu.menuType === 'layout') {
          return (
            <FloatingContentMenu
              menuType="layout"
              anchorX={floatingMenu.x}
              anchorY={floatingMenu.y}
              onSelect={(subType) => {
                onInsertSection?.({ type: 'empty' }, { subType });
              }}
              onClose={() => setFloatingMenu(null)}
            />
          );
        }

        const menuNode = activeSlide?.sceneGraph?.nodes[floatingMenu.nodeId];
        const menuChildren = (menuNode?.children || []).map(id => activeSlide.sceneGraph.nodes[id]).filter(Boolean);
        const hasExistingHeader = menuChildren.some(c => c?.subType === 'header');
        // Hide header if already present OR if node is a Title (titles don't support headers)
        const canShowHeader = menuNode?.subType !== 'title' && !hasExistingHeader;
        
        return (
          <FloatingContentMenu
            anchorX={floatingMenu.x}
            anchorY={floatingMenu.y}
            hasHeader={!canShowHeader}
            onSelect={(contentType) => {
              onInsertContent?.(
                floatingMenu.nodeId,
                contentType,
                { type: 'empty' }
              );
            }}
            onClose={() => setFloatingMenu(null)}
          />
        );
      })()}

      <Stage
        width={viewport.w}
        height={viewport.h}
        ref={stageRef}
        scaleX={scaleRef.current}
        scaleY={scaleRef.current}
        x={stagePosition.x}
        y={stagePosition.y}
        onMouseDown={handleMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onTouchStart={handleMouseDown}
        onDblClick={handleDblClick}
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
          {mode === 'poster' && activeSlide.backgroundImage && (
            <CanvasBackgroundImage 
              url={activeSlide.backgroundImage}
              width={canvaDimensionsRef?.current.width}
              height={canvaDimensionsRef?.current.height}
              x={offsetX}
              y={offsetY}
            />
          )}
          <Transformer
            name="export-ignore"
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
            borderEnabled={true}
            borderStrokeWidth={1}
            borderStrokeOpacity={0.8}
            borderDash={activeTransformerRef.current != null ? [4, 4] : null}
            anchorFill={ANCHOR_GREEN}
            anchorCornerRadius={1 / (zoom / 100)}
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
          {isDrawingBrush && (
            <>
              {drawingPoints.length >= 2 && previewPoint && (
                <Line
                  points={[...drawingPoints, previewPoint.x, previewPoint.y]}
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dash={[5, 5]}
                  tension={0.5}
                  listening={false}
                />
              )}
              {drawingPoints.length >= 4 && (
                <KonvaShapeRenderer.render 
                  shape={{
                    type: "pattern-line",
                    points: [...drawingPoints, previewPoint?.x, previewPoint?.y].filter(p => p !== undefined),
                    spacing: selectedBrush?.spacing || 30,
                    iconUrl: selectedBrush?.iconUrl,
                    iconWidth: 30,
                    iconHeight: 30,
                    tension: selectedBrush?.tension || 0.5
                  }}
                  commonProps={{ opacity: 0.6, listening: false }}
                />
              )}
            </>
          )}
          {renderResizeHandles()}
          {renderPosterInsertionPreview()}
          <Transformer
            name="export-ignore"
            ref={transformerRef}
            visible={(!isDragging) && (selectedIds.length > 0) && (!isPreviewing) && (!isAdjusting)}
            rotateEnabled={mode !== 'poster'}
            enabledAnchors={mode === 'poster' ? [] : undefined}
            borderEnabled={true}
            rotationSnaps={[0, 90, 180, 270, 360, -90, -180, -270, -360]}
            rotationSnapTolerance={5}
            rotateAnchorCursor={ROTATE_CURSOR}
            borderStroke={mode === 'poster' ? CANVAS_BORDER_GREEN : (selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY)}
            borderStrokeWidth={mode === 'poster' ? 1 : 1.5}
            borderStrokeOpacity={0.9}
            anchorSize={mode === 'poster' ? 0 : 7 / (zoom / 100)}
            anchorFill={selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY}
            anchorStroke={ANCHOR_WHITE}
            anchorStrokeWidth={1 / (zoom / 100)}
            anchorCornerRadius={4 / (zoom / 100)}
            innerStroke={INNER_STROKE_WHITE}
            rotateAnchorOffset={18 / (zoom / 100)}
            rotateAnchorStroke={selectedGroupId ? TRANSFORMER_GROUP_DARK : ANCHOR_GREEN}
            rotateAnchorFill={selectedGroupId ? TRANSFORMER_GROUP_DARK : ANCHOR_GREEN}
            anchorStyleFunc={(anchor) => {
              const invScale = 1 / (zoom / 100);
              if (anchor.hasName("top-center") || anchor.hasName("bottom-center")) {
                anchor.width(16 * invScale);
                anchor.height(4 * invScale);
                anchor.offsetX(8 * invScale);
                anchor.offsetY(2 * invScale);
                anchor.fill(ANCHOR_WHITE);
                anchor.stroke(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.strokeWidth(1 * invScale);
                anchor.cornerRadius(2 * invScale);
              }

              if (anchor.hasName("middle-left") || anchor.hasName("middle-right")) {
                anchor.width(4 * invScale);
                anchor.height(16 * invScale);
                anchor.offsetX(2 * invScale);
                anchor.offsetY(8 * invScale);
                anchor.fill(ANCHOR_WHITE);
                anchor.stroke(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.strokeWidth(1 * invScale);
                anchor.cornerRadius(2 * invScale);
              }

              if (
                anchor.hasName("top-left") ||
                anchor.hasName("top-right") ||
                anchor.hasName("bottom-left") ||
                anchor.hasName("bottom-right")
              ) {
                anchor.width(7 * invScale);
                anchor.height(7 * invScale);
                anchor.offsetX(3.5 * invScale);
                anchor.offsetY(3.5 * invScale);
                anchor.fill(selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY);
                anchor.stroke(ANCHOR_WHITE);
                anchor.strokeWidth(1 * invScale);
                anchor.cornerRadius(3.5 * invScale);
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
            listening={false}
            shouldOverdrawWholeArea={false}
          />

          {selectedShape?.type === "pattern-line" && !isDrawingBrush && (
            <Group>
               {(() => {
                 const offsetX = selectedShape.x || 0;
                 const offsetY = selectedShape.y || 0;
                 return selectedShape.points.reduce((acc, p, i) => {
                   if (i % 2 === 0) acc.push([p]);
                   else acc[acc.length - 1].push(p);
                   return acc;
                 }, []).map((pt, idx) => (
                  <Circle
                    key={`anchor-${selectedShape.id}-${idx}`}
                    x={pt[0] + offsetX}
                    y={pt[1] + offsetY}
                    radius={6}
                    fill="white"
                    stroke="#10b981"
                    strokeWidth={2}
                    draggable
                    onDragMove={(e) => {
                       const newPts = [...selectedShape.points];
                       newPts[idx * 2] = e.target.x() - offsetX;
                       newPts[idx * 2 + 1] = e.target.y() - offsetY;
                       handleUpdateShapeNoHistory({ points: newPts });
                    }}
                    onDragEnd={(e) => {
                       const newPts = [...selectedShape.points];
                       newPts[idx * 2] = e.target.x() - offsetX;
                       newPts[idx * 2 + 1] = e.target.y() - offsetY;
                       handleUpdateShape({ points: newPts });
                    }}
                    onMouseEnter={(e) => {
                      const container = e.target.getStage().container();
                      if (container) container.style.cursor = 'crosshair';
                    }}
                    onMouseLeave={(e) => {
                      const container = e.target.getStage().container();
                      if (container) container.style.cursor = 'default';
                    }}
                  />
                 ));
               })()}
            </Group>
          )}

        </Layer>

        {showGuidelines && (
          <AlignmentGuides
            name="export-ignore"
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
          <Layer name="export-ignore" listening={false}>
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
            strokeWidth={1}
            visible={false}
          />
        </Layer>
        
        {/* In-Place Text Editor Overlay inside Stage */}
        {editingNodeId && editingNodeLayout && (
          <Layer name="export-ignore">
            <InPlaceEditor
              initialText={activeSlide.sceneGraph.nodes[editingNodeId]?.properties?.text || (activeSlide.sceneGraph.nodes[editingNodeId]?.subType === 'header' ? 'HEADER' : "")}
              x={editingNodeLayout.x}
              y={editingNodeLayout.y}
              width={editingNodeLayout.width}
              height={editingNodeLayout.height}
              {...editingNodeProps}
              onSave={(text) => {
                handleUpdateNodeProperties(editingNodeId, { text });
                setEditingNodeId(null);
                setEditingNodeLayout(null);
              }}
              onCancel={() => {
                setEditingNodeId(null);
                setEditingNodeLayout(null);
              }}
            />
          </Layer>
        )}
      </Stage>

      {/* Context Menu and Tooltips */}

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

      <MessageBoxPortal />
    </div>
  );
};

export default CanvasArea;
