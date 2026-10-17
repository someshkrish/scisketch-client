import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Stage, Layer, Rect, Transformer, Group, Line, Circle, Text, Path } from "react-konva";
import { ShapeContextMenu, TransformPanel, FloatingToolbar, SelectionLabel } from '../toolbar';
import { ResizeTooltip, useMessageBox } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import {
  KonvaShapeRenderer,
  sceneGraphToRenderTree,
  getTopLevelGroup,
  updateNodeTransform,
  removeNodeFromSceneGraph,
  updateNodeProperties,
  groupSelectedNodes,
  ungroupOneLevel,
  addNodeToSceneGraph,
  arrangeNode,
  shapeToSegments,
  segmentsToPathData,
  CONVERTIBLE_SHAPE_TYPES,
  findClosestPointOnPath,
  splitCubicBezierAt,
  transformSegments,
  pathDataToSegmentGroups,
  segmentGroupsToPathData,
  booleanOpReduce,
  createSymbolFromNodes,
  placeInstance,
  detachInstance,
  commitMasterEdit,
  applyInstanceSlotOverrides,
  renameSymbolSlot,
  renameSymbol,
  unassignSlotFromNode,
  listSymbolPartCandidates,
  setSymbolNodePart,
  renameSymbolNode,
  buildIconArtifact,
  importIconArtifact,
  iconArtifactToSvgString,
  nameForNode,
  isNodeLocked,
  isInstanceChild
} from '@/utils';
import {
  Selection,
  Ruler,
  Grid,
  AlignmentGuides,
  getShapeWorldBounds,
  computeSelectionWorldBounds,
} from './tools';
import { brand, canvas as C } from '@/theme/colors';
import {
  CanvasBackgroundImage,
  IsolationBreadcrumb,
  LayersPanel,
  RenderEmptyCanvas,
  RenderGroup,
  RenderPosterLayoutBlock,
  RenderShape,
  SymbolsPanel,
  PublishIconModal,
} from './components';
import { publishIcon, replaceIcon, listPublishedIcons } from '@/services';
import { buildSvgImportShape } from '../IconsTemplatesPanel';
import { svgStringToPathDescriptors } from '@/utils/PathGeometry';
import { uploadAndBuildImageShape, isImageFile } from '@/utils/imageIngest';
import {
  useCanvasInteraction,
  useCanvasSelection,
  useCanvasView,
} from './hooks';
import { formatNumber, fromPx } from './CanvasSettings';
import {
  POSTER_COMPONENT_MIME,
  areLayoutStatesEqual,
  dataTransferHasPosterComponent,
  getDistanceToRect,
  getDropWorldPosition,
  getRenderedPosterBlockBoundsForLayout,
  getRootGroup,
  pointerToWorld,
  readComponentTypeFromMime,
  readPosterComponentDrop,
} from './canvasAreaUtils';

// SciSketch Imports
import {
  computeAllSectionLayouts,
  getSectionInsertionIntent,
  computeResizeHandles,
  applyHandleResize,
  calculateColWidth,
  calculateRowHeight,
  GAP,
  SectionNode,
  TitleNode,
  ImageNode,
  TextNode,
  ResizeHandle,
  InPlaceEditor,
  FloatingContentMenu
} from '@/features/poster';
import PosterImageImport from '@/features/imageImport/components/PosterImageImport';
import { EditorPanel, EDITOR_PANEL_LEFT, EDITOR_PANEL_WIDTH } from '@/features/editPanel';
import { publishLiveSceneGraph, clearLiveSceneGraph } from '../../store/liveSceneGraph';
import { subscribeNodeSelection } from '../../store/selectionRequest';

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
const DPI = 96;
const CANVAS_PERF_FLAG = "__SCI_SKETCH_CANVAS_PERF__";
const EDITOR_FOCUS_SHIFT_X = 100;
const EDITOR_PANEL_GAP_X = 80;
const EDITOR_FOCUS_TOTAL_SHIFT_X = EDITOR_FOCUS_SHIFT_X + EDITOR_PANEL_GAP_X;

const getPerfNow = () => {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
};

const isCanvasPerfEnabled = () => typeof window !== 'undefined' && Boolean(window[CANVAS_PERF_FLAG]);

const emitCanvasPerf = (eventName, payload) => {
  if (!isCanvasPerfEnabled()) return;

  window.__SCI_SKETCH_CANVAS_PERF_LAST__ = { eventName, payload };
  window.__SCI_SKETCH_CANVAS_PERF_LAST_JSON__ = JSON.stringify({ eventName, payload });
  console.debug(`[CanvasPerf] ${eventName}`, payload);
};

/** Module-scoped internal clipboard for copy/cut/paste (Phase 6e, audit C2). Not the system clipboard. */
let internalClipboard = null;

/**
 * SC2c (BF2) -- true when any of `ids` is a symbol-instance child whose instance is not the one currently open in
 * Edit master. Such a node is structurally locked: grouping it, turning it into a symbol, duplicating it or
 * ungrouping it restructures the instance's materialized children, so the handlers refuse those actions up front
 * (isEditBlockedByLock only guards property updates, not scene-graph restructuring). Takes the scene graph and the
 * Edit-master instance id as arguments so the keyboard effect (ref-based, closure-stale-proof) and the menu handlers
 * share one rule.
 */
const hasLockedInstanceChild = (sceneGraph, ids, editingInstanceId) => {
  const nodes = sceneGraph?.nodes;
  if (!nodes || !ids?.length) return false;
  return ids.some((id) => {
    const owner = nodes[id]?.properties?.symbolChildOf;
    return !!owner && owner !== editingInstanceId;
  });
};

/** SC2c -- the clipboard counterpart: copied instance-child data must not be pasted back as an orphaned "child". */
const clipboardHasLockedInstanceChild = (clipboard, editingInstanceId) =>
  !!clipboard?.some((clip) => {
    const owner = clip.properties?.symbolChildOf;
    return !!owner && owner !== editingInstanceId;
  });

const CanvasArea = ({
  sketchId = null,
  onRegisterImageImport,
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
  onEditorPanelChange,
  isPreviewing,
  isAdjusting,
  isExporting,
  adminMode = false,
  editIconFileId = null,
  stageRef: externalStageRef
}) => {
  const { t } = useI18n();
  const internalStageRef = useRef();
  const stageRef = externalStageRef || internalStageRef;
  const canvaRef = useRef();
  const transformerRef = useRef();
  const hoverTransformerRef = useRef();
  const draggingTransformerRef = useRef();
  const canvaTransformerRef = useRef();
  const canvaTransformerLRef = useRef();
  const selectionRectRef = useRef();
  const selectionAreaRef = useRef({ x1: 0, y1: 0, x2: 0, y2: 0 });
  const viewportRef = useRef(viewport);
  const lockAspectRatioRef = useRef(false);
  const canvaDimensionsUnitRef = useRef(canvasSize?.unit || 'px');
  const rulerPrevStateRef = useRef(null);
  const canvaDimensionsRef = useRef({ 
    width: canvasSize.widthPx || activeSlide?.width || 960, 
    height: canvasSize.heightPx || activeSlide?.height || 672 
  });
  
  const [selectedIds, setSelectedIds] = useState([]);
  // Phase 9a -- set only by the layers panel's row click (updateSelection's
  // `direct` option). Every other selection origin (canvas click, marquee,
  // context menu, keyboard) leaves it null, which is what makes
  // selectedTopLevelIds fall back to its normal climb-to-top-level-group
  // behaviour below -- this is purely additive, existing selection paths are
  // unchanged. Lets a layers-panel row target one exact node (however deeply
  // nested) instead of always resolving to its outermost group, which is
  // what canvas clicks need for reasonable group-drag ergonomics but a
  // layers panel explicitly should not do.
  const [directSelectId, setDirectSelectId] = useState(null);
  // Phase 9b -- isolation stack, outermost-first. Empty = normal top-level
  // view. `isolationRootId` (its top) is the boundary every click/hover/
  // context-menu group-climb (getRootGroup) stops at instead of climbing to
  // the true outermost group, and the boundary isSelectedInGroup/
  // isNestedGroup treat as "top-level" for drag/click purposes.
  const [isolationStack, setIsolationStack] = useState([]);
  const isolationRootId = isolationStack.length ? isolationStack[isolationStack.length - 1] : null;
  // Phase 9d -- set only while isolated into an instance via "Edit master"; always sits at isolationStack[0]. Snapshot for the whole session's single undo entry lives in editMasterHistoryStartRef.
  const [editingMasterInstanceId, setEditingMasterInstanceId] = useState(null);
  // pushSceneGraphUpdate's interception reads this ref, not the state above --
  // state updates aren't visible synchronously to a closure created before the
  // setState call, which matters because handleExitEditMaster clears editing
  // state and then immediately calls pushSceneGraphUpdate in the same tick.
  const editingMasterInstanceIdRef = useRef(null);
  const editMasterHistoryStartRef = useRef(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [showTransformPanel, setShowTransformPanel] = useState(false);
  const [showEditorPanel, setShowEditorPanel] = useState(false);
  const [isEditorPinned, setIsEditorPinned] = useState(false);
  const [pinnedEditorShapeId, setPinnedEditorShapeId] = useState(null);
  const [dismissedEditorShapeId, setDismissedEditorShapeId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [hoveredGroupId, setHoveredGroupId] = useState(null);
  const [activeSnapTargets, setActiveSnapTargets] = useState({ x: null, y: null });
  const [guides, setGuides] = useState([]);
  const [selectionTick, setSelectionTick] = useState(0);
  const [transformPanelTick, setTransformPanelTick] = useState(0);
  const [resizeTooltip, setResizeTooltip] = useState(null);
  const [isDrawingBrush, setIsDrawingBrush] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState([]);
  const [previewPoint, setPreviewPoint] = useState(null);
  // Phase 8b pen tool -- separate from the brush's drawingPoints/previewPoint
  // because a pen anchor is a {x,y,inX,inY,outX,outY} bezier segment, not a
  // flat [x,y] pair, and placing one needs mousedown-drag-mouseup (corner vs
  // smooth), not a single click.
  const [isDrawingPen, setIsDrawingPen] = useState(false);
  const [penAnchors, setPenAnchors] = useState([]);
  const [penPreviewPoint, setPenPreviewPoint] = useState(null);
  const [penDraftHandle, setPenDraftHandle] = useState(null);
  const [posterInsertionPreview, setPosterInsertionPreview] = useState(null);
  const [floatingMenu, setFloatingMenu] = useState(null);
  // The empty poster image frame the user clicked ("Add image") -- drives the PosterImageImport overlay.
  const [imageImportRequest, setImageImportRequest] = useState(null);
  // Layout size of every image frame currently drawn (filled by RenderPosterLayoutBlock while rendering).
  const imageFrameSizesRef = useRef({});
  // Lets the poster side panel's "Change image" open the same Add-image menu for the selected frame.
  // Returns false when the frame has not been drawn yet (the caller then falls back to the file chooser).
  useEffect(() => {
    if (!onRegisterImageImport) return undefined;
    onRegisterImageImport((nodeId, anchor) => {
      const size = imageFrameSizesRef.current[nodeId];
      if (!size) return false;
      setImageImportRequest({ nodeId, anchor, ...size });
      return true;
    });
    return () => onRegisterImageImport(null);
  }, [onRegisterImageImport]);
  const [editingNodeId, setEditingNodeId] = useState(null);
  const [editingNodeLayout, setEditingNodeLayout] = useState(null);
  const [editingNodeProps, setEditingNodeProps] = useState(null);
  const [editingPatternLineId, setEditingPatternLineId] = useState(null);
  // Phase 8c -- direct-selection anchor/handle editing for path nodes,
  // mirroring the editingPatternLineId mode exactly (same entry/exit and
  // Transformer-suppression pattern, different overlay).
  const [editingPathId, setEditingPathId] = useState(null);
  const [selectedAnchorIndex, setSelectedAnchorIndex] = useState(null);
  const [editingTextId, setEditingTextId] = useState(null);
  const [editingTextLayout, setEditingTextLayout] = useState(null);
  const [previewLayoutState, setPreviewLayoutState] = useState(null);
  const [isCameraPanning, setIsCameraPanning] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(10 / 7);

  const latestSceneGraphRef = useRef(activeSlide?.sceneGraph);
  const dragHistoryStartRef = useRef(null);
  const dragChangedRef = useRef(false);
  const snapContextRef = useRef(null);
  const transformActiveRef = useRef(false);
  const transformHistoryStartRef = useRef(null);
  const transformChangedRef = useRef(false);
  const activeTransformerRef = useRef(null);
  const frozenTransformPosRef = useRef({ x: 0, y: 0 });
  const penAnchorDragRef = useRef(null);
  const pendingTransformPanelRef = useRef(false);
  const resizeDragRef = useRef(null);
  const previewLayoutStateRef = useRef(previewLayoutState);
  const committedRootLayoutRef = useRef(null);
  const lastModifierRef = useRef({ ctrl: false });
  const groupCycleIndexRef = useRef(0);
  const currentDragComponentTypeRef = useRef(null);
  const lastDragHoverPosRef = useRef(null);
  const triggerPreviewUpdateRef = useRef(null);
  const previewLayoutFrameRef = useRef(null);
  const pendingPreviewLayoutRef = useRef(null);
  const resizePerfSessionRef = useRef(null);
  const isEditorShiftAppliedRef = useRef(false);
  const committedRootLayoutState = committedRootLayoutRef.current;

  useEffect(() => {
    previewLayoutStateRef.current = previewLayoutState;
  }, [previewLayoutState]);

  useEffect(() => {
    const session = resizePerfSessionRef.current;
    if (!previewLayoutState || !session || session.kind !== 'layout' || session.lastStateSetAt == null) return;

    const commitMs = getPerfNow() - session.lastStateSetAt;
    session.lastStateSetAt = null;
    session.committedFrames += 1;
    session.maxCommitMs = Math.max(session.maxCommitMs, commitMs);

    if (commitMs > 8) {
      emitCanvasPerf('layout:slow-commit', {
        commitMs: Number(commitMs.toFixed(2)),
        committedFrames: session.committedFrames,
        handleId: session.handleId,
        parentId: session.parentId,
      });
    }
  }, [previewLayoutState]);

  useEffect(() => {
    committedRootLayoutRef.current = null;
  }, [activeSlide?.id]);

  // Phase 9b -- isolation is inherently slide-scoped (each slide has its
  // own scene graph); switching slides with a stale isolation stack would
  // otherwise silently no-op (nothing on the new slide has those ids as a
  // parent) rather than visibly resetting to the new slide's top level.
  useEffect(() => {
    setIsolationStack([]);
  }, [activeSlide?.id]);

  useEffect(() => {
    return () => {
      if (previewLayoutFrameRef.current) cancelAnimationFrame(previewLayoutFrameRef.current);
    };
  }, []);

  useEffect(() => {
    const committedLayout = committedRootLayoutRef.current;
    if (!committedLayout) return;
    const hasCaughtUp = areLayoutStatesEqual(activeSlide?.layoutState, committedLayout);
    if (hasCaughtUp) {
      committedRootLayoutRef.current = null;
    }
  }, [activeSlide?.id, activeSlide?.layoutState]);

  const startResizePerfSession = useCallback((kind, metadata = {}) => {
    if (!isCanvasPerfEnabled()) return null;

    const session = {
      kind,
      startTime: getPerfNow(),
      moveSamples: 0,
      scheduledFrames: 0,
      flushedFrames: 0,
      committedFrames: 0,
      maxComputeMs: 0,
      maxQueueMs: 0,
      maxFlushMs: 0,
      maxCommitMs: 0,
      maxPersistMs: 0,
      ...metadata,
    };

    resizePerfSessionRef.current = session;
    emitCanvasPerf(`${kind}:start`, metadata);
    return session;
  }, []);

  const ensureResizePerfSession = useCallback((kind, metadata = {}) => {
    const existingSession = resizePerfSessionRef.current;
    if (existingSession?.kind === kind) return existingSession;
    return startResizePerfSession(kind, metadata);
  }, [startResizePerfSession]);

  const finishResizePerfSession = useCallback((kind, reason, extra = {}) => {
    const session = resizePerfSessionRef.current;
    if (!session || session.kind !== kind || !isCanvasPerfEnabled()) return;

    const summary = {
      ...extra,
      reason,
      kind,
      durationMs: Number((getPerfNow() - session.startTime).toFixed(2)),
      moveSamples: session.moveSamples,
      scheduledFrames: session.scheduledFrames,
      flushedFrames: session.flushedFrames,
      committedFrames: session.committedFrames,
      maxComputeMs: Number(session.maxComputeMs.toFixed(2)),
      maxQueueMs: Number(session.maxQueueMs.toFixed(2)),
      maxFlushMs: Number(session.maxFlushMs.toFixed(2)),
      maxCommitMs: Number(session.maxCommitMs.toFixed(2)),
      maxPersistMs: Number(session.maxPersistMs.toFixed(2)),
      handleId: session.handleId,
      parentId: session.parentId,
      captionNodeId: session.captionNodeId,
      orientation: session.orientation,
    };

    const history = Array.isArray(window.__SCI_SKETCH_CANVAS_PERF_HISTORY__)
      ? window.__SCI_SKETCH_CANVAS_PERF_HISTORY__
      : [];
    window.__SCI_SKETCH_CANVAS_PERF_HISTORY__ = [...history.slice(-24), summary];

    emitCanvasPerf(`${kind}:end`, summary);
    resizePerfSessionRef.current = null;
  }, []);
  
  const groupIdVsParentMap = useMemo(() => {
    const map = {};
    if (!activeSlide?.sceneGraph) return map;
    
    const collect = (nodeId, parentId) => {
      const node = activeSlide.sceneGraph.nodes[nodeId];
      if (!node) return;
      map[nodeId] = parentId;
      if (node.type === 'group') {
        (node.children || []).forEach(cid => collect(cid, nodeId));
      }
    };
    
    const root = activeSlide.sceneGraph.nodes[activeSlide.sceneGraph.root];
    if (root) {
      (root.children || []).forEach(cid => collect(cid, null));
    }
    return map;
  }, [activeSlide?.sceneGraph]);

  // Phase 9b: recreated (not mutated) when isolationRootId changes, so its
  // internal add()/remove() climbing immediately picks up the new boundary.
  const selection = useMemo(() => new Selection(activeSlide?.sceneGraph, isolationRootId), [activeSlide?.sceneGraph, isolationRootId]);

  const selectedGroupId = useMemo(() => {
    if (mode === 'poster') return null;
    if (!selectedIds.length || !activeSlide?.sceneGraph?.nodes) return null;
    const groupIds = new Set(
      selectedIds.map(id => getTopLevelGroup(activeSlide.sceneGraph, id, isolationRootId)).filter(Boolean)
    );
    return groupIds.size === 1 ? Array.from(groupIds)[0] : null;
  }, [mode, selectedIds, activeSlide?.sceneGraph, isolationRootId]);

  const selectedTopLevelIds = useMemo(() => {
    if (mode === 'poster') return selectedIds;
    if (!selectedIds.length || !activeSlide?.sceneGraph?.nodes) return [];

    // Phase 9a: a layers-panel direct-select targets exactly one node,
    // however deeply nested, instead of climbing to its outermost group.
    if (directSelectId && selectedIds.length === 1 && selectedIds[0] === directSelectId) {
      return [directSelectId];
    }

    // Phase 9b: while isolated, climb only up to the direct child of the
    // isolation root, not the true outermost group.
    return Array.from(new Set(
      selectedIds
        .filter((id) => activeSlide.sceneGraph.nodes[id])
        .map((id) => getTopLevelGroup(activeSlide.sceneGraph, id, isolationRootId) || id)
    ));
  }, [mode, selectedIds, activeSlide?.sceneGraph, directSelectId, isolationRootId]);

  /** True if any currently-selected top-level object is locked (Phase 6f, audit C7) -- disables resize/rotate for the whole selection. */
  const isSelectionLocked = useMemo(() => (
    // BF2 (D3) -- isNodeLocked walks ancestors, so a directly-selected
    // child of a locked group (reachable via the Layers panel's
    // setDirect(), which is exactly what bypasses top-level-group
    // climbing) is still correctly blocked even though its own flag is
    // false. The plain `properties?.locked` check this replaced only
    // saw a node's own flag.
    activeSlide?.sceneGraph ? selectedTopLevelIds.some((id) => isNodeLocked(activeSlide.sceneGraph, id)) : false
  ), [selectedTopLevelIds, activeSlide?.sceneGraph]);

  // BF2 (D4) -- these can always change on a locked node without unlocking
  // it first: `locked` itself (or unlock via the panel/toolbar becomes
  // impossible), `visible`, and `name`. An allow-list rather than a
  // block-list, so a new property is protected by default. Stated once
  // here so handoff.md's design and the actual guard can't drift apart.
  const LOCK_SAFE_PROPERTY_KEYS = useMemo(() => new Set(['locked', 'visible', 'name']), []);

  /**
   * BF2 -- true if `id` is locked (own flag or, via `isNodeLocked`, an
   * ancestor's -- D3) AND `updateKeys` contains anything outside the D4
   * allow-list. Locking/unlocking itself always passes, since the only
   * key in a `{ locked: ... }` call is itself allow-listed. This is the
   * one place mutation is actually refused; see handoff.md's BF2 spec
   * for why it lives at this layer and not inside updateNodeProperties/
   * updateNodeTransform (legitimate internal writes -- materialization,
   * Edit-master's own unlock sweep -- go through those directly and must
   * not be blocked) or inside pushSceneGraphUpdate (receives an
   * already-built sceneGraph with no record of which keys changed).
   */
  const isEditBlockedByLock = useCallback((id, updateKeys) => {
    const sg = latestSceneGraphRef.current || activeSlide?.sceneGraph;
    if (!sg) return false;
    // SC2b -- `locked` is lock-safe in general (it is how a user lock is toggled), but an instance child's lock is
    // structural (BF2): outside an Edit-master session on its own instance, nothing may toggle it, whichever UI
    // (toolbar, context menu, Layers icon) asks. Read from the ref so this callback cannot go stale; Edit-master's
    // own unlock sweep and the exit relock do not come through here (they build the nodes directly).
    if (updateKeys.includes('locked')) {
      const owner = sg.nodes?.[id]?.properties?.symbolChildOf;
      if (owner && owner !== editingMasterInstanceIdRef.current) return true;
    }
    if (!isNodeLocked(sg, id)) return false;
    return updateKeys.some((key) => !LOCK_SAFE_PROPERTY_KEYS.has(key));
  }, [activeSlide?.sceneGraph, LOCK_SAFE_PROPERTY_KEYS]);

  const updateSelection = useCallback((callback, options = {}) => {
    if (mode === 'poster') {
      setDirectSelectId(null);
      const currentIds = [...selectedIds];
      const currentSet = new Set(currentIds);
      const posterSelectionApi = {
        set(value) {
          currentSet.clear();
          if (Array.isArray(value)) {
            value.filter(Boolean).forEach((id) => currentSet.add(id));
          } else if (value) {
            currentSet.add(value);
          }
          return this;
        },
        toggle(value) {
          if (!value) return this;
          if (currentSet.has(value)) currentSet.delete(value);
          else currentSet.add(value);
          return this;
        },
        clear() {
          currentSet.clear();
          return this;
        },
        add(value) {
          if (value) currentSet.add(value);
          return this;
        },
        remove(value) {
          if (value) currentSet.delete(value);
          return this;
        },
        getNodeIds() {
          return Array.from(currentSet);
        },
        getGroupIds() {
          return [];
        }
      };

      callback(posterSelectionApi);
      const nextIds = posterSelectionApi.getNodeIds();
      setSelectedIds(nextIds);
      onSelectionChange?.(nextIds);
      setSelectionTick((tick) => tick + 1);
      return;
    }

    selection.set(selectedIds);
    callback(selection);
    const nextIds = selection.getNodeIds();
    setSelectedIds(nextIds);
    setDirectSelectId(options.direct && nextIds.length === 1 ? nextIds[0] : null);
    onSelectionChange?.(nextIds);
    setSelectionTick((tick) => tick + 1);
  }, [mode, selectedIds, selection, onSelectionChange]);

  // The top bar's lint panel asks to select the nodes an issue is about (store/selectionRequest.js); applied through updateSelection so it behaves
  // exactly like a click. A single node is a direct select, so a deeply nested object is targeted itself rather than its outermost group.
  useEffect(() => subscribeNodeSelection((ids) => {
    if (mode === 'poster') return;
    const valid = ids.filter((id) => activeSlide?.sceneGraph?.nodes?.[id]);
    if (!valid.length) return;
    updateSelection((sel) => (valid.length === 1 ? sel.setDirect(valid[0]) : sel.set(valid)), { direct: valid.length === 1 });
  }), [mode, activeSlide?.sceneGraph, updateSelection]);

  /**
   * Phase 9d -- while `editingMasterInstanceId` is set, every edit funnels
   * through here and gets its own trackHistory forced off, regardless of
   * what the caller passed. That's what turns a whole "Edit master" session
   * (drag a child, recolor another, ...) into zero history entries during
   * editing; handleExitEditMaster pushes exactly one at the end, covering
   * the full session in a single undo step. One interception point instead
   * of touching every edit call site (drag, transform, panel updates, 8c
   * anchor edits, ...) individually.
   */
  const pushSceneGraphUpdate = useCallback((newSg, options = {}) => {
    latestSceneGraphRef.current = newSg;
    // BF6 -- `deferRender` skips the React state push (and thus the
    // canvas-subtree re-render) entirely, keeping only the ref current.
    // Used during drag-move, where Konva has already painted the node at
    // its new position and nothing else needs a render until drag-end
    // pushes the real, history-tracked update from this same ref.
    // The slide thumbnail renders from committed state, so a deferred update is also published
    // on the live side channel (rAF-coalesced; only thumbnails re-render). Any later real
    // commit supersedes it, so that clears the preview.
    if (options.deferRender) {
      publishLiveSceneGraph(activeSlide?.id, newSg);
      return;
    }
    clearLiveSceneGraph(activeSlide?.id);
    const effectiveOptions = editingMasterInstanceIdRef.current ? { ...options, trackHistory: false } : options;
    setSceneGraph(activeSlide?.id, newSg, effectiveOptions);
  }, [setSceneGraph, activeSlide?.id]);

  useEffect(() => {
    if (mode !== 'poster' || !activeSlide?.sceneGraph?.nodes) return;

    const nextNodes = { ...activeSlide.sceneGraph.nodes };
    let changed = false;

    Object.values(activeSlide.sceneGraph.nodes).forEach((parentNode) => {
      if (!parentNode?.properties?.contentLayoutState) return;

      let nextParentChildren = parentNode.children || [];
      let nextContentLayoutState = parentNode.properties.contentLayoutState;

      (parentNode.children || []).forEach((childId) => {
        const imageNode = activeSlide.sceneGraph.nodes[childId];
        if (imageNode?.subType !== 'imageContainer' || !imageNode.children?.length) return;

        const legacyCaptionId = imageNode.children.find((nestedChildId) => activeSlide.sceneGraph.nodes[nestedChildId]?.subType === 'caption');
        if (!legacyCaptionId) return;

        const siblingCaptionExists = (parentNode.children || []).some((siblingId) => {
          const siblingNode = activeSlide.sceneGraph.nodes[siblingId];
          return siblingNode?.subType === 'caption' && siblingNode.properties?.imageId === imageNode.id;
        });
        if (siblingCaptionExists) return;

        const imageLayout = nextContentLayoutState?.[imageNode.id];
        const legacyCaptionNode = activeSlide.sceneGraph.nodes[legacyCaptionId];
        if (!imageLayout || !legacyCaptionNode) return;

        const topRowSpan = Math.max(0.5, imageLayout.rowSpan / 2);
        const bottomRowSpan = Math.max(0.5, imageLayout.rowSpan - topRowSpan);

        nextContentLayoutState = {
          ...nextContentLayoutState,
          [imageNode.id]: {
            ...imageLayout,
            rowSpan: topRowSpan,
          },
          [legacyCaptionId]: {
            id: legacyCaptionId,
            col: imageLayout.col,
            row: imageLayout.row + topRowSpan,
            colSpan: imageLayout.colSpan,
            rowSpan: bottomRowSpan,
          },
        };

        nextNodes[legacyCaptionId] = {
          ...legacyCaptionNode,
          parent: parentNode.id,
          properties: {
            ...legacyCaptionNode.properties,
            imageId: imageNode.id,
          },
        };

        nextNodes[imageNode.id] = {
          ...imageNode,
          children: imageNode.children.filter((nestedChildId) => nestedChildId !== legacyCaptionId),
        };

        const imageIndex = nextParentChildren.findIndex((currentId) => currentId === imageNode.id);
        if (!nextParentChildren.includes(legacyCaptionId)) {
          nextParentChildren = [...nextParentChildren];
          nextParentChildren.splice(imageIndex + 1, 0, legacyCaptionId);
        }

        changed = true;
      });

      if (changed) {
        nextNodes[parentNode.id] = {
          ...parentNode,
          children: nextParentChildren,
          properties: {
            ...parentNode.properties,
            contentLayoutState: nextContentLayoutState,
          },
        };
      }
    });

    if (!changed) return;

    pushSceneGraphUpdate({
      ...activeSlide.sceneGraph,
      nodes: nextNodes,
    }, {
      trackHistory: true,
      historyBeforeSceneGraph: activeSlide.sceneGraph,
      historyLabel: 'normalize-image-captions',
    });
  }, [activeSlide?.sceneGraph, mode, pushSceneGraphUpdate]);

  const handleUpdateNodeProperties = useCallback((id, props) => {
    if (isEditBlockedByLock(id, Object.keys(props))) return;
    const nextSg = updateNodeProperties(latestSceneGraphRef.current || activeSlide.sceneGraph, id, props);
    pushSceneGraphUpdate(nextSg);
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate, isEditBlockedByLock]);

  // Phase 9a -- layers-panel move up/down. Reuses arrangeNode's existing
  // 'forward'/'backward' ops (already wired to the right-click "Bring
  // forward"/"Send backward" menu items) rather than a new reorder
  // primitive; 'forward' moves one step toward the end of the parent's
  // children array, which is toward the front visually and toward the top
  // of the layers list, since the panel displays front-most first.
  const handleReorderLayer = useCallback((nodeId, direction) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nextSg = arrangeNode(baseSg, nodeId, direction);
    if (nextSg === baseSg) return;
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'reorder' });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate]);

  // Phase 9c -- Symbols panel click-to-place. Same "100 + jitter" default
  // position IconsTemplatesPanel's handleItemClick already uses for a new
  // icon, so a placed instance lands in the same kind of spot a user
  // already expects a freshly-added object to appear.
  const handlePlaceInstance = useCallback((symbolId) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const result = placeInstance(baseSg, symbolId, 100 + Math.random() * 50, 100 + Math.random() * 50);
    if (!result) return;
    pushSceneGraphUpdate(result.sceneGraph, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'place-instance' });
    updateSelection((s) => s.set(result.instanceId));
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate, updateSelection]);

  // Phase 9f -- "Publish as icon": a pure read + browser download, no scene
  // graph mutation, so no history entry. Triggers the JSON artifact and its
  // SVG rendering as two separate same-tab downloads (one per format the
  // spec calls for), not a zip -- keeps this a client-only feature with no
  // new dependency.
  // Phase 3d -- on the admin editor (adminMode) this same artifact is
  // published to the admin endpoint instead of downloaded; see
  // pendingPublishSymbolId/handlePublishIconConfirm below. Not a fork --
  // the artifact-building line is identical, only the destination differs.
  const [pendingPublishSymbolId, setPendingPublishSymbolId] = useState(null);
  const [publishingIcon, setPublishingIcon] = useState(false);
  const [publishIconError, setPublishIconError] = useState(null);

  const handlePublishIcon = useCallback((symbolId) => {
    if (adminMode) {
      setPublishIconError(null);
      setPendingPublishSymbolId(symbolId);
      return;
    }

    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const symbol = baseSg.symbols?.[symbolId];
    if (!symbol) return;

    const artifact = buildIconArtifact(symbol);
    const safeName = (symbol.name || 'icon').replace(/[^a-z0-9-_]+/gi, '-');
    const downloads = [
      [JSON.stringify(artifact, null, 2), 'application/json', `${safeName}.scisketch-icon.json`],
      [iconArtifactToSvgString(artifact), 'image/svg+xml', `${safeName}.svg`],
    ];
    downloads.forEach(([content, type, filename]) => {
      const blobUrl = URL.createObjectURL(new Blob([content], { type }));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    });
  }, [activeSlide.sceneGraph, adminMode]);

  const pendingPublishSymbol = pendingPublishSymbolId
    ? (latestSceneGraphRef.current || activeSlide.sceneGraph)?.symbols?.[pendingPublishSymbolId]
    : null;

  // Phase 3g -- once editIconFileId's load effect (below) imports the
  // published icon as a symbol, publishing THAT symbol again means
  // "republish" (PUT, same fileId) rather than "publish" (POST, new
  // fileId) -- everything else about the flow (open the same modal,
  // build the same artifact) stays identical.
  const [editingIcon, setEditingIcon] = useState(null); // { fileId, symbolId }
  const isRepublish = pendingPublishSymbolId && editingIcon?.symbolId === pendingPublishSymbolId;

  const handlePublishIconConfirm = useCallback(async (name, category, subcategory, variant, tags) => {
    if (!pendingPublishSymbol) return;
    setPublishingIcon(true);
    setPublishIconError(null);
    try {
      const artifact = buildIconArtifact(pendingPublishSymbol);
      const file = new File([JSON.stringify(artifact)], `${name}.json`, { type: 'application/json' });
      if (isRepublish) {
        await replaceIcon(editingIcon.fileId, file);
        showMessage({ type: 'success', title: t('publish.icon.publishedTitle'), message: t('publish.icon.republishedMessage') });
      } else {
        await publishIcon(file, name, category, subcategory, variant, tags);
        showMessage({ type: 'success', title: t('publish.icon.publishedTitle'), message: t('publish.icon.publishedMessage', { name }) });
      }
      setPendingPublishSymbolId(null);
    } catch (err) {
      console.error('Icon publish failed', err);
      setPublishIconError(t('publish.icon.genericError'));
    } finally {
      setPublishingIcon(false);
    }
  }, [pendingPublishSymbol, isRepublish, editingIcon, t]);

  // Phase 3g -- when the admin editor is opened with ?edit=<fileId>, fetch
  // that published icon's bytes and metadata once and import it exactly as
  // the existing "Import icon" (JSON) / library-icon-click (SVG) paths
  // already do -- no new import mechanism, just a different trigger.
  const editImportedRef = useRef(false);
  useEffect(() => {
    if (!adminMode || !editIconFileId || editImportedRef.current) return;
    editImportedRef.current = true;

    (async () => {
      try {
        const [icons, bytesRes] = await Promise.all([
          listPublishedIcons(),
          fetch(`/api/s3/download/${editIconFileId}`),
        ]);
        if (!bytesRes.ok) throw new Error(`Could not load icon (${bytesRes.status})`);
        const meta = icons.find((i) => i.fileId === editIconFileId);
        const contentType = bytesRes.headers.get('content-type') || meta?.contentType || '';
        const text = await bytesRes.text();
        const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;

        if (contentType.includes('json')) {
          const artifact = JSON.parse(text);
          const result = importIconArtifact(baseSg, artifact, { x: 150, y: 150 });
          if (!result) throw new Error('Not a valid icon artifact');
          pushSceneGraphUpdate(result.sceneGraph, {
            trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'edit-published-icon',
          });
          updateSelection((s) => s.set(result.instanceId));
          setEditingIcon({ fileId: editIconFileId, symbolId: result.symbolId });
          showMessage({ type: 'info', message: `Loaded "${meta?.name || 'icon'}" for editing — publish its symbol again to republish.` });
        } else {
          // Raw SVG source: import as an editable shape (Phase 8e path), same
          // as clicking a bundled icon in the library. No symbol exists yet,
          // so there's nothing to auto-target for republish -- the admin
          // uses "Create symbol" (9c) then Publish as icon (9f) as normal,
          // which republishes as a new icon rather than overwriting this one.
          const svgImport = svgStringToPathDescriptors(text);
          const shape = svgImport && buildSvgImportShape(
            { id: `edit-icon-${Date.now()}`, x: 150, y: 150, rotation: 0 }, svgImport,
          );
          if (!shape) throw new Error('Could not parse SVG');
          const nextSg = addNodeToSceneGraph(baseSg, shape);
          pushSceneGraphUpdate(nextSg, {
            trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'edit-published-icon',
          });
          showMessage({ type: 'info', message: `Loaded "${meta?.name || 'icon'}" for editing — use "Create symbol" then Publish to republish it.` });
        }
      } catch (err) {
        console.error('Failed to load icon for editing', err);
        showMessage({ type: 'error', message: err.message || 'Failed to load icon for editing' });
      }
    })();
  }, [adminMode, editIconFileId]);

  const handleImportIcon = useCallback((artifact) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const result = importIconArtifact(baseSg, artifact, { x: 100 + Math.random() * 50, y: 100 + Math.random() * 50 });
    if (!result) return;
    pushSceneGraphUpdate(result.sceneGraph, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'import-icon' });
    updateSelection((s) => s.set(result.instanceId));
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate, updateSelection]);

  /**
   * Phase 9d -- enter "Edit master" on an instance: isolate into it (reusing
   * 9b's mechanism unchanged) and temporarily unlock its whole subtree
   * (materialized children are locked by default, see SymbolUtils.js) so
   * the existing drag/transform/panel/8c-anchor tools can edit them without
   * any new editing machinery. The snapshot taken here, not the unlock
   * itself, is what handleExitEditMaster diffs against for the session's
   * one undo entry -- the unlock is passed trackHistory:false directly
   * rather than relying on the pushSceneGraphUpdate interception, since
   * editingMasterInstanceId hasn't actually been set in this closure yet.
   */
  const handleEnterEditMaster = useCallback((instanceId) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const instanceNode = baseSg.nodes[instanceId];
    if (!instanceNode?.properties?.symbolId) return;

    const nextNodes = { ...baseSg.nodes };
    const unlock = (id) => {
      const node = nextNodes[id];
      if (!node) return;
      nextNodes[id] = { ...node, properties: { ...node.properties, locked: false } };
      (node.children || []).forEach(unlock);
    };
    (instanceNode.children || []).forEach(unlock);

    editMasterHistoryStartRef.current = baseSg;
    editingMasterInstanceIdRef.current = instanceId;
    setEditingMasterInstanceId(instanceId);
    setIsolationStack([instanceId]);
    updateSelection((s) => s.clear());
    pushSceneGraphUpdate({ ...baseSg, nodes: nextNodes }, { trackHistory: false });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate, updateSelection]);

  /**
   * Phase 9d -- exit "Edit master": write the instance's current (edited)
   * children back into the symbol master, bump its rev, re-materialize
   * every instance of it (locking their children again in the process),
   * and push the whole result as one history entry against the snapshot
   * taken at entry -- every intermediate edit during the session was
   * pushed with trackHistory forced off, so this is the session's only
   * undo step.
   */
  const handleExitEditMaster = useCallback(() => {
    const currentSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const instanceId = editingMasterInstanceId;
    const instanceNode = currentSg.nodes[instanceId];
    const symbolId = instanceNode?.properties?.symbolId;
    const result = symbolId ? commitMasterEdit(currentSg, instanceId, symbolId) : null;

    editingMasterInstanceIdRef.current = null;
    setEditingMasterInstanceId(null);
    setIsolationStack([]);
    updateSelection((s) => s.clear());

    if (result) {
      pushSceneGraphUpdate(result, { trackHistory: true, historyBeforeSceneGraph: editMasterHistoryStartRef.current, historyLabel: 'edit-symbol' });
    }
    editMasterHistoryStartRef.current = null;
  }, [activeSlide.sceneGraph, editingMasterInstanceId, pushSceneGraphUpdate, updateSelection]);

  // Phase 9e -- recolour one instance. Each call replaces slotOverrides
  // wholesale (the panel always passes the full merged map) and tracks its
  // own history entry -- unlike edit-master, this isn't a multi-step
  // session, so there's no batching to do.
  const handleApplyInstanceSlotOverride = useCallback((instanceId, slotOverrides) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nextSg = applyInstanceSlotOverrides(baseSg, instanceId, slotOverrides);
    if (!nextSg) return;
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'recolor-instance' });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate]);

  const handleRenameSymbol = useCallback((symbolId, name) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nextSg = renameSymbol(baseSg, symbolId, name);
    if (!nextSg) return;
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'rename-symbol' });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate]);

  const handleRenameSymbolSlot = useCallback((symbolId, slotId, name) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nextSg = renameSymbolSlot(baseSg, symbolId, slotId, name);
    if (!nextSg) return;
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'rename-slot' });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate]);

  const handleUnassignSymbolSlot = useCallback((symbolId, masterNodeId) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nextSg = unassignSlotFromNode(baseSg, symbolId, masterNodeId);
    if (!nextSg) return;
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'unassign-slot' });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate]);

  // Phase 11f -- PublishIconModal's Parts section marks/renames master
  // group nodes. Metadata-only like rename-slot above, so no rev bump.
  const handleToggleSymbolNodePart = useCallback((symbolId, nodeId, isPart) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nextSg = setSymbolNodePart(baseSg, symbolId, nodeId, isPart);
    if (!nextSg) return;
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'mark-icon-part' });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate]);

  const handleRenameSymbolNode = useCallback((symbolId, nodeId, name) => {
    const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
    const nextSg = renameSymbolNode(baseSg, symbolId, nodeId, name);
    if (!nextSg) return;
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'rename-symbol-node' });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate]);

  const buildBrushPoints = useCallback((basePoints, brushConfig, livePoint = null) => {
    const points = [...(basePoints || [])];
    if (livePoint) {
      points.push(livePoint.x, livePoint.y);
    }

    if ((brushConfig?.drawMode || 'freehand') !== 'shape') {
      return points;
    }

    if (points.length < 4) {
      return points;
    }

    const x1 = points[0];
    const y1 = points[1];
    const x2 = points[points.length - 2];
    const y2 = points[points.length - 1];
    const shapeType = brushConfig?.shapeType || 'circle';

    if (shapeType === 'line' || shapeType === 'arrow') {
      return [x1, y1, x2, y2];
    }

    if (shapeType === 'rect') {
      return [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1];
    }

    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = Math.abs(x2 - x1) / 2;
    const ry = Math.abs(y2 - y1) / 2;
    const steps = 24;
    const circlePts = [];

    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * Math.PI * 2;
      circlePts.push(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry);
    }

    return circlePts;
  }, []);

  const finalizeBrushDrawing = useCallback(() => {
    if (!selectedBrush) {
      setIsDrawingBrush(false);
      setDrawingPoints([]);
      setPreviewPoint(null);
      return;
    }

    const normalizedPoints = buildBrushPoints(
      drawingPoints,
      selectedBrush,
      previewPoint ? { x: previewPoint.x, y: previewPoint.y } : null,
    );
    if (normalizedPoints.length < 4) {
      setIsDrawingBrush(false);
      setDrawingPoints([]);
      setPreviewPoint(null);
      return;
    }

    const beforeSceneGraph = latestSceneGraphRef.current || activeSlide?.sceneGraph;
    if (!beforeSceneGraph) {
      setIsDrawingBrush(false);
      setDrawingPoints([]);
      setPreviewPoint(null);
      return;
    }

    const variant = selectedBrush.variant || 'brush';
    const strokeColor = selectedBrush.strokeColor || '#334155';
    const shapeType = selectedBrush.shapeType || 'circle';
    const drawMode = selectedBrush.drawMode || 'freehand';
    const lineStyle = selectedBrush.lineStyle || 'single';

    const newShape = variant === 'pencil'
      ? {
          id: `pencil-${Date.now()}`,
          type: drawMode === 'shape' && shapeType === 'arrow' ? 'arrow' : 'pencil',
          points: normalizedPoints,
          stroke: strokeColor,
          strokeWidth: selectedBrush.strokeWidth || 2,
          tension: drawMode === 'shape' ? 0 : (selectedBrush.tension || 0.5),
          lineType: drawMode === 'shape' ? (shapeType === 'line' || shapeType === 'arrow' ? 'straight' : shapeType) : (selectedBrush.lineType || 'straight'),
          lineStyle,
          x: 0,
          y: 0,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
        }
      : {
          id: `brush-${Date.now()}`,
          type: 'pattern-line',
          points: normalizedPoints,
          spacing: selectedBrush.spacing || 30,
          iconUrl: selectedBrush.iconUrl,
          iconWidth: selectedBrush.iconWidth || 30,
          iconHeight: selectedBrush.iconHeight || 30,
          tension: drawMode === 'shape' ? 0 : (selectedBrush.tension || 0.5),
          stroke: strokeColor,
          drawMode,
          shapeType,
          x: 0,
          y: 0,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
        };

    const nextSceneGraph = addNodeToSceneGraph(beforeSceneGraph, newShape);
    pushSceneGraphUpdate(nextSceneGraph, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: 'add-brush',
    });

    onBrushComplete?.();
    setIsDrawingBrush(false);
    setDrawingPoints([]);
    setPreviewPoint(null);
  }, [activeSlide?.sceneGraph, buildBrushPoints, drawingPoints, previewPoint, onBrushComplete, pushSceneGraphUpdate, selectedBrush]);

  const resetPenDrawing = useCallback(() => {
    setIsDrawingPen(false);
    setPenAnchors([]);
    setPenPreviewPoint(null);
    setPenDraftHandle(null);
    penAnchorDragRef.current = null;
  }, []);

  // Phase 8b -- commits the anchors placed so far into a real "path" scene-graph
  // node, the same shape→addNodeToSceneGraph→pushSceneGraphUpdate(trackHistory)
  // flow finalizeBrushDrawing uses, so it's one undo entry like every other
  // shape creation. `closed` distinguishes "clicked the first anchor" from
  // "Enter/Esc to finish open" -- the caller decides which happened.
  const finalizePenDrawing = useCallback((closed = false) => {
    if (penAnchors.length < 2) {
      resetPenDrawing();
      return;
    }

    const beforeSceneGraph = latestSceneGraphRef.current || activeSlide?.sceneGraph;
    if (!beforeSceneGraph) {
      resetPenDrawing();
      return;
    }

    const xs = penAnchors.map((a) => a.x);
    const ys = penAnchors.map((a) => a.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);

    // Segments are stored relative to the node's own transform position (the
    // same local-coordinate convention 8a's "Convert to path" uses), anchored
    // at the drawing's bounding-box top-left rather than world (0,0).
    const segments = penAnchors.map((a) => ({
      x: a.x - minX,
      y: a.y - minY,
      inX: a.inX || 0,
      inY: a.inY || 0,
      outX: a.outX || 0,
      outY: a.outY || 0,
    }));

    const newShape = {
      id: `path-${Date.now()}`,
      type: 'path',
      x: minX,
      y: minY,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      segments,
      closed,
      pathData: segmentsToPathData(segments, closed),
      width: maxX - minX,
      height: maxY - minY,
      // null (not undefined) -- GradientUtils.getKonvaGradientProps treats
      // null as a deliberate "no fill" and undefined as "use the fallback
      // color," so an open path would otherwise silently gain an implicit
      // fill (canvas closes an open fill path back to its start point).
      fill: closed ? '#c8c8e8' : null,
      stroke: '#334155',
      strokeWidth: 2,
      opacity: 1,
    };

    const nextSceneGraph = addNodeToSceneGraph(beforeSceneGraph, newShape);
    pushSceneGraphUpdate(nextSceneGraph, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: 'add-pen-path',
    });

    onBrushComplete?.();
    resetPenDrawing();
  }, [penAnchors, activeSlide?.sceneGraph, pushSceneGraphUpdate, onBrushComplete, resetPenDrawing]);

  useCanvasView({
    viewport, zoom, setZoom, containerRef, scaleRef, pivotWorldRef, viewportOffsetRef, canvaDimensionsRef, setStagePosition, stageRef, onCameraWheelActivityChange: setIsCameraPanning
  });

  const { handleMouseDown, handleMouseMove, handleMouseUp, handleDoubleClick } = useCanvasSelection({
    activeSlide, stageRef, selectionRectRef, selectionAreaRef, selectedBrush, isDrawingBrush, isCanvasSizeEditing, mode, updateSelection, setShowTransformPanel, setContextMenu, setIsSelecting, setDrawingPoints, drawingPoints, setPreviewPoint, groupIdVsParentMap, setIsDrawingBrush, finalizeBrushDrawing,
    isDrawingPen, penAnchors, setIsDrawingPen, setPenAnchors, setPenPreviewPoint, setPenDraftHandle, penAnchorDragRef, finalizePenDrawing,
    // Phase 9b -- a plain click on empty canvas exits isolation entirely
    // (not one level -- that's what Escape is for), and marquee-select
    // needs the same isolation boundary click-select already respects, or
    // dragging a box while isolated would pick up the true outermost
    // groups instead of resolving to direct children of the isolation root.
    // Phase 9d -- an empty-canvas click while "Edit master" is active commits the session instead of a plain isolation clear.
    isolationRootId, onExitIsolation: () => (editingMasterInstanceId ? handleExitEditMaster() : setIsolationStack([])),
  });

  const interactionHandlers = useCanvasInteraction({
    activeSlide,
    selectedTopLevelIds,
    updateSelection,
    stageRef,
    latestSceneGraphRef,
    pushSceneGraphUpdate,
    setIsDragging,
    dragHistoryStartRef,
    dragChangedRef,
    snapContextRef,
    activeSnapTargets,
    setActiveSnapTargets,
    draggingTransformerRef,
    transformActiveRef,
    transformHistoryStartRef,
    transformChangedRef,
    enableSnapping,
    snapToGrid,
    showGrid,
    snapToRuler,
    showRuler,
    snapToGuidelines,
    showGuidelines,
    gridSize,
    guides,
    shapes: useMemo(() => activeSlide?.sceneGraph ? Object.values(activeSlide.sceneGraph.nodes).filter((n) => n.type !== 'group' && n.type !== 'root') : [], [activeSlide?.sceneGraph]),
    canvaDimensionsRef,
    offsetX: 0,
    offsetY: 0
  });

  useEffect(() => {
    latestSceneGraphRef.current = activeSlide?.sceneGraph || null;
    if (!activeSlide?.sceneGraph?.nodes) return;
    setSelectedIds((currentIds) => currentIds.filter((id) => activeSlide.sceneGraph.nodes[id]));
  }, [activeSlide?.sceneGraph]);

  useEffect(() => {
    dragHistoryStartRef.current = null;
    dragChangedRef.current = false;
    snapContextRef.current = null;
    transformHistoryStartRef.current = null;
    transformChangedRef.current = false;
    transformActiveRef.current = false;
    setIsDragging(false);
    setActiveSnapTargets({ x: null, y: null });
    setSelectedIds([]);
    hoverTransformerRef.current?.nodes([]);
    hoverTransformerRef.current?.getLayer()?.batchDraw();
    draggingTransformerRef.current?.nodes([]);
    draggingTransformerRef.current?.getLayer()?.batchDraw();
    transformerRef.current?.nodes([]);
    transformerRef.current?.getLayer()?.batchDraw();
  }, [activeSlide?.id]);

  // Sync transformer nodes with selectedIds
  useEffect(() => {
    if (!stageRef.current || !transformerRef.current) return;

    if (isEditingPatternLine || isEditingPath) {
      transformerRef.current.nodes([]);
      transformerRef.current.getLayer()?.batchDraw();
      return;
    }

    const stage = stageRef.current;
    const selectedNodes = selectedTopLevelIds.map(id => stage.findOne(`#${id}`)).filter(Boolean);
    transformerRef.current.nodes(selectedNodes);
    transformerRef.current.getLayer()?.batchDraw();
  }, [selectedTopLevelIds, isDragging, isEditingPatternLine, isEditingPath]);

  // Sync canvaDimensionsRef with canvasSize changes (ref-only — CanvasSettings owns setDimensions calls)
  useEffect(() => {
    if (!canvasSize.widthPx || !canvasSize.heightPx) return;
    canvaDimensionsRef.current = { width: canvasSize.widthPx, height: canvasSize.heightPx };
  }, [canvasSize.widthPx, canvasSize.heightPx]);

  useEffect(() => {
    lockAspectRatioRef.current = Boolean(canvasSize.lockAspect);
  }, [canvasSize.lockAspect]);

  useEffect(() => {
    canvaDimensionsUnitRef.current = canvasSize.unit || 'px';
  }, [canvasSize.unit]);

  useEffect(() => {
    if (mode === 'poster') {
      canvaTransformerRef.current?.nodes([]);
      canvaTransformerRef.current?.getLayer()?.batchDraw();
      canvaTransformerLRef.current?.nodes([]);
      canvaTransformerLRef.current?.getLayer()?.batchDraw();
      return;
    }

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
  }, [isCanvasSizeEditing, mode]);

  const boundCanvasTransformBox = useCallback((oldBox, newBox) => {
    if (mode === 'poster') return oldBox;

    const pointer = stageRef.current?.getPointerPosition?.();
    const isOut = pointer ? pointer.x < 0 || pointer.y < 0 : false;
    const node = canvaTransformerRef.current?.nodes?.()[0];

    if (
      isOut ||
      (newBox.width / scaleRef.current).toFixed(5) < 90 ||
      (newBox.height / scaleRef.current).toFixed(5) < 90 ||
      node?.height?.() < 0 ||
      node?.width?.() < 0
    ) {
      if (stageRef.current?.container?.()) {
        stageRef.current.container().style.cursor = 'default';
      }
      requestAnimationFrame(() => {
        canvaTransformerRef.current?.stopTransform?.();
        canvaTransformerLRef.current?.stopTransform?.();
        stageRef.current?.batchDraw?.();
      });
      return oldBox;
    }

    return newBox;
  }, [mode, scaleRef]);

  const setCanvasSizeOnTransform = useCallback((node, newWidth, newHeight) => {
    const deltaWidth = newWidth - node.width();
    const deltaHeight = newHeight - node.height();
    const activeAnchor = activeTransformerRef.current;

    const xShiftNeeded =
      activeAnchor === 'middle-left' ||
      activeAnchor === 'top-left' ||
      activeAnchor === 'bottom-left';
    const yShiftNeeded =
      activeAnchor === 'top-center' ||
      activeAnchor === 'top-left' ||
      activeAnchor === 'top-right';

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

    setFigurePositionsOnAllSlides?.(newWidth, newHeight, activeAnchor);

    const pointer = stageRef.current?.getPointerPosition?.();
    setResizeTooltip({
      width: fromPx(newWidth, canvaDimensionsUnitRef.current).toFixed(2),
      height: fromPx(newHeight, canvaDimensionsUnitRef.current).toFixed(2),
      unit: canvaDimensionsUnitRef.current,
      x: Math.max(0, pointer?.x ?? 0),
      y: Math.max(0, pointer?.y ?? 0),
    });
  }, [setCanvasSize, setFigurePositionsOnAllSlides, setStagePosition, scaleRef]);

  const handleCanvasTransform = useCallback((event) => {
    if (mode === 'poster') return;

    const node = event.target;
    const newWidth = node.width() * node.scaleX();
    const newHeight = node.height() * node.scaleY();

    setCanvaSettingInputState?.({ widthPx: newWidth, heightPx: newHeight });

    if (showRuler) {
      rulerPrevStateRef.current = true;
      setShowRuler(false);
    }

    const pointer = stageRef.current?.getPointerPosition?.();
    setResizeTooltip({
      width: Number(formatNumber(fromPx(newWidth, canvaDimensionsUnitRef.current).toFixed(2))),
      height: Number(formatNumber(fromPx(newHeight, canvaDimensionsUnitRef.current).toFixed(2))),
      unit: canvaDimensionsUnitRef.current,
      x: Math.max(0, pointer?.x ?? 0),
      y: Math.max(0, pointer?.y ?? 0),
    });
  }, [mode, setCanvaSettingInputState, setShowRuler, showRuler]);

  const handleCanvasTransformStart = useCallback((event) => {
    if (mode === 'poster') return;

    const node = event.target;
    const transformer = canvaTransformerRef.current;
    const activeAnchor = transformer?.getActiveAnchor?.();
    activeTransformerRef.current = activeAnchor;

    if (lockAspectRatioRef.current) {
      setAspectRatio(node.width() / node.height());
    }

    const pointer = stageRef.current?.getPointerPosition?.();
    setResizeTooltip({
      width: fromPx(node.width(), canvaDimensionsUnitRef.current).toFixed(2),
      height: fromPx(node.height(), canvaDimensionsUnitRef.current).toFixed(2),
      unit: canvaDimensionsUnitRef.current,
      x: Math.max(0, pointer?.x ?? 0),
      y: Math.max(0, pointer?.y ?? 0),
    });
  }, [mode]);

  const handleCanvasTransformEnd = useCallback((event) => {
    if (mode === 'poster') return;

    const node = event.target;
    let newWidth = node.width() * node.scaleX();
    let newHeight = node.height() * node.scaleY();
    const transformer = canvaTransformerRef.current;
    const activeAnchor = transformer?.getActiveAnchor?.();

    if (
      activeAnchor === 'top-right' ||
      activeAnchor === 'top-left' ||
      activeAnchor === 'bottom-left' ||
      activeAnchor === 'bottom-right'
    ) {
      setCanvasSize((prev) => ({ ...prev, lockAspect: false }));
      lockAspectRatioRef.current = false;
    }

    if (lockAspectRatioRef.current) {
      if (activeAnchor === 'middle-left' || activeAnchor === 'middle-right') {
        newHeight = newWidth / aspectRatio;
        if (newHeight < 90) {
          newHeight = 90;
          newWidth = newHeight * aspectRatio;
        }
      } else if (activeAnchor === 'top-center' || activeAnchor === 'bottom-center') {
        newWidth = newHeight * aspectRatio;
        if (newWidth < 90) {
          newWidth = 90;
          newHeight = newWidth / aspectRatio;
        }
      }
    }

    setCanvasSizeOnTransform(node, newWidth, newHeight);
    setResizeTooltip(null);
    setShowRuler(rulerPrevStateRef.current == null ? showRuler : rulerPrevStateRef.current);
    rulerPrevStateRef.current = null;
    activeTransformerRef.current = null;
  }, [aspectRatio, mode, setCanvasSize, setCanvasSizeOnTransform, setShowRuler, showRuler]);

  // Register capture callback for thumbnails (use a stable ref-based approach)
  const captureRef = useRef(null);
  useEffect(() => {
    captureRef.current = () => stageRef.current?.toDataURL({ pixelRatio: 0.25 });
  });
  useEffect(() => {
    if (!onRegisterCapture) return;
    onRegisterCapture(() => captureRef.current?.());
  }, [onRegisterCapture]);

  // Keyboard shortcuts — use refs to avoid stale closures
  const selectedIdsRef = useRef(selectedIds);
  useEffect(() => { selectedIdsRef.current = selectedIds; }, [selectedIds]);
  const activeSlideRef = useRef(activeSlide);
  useEffect(() => { activeSlideRef.current = activeSlide; }, [activeSlide]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const ids = selectedIdsRef.current;
      const slide = activeSlideRef.current;
      if (!slide?.sceneGraph) return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (ids.length === 0 || mode === 'poster') return;
        e.preventDefault();
        const nudge = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -nudge : e.key === 'ArrowRight' ? nudge : 0;
        const dy = e.key === 'ArrowUp' ? -nudge : e.key === 'ArrowDown' ? nudge : 0;

        let nextSg = slide.sceneGraph;
        let moved = false;
        ids.forEach((id) => {
          const node = nextSg.nodes[id];
          // BF2 (D3) -- isNodeLocked so a nudge on a locked group's child
          // is blocked too, matching drag/resize; this already-existing
          // check only ever saw the node's own flag.
          if (node && !isNodeLocked(nextSg, id)) {
            nextSg = updateNodeTransform(nextSg, id, {
              x: node.transform.x + dx,
              y: node.transform.y + dy,
            });
            moved = true;
          }
        });
        if (!moved) return;
        pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'nudge' });
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (editingPathId && selectedAnchorIndex != null) {
          handleDeleteAnchor(selectedAnchorIndex);
          return;
        }
        if (ids.length > 0 && mode !== 'poster') {
          // BF2 -- a third, independent delete path (Delete/Backspace key),
          // separate from handleAction's 'delete' branch and EditorPanel's
          // inline onDelete. Found live: locking a shape and pressing
          // Delete deleted it anyway, because this path was never guarded.
          const deletableIds = ids.filter((id) => !isNodeLocked(slide.sceneGraph, id));
          if (deletableIds.length > 0) {
            const nextSg = deletableIds.reduce((sg, id) => removeNodeFromSceneGraph(sg, id), slide.sceneGraph);
            pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'delete' });
            updateSelection((s) => { deletableIds.forEach((id) => s.remove(id)); });
          }
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'g') {
        e.preventDefault();
        // SC2c -- grouping instance children would insert a group into the instance's materialized subtree.
        if (hasLockedInstanceChild(slide.sceneGraph, selectedTopLevelIds, editingMasterInstanceIdRef.current)) return;
        if (ids.length >= 2) {
          const { sceneGraph: nextSg, newGroupId } = groupSelectedNodes(slide.sceneGraph, selectedTopLevelIds);
          if (nextSg) {
            pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'group' });
            updateSelection((s) => s.set(newGroupId ? [newGroupId] : []));
          }
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (selectedGroupId && !hasLockedInstanceChild(slide.sceneGraph, [selectedGroupId], editingMasterInstanceIdRef.current)) {
          const result = ungroupOneLevel(slide.sceneGraph, selectedGroupId);
          if (result?.sceneGraph) {
            pushSceneGraphUpdate(result.sceneGraph, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'ungroup' });
            updateSelection((s) => s.clear());
          }
        }
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'd') {
        if (ids.length === 0 || mode === 'poster') return;
        e.preventDefault();
        // SC2c -- a duplicate would carry `symbolChildOf` and land at the root as an orphaned instance child.
        if (hasLockedInstanceChild(slide.sceneGraph, ids, editingMasterInstanceIdRef.current)) return;

        let nextSg = slide.sceneGraph;
        const duplicatedIds = [];

        ids.forEach((id) => {
          const node = nextSg.nodes[id];
          if (!node || node.type === 'root' || node.type === 'group') return;

          const duplicateShape = {
            id: `${node.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: node.type,
            x: (node.transform?.x || 0) + 24,
            y: (node.transform?.y || 0) + 24,
            rotation: node.transform?.rotation || 0,
            scaleX: node.transform?.scaleX || 1,
            scaleY: node.transform?.scaleY || 1,
            ...node.properties,
            // BF2 (D5) -- duplicate is allowed on a locked node, but it
            // must produce an independent, unlocked copy, not another
            // locked one. Found live: Cmd+D on a locked shape silently
            // created a second locked shape (draggable: false on both).
            locked: false,
          };

          nextSg = addNodeToSceneGraph(nextSg, duplicateShape);
          duplicatedIds.push(duplicateShape.id);
        });

        if (!duplicatedIds.length) return;

        pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'duplicate' });
        updateSelection((selectionState) => selectionState.set(duplicatedIds));
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'x')) {
        if (ids.length === 0 || mode === 'poster') return;
        e.preventDefault();
        const isCut = e.key.toLowerCase() === 'x';

        const copiedNodes = ids
          .map((id) => slide.sceneGraph.nodes[id])
          .filter((node) => node && node.type !== 'root' && node.type !== 'group');
        if (!copiedNodes.length) return;
        internalClipboard = copiedNodes.map((node) => ({
          type: node.type,
          transform: { ...node.transform },
          properties: { ...node.properties },
        }));

        if (isCut) {
          // BF2 -- cut is delete-with-a-clipboard-copy; the copy above is
          // harmless (a locked shape's data can still be read), but the
          // removal has to follow the exact same rule as a plain Delete.
          const cuttableIds = ids.filter((id) => !isNodeLocked(slide.sceneGraph, id));
          if (cuttableIds.length > 0) {
            const nextSg = cuttableIds.reduce((sg, id) => removeNodeFromSceneGraph(sg, id), slide.sceneGraph);
            pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'cut' });
            updateSelection((s) => { cuttableIds.forEach((id) => s.remove(id)); });
          }
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'v') {
        if (!internalClipboard?.length || mode === 'poster') return;
        e.preventDefault();
        // SC2c -- same orphan problem as duplicate: pasted instance-child data would carry `symbolChildOf`.
        if (clipboardHasLockedInstanceChild(internalClipboard, editingMasterInstanceIdRef.current)) return;

        let nextSg = slide.sceneGraph;
        const pastedIds = [];
        internalClipboard.forEach((clip) => {
          const pastedShape = {
            id: `${clip.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: clip.type,
            x: (clip.transform?.x || 0) + 24,
            y: (clip.transform?.y || 0) + 24,
            rotation: clip.transform?.rotation || 0,
            scaleX: clip.transform?.scaleX || 1,
            scaleY: clip.transform?.scaleY || 1,
            ...clip.properties,
            // BF2 (D5) -- same reasoning as duplicate: a paste of a
            // locked shape's clipboard data must not recreate a second
            // locked shape.
            locked: false,
          };
          nextSg = addNodeToSceneGraph(nextSg, pastedShape);
          pastedIds.push(pastedShape.id);
        });

        if (!pastedIds.length) return;
        pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: slide.sceneGraph, historyLabel: 'paste' });
        updateSelection((selectionState) => selectionState.set(pastedIds));
        return;
      }

      if (e.key === 'Escape' && isDrawingBrush) {
        setIsDrawingBrush(false);
        setDrawingPoints([]);
        setPreviewPoint(null);
        return;
      }

      if (e.key === 'Escape' && editingPatternLineId) {
        setEditingPatternLineId(null);
        return;
      }

      if (e.key === 'Escape' && editingPathId) {
        setEditingPathId(null);
        setSelectedAnchorIndex(null);
        return;
      }

      // Phase 9b -- Escape exits isolation one level at a time, after
      // path-edit and pattern-line (which take priority since they can be
      // entered from inside an isolated group and should close first).
      // Phase 9d -- the last pop out of an "Edit master" session commits it
      // (write-back + propagate) instead of a plain isolation pop.
      if (e.key === 'Escape' && isolationStack.length) {
        if (isolationStack.length === 1 && editingMasterInstanceId) {
          handleExitEditMaster();
        } else {
          setIsolationStack((stack) => stack.slice(0, -1));
        }
        return;
      }

      if (e.key === 'Enter' && isDrawingBrush) {
        e.preventDefault();
        finalizeBrushDrawing();
        return;
      }

      // Phase 8b spec: "Enter/Esc to finish open" -- both keys commit the
      // in-progress pen path as open, distinct from clicking the first
      // anchor (which closes it). Unlike the brush's Escape, this doesn't
      // discard -- it's the written accept path for an open path.
      if ((e.key === 'Escape' || e.key === 'Enter') && isDrawingPen) {
        e.preventDefault();
        finalizePenDrawing(false);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingPatternLineId, finalizeBrushDrawing, isDrawingBrush, mode, pushSceneGraphUpdate, selectedGroupId, selectedTopLevelIds, updateSelection, isDrawingPen, finalizePenDrawing, editingPathId, selectedAnchorIndex, handleDeleteAnchor, isolationStack, editingMasterInstanceId, handleExitEditMaster]);

  // Phase 10b -- pasting an image copied from outside the app (e.g. a
  // screenshot) places it on the canvas. This is the native browser `paste`
  // event, entirely separate from the app's own Cmd+V keydown handler above
  // (which pastes from `internalClipboard`, a plain JS variable, not the OS
  // clipboard) -- the two can't conflict since they're different event
  // types, and this one no-ops whenever the OS clipboard has no image data,
  // leaving the internal-shape paste path completely undisturbed.
  useEffect(() => {
    const handlePaste = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;

      const items = Array.from(e.clipboardData?.items || []);
      const imageItem = items.find((item) => item.kind === 'file' && /^image\//.test(item.type));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;

      e.preventDefault();
      const slide = activeSlideRef.current;
      if (!slide?.sceneGraph) return;

      const stage = stageRef.current;
      const pointer = stage?.getPointerPosition();
      let pos = { x: 100, y: 100 };
      if (stage) {
        const transform = stage.getAbsoluteTransform().copy();
        transform.invert();
        pos = transform.point(pointer || { x: stage.width() / 2, y: stage.height() / 2 });
      }

      uploadAndBuildImageShape(file).then(({ shape }) => {
        shape.x = pos.x - shape.width / 2;
        shape.y = pos.y - shape.height / 2;
        const baseSg = latestSceneGraphRef.current || slide.sceneGraph;
        const nextSg = addNodeToSceneGraph(baseSg, shape);
        pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'paste-image' });
      }).catch((err) => {
        console.error('Failed to paste image', err);
        showMessage?.({ type: 'error', message: err.message || 'Could not paste image' });
      });
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [pushSceneGraphUpdate, showMessage]);

  const handleHover = useCallback((node, isSelectedInGroup, konvaNode, isGroup = false) => {
    if (isDragging || isEditingPatternLine || isEditingPath || !konvaNode) return;

    setHoveredId(node.id);
    const stage = stageRef.current;
    if (stage) {
      stage.container().style.cursor = 'move';
    }

    if (isGroup) {
      setHoveredGroupId(node.id);
      if (hoverTransformerRef.current) {
        hoverTransformerRef.current.nodes([konvaNode]);
        hoverTransformerRef.current.getLayer()?.batchDraw();
      }
      return;
    }

    if (isSelectedInGroup && (!selectedIds.includes(getRootGroup(node.id, groupIdVsParentMap, isolationRootId)) || selectedIds.length > 1)) {
      const groupNode = stageRef.current?.findOne(`#${getRootGroup(node.id, groupIdVsParentMap, isolationRootId)}`);
      if (groupNode && hoverTransformerRef.current) {
        hoverTransformerRef.current.nodes([groupNode]);
        hoverTransformerRef.current.getLayer()?.batchDraw();
        setHoveredGroupId(groupNode.id());
      }
      return;
    }

    if (!isSelectedInGroup && (!selectedIds.length || (selectedIds.length === 1 && !selectedIds.includes(node.id)) || selectedIds.length > 1)) {
      if (hoverTransformerRef.current) {
        hoverTransformerRef.current.nodes([konvaNode]);
        hoverTransformerRef.current.getLayer()?.batchDraw();
      }
    }
  }, [isDragging, isEditingPatternLine, isEditingPath, selectedIds, groupIdVsParentMap, isolationRootId]);

  const handleUnhover = useCallback(() => {
    setHoveredId(null); setHoveredGroupId(null);
    const stage = stageRef.current;
    if (stage) {
      stage.container().style.cursor = "default";
    }
    hoverTransformerRef.current?.nodes([]);
    hoverTransformerRef.current?.getLayer()?.batchDraw();
  }, []);

  /**
   * Right-click handler for a shape. Preserves an existing multi-selection
   * when the clicked shape is already part of it, so Align/Group/Arrange
   * apply to the whole selection instead of collapsing to one shape.
   */
  const handleContextMenu = useCallback((e, id, isSelectedInGroup) => {
    e.evt.preventDefault();
    const rootId = isSelectedInGroup ? getRootGroup(id, groupIdVsParentMap, isolationRootId) : id;
    if (!selectedIds.includes(rootId)) {
      updateSelection(s => s.set(rootId));
    }
    setContextMenu({ x: e.evt.clientX, y: e.evt.clientY });
  }, [updateSelection, groupIdVsParentMap, selectedIds, isolationRootId]);

  const isSelectionTransformerVisible = useMemo(() => (
    (!isCameraPanning) &&
    (!isDragging) &&
    (selectedIds.length > 0) &&
    (!isEditingPatternLine) &&
    (!isEditingPath) &&
    (!isPreviewing) &&
    (!isAdjusting) &&
    (!isExporting)
  ), [isAdjusting, isCameraPanning, isDragging, isEditingPatternLine, isEditingPath, isPreviewing, isExporting, selectedIds.length]);

  const isHoverTransformerVisible = useMemo(() => (
    (!isCameraPanning) &&
    (!isEditingPatternLine) &&
    (!isEditingPath) &&
    (!isSelectionTransformerVisible) &&
    Boolean(hoveredId || hoveredGroupId)
  ), [hoveredGroupId, hoveredId, isCameraPanning, isEditingPatternLine, isEditingPath, isSelectionTransformerVisible]);

  useEffect(() => {
    if (!isSelectionTransformerVisible && !isEditingPatternLine && !isEditingPath) return;
    setHoveredId(null);
    setHoveredGroupId(null);
    hoverTransformerRef.current?.nodes([]);
    hoverTransformerRef.current?.getLayer()?.batchDraw();
  }, [isEditingPatternLine, isEditingPath, isSelectionTransformerVisible]);

  const renderShape = useCallback((shape, parentGroupId = null) => {
    if (shape.id === editingTextId) return null; // hidden behind the InPlaceEditor overlay while its text is being edited
    return (
      <RenderShape
        key={shape.id}
        shape={shape}
        isSelected={selectedIds.includes(shape.id)}
        isDragging={isDragging}
        // Phase 9b -- a direct child of the isolation root behaves like a
        // top-level shape (draggable, selects itself) even though it's
        // still structurally nested.
        isSelectedInGroup={!!parentGroupId && parentGroupId !== isolationRootId}
        handlers={interactionHandlers}
        onHover={handleHover}
        onUnhover={handleUnhover}
        onContextMenu={handleContextMenu}
        updateSelection={updateSelection}
        groupIdVsParentMap={groupIdVsParentMap}
        isolationRootId={isolationRootId}
        KonvaShapeRenderer={KonvaShapeRenderer}
      />
    );
  }, [selectedIds, isDragging, interactionHandlers, handleHover, handleUnhover, handleContextMenu, updateSelection, groupIdVsParentMap, editingTextId, isolationRootId]);

  const renderTree = useMemo(() => activeSlide?.sceneGraph ? sceneGraphToRenderTree(activeSlide.sceneGraph) : [], [activeSlide?.sceneGraph]);
  const getPosterCanvasSize = useCallback(() => ({
    width: canvaDimensionsRef?.current.width || activeSlide?.width || 800,
    height: canvaDimensionsRef?.current.height || activeSlide?.height || 600,
  }), [activeSlide?.width, activeSlide?.height]);

  const getPosterContentBounds = useCallback(() => {
    const { width, height } = getPosterCanvasSize();
    return { x: 0, y: 0, width, height };
  }, [getPosterCanvasSize]);

  const getPosterBlockHeaderHeight = useCallback((node) => {
    if (node?.subType === 'title') return 0;
    const hasHeader = (node?.children || []).some(
      (childId) => activeSlide?.sceneGraph?.nodes?.[childId]?.subType === 'header'
    );
    if (!hasHeader) return 0;
    return node?.properties?.headerHeight ?? activeSlide?.settings?.headerHeight ?? (0.75 * DPI);
  }, [activeSlide?.sceneGraph, activeSlide?.settings?.headerHeight]);

  const getPosterBlockBodyBoundsForRender = useCallback((node, renderedParent) => {
    const headerHeight = getPosterBlockHeaderHeight(node);
    return {
      x: renderedParent.x,
      y: renderedParent.y + headerHeight,
      width: renderedParent.width,
      height: Math.max(0, renderedParent.height - headerHeight),
      headerHeight,
    };
  }, [getPosterBlockHeaderHeight]);

  const getRenderedPosterBlockBounds = useCallback((node, renderedLayout) => {
    return getRenderedPosterBlockBoundsForLayout(
      node,
      renderedLayout,
      activeSlide?.settings?.gap ?? GAP,
      activeSlide?.numCols || 1
    );
  }, [activeSlide?.numCols, activeSlide?.settings?.gap]);

  const getNestedPosterContentLayouts = useCallback((node, renderedParent, layoutStateOverride = null, coordinateSpace = 'local') => {
    if (!node || !renderedParent) return {};

    const contentGap = node.properties?.contentMargin ?? 0;
    const contentNumCols = node.properties?.contentNumCols || 1;
    const contentNumRows = node.properties?.contentNumRows || 1;
    const contentLayoutState = layoutStateOverride || node.properties?.contentLayoutState || {};
    const bodyBounds = getPosterBlockBodyBoundsForRender(node, renderedParent);

    const baseLayouts = computeAllSectionLayouts(
      contentLayoutState,
      { width: bodyBounds.width, height: bodyBounds.height },
      contentNumCols,
      contentNumRows,
      contentGap
    );

    return Object.fromEntries(
      Object.entries(baseLayouts)
        .filter(([id]) => !id.endsWith('-header'))
        .map(([id, layout]) => {
          if (coordinateSpace === 'canvas') {
            return [id, { ...layout, x: layout.x + bodyBounds.x, y: layout.y + bodyBounds.y }];
          }
          return [id, { ...layout, x: layout.x, y: layout.y + bodyBounds.headerHeight }];
        })
    );
  }, [getPosterBlockBodyBoundsForRender]);

  const findPosterCaptionTargetImageId = useCallback((parentNode, renderedParent, canvasPos, sceneGraphOverride = null) => {
    if (!parentNode || !renderedParent) return null;
    const sceneGraph = sceneGraphOverride || activeSlide?.sceneGraph || latestSceneGraphRef.current;

    const nestedRendered = getNestedPosterContentLayouts(parentNode, renderedParent, null, 'canvas');
    const imageNodes = Object.entries(nestedRendered)
      .filter(([id]) => sceneGraph?.nodes?.[id]?.subType === 'imageContainer')
      .map(([id, layout]) => ({ id, ...layout }));

    const target = imageNodes.find((img) => getDistanceToRect(canvasPos, img) < 40);
    return target?.id || null;
  }, [activeSlide?.sceneGraph, getNestedPosterContentLayouts, latestSceneGraphRef]);

  const getPosterInsertionPreview = useCallback((worldPos, cycleIndex = 0, componentType = null) => {
    if (!worldPos) return null;
    const sceneGraph = latestSceneGraphRef.current || activeSlide?.sceneGraph;
    if (!sceneGraph?.nodes) return null;
    const canvasPos = { x: worldPos.x, y: worldPos.y };
    const posterGap = activeSlide?.settings?.gap ?? GAP;
    const rootLayoutState = committedRootLayoutRef.current || activeSlide?.layoutState || {};
    const renderedCanvasSections = computeAllSectionLayouts(
      rootLayoutState,
      getPosterCanvasSize(),
      activeSlide?.numCols || 1,
      activeSlide?.numRows || 1,
      posterGap
    );
    const allRenderedCanvas = Object.values(renderedCanvasSections).map((section) => {
      const node = sceneGraph.nodes?.[section.id];
      return node ? getRenderedPosterBlockBounds(node, section) : section;
    });
    const normalizedType = componentType?.toLowerCase();

    const isContentComponent = ['header', 'text', 'imagecontainer', 'caption'].includes(normalizedType);
    const isLayoutComponent = ['section', 'title'].includes(normalizedType);

    if (isContentComponent) {
      const hoveredSection = allRenderedCanvas.find((section) => {
        const node = sceneGraph.nodes?.[section.id];
        if (!node || (node.subType !== 'section' && node.subType !== 'title')) return false;

        const bodyBounds = getPosterBlockBodyBoundsForRender(node, section);
        return canvasPos.x >= section.x &&
          canvasPos.x <= section.x + section.width &&
          canvasPos.y >= bodyBounds.y &&
          canvasPos.y <= bodyBounds.y + bodyBounds.height;
      });

      if (!hoveredSection) return null;

      const node = sceneGraph.nodes?.[hoveredSection.id];
      if (!node) return null;

      const renderedSection = hoveredSection;
      const bodyBounds = getPosterBlockBodyBoundsForRender(node, renderedSection);
      if (normalizedType === 'caption') {
        const imageId = findPosterCaptionTargetImageId(node, renderedSection, canvasPos, sceneGraph);
        if (!imageId) return null;
      }

      const nestedRendered = Object.values(getNestedPosterContentLayouts(node, renderedSection, null, 'canvas'));
      const intent = getSectionInsertionIntent(
        canvasPos,
        nestedRendered,
        {
          x: bodyBounds.x,
          y: bodyBounds.y,
          width: bodyBounds.width,
          height: bodyBounds.height,
        },
        false,
        cycleIndex
      );

      return intent ? { ...intent, parentId: node.id } : null;
    }

    if (!isLayoutComponent) return null;

    let hasTopTitle = false;
    const renderedSectionsForIntent = allRenderedCanvas.filter((section) => {
      const node = sceneGraph.nodes?.[section.id];
      const isTopTitle = node?.subType === 'title' && section.row < 0.01;
      if (isTopTitle) hasTopTitle = true;
      return !isTopTitle;
    });

    let explicitFallback = null;
    if (!renderedSectionsForIntent.length && allRenderedCanvas.length > 0) {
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
  }, [activeSlide?.layoutState, activeSlide?.numCols, activeSlide?.numRows, activeSlide?.sceneGraph, activeSlide?.settings?.gap, findPosterCaptionTargetImageId, getNestedPosterContentLayouts, getPosterBlockBodyBoundsForRender, getPosterCanvasSize, getPosterContentBounds, getRenderedPosterBlockBounds, latestSceneGraphRef]);

  const canvasSections = useMemo(() => {
    const posterGap = activeSlide?.settings?.gap ?? GAP;
    const isRootResize = resizeDragRef.current && !resizeDragRef.current.parentId;
    const rootState = isRootResize ? previewLayoutState : (committedRootLayoutState || activeSlide?.layoutState || {});
    return computeAllSectionLayouts(
      rootState,
      getPosterCanvasSize(),
      activeSlide?.numCols || 1,
      activeSlide?.numRows || 1,
      posterGap
    );
  }, [activeSlide, committedRootLayoutState, getPosterCanvasSize, previewLayoutState]);

  triggerPreviewUpdateRef.current = () => {
    if (lastDragHoverPosRef.current) {
      const preview = getPosterInsertionPreview(lastDragHoverPosRef.current, groupCycleIndexRef.current, currentDragComponentTypeRef.current);
      setPosterInsertionPreview(preview?.type === 'empty' ? null : preview);
    }
  };

  const schedulePreviewLayoutState = useCallback((nextLayout) => {
    pendingPreviewLayoutRef.current = nextLayout;
    previewLayoutStateRef.current = nextLayout;

    const session = ensureResizePerfSession('layout', {
      handleId: resizeDragRef.current?.handle?.id,
      parentId: resizeDragRef.current?.parentId ?? null,
      orientation: resizeDragRef.current?.handle?.orientation,
    });
    const queuedAt = getPerfNow();

    if (session) {
      session.scheduledFrames += 1;
    }

    if (previewLayoutFrameRef.current) return;

    previewLayoutFrameRef.current = requestAnimationFrame(() => {
      const flushStart = getPerfNow();
      previewLayoutFrameRef.current = null;
      const activeSession = resizePerfSessionRef.current;
      if (activeSession?.kind === 'layout') {
        activeSession.flushedFrames += 1;
        activeSession.maxQueueMs = Math.max(activeSession.maxQueueMs, flushStart - queuedAt);
        activeSession.lastStateSetAt = flushStart;

        if ((flushStart - queuedAt) > 16) {
          emitCanvasPerf('layout:slow-queue', {
            queueMs: Number((flushStart - queuedAt).toFixed(2)),
            handleId: activeSession.handleId,
            parentId: activeSession.parentId,
          });
        }
      }
      setPreviewLayoutState(pendingPreviewLayoutRef.current);

      const flushMs = getPerfNow() - flushStart;
      if (activeSession?.kind === 'layout') {
        activeSession.maxFlushMs = Math.max(activeSession.maxFlushMs, flushMs);
      }
    });
  }, [ensureResizePerfSession]);

  const handleStageMouseMove = (e) => {
    handleMouseMove(e);

    if (resizeDragRef.current) {
      e.evt.preventDefault();
      const stage = stageRef.current;
      const pointer = stage?.getPointerPosition();
      if (!stage || !pointer) return;

      const worldPos = pointerToWorld(stage, pointer);
      if (!worldPos) return;

      const dragInfo = resizeDragRef.current;
      const { handle, startPos, initialLayoutState, colWidth, rowHeight, gap } = dragInfo;
      ensureResizePerfSession('layout', {
        handleId: handle.id,
        parentId: dragInfo.parentId ?? null,
        orientation: handle.orientation,
      });
      const isVertical = handle.orientation === 'vertical';
      const deltaPx = isVertical ? (worldPos.x - startPos.x) : (worldPos.y - startPos.y);
      const unitSize = isVertical ? (colWidth + gap) : (rowHeight + gap);
      const deltaGridUnits = deltaPx / unitSize;

      const computeStart = getPerfNow();
      const nextLayout = applyHandleResize(
        initialLayoutState,
        handle,
        deltaGridUnits,
        colWidth,
        rowHeight
      );
      const computeMs = getPerfNow() - computeStart;
      const session = resizePerfSessionRef.current;
      if (session?.kind === 'layout') {
        session.moveSamples += 1;
        session.maxComputeMs = Math.max(session.maxComputeMs, computeMs);
        if (computeMs > 8) {
          emitCanvasPerf('layout:slow-compute', {
            computeMs: Number(computeMs.toFixed(2)),
            handleId: session.handleId,
            parentId: session.parentId,
            moveSamples: session.moveSamples,
          });
        }
      }

      const finalLayout = nextLayout || initialLayoutState;
      schedulePreviewLayoutState(finalLayout);
      return;
    }

    if (!isSelecting) return;
    const stage = stageRef.current;
    const pointer = stage.getPointerPosition();
    const world = pointerToWorld(stage, pointer);
    if (!world) return;

    selectionAreaRef.current.x2 = world.x;
    selectionAreaRef.current.y2 = world.y;

    const rect = selectionRectRef.current;
    rect.visible(true);
    rect.setAttrs({
      x: Math.min(selectionAreaRef.current.x1, selectionAreaRef.current.x2),
      y: Math.min(selectionAreaRef.current.y1, selectionAreaRef.current.y2),
      width: Math.abs(selectionAreaRef.current.x2 - selectionAreaRef.current.x1),
      height: Math.abs(selectionAreaRef.current.y2 - selectionAreaRef.current.y1),
    });
    rect.getLayer().batchDraw();
  };

  const handleStageMouseUp = (e) => {
    if (resizeDragRef.current) {
        const { parentId } = resizeDragRef.current;
        const finalLayout = previewLayoutStateRef.current;
        let persistMs = 0;
        if (finalLayout) {
          const persistStart = getPerfNow();
          if (parentId) {
            handleUpdateNodeProperties(parentId, { contentLayoutState: finalLayout });
          } else {
            committedRootLayoutRef.current = finalLayout;
            onResizeLayout(finalLayout);
          }
          persistMs = getPerfNow() - persistStart;
          const session = resizePerfSessionRef.current;
          if (session?.kind === 'layout') {
            session.maxPersistMs = Math.max(session.maxPersistMs, persistMs);
          }
        }
        resizeDragRef.current = null;
        if (previewLayoutFrameRef.current) {
          cancelAnimationFrame(previewLayoutFrameRef.current);
          previewLayoutFrameRef.current = null;
        }
        pendingPreviewLayoutRef.current = null;
        setPreviewLayoutState(null);
        previewLayoutStateRef.current = null;
        setIsDragging(false);
        finishResizePerfSession('layout', 'mouseup', {
          parentId,
          persistedLayout: Boolean(finalLayout),
          persistMs: Number(persistMs.toFixed(2)),
        });
        return;
    }
    handleMouseUp(e, isSelecting);
    setIsSelecting(false);
  };

  const renderScene = () => {
    const offsetX = 0, offsetY = 0;
    if (mode === 'poster') {
      const sceneGraph = activeSlide.sceneGraph || latestSceneGraphRef.current;
      const rootNode = sceneGraph?.nodes?.[sceneGraph?.root];
      if (!rootNode) return null;
      if (!(rootNode.children || []).length) {
        return <RenderEmptyCanvas width={canvaDimensionsRef.current.width} height={canvaDimensionsRef.current.height} invScale={1 / (zoom / 100)} brand={brand} setFloatingMenu={setFloatingMenu} stageRef={stageRef} offsetX={offsetX} offsetY={offsetY} />;
      }
      return rootNode.children.map(nid => {
        const node = sceneGraph.nodes[nid];
        if (node.subType === 'section' || node.subType === 'title') {
          return <RenderPosterLayoutBlock 
            key={node.id} node={node} activeSlide={activeSlide} canvasSections={canvasSections} 
            getPosterContentBounds={getPosterContentBounds}
            getPosterBlockHeaderHeight={getPosterBlockHeaderHeight}
            getNestedRenderedContentLayouts={getNestedPosterContentLayouts}
            updateSelection={updateSelection} selectedIds={selectedIds} zoom={zoom} brand={brand} editingNodeId={editingNodeId}
            setFloatingMenu={setFloatingMenu} setEditingNodeId={setEditingNodeId} setEditingNodeLayout={setEditingNodeLayout} 
            setEditingNodeProps={setEditingNodeProps} handleUpdateNodeProperties={handleUpdateNodeProperties} 
            onAttachCaption={onAttachCaption} onRequestAddImage={setImageImportRequest} frameSizesRef={imageFrameSizesRef} stageRef={stageRef} previewLayoutState={previewLayoutState} resizeDragRef={resizeDragRef} 
            offsetX={offsetX} offsetY={offsetY} isPreviewing={isPreviewing} isExporting={isExporting}
          />;
        }
        return null;
      });
    }

    return renderTree.map((item) => {
      if (item.type === 'group') {
        groupIdVsParentMap[item.id] = null;
        return <RenderGroup
          key={item.id} group={item} selectedIds={selectedIds} selectedGroupId={selectedGroupId} isDragging={isDragging}
          handlers={interactionHandlers} groupIdVsParentMap={groupIdVsParentMap} isolationRootId={isolationRootId} onHover={handleHover}
          onUnhover={handleUnhover} onContextMenu={handleContextMenu} updateSelection={updateSelection} renderShape={renderShape}
        />;
      }
      return renderShape(item.shape);
    });
  };

  const shapes = useMemo(() => activeSlide?.sceneGraph ? Object.values(activeSlide.sceneGraph.nodes).filter(n => n.type !== 'group' && n.type !== 'root') : [], [activeSlide?.sceneGraph]);
  const shapesById = useMemo(() => Object.fromEntries(shapes.map((shape) => [shape.id, shape])), [shapes]);
  const selectedShape = selectedIds.length === 1 ? shapes.find(s => s.id === selectedIds[0]) : null;

  const [selectionClientRect, setSelectionClientRect] = useState(null);
  const toolbarManualOffsetRef = useRef(null);

  // SC2 (BF2) -- outside an Edit-master session, a symbol instance's children are structurally locked and the
  // intended affordance is "Edit master", not Unlock or the geometry actions (which isEditBlockedByLock turns
  // into no-ops, while `locked` itself is a lock-safe key and would silently unlock the child). When the
  // selection's top-level ids are all children of the same instance (only reachable inside isolation: a normal
  // click selects the instance itself, whose top-level id is the instance, not its children), this is that
  // instance's id and the floating toolbar offers Edit master instead; otherwise null (plain groups, normal
  // symbol selections, Edit-master sessions).
  const instanceChildOwnerId = useMemo(() => {
    if (editingMasterInstanceId || mode === 'poster' || !selectedTopLevelIds.length) return null;
    const nodes = activeSlide?.sceneGraph?.nodes;
    if (!nodes) return null;
    const owners = new Set();
    for (const id of selectedTopLevelIds) {
      const node = nodes[id];
      if (!node || !isInstanceChild(node)) return null;
      owners.add(node.properties.symbolChildOf);
    }
    return owners.size === 1 ? Array.from(owners)[0] : null;
  }, [editingMasterInstanceId, mode, selectedTopLevelIds, activeSlide?.sceneGraph]);

  // BF5 -- the floating toolbar (and BF3b's on-canvas name label) both need
  // the current selection's real screen-space rect, not just a "something
  // is selected" flag. Computed once here, from the Transformer, rather
  // than each consumer independently querying Konva with its own idea of
  // "the selection rect" -- see handoff.md, BF5/BF3b share this on purpose.
  // Deferred one frame so the Transformer has attached its nodes for the
  // new selection before getClientRect() is read.
  useEffect(() => {
    if (mode === 'poster' || (!selectedShape && selectedIds.length === 0)) {
      setSelectionClientRect(null);
      return;
    }
    const raf = requestAnimationFrame(() => {
      const transformer = transformerRef.current;
      if (!transformer || !transformer.nodes().length) {
        setSelectionClientRect(null);
        return;
      }
      setSelectionClientRect(transformer.getClientRect());
    });
    return () => cancelAnimationFrame(raf);
  }, [mode, selectedShape, selectedIds, activeSlide?.sceneGraph]);

  // BF3b -- text for the on-canvas selection label. `selectedTopLevelIds`
  // is already the correctly-resolved set of outermost selected objects
  // (a click deep inside a group climbs to the group, per getTopLevelGroup)
  // so a single top-level id is exactly "what's selected" regardless of
  // whether the user clicked a group, a plain shape, or an instance --
  // nameForNode (shared with the Layers panel, BF3) resolves all three the
  // same way. More than one top-level id is a genuine multi-select.
  const selectionLabelText = useMemo(() => {
    if (mode === 'poster' || !activeSlide?.sceneGraph) return null;
    if (selectedTopLevelIds.length > 1) return t('sketch.selection.objectsCount', { count: selectedTopLevelIds.length });
    if (selectedTopLevelIds.length === 1) {
      const node = activeSlide.sceneGraph.nodes[selectedTopLevelIds[0]];
      return node ? nameForNode(node, activeSlide.sceneGraph, t) : null;
    }
    return null;
  }, [mode, selectedTopLevelIds, activeSlide?.sceneGraph, t]);
  // Phase 9e -- a selected symbol instance is `type: 'group'`, so it's never
  // in `shapes` (that list explicitly excludes groups) and its own click
  // expands `selectedIds` to its leaf descendants, never `[instanceId]`
  // itself -- `selectedShape` alone can never resolve to it. Falls back to
  // it only when no individual leaf/shape is separately selected, so
  // clicking a specific child (e.g. inside an edit-master session) still
  // takes priority, unchanged.
  const selectedInstanceShape = selectedTopLevelIds.length === 1
    ? (() => {
        const node = activeSlide?.sceneGraph?.nodes?.[selectedTopLevelIds[0]];
        return node?.properties?.symbolId ? node : null;
      })()
    : null;
  const editorShape = useMemo(() => {
    if (!isEditorPinned) return selectedShape || selectedInstanceShape;
    if (selectedShape || selectedInstanceShape) return selectedShape || selectedInstanceShape;
    return pinnedEditorShapeId ? (shapesById[pinnedEditorShapeId] || null) : null;
  }, [isEditorPinned, selectedShape, selectedInstanceShape, pinnedEditorShapeId, shapesById]);
  const editablePatternPoints = Array.isArray(selectedShape?.properties?.points) ? selectedShape.properties.points : [];
  const isEditingPatternLine = selectedShape?.type === 'pattern-line' && editingPatternLineId === selectedShape.id && editablePatternPoints.length >= 4;

  const editableSegments = Array.isArray(selectedShape?.properties?.segments) ? selectedShape.properties.segments : [];
  const isEditingPath = (selectedShape?.type === 'path' || selectedShape?.type === 'bioPath') && editingPathId === selectedShape.id && editableSegments.length >= 2;

  // The "sync transformer nodes" effect above reads isEditingPath in its own
  // dependency array, but that effect is declared textually before
  // isEditingPath's assignment here -- its dep-array read is therefore always
  // one render stale (this file transpiles const to var-like semantics; see
  // the pre-existing isEditingPatternLine pattern used the same way above).
  // Exiting path-edit mode via Escape needs the Transformer to reattach on
  // the SAME render, not one render late, so this second effect -- declared
  // after isEditingPath is actually assigned -- handles that transition
  // correctly instead of reordering the working pattern-line code above.
  useEffect(() => {
    if (isEditingPath || isEditingPatternLine) return;
    if (!stageRef.current || !transformerRef.current) return;
    const stage = stageRef.current;
    const selectedNodes = selectedTopLevelIds.map((id) => stage.findOne(`#${id}`)).filter(Boolean);
    transformerRef.current.nodes(selectedNodes);
    transformerRef.current.getLayer()?.batchDraw();
  }, [isEditingPath, isEditingPatternLine, selectedTopLevelIds]);

  useEffect(() => {
    if (mode === 'poster') {
      setIsEditorPinned(false);
      setPinnedEditorShapeId(null);
      setDismissedEditorShapeId(null);
      return;
    }

    if (!isEditorPinned) {
      setPinnedEditorShapeId(null);
      return;
    }

    if (selectedShape?.id) {
      setPinnedEditorShapeId(selectedShape.id);
      return;
    }

    if (pinnedEditorShapeId && !shapesById[pinnedEditorShapeId]) {
      setPinnedEditorShapeId(null);
    }
  }, [mode, isEditorPinned, selectedShape, pinnedEditorShapeId, shapesById]);

  // A dismissal (the panel's close button) only holds for the shape it was
  // made on; selecting anything else, or nothing, lets the panel open again.
  const selectedEditorTargetId = selectedShape?.id || selectedInstanceShape?.id || null;
  useEffect(() => {
    if (!selectedEditorTargetId) {
      setDismissedEditorShapeId(null);
      return;
    }
    setDismissedEditorShapeId((prev) => (prev && prev !== selectedEditorTargetId ? null : prev));
  }, [selectedEditorTargetId]);

  useEffect(() => {
    if (!editingPatternLineId) return;
    if (selectedIds.length !== 1 || selectedIds[0] !== editingPatternLineId) {
      setEditingPatternLineId(null);
    }
  }, [editingPatternLineId, selectedIds]);

  useEffect(() => {
    if (!editingPathId) return;
    if (selectedIds.length !== 1 || selectedIds[0] !== editingPathId) {
      setEditingPathId(null);
      setSelectedAnchorIndex(null);
    }
  }, [editingPathId, selectedIds]);

  // EditorPanel visibility policy (illustration mode only):
  // - Opens when exactly one shape (or one symbol instance) is selected
  //   (EP1), unless the user closed it for that same shape
  // - The context action (editPanel) reopens it after a dismissal
  // - Auto-close when selection is invalid for editor
  useEffect(() => {
    if (mode === 'poster') {
      setIsEditorPinned(false);
      setPinnedEditorShapeId(null);
      setDismissedEditorShapeId(null);
      setShowEditorPanel(false);
      return;
    }

    if (isEditorPinned) {
      setShowEditorPanel(Boolean(editorShape));
      return;
    }

    const hasValidSingleSelection =
      (selectedIds.length === 1 && selectedShape && dismissedEditorShapeId !== selectedShape.id) ||
      (selectedInstanceShape && dismissedEditorShapeId !== selectedInstanceShape.id);

    setShowEditorPanel(Boolean(hasValidSingleSelection));
  }, [selectedIds, selectedShape, selectedInstanceShape, editorShape, isEditorPinned, mode, dismissedEditorShapeId]);

  // Notify parent when editor panel visibility changes
  useEffect(() => {
    onEditorPanelChange?.(showEditorPanel);
  }, [showEditorPanel, onEditorPanelChange]);

  // Move the Konva camera instead of CSS wrappers so canvas content truly shifts left.
  useEffect(() => {
    if (mode === 'poster') {
      if (!isEditorShiftAppliedRef.current) return;
      setStagePosition((prev) => ({ ...prev, x: prev.x - EDITOR_FOCUS_TOTAL_SHIFT_X }));
      isEditorShiftAppliedRef.current = false;
      return;
    }

    if (showEditorPanel && !isEditorShiftAppliedRef.current) {
      // Add a small extra gap so the panel and canvas do not feel visually cramped.
      setStagePosition((prev) => ({ ...prev, x: prev.x + EDITOR_FOCUS_TOTAL_SHIFT_X }));
      isEditorShiftAppliedRef.current = true;
      return;
    }

    if (!showEditorPanel && isEditorShiftAppliedRef.current) {
      setStagePosition((prev) => ({ ...prev, x: prev.x - EDITOR_FOCUS_TOTAL_SHIFT_X }));
      isEditorShiftAppliedRef.current = false;
    }
  }, [showEditorPanel, mode, setStagePosition]);

  const handleUpdateShape = (updates) => {
    if (!selectedShape) return;
    if (isEditBlockedByLock(selectedShape.id, Object.keys(updates))) return;
    const transformKeys = ['x', 'y', 'rotation', 'scaleX', 'scaleY', 'skewX', 'skewY'];
    const transformUpdates = {};
    const propertyUpdates = {};
    Object.entries(updates).forEach(([key, value]) => {
      (transformKeys.includes(key) ? transformUpdates : propertyUpdates)[key] = value;
    });

    let nextSg = activeSlide.sceneGraph;
    if (Object.keys(transformUpdates).length) {
      nextSg = updateNodeTransform(nextSg, selectedShape.id, transformUpdates);
      // Self-heal: earlier bug wrote scaleX/scaleY/rotation into .properties via
      // updateNodeProperties, which wins over .transform in the render-tree
      // flatten (SceneGraphUtils.js spreads .properties last) and never gets
      // cleared again -- any node touched by that bug stays corrupted forever
      // unless these stale keys are stripped the next time it's edited here.
      const node = nextSg.nodes[selectedShape.id];
      if (transformKeys.some((key) => key in (node.properties || {}))) {
        const cleanedProperties = { ...node.properties };
        transformKeys.forEach((key) => delete cleanedProperties[key]);
        nextSg = {
          ...nextSg,
          nodes: { ...nextSg.nodes, [selectedShape.id]: { ...node, properties: cleanedProperties } },
        };
      }
    }
    if (Object.keys(propertyUpdates).length) {
      nextSg = updateNodeProperties(nextSg, selectedShape.id, propertyUpdates);
    }
    pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: "update-properties" });
  };

  const handleUpdateShapeNoHistory = useCallback((shapeId, updates) => {
    if (!shapeId) return;
    if (isEditBlockedByLock(shapeId, Object.keys(updates))) return;
    const baseSceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    if (!baseSceneGraph) return;
    const nextSg = updateNodeProperties(baseSceneGraph, shapeId, updates);
    pushSceneGraphUpdate(nextSg, { trackHistory: false });
  }, [activeSlide.sceneGraph, pushSceneGraphUpdate, isEditBlockedByLock]);

  // ── Phase 8c: direct-selection anchor/handle editing ──────────────────────
  // segments is always the source of truth; pathData is regenerated on every
  // edit here, same rule 8a's data model spec states. bbox width/height are
  // recomputed too so gradient-extent fallbacks (GradientUtils) don't go
  // stale after a reshape.

  const segmentsBBox = (segments) => {
    const xs = segments.map((s) => s.x);
    const ys = segments.map((s) => s.y);
    return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  };

  const commitPathSegments = (segments, withHistory) => {
    if (!selectedShape) return;
    const closed = selectedShape.properties?.closed || false;
    const updates = {
      segments,
      pathData: segmentsToPathData(segments, closed),
      ...segmentsBBox(segments),
    };
    if (withHistory) handleUpdateShape(updates);
    else handleUpdateShapeNoHistory(selectedShape.id, updates);
  };

  const handleAnchorDragMove = useCallback((index, localX, localY) => {
    const segments = editableSegments.map((s, i) => (i === index ? { ...s, x: localX, y: localY } : s));
    commitPathSegments(segments, false);
  }, [editableSegments, selectedShape]);

  const handleAnchorDragEnd = useCallback((index, localX, localY) => {
    const segments = editableSegments.map((s, i) => (i === index ? { ...s, x: localX, y: localY } : s));
    commitPathSegments(segments, true);
  }, [editableSegments, selectedShape]);

  // `which` is 'in' or 'out'. A smooth anchor mirrors the opposite handle so
  // the curve stays tangent-continuous through the anchor; a corner anchor
  // moves independently.
  const handleHandleDragMove = useCallback((index, which, dx, dy) => {
    const segments = editableSegments.map((s, i) => {
      if (i !== index) return s;
      const next = { ...s, [`${which}X`]: dx, [`${which}Y`]: dy };
      if (s.smooth) {
        const other = which === 'out' ? 'in' : 'out';
        next[`${other}X`] = -dx;
        next[`${other}Y`] = -dy;
      }
      return next;
    });
    commitPathSegments(segments, false);
  }, [editableSegments, selectedShape]);

  const handleHandleDragEnd = useCallback((index, which, dx, dy) => {
    const segments = editableSegments.map((s, i) => {
      if (i !== index) return s;
      const next = { ...s, [`${which}X`]: dx, [`${which}Y`]: dy };
      if (s.smooth) {
        const other = which === 'out' ? 'in' : 'out';
        next[`${other}X`] = -dx;
        next[`${other}Y`] = -dy;
      }
      return next;
    });
    commitPathSegments(segments, true);
  }, [editableSegments, selectedShape]);

  // Double-click an anchor to toggle corner<->smooth. Turning smooth on
  // mirrors whichever handle is already pulled out (or the out-handle by
  // default if both are zero) so the toggle itself is one undo entry, not a
  // silent no-op the user then has to drag to see.
  const handleToggleAnchorSmooth = useCallback((index) => {
    const segments = editableSegments.map((s, i) => {
      if (i !== index) return s;
      const turningOn = !s.smooth;
      const next = { ...s, smooth: turningOn };
      if (turningOn) {
        const hasOut = next.outX || next.outY;
        const hasIn = next.inX || next.inY;
        if (hasOut) { next.inX = -next.outX; next.inY = -next.outY; }
        else if (hasIn) { next.outX = -next.inX; next.outY = -next.inY; }
      }
      return next;
    });
    commitPathSegments(segments, true);
  }, [editableSegments, selectedShape]);

  // Removing an anchor reconnects its neighbors using their existing
  // handles as-is -- a simple, predictable result, not a curve refit.
  const handleDeleteAnchor = useCallback((index) => {
    if (editableSegments.length <= 2) return;
    const segments = editableSegments.filter((_, i) => i !== index);
    setSelectedAnchorIndex(null);
    commitPathSegments(segments, true);
  }, [editableSegments, selectedShape]);

  // Clicking the path's own stroke (not an anchor) inserts a new anchor
  // exactly on the curve via De Casteljau subdivision, so the shape doesn't
  // kink at the insertion point.
  const handlePathStrokeClick = useCallback((localPoint) => {
    const closed = selectedShape?.properties?.closed || false;
    const hit = findClosestPointOnPath(editableSegments, closed, localPoint);
    if (!hit) return;
    const n = editableSegments.length;
    const a = editableSegments[hit.segmentIndex];
    const b = editableSegments[(hit.segmentIndex + 1) % n];
    const { updatedA, newAnchor, updatedB } = splitCubicBezierAt(a, b, hit.t);
    const segments = [...editableSegments];
    segments[hit.segmentIndex] = updatedA;
    segments[(hit.segmentIndex + 1) % n] = updatedB;
    segments.splice(hit.segmentIndex + 1, 0, newAnchor);
    commitPathSegments(segments, true);
  }, [editableSegments, selectedShape]);

  const handleArrange = (type) => {
    if (selectedIds.length === 0) return;

    let nextSg = latestSceneGraphRef.current || activeSlide.sceneGraph;

    // BF2 (D5) -- z-order changes the rendered result, so it's blocked
    // outright on a locked node (never in the D4 allow-list).
    const arrangeableIds = selectedIds.filter((id) => !isNodeLocked(nextSg, id));

    // Process each selected id in order
    arrangeableIds.forEach(id => {
      nextSg = arrangeNode(nextSg, id, type);
    });

    if (nextSg !== activeSlide.sceneGraph) {
      pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: 'arrange' });
    }
  };

  const handleFlip = (dir) => {
    if (!selectedShape) return;
    const updates = dir === 'horizontal' 
      ? { scaleX: (selectedShape.transform?.scaleX || 1) * -1 }
      : { scaleY: (selectedShape.transform?.scaleY || 1) * -1 };
    handleUpdateShape(updates);
  };

  const handleCrop = () => {
    // Stub for crop; no-op until crop tool is built
    console.warn('Crop not implemented yet');
  };

  const handleDuplicateSelection = useCallback(() => {
    if (!selectedIds.length) return;

    const beforeSceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    if (!beforeSceneGraph?.nodes) return;
    // SC2c -- see the Cmd+D shortcut: no duplicating (orphaning) instance children outside Edit master.
    if (hasLockedInstanceChild(beforeSceneGraph, selectedIds, editingMasterInstanceIdRef.current)) return;

    let nextSg = beforeSceneGraph;
    const duplicatedIds = [];

    selectedIds.forEach((id) => {
      const node = beforeSceneGraph.nodes[id];
      if (!node || node.type === 'root' || node.type === 'group') return;

      const duplicateShape = {
        id: `${node.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: node.type,
        x: (node.transform?.x || 0) + 24,
        y: (node.transform?.y || 0) + 24,
        rotation: node.transform?.rotation || 0,
        scaleX: node.transform?.scaleX || 1,
        scaleY: node.transform?.scaleY || 1,
        ...node.properties,
        // BF2 (D5) -- duplicate must produce an independent, unlocked
        // copy even when the source is locked (see the identical fix on
        // the Cmd+D keyboard-shortcut path above, which is where this
        // was actually caught live).
        locked: false,
      };

      nextSg = addNodeToSceneGraph(nextSg, duplicateShape);
      duplicatedIds.push(duplicateShape.id);
    });

    if (!duplicatedIds.length) return;

    pushSceneGraphUpdate(nextSg, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: 'duplicate',
    });
    updateSelection((selectionState) => selectionState.set(duplicatedIds));
  }, [selectedIds, activeSlide.sceneGraph, pushSceneGraphUpdate, updateSelection]);

  // Phase 8a: replace convertible primitives (or the primitives inside a compound
  // shape's Group, one path per visually distinct sub-element) with real editable
  // path nodes carrying properties.segments/closed/pathData, via PathGeometry.js.
  // Same node id is kept for single-descriptor conversions (and for the wrapping
  // Group in the compound case) so selection and position survive untouched, and
  // the whole batch is one pushSceneGraphUpdate -- one history entry, one undo.
  const handleConvertToPath = useCallback(() => {
    const beforeSceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    if (!beforeSceneGraph?.nodes) return;

    const targetIds = selectedIds.length ? selectedIds : (selectedShape ? [selectedShape.id] : []);
    if (!targetIds.length) return;

    let nextNodes = beforeSceneGraph.nodes;
    let changed = false;
    const timestamp = new Date().toISOString();

    targetIds.forEach((id) => {
      const node = nextNodes[id];
      if (!node || !CONVERTIBLE_SHAPE_TYPES.has(node.type)) return;
      // BF2 (D4) -- converting changes geometry/type, not in the
      // lock-safe allow-list (locked/visible/name), so it's refused like
      // any other appearance/geometry edit.
      if (isNodeLocked({ ...beforeSceneGraph, nodes: nextNodes }, id)) return;

      const flatShape = {
        id: node.id,
        type: node.type,
        x: node.transform?.x || 0,
        y: node.transform?.y || 0,
        rotation: node.transform?.rotation || 0,
        scaleX: node.transform?.scaleX || 1,
        scaleY: node.transform?.scaleY || 1,
        ...node.properties,
      };

      const descriptors = shapeToSegments(flatShape);
      if (!descriptors || descriptors.length === 0) return;

      // Bounding box across every descriptor's anchors -- becomes the converted
      // node's width/height. GradientUtils.getKonvaGradientProps falls back to
      // shape.width/shape.radius for its extent, keyed generically (not by the
      // original type), so a converted node needs those set or a gradient's
      // radius/length silently reverts to GradientUtils' own 50px default.
      const allPoints = descriptors.flatMap((d) => d.segments);
      const minX = Math.min(...allPoints.map((p) => p.x));
      const maxX = Math.max(...allPoints.map((p) => p.x));
      const minY = Math.min(...allPoints.map((p) => p.y));
      const maxY = Math.max(...allPoints.map((p) => p.y));
      const bbox = { width: maxX - minX, height: maxY - minY };

      if (descriptors.length === 1) {
        const { segments, closed, fill, stroke, strokeWidth, opacity, dash } = descriptors[0];
        nextNodes = {
          ...nextNodes,
          [id]: {
            ...node,
            type: 'path',
            properties: {
              ...node.properties,
              ...bbox,
              segments,
              closed,
              pathData: segmentsToPathData(segments, closed),
              fill,
              stroke,
              strokeWidth,
              opacity: opacity ?? node.properties?.opacity ?? 1,
              dash,
            },
            metadata: { ...node.metadata, modifiedAt: timestamp },
          },
        };
      } else {
        // Compound shape (different sub-elements need different fills) -- becomes
        // a Group of path children. dropShadow/innerShadow/glowEffect/blendMode
        // stay on the Group's own properties, unchanged, matching how the
        // renderer already applies those at the Group level for bio*/diagram
        // compound shapes (see ShapeUtils.jsx's `bodyFillProps` comment) rather
        // than per child -- only the geometry-only props (radius, numPoints, …)
        // are meaningless on a group and are dropped by not carrying them over.
        const childIds = descriptors.map((_, i) => `${id}-path-${i}`);
        const childNodes = {};
        descriptors.forEach((desc, i) => {
          const { segments, closed, fill, stroke, strokeWidth, opacity, dash } = desc;
          childNodes[childIds[i]] = {
            id: childIds[i],
            type: 'path',
            parent: id,
            children: [],
            transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
            properties: {
              visible: true,
              draggable: true,
              locked: false,
              segments,
              closed,
              pathData: segmentsToPathData(segments, closed),
              fill,
              stroke,
              strokeWidth,
              opacity: opacity ?? 1,
              dash,
            },
            metadata: { createdAt: timestamp, modifiedAt: timestamp },
          };
        });

        nextNodes = {
          ...nextNodes,
          [id]: {
            ...node,
            type: 'group',
            children: childIds,
            properties: {
              ...node.properties,
              ...bbox,
              visible: node.properties?.visible ?? true,
              draggable: node.properties?.draggable ?? true,
              locked: node.properties?.locked ?? false,
            },
            metadata: { ...node.metadata, modifiedAt: timestamp },
          },
          ...childNodes,
        };
      }

      changed = true;
    });

    if (!changed) return;

    const nextSg = { ...beforeSceneGraph, nodes: nextNodes };
    pushSceneGraphUpdate(nextSg, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: 'convert-to-path',
    });
  }, [selectedIds, selectedShape, activeSlide.sceneGraph, pushSceneGraphUpdate]);

  // Phase 8d -- boolean ops on a 2+ selection. Each input's segments live in
  // its OWN local space (relative to its own transform), but paper.js has no
  // notion of that -- combining raw local pathData would ignore each shape's
  // actual position/rotation/scale. transformSegments bakes each shape's
  // full transform into its pathData first so the op runs in one shared
  // (world) space, matching what the user visually sees overlapping.
  const handleBooleanOp = useCallback(async (opType) => {
    const beforeSceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    if (!beforeSceneGraph?.nodes) return;

    const targetIds = selectedTopLevelIds;
    if (targetIds.length < 2) return;
    // BF2 -- a boolean op consumes and removes every source shape,
    // replacing them with one new combined shape; refuse it if any
    // source is locked, same reasoning as delete.
    if (targetIds.some((id) => isNodeLocked(beforeSceneGraph, id))) return;

    const worldPathDatas = [];
    targetIds.forEach((id) => {
      const node = beforeSceneGraph.nodes[id];
      if (!node) return;
      const transform = node.transform || {};

      let localSegments;
      let closed;
      if ((node.type === 'path' || node.type === 'bioPath') && Array.isArray(node.properties?.segments)) {
        localSegments = node.properties.segments;
        closed = node.properties.closed || false;
      } else if (CONVERTIBLE_SHAPE_TYPES.has(node.type)) {
        const flatShape = {
          id: node.id,
          type: node.type,
          x: transform.x || 0,
          y: transform.y || 0,
          rotation: transform.rotation || 0,
          scaleX: transform.scaleX || 1,
          scaleY: transform.scaleY || 1,
          ...node.properties,
        };
        const descriptors = shapeToSegments(flatShape);
        if (!descriptors?.length) return;
        // A compound shape's own separate-fill sub-elements (e.g. bioCell's
        // body+nucleus) aren't a single boolean-op input -- take only the
        // first (outermost/body) descriptor rather than silently combining
        // sub-elements that were never meant to merge.
        localSegments = descriptors[0].segments;
        closed = descriptors[0].closed;
      } else {
        return;
      }

      const worldSegments = transformSegments(localSegments, transform);
      worldPathDatas.push(segmentsToPathData(worldSegments, closed));
    });

    if (worldPathDatas.length < 2) return;

    const resultPathData = await booleanOpReduce(worldPathDatas, opType);
    const groups = pathDataToSegmentGroups(resultPathData);
    if (!groups.length) return;

    const allPoints = groups.flatMap((g) => g.segments);
    const minX = Math.min(...allPoints.map((p) => p.x));
    const minY = Math.min(...allPoints.map((p) => p.y));
    const maxX = Math.max(...allPoints.map((p) => p.x));
    const maxY = Math.max(...allPoints.map((p) => p.y));

    const localGroups = groups.map((g) => ({
      closed: g.closed,
      segments: g.segments.map((s) => ({ ...s, x: s.x - minX, y: s.y - minY })),
    }));

    // A single-boundary result (the common case, and the accept-criteria
    // example) is fully re-editable via 8c: segments/pathData both derive
    // from the same data, per the "pathData is derived, never hand-edited"
    // rule. A compound result (the op produced a hole) renders correctly
    // either way, but 8c's overlay only understands one flat segment list --
    // documented limitation, not a silent one: segments/closed reflect only
    // the outer boundary, while pathData keeps every subpath so the hole
    // still displays right.
    const primary = localGroups[0];
    const finalPathData = localGroups.length > 1
      ? segmentGroupsToPathData(localGroups)
      : segmentsToPathData(primary.segments, primary.closed);

    const timestamp = new Date().toISOString();
    const newId = `path-${Date.now()}`;
    const rootId = beforeSceneGraph.root;
    let nextNodes = { ...beforeSceneGraph.nodes };
    targetIds.forEach((id) => { delete nextNodes[id]; });
    nextNodes[rootId] = {
      ...nextNodes[rootId],
      children: nextNodes[rootId].children.filter((id) => !targetIds.includes(id)).concat(newId),
    };
    nextNodes[newId] = {
      id: newId,
      type: 'path',
      parent: rootId,
      children: [],
      transform: { x: minX, y: minY, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
      properties: {
        visible: true,
        draggable: true,
        locked: false,
        segments: primary.segments,
        closed: primary.closed,
        pathData: finalPathData,
        width: maxX - minX,
        height: maxY - minY,
        fill: '#c8c8e8',
        stroke: '#334155',
        strokeWidth: 2,
        opacity: 1,
      },
      metadata: { createdAt: timestamp, modifiedAt: timestamp },
    };

    const nextSg = { ...beforeSceneGraph, nodes: nextNodes };
    pushSceneGraphUpdate(nextSg, {
      trackHistory: true,
      historyBeforeSceneGraph: beforeSceneGraph,
      historyLabel: `boolean-${opType}`,
    });
    updateSelection((s) => s.set(newId));
  }, [selectedTopLevelIds, activeSlide.sceneGraph, pushSceneGraphUpdate, updateSelection]);

  const handleSelectAllSame = useCallback((matchToken = null) => {
    const sceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
    if (!sceneGraph?.nodes || !selectedShape) return;

    const matchingIds = Object.values(sceneGraph.nodes)
      .filter((node) => node && node.type !== 'root' && node.type !== 'group')
      .filter((node) => node.type === selectedShape.type)
      .filter((node) => {
        if (!matchToken) return true;
        const candidates = [
          node.properties?.iconId,
          node.properties?.url,
          node.properties?.name,
          node.properties?.iconName,
          node.properties?.src,
        ];
        return candidates.some((value) => value === matchToken);
      })
      .map((node) => node.id);

    if (!matchingIds.length) return;
    updateSelection((selectionState) => selectionState.set(matchingIds));
  }, [activeSlide.sceneGraph, selectedShape, updateSelection]);

  const handleAction = (action, payload) => {
    if (action === 'delete') {
      // BF2 (D5) -- delete is the whole point of locking, so it's blocked
      // outright rather than checked against the D4 allow-list. A locked
      // id among the selection stays selected instead of being silently
      // dropped from the selection along with the ones that did delete.
      const deletableIds = selectedIds.filter((id) => !isNodeLocked(activeSlide.sceneGraph, id));
      if (deletableIds.length > 0) {
        const nextSg = deletableIds.reduce((sg, id) => removeNodeFromSceneGraph(sg, id), activeSlide.sceneGraph);
        pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: "delete" });
        updateSelection(s => { deletableIds.forEach((id) => s.remove(id)); });
      }
    } else if (action === 'duplicate') {
      handleDuplicateSelection();
    } else if (action === 'convertToPath') {
      handleConvertToPath();
    } else if (action === 'transform') {
      if (payload?.clientX != null) {
        frozenTransformPosRef.current = { x: payload.clientX, y: payload.clientY + 12 };
      }
      setShowTransformPanel(true);
    } else if (action === 'editPanel') {
      // `editorShape` is null unless exactly one shape (or one instance child)
      // is selected, and the panel is rendered as `showEditorPanel &&
      // editorShape`. Opening it without one shifted the stage aside for a
      // panel that never rendered, leaving a blank gutter.
      if (mode !== 'poster' && editorShape) {
        setDismissedEditorShapeId(null);
        setShowEditorPanel(true);
      }
    } else if (action === 'lock') {
      handleUpdateShape({ locked: true });
    } else if (action === 'unlock') {
      handleUpdateShape({ locked: false });
    } else if (action === 'lockAll' || action === 'unlockAll' || action === 'lockOthers') {
      console.warn(`Action ${action} not fully implemented yet`);
    } else if (action === 'selectSameType') {
      handleSelectAllSame();
    } else if (['alignLeft', 'alignCenter', 'alignRight', 'alignTop', 'alignMiddle', 'alignBottom'].includes(action)) {
      // Single selection aligns to canvas bounds; 2+ aligns to their own bounding box.
      if (selectedIds.length === 0 || !stageRef.current) return;
      const stage = stageRef.current;

      const nodesById = new Map(
        selectedIds
          .map((id) => [id, stage.findOne(`#${id}`)])
          .filter(([, node]) => Boolean(node))
      );
      if (nodesById.size === 0) return;

      const targetBounds = nodesById.size === 1
        ? {
          left: 0,
          top: 0,
          right: canvaDimensionsRef.current.width,
          bottom: canvaDimensionsRef.current.height,
          centerX: canvaDimensionsRef.current.width / 2,
          centerY: canvaDimensionsRef.current.height / 2,
        }
        : computeSelectionWorldBounds(Array.from(nodesById.values()), stage);

      const baseSceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
      let nextSg = baseSceneGraph;

      nodesById.forEach((node, id) => {
        const sceneNode = baseSceneGraph.nodes[id];
        if (!sceneNode) return;
        // BF2 (D5, extends the spec's named call sites) -- align moves a
        // node's position exactly like arrange changes its z-order, so it
        // gets the same treatment: a locked node still contributes to the
        // target bounds (it's still part of "the group" being aligned to),
        // it just doesn't move itself.
        if (isNodeLocked(baseSceneGraph, id)) return;
        const bounds = getShapeWorldBounds(node, stage);
        const currentX = sceneNode.transform?.x || 0;
        const currentY = sceneNode.transform?.y || 0;

        let deltaX = 0;
        let deltaY = 0;
        if (action === 'alignLeft') deltaX = targetBounds.left - bounds.left;
        else if (action === 'alignCenter') deltaX = targetBounds.centerX - bounds.centerX;
        else if (action === 'alignRight') deltaX = targetBounds.right - bounds.right;
        else if (action === 'alignTop') deltaY = targetBounds.top - bounds.top;
        else if (action === 'alignMiddle') deltaY = targetBounds.centerY - bounds.centerY;
        else if (action === 'alignBottom') deltaY = targetBounds.bottom - bounds.bottom;

        nextSg = updateNodeTransform(nextSg, id, { x: currentX + deltaX, y: currentY + deltaY });
      });

      if (nextSg !== baseSceneGraph) {
        pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSceneGraph, historyLabel: 'align' });
      }
    } else if (action === 'group') {
      // Mirrors the Cmd+G shortcut's inline logic (~line 988), duplicated rather than shared -- see that handler's own closure.
      // SC2c -- same refusal as the Cmd+G shortcut.
      if (hasLockedInstanceChild(activeSlide.sceneGraph, selectedTopLevelIds, editingMasterInstanceIdRef.current)) return;
      if (selectedTopLevelIds.length >= 2) {
        const { sceneGraph: nextSg, newGroupId } = groupSelectedNodes(activeSlide.sceneGraph, selectedTopLevelIds);
        if (nextSg) {
          pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: 'group' });
          updateSelection((s) => s.set(newGroupId ? [newGroupId] : []));
        }
      }
    } else if (['booleanUnite', 'booleanSubtract', 'booleanIntersect', 'booleanExclude'].includes(action)) {
      const opType = { booleanUnite: 'unite', booleanSubtract: 'subtract', booleanIntersect: 'intersect', booleanExclude: 'exclude' }[action];
      handleBooleanOp(opType);
    } else if (action === 'createSymbol') {
      // Phase 9c -- mirrors the 'group' case above: same selection input
      // (selectedTopLevelIds), same history/selection pattern, different
      // scene-graph transform (createSymbolFromNodes lifts the subtree into
      // sceneGraph.symbols and replaces it in place with an instance,
      // rather than just wrapping it in a plain group).
      // SC2c -- lifting an instance's own children into a new symbol would nest one inside the instance.
      if (hasLockedInstanceChild(activeSlide.sceneGraph, selectedTopLevelIds, editingMasterInstanceIdRef.current)) return;
      if (selectedTopLevelIds.length >= 1) {
        const result = createSymbolFromNodes(activeSlide.sceneGraph, selectedTopLevelIds);
        if (result?.sceneGraph) {
          pushSceneGraphUpdate(result.sceneGraph, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: 'create-symbol' });
          updateSelection((s) => s.set(result.instanceId));
        }
      }
    } else if (action === 'editMaster') {
      if (selectedTopLevelIds.length === 1) handleEnterEditMaster(selectedTopLevelIds[0]);
    } else if (action === 'detachInstance') {
      // Phase 9c -- selectedIds is NOT the instance id here: Selection.add()
      // expands any group selection (an instance included) to its full set
      // of leaf descendant ids, same as it does for an ordinary group.
      // selectedTopLevelIds is what collapses that back to the one group id
      // (see isInstanceSelected's own computation at the ShapeContextMenu
      // call site, which already relies on this same collapse).
      if (selectedTopLevelIds.length === 1) {
        const nextSg = detachInstance(activeSlide.sceneGraph, selectedTopLevelIds[0]);
        if (nextSg !== activeSlide.sceneGraph) {
          pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: 'detach-instance' });
        }
      }
    } else if (action === 'ungroup') {
      if (selectedGroupId && !hasLockedInstanceChild(activeSlide.sceneGraph, [selectedGroupId], editingMasterInstanceIdRef.current)) {
        const result = ungroupOneLevel(activeSlide.sceneGraph, selectedGroupId);
        if (result?.sceneGraph) {
          pushSceneGraphUpdate(result.sceneGraph, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: 'ungroup' });
          updateSelection((s) => s.clear());
        }
      }
    } else if (action === 'cut' || action === 'copyObject') {
      if (selectedIds.length === 0) return;
      const baseSceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
      const copiedNodes = selectedIds
        .map((id) => baseSceneGraph.nodes[id])
        .filter((node) => node && node.type !== 'root' && node.type !== 'group');
      if (!copiedNodes.length) return;
      internalClipboard = copiedNodes.map((node) => ({
        type: node.type,
        transform: { ...node.transform },
        properties: { ...node.properties },
      }));

      if (action === 'cut') {
        // BF2 -- fourth independent removal path (menu Cut, distinct from
        // the keyboard-shortcut Cut above, Delete-key, handleAction's own
        // 'delete' branch, and EditorPanel's inline onDelete). Same rule:
        // the clipboard copy above already ran for every selected id
        // (harmless), only the removal is refused for locked ones.
        const cuttableIds = selectedIds.filter((id) => !isNodeLocked(baseSceneGraph, id));
        if (cuttableIds.length > 0) {
          const nextSg = cuttableIds.reduce((sg, id) => removeNodeFromSceneGraph(sg, id), baseSceneGraph);
          pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSceneGraph, historyLabel: 'cut' });
          updateSelection((s) => { cuttableIds.forEach((id) => s.remove(id)); });
        }
      }
    } else if (action === 'paste') {
      if (!internalClipboard?.length) return;
      if (clipboardHasLockedInstanceChild(internalClipboard, editingMasterInstanceIdRef.current)) return;
      const baseSceneGraph = latestSceneGraphRef.current || activeSlide.sceneGraph;
      let nextSg = baseSceneGraph;
      const pastedIds = [];
      internalClipboard.forEach((clip) => {
        const pastedShape = {
          id: `${clip.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: clip.type,
          x: (clip.transform?.x || 0) + 24,
          y: (clip.transform?.y || 0) + 24,
          rotation: clip.transform?.rotation || 0,
          scaleX: clip.transform?.scaleX || 1,
          scaleY: clip.transform?.scaleY || 1,
          ...clip.properties,
          // BF2 (D5) -- same as the keyboard-shortcut paste above.
          locked: false,
        };
        nextSg = addNodeToSceneGraph(nextSg, pastedShape);
        pastedIds.push(pastedShape.id);
      });

      if (!pastedIds.length) return;
      pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSceneGraph, historyLabel: 'paste' });
      updateSelection((selectionState) => selectionState.set(pastedIds));
    } else if (['selectAll', 'favorite', 'copy', 'ai'].includes(action)) {
      console.warn(`Action ${action} not implemented yet`);
    } else if (action === 'add-layout') {
      // Use onInsertSection with empty insertion so reducer picks default placement
      const { type } = payload;
      onInsertSection?.({ type: 'empty' }, { subType: type });
    } else if (action === 'add-content') {
      const { type, nodeId } = payload;
      // onInsertContent(parentId, contentType, insertion, options)
      onInsertContent?.(nodeId, type, null, {});
    }
  };
  const handleDrop = (e) => {
    e.preventDefault();
    if (mode === 'poster' && isCanvasSizeEditing) return;
    setPosterInsertionPreview(null);

    const posterComponent = mode === 'poster'
      ? readPosterComponentDrop(e.dataTransfer)
      : null;

    if (posterComponent?.componentType === 'section' || posterComponent?.componentType === 'title') {
      const worldPos = getDropWorldPosition(stageRef.current, e);
      const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current, posterComponent.componentType);
      const insertion = preview?.insertion || { type: "empty" };
      if (onInsertSection) {
        onInsertSection(insertion, { subType: posterComponent.componentType });
      } else {
        onAddSection?.(null, null, { subType: posterComponent.componentType });
      }
      return;
    }

    if (['header', 'text', 'imageContainer', 'caption'].includes(posterComponent?.componentType)) {
        const worldPos = getDropWorldPosition(stageRef.current, e);
      const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current, posterComponent.componentType);

        if (posterComponent.componentType === 'caption') {
            const parentId = preview?.parentId;
            const renderedParent = canvasSections[parentId];
        const sceneGraph = activeSlide.sceneGraph || latestSceneGraphRef.current;
        const parentNode = parentId ? sceneGraph.nodes[parentId] : null;
      const imageId = findPosterCaptionTargetImageId(parentNode, renderedParent, worldPos, sceneGraph);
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

    // Phase 10b -- an OS file drop (drag from Finder/Explorer) carries real
    // File objects on dataTransfer.files; an internal shape drag never does
    // (it only ever sets application/json), so this can't misfire on the
    // existing internal-drag path below.
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files);
      const imageFiles = files.filter(isImageFile);
      if (imageFiles.length === 0) {
        showMessage?.({ type: 'error', message: 'Only image files (PNG, JPEG, WebP, or SVG) can be dropped onto the canvas.' });
        return;
      }
      const pos = getDropWorldPosition(stageRef.current, e);
      imageFiles.forEach((file, i) => {
        uploadAndBuildImageShape(file).then(({ shape }) => {
          const cx = (pos?.x ?? 100) + i * 24;
          const cy = (pos?.y ?? 100) + i * 24;
          shape.x = cx - shape.width / 2;
          shape.y = cy - shape.height / 2;
          const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
          const nextSg = addNodeToSceneGraph(baseSg, shape);
          pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'drop-image' });
        }).catch((err) => {
          console.error('Failed to drop image', err);
          showMessage?.({ type: 'error', message: err.message || `Could not add "${file.name}"` });
        });
      });
      return;
    }

    const data = e.dataTransfer.getData("application/json");
    if (!data) return;

    try {
      const shape = JSON.parse(data);
      const pos = getDropWorldPosition(stageRef.current, e);

      if (pos) {
        shape.x = pos.x - (shape.width / 2);
        shape.y = pos.y - (shape.height / 2);
      }

      const nextSg = addNodeToSceneGraph(activeSlide.sceneGraph, shape);
      pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: "add-object" });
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
      
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      if (isCtrlOrCmd !== lastModifierRef.current.ctrl) {
        if (isCtrlOrCmd) {
          groupCycleIndexRef.current += 1;
        }
        lastModifierRef.current.ctrl = isCtrlOrCmd;
      }
      
      const worldPos = getDropWorldPosition(stageRef.current, e);
      lastDragHoverPosRef.current = worldPos;
      
      const componentType = readComponentTypeFromMime(e.dataTransfer);
      currentDragComponentTypeRef.current = componentType;

      const preview = getPosterInsertionPreview(worldPos, groupCycleIndexRef.current, componentType);
      setPosterInsertionPreview(preview?.type === "empty" ? null : preview);
    }
  };

  const handleDragLeave = () => {
    if (mode === 'poster') {
      setPosterInsertionPreview(null);
    }
  };

  const handleDblClick = (e) => {
    if (isDrawingBrush) {
      handleDoubleClick();
      return;
    }

    if (mode !== 'poster') {
      const selectableTarget = e.target?.findAncestor?.('.selectable', true) || (e.target?.hasName?.('selectable') ? e.target : null);
      const targetId = selectableTarget?.id?.();
      const targetNode = targetId ? activeSlide?.sceneGraph?.nodes?.[targetId] : null;

      if (targetNode?.type === 'pattern-line') {
        updateSelection((selectionState) => selectionState.set(targetId));
        setEditingPatternLineId(targetId);
        setShowTransformPanel(false);
        return;
      }

      if ((targetNode?.type === 'path' || targetNode?.type === 'bioPath') && Array.isArray(targetNode?.properties?.segments) && targetNode.properties.segments.length >= 2) {
        // BF8 -- .set() intentionally auto-expands to the enclosing group
        // (see Selection.js's own doc comment on set() vs setDirect()),
        // which is correct for a plain click but wrong here: path-edit is
        // always about this exact leaf, never its parent group. Every
        // imported-SVG icon path lives inside a group, so .set() silently
        // selected the group instead, selectedShape resolved to null
        // (shapes excludes groups), and isEditingPath could never become
        // true -- no anchors, no handles, nothing, for any icon-library
        // path. setDirect + { direct: true } is the same exact-node
        // selection the Layers panel already uses for this reason.
        updateSelection((selectionState) => selectionState.setDirect(targetId), { direct: true });
        setEditingPathId(targetId);
        setSelectedAnchorIndex(null);
        setShowTransformPanel(false);
        return;
      }

      if (targetNode?.type === 'text' || targetNode?.type === 'label') {
        // Read the live Konva node's own layout (handles auto-width text
        // correctly) before it unmounts -- renderShape hides it once
        // editingTextId is set, so this has to happen now, not at render time.
        const konvaNode = selectableTarget?.getClassName?.() === 'Text' ? selectableTarget : selectableTarget?.findOne?.('Text');
        const width = targetNode.properties?.width || konvaNode?.width?.() || 200;
        const height = konvaNode?.height?.() || (targetNode.properties?.fontSize || 16) * (targetNode.properties?.lineSpacing || 1.2) * 1.4;
        updateSelection((selectionState) => selectionState.set(targetId));
        setEditingTextLayout({
          x: targetNode.transform?.x || 0,
          y: targetNode.transform?.y || 0,
          width,
          height,
        });
        setEditingTextId(targetId);
        setShowTransformPanel(false);
        return;
      }

      // Phase 9b -- drill one level into whatever group contains the
      // double-clicked target, relative to wherever isolation currently
      // sits. getRootGroup's stop-at-parent walk finds exactly "the direct
      // child of the current isolation position that contains targetId" --
      // one level closer to the target, not all the way to it. Requiring
      // that node's own parent to equal the current isolation root (not
      // just checking it resolved to *some* group) rejects double-clicking
      // an unrelated group while already isolated elsewhere -- that's not
      // "one level deeper," it's a different subtree entirely.
      if (targetId) {
        const drillId = getRootGroup(targetId, groupIdVsParentMap, isolationRootId);
        const drillNode = activeSlide?.sceneGraph?.nodes?.[drillId];
        const drillParent = groupIdVsParentMap[drillId] ?? null;
        if (drillNode?.type === 'group' && drillParent === isolationRootId) {
          setIsolationStack((stack) => [...stack, drillId]);
          return;
        }
      }
    }

    if (mode === 'poster') {
      const node = e.target;
      if (node && node.name() === 'poster-text') {
        // Logic to trigger edit on double click
      }
    }
  };

  const resizeHandles = useMemo(() => {
    if (mode !== 'poster' || isCanvasSizeEditing || !activeSlide?.layoutState) return [];
    const sceneGraph = activeSlide?.sceneGraph || latestSceneGraphRef.current;
    if (!sceneGraph?.nodes) return [];

    const dedupeResizeHandles = (handles) => {
      const uniqueHandles = new Map();

      handles.forEach((handle) => {
        const sideA = [...(handle.sideA || [])].sort().join('_');
        const sideB = [...(handle.sideB || [])].sort().join('_');
        const x = Number(handle.x.toFixed(2));
        const y = Number(handle.y.toFixed(2));
        const length = Number(handle.length.toFixed(2));
        const gridLine = Number(handle.gridLine.toFixed(4));
        const key = [
          handle.parentId ?? 'root',
          handle.orientation,
          gridLine,
          x,
          y,
          length,
          sideA,
          sideB,
        ].join('|');

        if (!uniqueHandles.has(key)) {
          uniqueHandles.set(key, handle);
        }
      });

      return Array.from(uniqueHandles.values());
    };

    if (resizeDragRef.current) {
      const activeDrag = resizeDragRef.current;
      const activeHandleId = activeDrag.handle.id;

      if (!activeDrag.parentId) {
        const activeLayoutState = previewLayoutState || committedRootLayoutState || activeSlide.layoutState || {};
        const activeCanvasSections = computeAllSectionLayouts(
          activeLayoutState,
          getPosterCanvasSize(),
          activeSlide?.numCols || 1,
          activeSlide?.numRows || 1,
          posterGap
        );
        const activeHandles = computeResizeHandles(
          activeLayoutState,
          activeCanvasSections,
          calculateColWidth(activeSlide.width, activeSlide.numCols, posterGap),
          calculateRowHeight(activeSlide.height, activeSlide.numRows, posterGap),
          posterGap
        );
        const matchedHandle = activeHandles.find((handle) => handle.id === activeHandleId);
        return [{
          ...(matchedHandle || activeDrag.handle),
          parentId: null,
        }];
      }

      const parentNode = sceneGraph.nodes?.[activeDrag.parentId];
      const renderedParentCanvas = canvasSections[activeDrag.parentId];
      if (!parentNode || !renderedParentCanvas) {
        return [{
          ...activeDrag.handle,
          parentId: activeDrag.parentId,
        }];
      }

      const effectiveParentCanvas = getRenderedPosterBlockBounds(parentNode, renderedParentCanvas);
      const contentMargin = parentNode.properties?.contentMargin ?? 0;
      const bodyBounds = getPosterBlockBodyBoundsForRender(parentNode, effectiveParentCanvas);
      const contentNumCols = parentNode.properties?.contentNumCols || 1;
      const contentNumRows = parentNode.properties?.contentNumRows || 1;
      const activeLayoutState = previewLayoutState || parentNode.properties?.contentLayoutState || {};
      const renderedContentCanvas = getNestedPosterContentLayouts(
        parentNode,
        effectiveParentCanvas,
        activeLayoutState,
        'canvas'
      );
      const activeHandles = computeResizeHandles(
        activeLayoutState,
        renderedContentCanvas,
        calculateColWidth(bodyBounds.width, contentNumCols, contentMargin),
        calculateRowHeight(bodyBounds.height, contentNumRows, contentMargin),
        contentMargin
      );
      const matchedHandle = activeHandles.find((handle) => handle.id === activeHandleId);

      return [{
        ...(matchedHandle || activeDrag.handle),
        parentId: activeDrag.parentId,
      }];
    }

    const allHandles = [];
    const posterGap = activeSlide?.settings?.gap ?? GAP;

    // 1. Root Poster Handles
    if (Object.keys(canvasSections).length) {
        const colWidth = calculateColWidth(activeSlide.width, activeSlide.numCols, posterGap);
        const rowHeight = calculateRowHeight(activeSlide.height, activeSlide.numRows, posterGap);

        const rootHandles = computeResizeHandles(
          (!resizeDragRef.current?.parentId ? previewLayoutState : null) || committedRootLayoutState || activeSlide.layoutState,
            canvasSections,
            colWidth,
            rowHeight,
            posterGap
        );
        allHandles.push(...rootHandles.map(h => ({ ...h, parentId: null })));
    }

    // 2. Nested Handles for Sections/Titles
    const nodes = Object.values(sceneGraph.nodes);
    nodes.forEach(node => {
        if (node.subType === 'section' || node.subType === 'title') {
            const contentLayoutState = node.properties?.contentLayoutState || {};
            if (Object.keys(contentLayoutState).length < 2) return;

            const renderedParentCanvas = canvasSections[node.id];
            if (!renderedParentCanvas) return;

            const effectiveParentCanvas = getRenderedPosterBlockBounds(node, renderedParentCanvas);
            const contentMargin = node.properties?.contentMargin ?? 0;
            const bodyBounds = getPosterBlockBodyBoundsForRender(node, effectiveParentCanvas);

            const contentNumCols = node.properties?.contentNumCols || 1;
            const contentNumRows = node.properties?.contentNumRows || 1;

            const renderedContentCanvas = getNestedPosterContentLayouts(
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

        return dedupeResizeHandles(allHandles);
  }, [activeSlide?.layoutState, activeSlide?.numCols, activeSlide?.numRows, activeSlide?.sceneGraph, activeSlide?.settings?.gap, activeSlide?.height, activeSlide?.width, canvasSections, committedRootLayoutState, getNestedPosterContentLayouts, getPosterBlockBodyBoundsForRender, getPosterCanvasSize, getRenderedPosterBlockBounds, isCanvasSizeEditing, mode, previewLayoutState]);

  const renderResizeHandles = () => {
    if (isPreviewing || isCameraPanning || isExporting) return null;
    const sceneGraph = activeSlide?.sceneGraph || latestSceneGraphRef.current;

    return (
      <>
        {resizeHandles.map(handle => (
          <ResizeHandle
            key={`${handle.parentId || 'root'}-${handle.id}`}
            handle={handle}
            offsetX={0}
            offsetY={0}
            isDragging={
              resizeDragRef.current?.handle?.id === handle.id &&
              (resizeDragRef.current?.parentId ?? null) === (handle.parentId ?? null)
            }
            onDragStart={(h, e) => {
                e.cancelBubble = true;
                const stage = stageRef.current;
                stage?.setPointersPositions?.(e?.evt || e);
                const pointer = stage?.getPointerPosition();
                const worldPos = pointerToWorld(stage, pointer);
                if (!worldPos) return;

                const parentNode = handle.parentId ? sceneGraph.nodes[handle.parentId] : null;
                const posterGap = handle.parentId ? (parentNode?.properties?.contentMargin ?? 0) : (activeSlide.settings?.gap ?? GAP);
                const numCols = parentNode ? (parentNode.properties?.contentNumCols || 1) : activeSlide.numCols;
                const numRows = parentNode ? (parentNode.properties?.contentNumRows || 1) : activeSlide.numRows;

                let parentBounds;
                if (parentNode) {
                  const renderedParent = canvasSections[handle.parentId];
                  const bodyBounds = getPosterBlockBodyBoundsForRender(parentNode, renderedParent);
                  parentBounds = bodyBounds;
                } else {
                  parentBounds = { width: activeSlide.width, height: activeSlide.height };
                }

                resizeDragRef.current = {
                    handle: h,
                    parentId: handle.parentId,
                    initialLayoutState: handle.parentId ? (sceneGraph.nodes[handle.parentId]?.properties?.contentLayoutState || {}) : (committedRootLayoutState || activeSlide.layoutState || {}),
                    startPos: worldPos,
                    colWidth: calculateColWidth(parentBounds.width, numCols, posterGap),
                    rowHeight: calculateRowHeight(parentBounds.height, numRows, posterGap),
                    gap: posterGap,
                };
                startResizePerfSession('layout', {
                  handleId: h.id,
                  parentId: handle.parentId ?? null,
                  orientation: h.orientation,
                });
                  pendingPreviewLayoutRef.current = resizeDragRef.current.initialLayoutState;
                setPreviewLayoutState(resizeDragRef.current.initialLayoutState);
                previewLayoutStateRef.current = resizeDragRef.current.initialLayoutState;
                setIsDragging(true);
            }}
            zoom={zoom}
          />
        ))}
      </>
    );
  };

  const renderPosterInsertionPreview = () => {
    if (mode !== 'poster' || isCameraPanning || !posterInsertionPreview) {
      return null;
    }

    if (posterInsertionPreview.type === "empty" && !posterInsertionPreview.parentId) {
      return null;
    }

    return (
      <Group name="export-ignore" listening={false} x={0} y={0}>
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

  const { MessageBoxPortal, showMessage } = useMessageBox();

  return (
    <>
      {/* Stationary container used only for measurements/clipping. */}
      <div
        className="flex-1 flex items-center justify-center h-screen relative"
        ref={containerRef}
        style={{ overflow: 'hidden' }}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
      {(selectedShape || selectedIds.length > 0) && (
        <FloatingToolbar
          position={selectionClientRect}
          containerRef={containerRef}
          manualOffsetRef={toolbarManualOffsetRef}
          selectedShape={selectedShape}
          selectedIds={selectedIds}
          onArrange={handleArrange}
          onFlip={handleFlip}
          onCrop={handleCrop}
          onAction={handleAction}
          onClose={() => {}}
          onEditMaster={instanceChildOwnerId ? () => handleEnterEditMaster(instanceChildOwnerId) : null}
          avoidRect={showEditorPanel ? { left: EDITOR_PANEL_LEFT, right: EDITOR_PANEL_LEFT + EDITOR_PANEL_WIDTH } : null}
        />
      )}
      <SelectionLabel position={selectionClientRect} containerRef={containerRef} text={selectionLabelText} />
      {showRuler && containerRef.current && <Ruler stageRef={stageRef} containerRef={containerRef} cameraKey={`${stagePosition.x},${stagePosition.y},${scaleRef.current}`} guides={guides} setGuides={setGuides} unit={canvasSize?.unit || "px"} />}
      {resizeTooltip && <ResizeTooltip data={resizeTooltip} containerRef={containerRef} />}
      {floatingMenu && (() => {
        const { x, y, ...rest } = floatingMenu;
        const menuNode = floatingMenu.nodeId === 'root'
          ? null
          : activeSlide?.sceneGraph?.nodes?.[floatingMenu.nodeId];
        const menuChildren = (menuNode?.children || [])
          .map((id) => activeSlide?.sceneGraph?.nodes?.[id])
          .filter(Boolean);
        const hasExistingHeader = menuChildren.some((child) => child?.subType === 'header');
        const hideHeaderOption = menuNode?.subType === 'title' || hasExistingHeader;
        return (
          <FloatingContentMenu 
            {...rest}
            anchorX={x}
            anchorY={y}
            hasHeader={hideHeaderOption}
            onSelect={(type) => {
              if (floatingMenu.menuType === 'layout') {
                  handleAction('add-layout', { type, nodeId: floatingMenu.nodeId });
              } else {
                  handleAction('add-content', { type, nodeId: floatingMenu.nodeId });
              }
            }}
            onClose={() => setFloatingMenu(null)} 
          />
        );
      })()}
      
      {mode === 'poster' && (
        <PosterImageImport
          request={imageImportRequest}
          sketchId={sketchId}
          onApply={(nodeId, props) => handleUpdateNodeProperties(nodeId, props)}
          onClose={() => setImageImportRequest(null)}
        />
      )}

      <Stage width={viewport.w} height={viewport.h} ref={stageRef} scaleX={scaleRef.current} scaleY={scaleRef.current} x={stagePosition.x} y={stagePosition.y} onMouseDown={handleMouseDown} onMouseMove={handleStageMouseMove} onMouseUp={handleStageMouseUp} onTouchStart={handleMouseDown} onDblClick={handleDblClick}>
        <Layer>
          <Rect x={0} y={0} width={canvaDimensionsRef?.current.width} height={canvaDimensionsRef?.current.height} fill={canvaColour} ref={canvaRef} name="canvas-background" listening={false} onTransformEnd={handleCanvasTransformEnd} onTransformStart={handleCanvasTransformStart} onTransform={handleCanvasTransform} />
          {mode === 'poster' && activeSlide.backgroundImage && <CanvasBackgroundImage url={activeSlide.backgroundImage} width={canvaDimensionsRef.current.width} height={canvaDimensionsRef.current.height} x={0} y={0} />}
          <Transformer
            name="export-ignore"
            listening={true}
            ref={canvaTransformerRef}
            rotateEnabled={false}
            enabledAnchors={mode === 'poster' ? [] : [
              'top-left',
              'top-center',
              'top-right',
              'middle-right',
              'middle-left',
              'bottom-left',
              'bottom-center',
              'bottom-right',
            ]}
            borderStroke={CANVAS_BORDER_GREEN}
            borderEnabled={mode !== 'poster'}
            borderStrokeWidth={1}
            borderStrokeOpacity={0.8}
            borderDash={activeTransformerRef.current != null ? [4, 4] : null}
            anchorFill={ANCHOR_GREEN}
            anchorCornerRadius={1 / (zoom / 100)}
            keepRatio={false}
            anchorStroke="transparent"
            flipEnabled={false}
            boundBoxFunc={boundCanvasTransformBox}
            onMouseOver={() => {
              if (mode === 'poster') return;
              const pointer = stageRef.current?.getPointerPosition?.();
              setResizeTooltip({
                width: fromPx(canvaDimensionsRef?.current.width, canvaDimensionsUnitRef.current).toFixed(2),
                height: fromPx(canvaDimensionsRef?.current.height, canvaDimensionsUnitRef.current).toFixed(2),
                unit: canvaDimensionsUnitRef.current,
                x: Math.max(0, pointer?.x ?? 0),
                y: Math.max(0, pointer?.y ?? 0),
              });
            }}
            onMouseLeave={() => {
              if (mode === 'poster') return;
              setResizeTooltip(null);
            }}
            anchorStyleFunc={(anchor) => {
              if (anchor.hasName('top-center')) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(13);
                anchor.offsetY(5);
              } else if (anchor.hasName('bottom-center')) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(13);
                anchor.offsetY(0);
              } else if (anchor.hasName('middle-right')) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(0);
                anchor.offsetY(13);
              } else if (anchor.hasName('middle-left')) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(5);
                anchor.offsetY(13);
              } else if (anchor.hasName('top-left')) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(5);
                anchor.offsetY(5);
              } else if (anchor.hasName('top-right')) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(0);
                anchor.offsetY(5);
              } else if (anchor.hasName('bottom-left')) {
                anchor.width(5);
                anchor.height(26);
                anchor.offsetX(5);
                anchor.offsetY(21);
              } else if (anchor.hasName('bottom-right')) {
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
            enabledAnchors={mode === 'poster' ? [] : ['top-left', 'top-right', 'bottom-left', 'bottom-right']}
            borderEnabled={false}
            anchorFill={ANCHOR_GREEN}
            anchorCornerRadius={1}
            anchorStroke="transparent"
            flipEnabled={false}
            anchorStyleFunc={(anchor) => {
              if (anchor.hasName('top-left')) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(5);
                anchor.offsetY(5);
              } else if (anchor.hasName('top-right')) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(21);
                anchor.offsetY(5);
              } else if (anchor.hasName('bottom-left')) {
                anchor.width(26);
                anchor.height(5);
                anchor.offsetX(5);
                anchor.offsetY(0);
              } else if (anchor.hasName('bottom-right')) {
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
          {renderResizeHandles()}
          {renderPosterInsertionPreview()}
          <Transformer 
            ref={transformerRef} 
            visible={isSelectionTransformerVisible}
            rotateEnabled={mode !== 'poster' && !isSelectionLocked}
            enabledAnchors={(mode === 'poster' || isSelectionLocked) ? [] : undefined}
            borderEnabled={true}
            rotationSnaps={[0, 90, 180, 270, 360, -90, -180, -270, -360]}
            rotationSnapTolerance={5}
            rotateAnchorCursor={ROTATE_CURSOR}
            borderStroke={mode === 'poster' ? CANVAS_BORDER_GREEN : (selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY)}
            borderStrokeWidth={mode === 'poster' ? 1 : 1.5}
            borderStrokeOpacity={0.9}
            anchorSize={mode === 'poster' ? 0 : 7}
            anchorFill={selectedGroupId ? TRANSFORMER_GROUP : TRANSFORMER_PRIMARY}
            anchorStroke={ANCHOR_WHITE}
            anchorStrokeWidth={1}
            anchorCornerRadius={4}
            innerStroke={INNER_STROKE_WHITE}
            rotateAnchorOffset={28}
            anchorStyleFunc={(anchor) => {
              if (anchor.hasName("rotater")) {
                anchor.width(20);
                anchor.height(20);
                anchor.offsetX(10);
                anchor.offsetY(10);
                anchor.cornerRadius(10);
                anchor.fill(selectedGroupId ? TRANSFORMER_GROUP_DARK : ANCHOR_GREEN);
                anchor.stroke(ANCHOR_WHITE);
                anchor.strokeWidth(2);
                return;
              }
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
            visible={(!isCameraPanning) && isDragging}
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
            visible={isHoverTransformerVisible}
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

          {isEditingPatternLine && !isDrawingBrush && (
            <Group>
              {editablePatternPoints.reduce((acc, point, index) => {
                if (index % 2 === 0) acc.push([point]);
                else acc[acc.length - 1].push(point);
                return acc;
              }, []).map((point, index) => {
                const offsetX = selectedShape.transform?.x || 0;
                const offsetY = selectedShape.transform?.y || 0;

                return (
                  <Circle
                    key={`anchor-${selectedShape.id}-${index}`}
                    x={point[0] + offsetX}
                    y={point[1] + offsetY}
                    radius={6}
                    fill="white"
                    stroke="#10b981"
                    strokeWidth={2}
                    draggable
                    onDragMove={(event) => {
                      const nextPoints = [...editablePatternPoints];
                      nextPoints[index * 2] = event.target.x() - offsetX;
                      nextPoints[index * 2 + 1] = event.target.y() - offsetY;
                      handleUpdateShapeNoHistory(selectedShape.id, { points: nextPoints });
                    }}
                    onDragEnd={(event) => {
                      const nextPoints = [...editablePatternPoints];
                      nextPoints[index * 2] = event.target.x() - offsetX;
                      nextPoints[index * 2 + 1] = event.target.y() - offsetY;
                      handleUpdateShape({ points: nextPoints });
                    }}
                    onMouseEnter={(event) => {
                      const container = event.target.getStage()?.container();
                      if (container) container.style.cursor = 'crosshair';
                    }}
                    onMouseLeave={(event) => {
                      const container = event.target.getStage()?.container();
                      if (container) container.style.cursor = 'default';
                    }}
                  />
                );
              })}
            </Group>
          )}
          {isEditingPath && !isDrawingBrush && (() => {
            // BF8 -- selectedShape.transform is this path's own transform,
            // relative to its immediate parent only. For a path nested
            // inside a group (every imported-SVG icon is exactly this),
            // the path's real rendered position also composes every
            // ancestor group's transform on top of that -- this overlay
            // used to apply only the path's own transform, so a nested
            // path's anchors/handles rendered wherever that transform
            // alone put them, nowhere near the actual shape. Walk the real
            // ancestor chain and nest one Group per level, outermost
            // first, so Konva composes it exactly like the real render
            // tree does -- same reasoning as isEditingPatternLine's
            // offsetX/Y above, just via nested Groups instead of a single
            // manual offset, since an arbitrary ancestor chain can include
            // rotation/scale a flat x/y offset can't represent.
            const ancestorTransforms = [];
            let walkId = selectedShape.parent;
            while (walkId && activeSlide?.sceneGraph?.nodes?.[walkId] && walkId !== activeSlide.sceneGraph.root) {
              const ancestorNode = activeSlide.sceneGraph.nodes[walkId];
              ancestorTransforms.unshift(ancestorNode.transform || {});
              walkId = ancestorNode.parent;
            }

            const inner = (
            // Nested inside a Group carrying the node's own full transform
            // (x/y/rotation/scaleX/scaleY) so Konva's own transform chain
            // does the local<->world conversion -- draggable anchors/handles
            // report their position via event.target.x()/y() already in the
            // path's own local segment space, no manual affine math needed.
            <Group
              x={selectedShape.transform?.x || 0}
              y={selectedShape.transform?.y || 0}
              rotation={selectedShape.transform?.rotation || 0}
              scaleX={selectedShape.transform?.scaleX || 1}
              scaleY={selectedShape.transform?.scaleY || 1}
            >
              <Path
                data={selectedShape.properties?.pathData || ''}
                stroke="transparent"
                strokeWidth={10}
                listening={true}
                onClick={(event) => {
                  event.cancelBubble = true;
                  const localPoint = event.target.getRelativePointerPosition();
                  if (localPoint) handlePathStrokeClick(localPoint);
                }}
                onMouseEnter={(event) => {
                  const container = event.target.getStage()?.container();
                  if (container) container.style.cursor = 'copy';
                }}
                onMouseLeave={(event) => {
                  const container = event.target.getStage()?.container();
                  if (container) container.style.cursor = 'default';
                }}
              />
              {editableSegments.map((seg, i) => {
                const hasOut = Boolean(seg.outX || seg.outY);
                const hasIn = Boolean(seg.inX || seg.inY);
                return (
                  <Group key={`handles-${selectedShape.id}-${i}`}>
                    {hasOut && (
                      <Line points={[seg.x, seg.y, seg.x + seg.outX, seg.y + seg.outY]} stroke="#3b82f6" strokeWidth={1} listening={false} />
                    )}
                    {hasOut && (
                      <Circle
                        x={seg.x + seg.outX}
                        y={seg.y + seg.outY}
                        radius={3.5}
                        fill="#3b82f6"
                        draggable
                        onDragMove={(event) => handleHandleDragMove(i, 'out', event.target.x() - seg.x, event.target.y() - seg.y)}
                        onDragEnd={(event) => handleHandleDragEnd(i, 'out', event.target.x() - seg.x, event.target.y() - seg.y)}
                      />
                    )}
                    {hasIn && (
                      <Line points={[seg.x, seg.y, seg.x + seg.inX, seg.y + seg.inY]} stroke="#3b82f6" strokeWidth={1} listening={false} />
                    )}
                    {hasIn && (
                      <Circle
                        x={seg.x + seg.inX}
                        y={seg.y + seg.inY}
                        radius={3.5}
                        fill="#3b82f6"
                        draggable
                        onDragMove={(event) => handleHandleDragMove(i, 'in', event.target.x() - seg.x, event.target.y() - seg.y)}
                        onDragEnd={(event) => handleHandleDragEnd(i, 'in', event.target.x() - seg.x, event.target.y() - seg.y)}
                      />
                    )}
                  </Group>
                );
              })}
              {editableSegments.map((seg, i) => (
                <Circle
                  key={`anchor-${selectedShape.id}-${i}`}
                  x={seg.x}
                  y={seg.y}
                  radius={i === selectedAnchorIndex ? 6 : 5}
                  fill={i === selectedAnchorIndex ? '#3b82f6' : '#ffffff'}
                  stroke="#3b82f6"
                  strokeWidth={1.5}
                  draggable
                  onClick={(event) => { event.cancelBubble = true; setSelectedAnchorIndex(i); }}
                  onDblClick={(event) => { event.cancelBubble = true; handleToggleAnchorSmooth(i); }}
                  onDragMove={(event) => handleAnchorDragMove(i, event.target.x(), event.target.y())}
                  onDragEnd={(event) => handleAnchorDragEnd(i, event.target.x(), event.target.y())}
                  onMouseEnter={(event) => {
                    const container = event.target.getStage()?.container();
                    if (container) container.style.cursor = 'pointer';
                  }}
                  onMouseLeave={(event) => {
                    const container = event.target.getStage()?.container();
                    if (container) container.style.cursor = 'default';
                  }}
                />
              ))}
            </Group>
            );

            return ancestorTransforms.reduceRight((child, t) => (
              <Group x={t.x || 0} y={t.y || 0} rotation={t.rotation || 0} scaleX={t.scaleX || 1} scaleY={t.scaleY || 1}>
                {child}
              </Group>
            ), inner);
          })()}
        </Layer>
        {showGuidelines && <AlignmentGuides stageRef={stageRef} selectedIds={selectedTopLevelIds} allShapes={shapes} canvasWidth={canvaDimensionsRef.current.width} canvasHeight={canvaDimensionsRef.current.height} canvasOffsetX={0} canvasOffsetY={0} enabled={showGuidelines} />}
        {showGrid && <Layer listening={false}><Grid stageRef={stageRef} gridSize={gridSize} canvasOffsetX={0} canvasOffsetY={0} /></Layer>}
        <Layer><Rect ref={selectionRectRef} fill={SELECTION_FILL} stroke={SELECTION_STROKE} strokeWidth={1} visible={false} /></Layer>
        {isDrawingBrush && (
          <Layer listening={false}>
            {drawingPoints.length >= 2 && previewPoint && (
              <Line
                points={[...drawingPoints, previewPoint.x, previewPoint.y]}
                stroke={selectedBrush?.strokeColor || '#3b82f6'}
                strokeWidth={2}
                dash={[5, 5]}
                tension={0.5}
                listening={false}
              />
            )}
            {drawingPoints.length >= 4 && (
              <KonvaShapeRenderer.render
                shape={(() => {
                  const previewPts = buildBrushPoints(
                    drawingPoints,
                    selectedBrush,
                    previewPoint ? { x: previewPoint.x, y: previewPoint.y } : null,
                  );
                  const variant = selectedBrush?.variant || 'brush';

                  if (variant === 'pencil') {
                    return {
                      type: selectedBrush?.drawMode === 'shape' && selectedBrush?.shapeType === 'arrow' ? 'arrow' : 'pencil',
                      points: previewPts,
                      stroke: selectedBrush?.strokeColor || '#334155',
                      strokeWidth: selectedBrush?.strokeWidth || 2,
                      tension: selectedBrush?.drawMode === 'shape' ? 0 : (selectedBrush?.tension || 0.5),
                      lineStyle: selectedBrush?.lineStyle || 'single',
                    };
                  }

                  return {
                    type: 'pattern-line',
                    points: previewPts,
                    spacing: selectedBrush?.spacing || 30,
                    iconUrl: selectedBrush?.iconUrl,
                    iconWidth: selectedBrush?.iconWidth || 30,
                    iconHeight: selectedBrush?.iconHeight || 30,
                    tension: selectedBrush?.drawMode === 'shape' ? 0 : (selectedBrush?.tension || 0.5),
                    stroke: selectedBrush?.strokeColor || '#334155',
                  };
                })()}
                commonProps={{ opacity: 0.6, listening: false }}
              />
            )}
          </Layer>
        )}
        {isDrawingPen && (() => {
          // Live-preview anchors: committed penAnchors plus, while a
          // mousedown-drag is in progress, a draft anchor at the drag's
          // start point with its handle following the current drag delta --
          // this is what makes the curve preview update as you pull a
          // smooth-anchor handle out, before it's committed on mouseup.
          const dragStart = penAnchorDragRef.current;
          const previewAnchors = dragStart
            ? [...penAnchors, {
                x: dragStart.startX,
                y: dragStart.startY,
                outX: penDraftHandle ? penDraftHandle.x - dragStart.startX : 0,
                outY: penDraftHandle ? penDraftHandle.y - dragStart.startY : 0,
                inX: penDraftHandle ? -(penDraftHandle.x - dragStart.startX) : 0,
                inY: penDraftHandle ? -(penDraftHandle.y - dragStart.startY) : 0,
              }]
            : penAnchors;
          const previewPathData = previewAnchors.length >= 2 ? segmentsToPathData(previewAnchors, false) : '';
          const lastAnchor = penAnchors[penAnchors.length - 1];
          return (
            <Layer listening={false}>
              {previewPathData && (
                <Path data={previewPathData} stroke="#3b82f6" strokeWidth={1.5} />
              )}
              {!dragStart && lastAnchor && penPreviewPoint && (
                <Line
                  points={[lastAnchor.x, lastAnchor.y, penPreviewPoint.x, penPreviewPoint.y]}
                  stroke="#94a3b8"
                  strokeWidth={1}
                  dash={[4, 4]}
                />
              )}
              {dragStart && penDraftHandle && (
                <Line
                  points={[
                    2 * dragStart.startX - penDraftHandle.x, 2 * dragStart.startY - penDraftHandle.y,
                    penDraftHandle.x, penDraftHandle.y,
                  ]}
                  stroke="#3b82f6"
                  strokeWidth={1}
                />
              )}
              {penAnchors.map((a, i) => (
                <Circle
                  key={i}
                  x={a.x}
                  y={a.y}
                  radius={i === 0 ? 5 : 4}
                  fill={i === 0 ? '#3b82f6' : '#ffffff'}
                  stroke="#3b82f6"
                  strokeWidth={1.5}
                />
              ))}
            </Layer>
          );
        })()}
        {editingNodeId && editingNodeLayout && (
          <Layer><InPlaceEditor initialText={activeSlide.sceneGraph.nodes[editingNodeId]?.properties?.text || ""} x={editingNodeLayout.x} y={editingNodeLayout.y} width={editingNodeLayout.width} height={editingNodeLayout.height} {...editingNodeProps} onSave={(text) => { handleUpdateNodeProperties(editingNodeId, { text }); setEditingNodeId(null); }} onCancel={() => setEditingNodeId(null)} /></Layer>
        )}
        {editingTextId && editingTextLayout && (() => {
          const textNode = activeSlide?.sceneGraph?.nodes?.[editingTextId];
          if (!textNode) return null;
          const props = textNode.properties || {};
          return (
            <Layer>
              <InPlaceEditor
                initialText={props.text || ""}
                x={editingTextLayout.x}
                y={editingTextLayout.y}
                width={editingTextLayout.width}
                height={editingTextLayout.height}
                fontSize={props.fontSize || 16}
                fontFamily={props.fontFamily || 'Arial'}
                fontWeight={props.fontWeight}
                fontStyle={props.fontStyle}
                textDecoration={props.textDecoration}
                textAlign={props.align || 'left'}
                verticalAlign={props.vAlign || 'top'}
                lineHeight={props.lineSpacing || 1}
                textColor={typeof props.fill === 'string' ? props.fill : '#000000'}
                backgroundFill="transparent"
                onSave={(text) => {
                  const baseSg = latestSceneGraphRef.current || activeSlide.sceneGraph;
                  const nextSg = updateNodeProperties(baseSg, editingTextId, { text });
                  pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: baseSg, historyLabel: 'edit-text' });
                  setEditingTextId(null);
                  setEditingTextLayout(null);
                }}
                onCancel={() => { setEditingTextId(null); setEditingTextLayout(null); }}
              />
            </Layer>
          );
        })()}
      </Stage>
      {contextMenu && (selectedShape || selectedIds.length > 1) && <ShapeContextMenu position={contextMenu} onClose={() => setContextMenu(null)} selectedShape={selectedShape} isInstanceSelected={selectedTopLevelIds.length === 1 && !!activeSlide.sceneGraph?.nodes?.[selectedTopLevelIds[0]]?.properties?.symbolId} onEditMaster={instanceChildOwnerId ? () => handleEnterEditMaster(instanceChildOwnerId) : null} onUpdateShape={handleUpdateShape} onArrange={handleArrange} onFlip={handleFlip} onCrop={handleCrop} onAction={handleAction} />}
      {showTransformPanel && selectedShape && <TransformPanel shape={selectedShape} position={frozenTransformPosRef.current} onUpdate={handleUpdateShape} onClose={() => setShowTransformPanel(false)} />}
      <MessageBoxPortal />
      </div>

    {/* Phase 9a -- persistent right-side layers dock, illustration mode only (poster mode has its own layout/section model). Fixed like SlidesConsole, anchored to the bottom instead of the top so it never overlaps that panel regardless of its expand state. */}
    {mode !== 'poster' && (
      <LayersPanel
        sceneGraph={activeSlide?.sceneGraph}
        selectedIds={selectedIds}
        updateSelection={updateSelection}
        onUpdateNodeProperties={handleUpdateNodeProperties}
        onReorder={handleReorderLayer}
        showRuler={showRuler}
        editingMasterInstanceId={editingMasterInstanceId}
      />
    )}

    {/* Phase 9b -- isolation breadcrumb, illustration mode only. */}
    {mode !== 'poster' && (
      <IsolationBreadcrumb
        sceneGraph={activeSlide?.sceneGraph}
        isolationStack={isolationStack}
        onJumpTo={(index) => {
          // Phase 9d -- editingMasterInstanceId always sits at index 0, so jumping to any index >= 0 never exits it; only "Slide" (-1) can, and that commits the session instead of a plain jump.
          if (index < 0 && editingMasterInstanceId) {
            handleExitEditMaster();
            return;
          }
          setIsolationStack((stack) => (index < 0 ? [] : stack.slice(0, index + 1)));
          updateSelection((s) => s.clear());
        }}
      />
    )}

    {/* Phase 9c -- symbols library panel, illustration mode only. */}
    {mode !== 'poster' && (
      <SymbolsPanel
        symbols={activeSlide?.sceneGraph?.symbols}
        onPlaceInstance={handlePlaceInstance}
        onPublishIcon={handlePublishIcon}
        onImportIcon={handleImportIcon}
        onRenameSymbol={handleRenameSymbol}
      />
    )}

    {/* Phase 3d -- admin-only publish target for handlePublishIcon. */}
    {/* Phase 11f -- symbol/onToggleNodePart/onRenameNode feed the modal's Parts section. */}
    {pendingPublishSymbol && (
      <PublishIconModal
        symbolName={pendingPublishSymbol.name}
        symbol={pendingPublishSymbol}
        publishing={publishingIcon}
        error={publishIconError}
        onSubmit={handlePublishIconConfirm}
        onCancel={() => setPendingPublishSymbolId(null)}
        republish={isRepublish}
        onToggleNodePart={(nodeId, isPart) => handleToggleSymbolNodePart(pendingPublishSymbolId, nodeId, isPart)}
        onRenameNode={(nodeId, name) => handleRenameSymbolNode(pendingPublishSymbolId, nodeId, name)}
      />
    )}

    {/* EditorPanel stays fixed while Stage camera shifts. */}
    {showEditorPanel && editorShape && (
      <EditorPanel
        selectedElement={editorShape}
        sceneGraph={activeSlide?.sceneGraph}
        selectionIds={selectedIds}
        isPinned={isEditorPinned}
        onTogglePin={() => setIsEditorPinned((prev) => !prev)}
        updateTransform={(id, updates) => {
          // BF2 -- this bypassed the guard entirely: it's an inline call to
          // updateNodeTransform, not a call through handleUpdateShape.
          // Disabling the SharedHeader X/Y/W/H/rotation inputs makes this
          // unreachable from that UI, but the write itself has to be
          // refused here too -- an unguarded prop is one bad prop-wiring
          // change away from silently reopening BF2.
          if (isEditBlockedByLock(id, Object.keys(updates))) return;
          const basesg = latestSceneGraphRef.current || activeSlide.sceneGraph;
          const nextSg = updateNodeTransform(basesg, id, updates);
          pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: basesg, historyLabel: 'editor-panel-transform' });
        }}
        updateProperties={(id, props) => handleUpdateNodeProperties(id, props)}
        onArrange={(id, type) => handleArrange(type)}
        onFlip={(dir) => handleFlip(dir)}
        onDelete={(id) => {
          // BF2 -- same reasoning as updateTransform above: this is a
          // separate inline delete path from handleAction's own 'delete'
          // branch, so it needs its own guard.
          if (isNodeLocked(activeSlide.sceneGraph, id)) return;
          const nextSg = removeNodeFromSceneGraph(activeSlide.sceneGraph, id);
          pushSceneGraphUpdate(nextSg, { trackHistory: true, historyBeforeSceneGraph: activeSlide.sceneGraph, historyLabel: 'delete' });
          updateSelection(s => s.clear());
          if (id === pinnedEditorShapeId) {
            setPinnedEditorShapeId(null);
          }
          if (!isEditorPinned) {
            setShowEditorPanel(false);
          }
        }}
        onDuplicate={handleDuplicateSelection}
        onClose={() => {
          setDismissedEditorShapeId(editorShape?.id || null);
          setIsEditorPinned(false);
          setPinnedEditorShapeId(null);
          setShowEditorPanel(false);
        }}
        onSelectAllSame={handleSelectAllSame}
        onApplySlotOverride={handleApplyInstanceSlotOverride}
        onRenameSlot={handleRenameSymbolSlot}
        onUnassignSlot={handleUnassignSymbolSlot}
        onRenameSymbol={handleRenameSymbol}
      />
    )}
    </>
  );
};

export default CanvasArea;
