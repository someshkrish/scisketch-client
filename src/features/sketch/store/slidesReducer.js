import { figureToSceneGraph, addNodeToSceneGraph } from "@/utils";
import { brand } from "@/theme/colors";

// Utility function to generate consistent IDs
const generateId = () => {
  return `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

const normalizeOrder = (slides) => slides.map((slide, index) => ({
  ...slide,
  order: index
}));

const HISTORY_LIMIT = 10;

const createInitialHistory = () => ({
  undoStack: [],
  redoStack: [],
  limit: HISTORY_LIMIT
});

const ensureHistory = (state) =>
  state.history ? state : { ...state, history: createInitialHistory() };

/**
 * Returns a fresh default illustration state.
 * Exported so page-level components can initialise useReducer without
 * duplicating the shape definition.
 *
 * @param {string} [name='Untitled Illustration']
 * @returns {object}
 */
export const createDefaultIllustrationState = (name = 'Untitled Illustration') => {
  const slideId = generateId();
  const rootId  = `${slideId}-root`;
  return {
    name,
    slides: [{
      id:     slideId,
      order:  0,
      title:  'Slide 1',
      active: true,
      colour: brand.white,
      width:  960,
      height: 672,
      sceneGraph: {
        root: rootId,
        nodes: {
          [rootId]: {
            id:        rootId,
            type:      'root',
            parent:    null,
            children:  [],
            transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
            properties: {},
            metadata:  { createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString() },
          },
        },
      },
    }],
    colour: brand.white,
    width:  960,
    height: 672,
    history: createInitialHistory(),
  };
};

const cloneSceneGraph = (sceneGraph) => {
  if (!sceneGraph) return null;

  if (typeof structuredClone === "function") {
    return structuredClone(sceneGraph);
  }

  return JSON.parse(JSON.stringify(sceneGraph));
};

const sceneGraphsEqual = (a, b) => {
  if (a === b) return true;
  if (!a || !b) return false;

  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
};

const createHistoryEntry = ({
  slideId,
  beforeSceneGraph,
  afterSceneGraph,
  label = "edit",
}) => {
  if (!slideId || !beforeSceneGraph || !afterSceneGraph) return null;
  if (sceneGraphsEqual(beforeSceneGraph, afterSceneGraph)) return null;

  return {
    slideId,
    beforeSceneGraph: cloneSceneGraph(beforeSceneGraph),
    afterSceneGraph: cloneSceneGraph(afterSceneGraph),
    label,
    timestamp: Date.now(),
  };
};

const withHistoryEntry = (state, entry) => {
  const history = state.history || createInitialHistory();
  const limit = history.limit || HISTORY_LIMIT;

  if (!entry) {
    return {
      ...state,
      history: {
        ...history,
        limit,
      },
    };
  }

  return {
    ...state,
    history: {
      ...history,
      limit,
      undoStack: [...history.undoStack, entry].slice(-limit),
      redoStack: [],
    },
  };
};

const replaceSlideSceneGraph = (slides, slideId, sceneGraph) => {
  let found = false;

  const nextSlides = slides.map((slide) => {
    if (slide.id !== slideId) return slide;
    found = true;
    return { ...slide, sceneGraph };
  });

  return found ? nextSlides : slides;
};

/**
 * Recalculate node positions when canvas resizes
 */
const recalculateNodePositions = (sceneGraph, oldWidth, oldHeight, newWidth, newHeight, anchor) => {
  const deltaX = newWidth - oldWidth;
  const deltaY = newHeight - oldHeight;

  const shouldShiftX = anchor && (
    anchor === 'top-left' ||
    anchor === 'middle-left' ||
    anchor === 'bottom-left'
  );

  const shouldShiftY = anchor && (
    anchor === 'top-left' ||
    anchor === 'top-center' ||
    anchor === 'top-right'
  );

  if (!shouldShiftX && !shouldShiftY) {
    return sceneGraph;
  }

  const rootNode = sceneGraph.nodes[sceneGraph.root];
  if (!rootNode) return sceneGraph;

  const updatedNodes = { ...sceneGraph.nodes };

  // Update each child node's position
  rootNode.children.forEach(childId => {
    const node = updatedNodes[childId];
    if (!node) return;

    // Handle arrows/lines with points array
    if (node.properties.points && Array.isArray(node.properties.points)) {
      updatedNodes[childId] = {
        ...node,
        properties: {
          ...node.properties,
          points: node.properties.points.map((point, idx) =>
            idx % 2 === 0
              ? point + (shouldShiftX ? deltaX : 0)
              : point + (shouldShiftY ? deltaY : 0)
          )
        }
      };
    } else {
      // Update x, y for other shapes
      updatedNodes[childId] = {
        ...node,
        transform: {
          ...node.transform,
          x: node.transform.x + (shouldShiftX ? deltaX : 0),
          y: node.transform.y + (shouldShiftY ? deltaY : 0)
        }
      };
    }
  });

  return {
    ...sceneGraph,
    nodes: updatedNodes
  };
};

export const slidesReducer = (state, action) => {
  state = ensureHistory(state);

  switch (action.type) {
    case "CHANGE_SLIDE_COLOUR": {
      return {
        ...state,
        slides: state.slides.map(s =>
          s.id === action.id
            ? { ...s, colour: action.colour }
            : s
        ),
        colour: action.colour
      };
    }

    case "UPDATE_CANVA_SIZE": {
      if (action.syncAll) {
        return {
          ...state,
          slides: state.slides.map(s => ({
            ...s,
            width: action.width,
            height: action.height
          }))
        };
      } else {
        return {
          ...state,
          slides: state.slides.map(s =>
            s.id === action.slideId
              ? { ...s, width: action.width, height: action.height }
              : s
          )
        };
      }
    }

    case "ADD_SLIDE": {
      const slideId = generateId();
      const rootId = `${slideId}-root`;
      const length = state.slides.length;

      // Default to the dimensions of the currently active slide, or fallback to fixed values
      const activeSlide = state.slides.find(s => s.active) || state.slides[0];
      const newWidth = activeSlide ? activeSlide.width : 960;
      const newHeight = activeSlide ? activeSlide.height : 672;

      const newSlide = {
        id: slideId,
        order: length,
        title: `Slide ${length + 1}`,
        active: false,
        colour: state.colour,
        width: newWidth,
        height: newHeight,
        sceneGraph: {
          root: rootId,
          nodes: {
            [rootId]: {
              id: rootId,
              type: 'root',
              parent: null,
              children: [],
              transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
              properties: {},
              metadata: {
                createdAt: new Date().toISOString(),
                modifiedAt: new Date().toISOString()
              }
            }
          }
        }
      };

      const slides = normalizeOrder([...state.slides, newSlide]);
      return {
        ...state,
        slides: slides.map(slide => ({
          ...slide,
          active: slide.id === slideId
        }))
      };
    }

    case "SELECT_SLIDE": {
      return {
        ...state,
        slides: state.slides.map(slide => ({
          ...slide,
          active: slide.id === action.id
        }))
      };
    }

    case "REMOVE_SLIDE": {
      if (state.slides.length <= 1) return state;

      const removedIndex = state.slides.findIndex(s => s.id === action.id);
      if (removedIndex === -1) return state;

      const slides = normalizeOrder(
        state.slides.filter(s => s.id !== action.id)
      );

      const nextIndex = removedIndex >= slides.length
        ? slides.length - 1
        : removedIndex;

      return {
        ...state,
        slides: slides.map(slide => ({
          ...slide,
          active: slide.order === nextIndex
        }))
      };
    }

    case "UPDATE_NODE_PROPERTIES": {
      const { nodeId, properties } = action;
      const existingSlide = state.slides.find((slide) => slide.id === action.slideId);
      if (!existingSlide || !existingSlide.sceneGraph || !existingSlide.sceneGraph.nodes[nodeId]) {
        return state;
      }

      const prevNode = existingSlide.sceneGraph.nodes[nodeId];
      const nextNode = {
        ...prevNode,
        properties: {
          ...(prevNode.properties || {}),
          ...properties
        }
      };

      const nextSceneGraph = {
        ...existingSlide.sceneGraph,
        nodes: {
          ...existingSlide.sceneGraph.nodes,
          [nodeId]: nextNode
        }
      };

      const nextSlides = replaceSlideSceneGraph(state.slides, action.slideId, nextSceneGraph);

      const nextState = {
        ...state,
        slides: nextSlides
      };

      if (action.trackHistory === false) {
        return nextState;
      }

      const historyEntry = createHistoryEntry({
        slideId: action.slideId,
        beforeSceneGraph: existingSlide.sceneGraph,
        afterSceneGraph: nextSceneGraph,
        label: "update-node-properties"
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "UPDATE_SCENE_GRAPH": {
      const existingSlide = state.slides.find((slide) => slide.id === action.slideId);
      if (!existingSlide) return state;

      const nextState = {
        ...state,
        slides: replaceSlideSceneGraph(state.slides, action.slideId, action.sceneGraph),
      };

      if (action.trackHistory === false) {
        return nextState;
      }

      const historyEntry = createHistoryEntry({
        slideId: action.slideId,
        beforeSceneGraph: action.historyBeforeSceneGraph || existingSlide.sceneGraph,
        afterSceneGraph: action.sceneGraph,
        label: action.historyLabel || "scene-graph-update",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "ADD_SHAPE": {
      let beforeSceneGraph = null;
      let afterSceneGraph = null;

      const slides = state.slides.map((s) => {
        if (s.id !== action.id) return s;

        let sg = s.sceneGraph;
        if (!sg) {
          // Initialize sceneGraph if missing
          const rootId = `${s.id}-root`;
          // Attempt to convert existing figure if present, otherwise empty
          sg = figureToSceneGraph(s.figure || [], rootId);
        }

        beforeSceneGraph = sg;
        afterSceneGraph = addNodeToSceneGraph(sg, action.shape);

        return {
          ...s,
          sceneGraph: afterSceneGraph,
        };
      });

      const nextState = {
        ...state,
        slides,
      };

      if (action.trackHistory === false) {
        return nextState;
      }

      const historyEntry = createHistoryEntry({
        slideId: action.id,
        beforeSceneGraph,
        afterSceneGraph,
        label: action.historyLabel || "add-object",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "UPDATE_FIGURE": {
      // Patch the existing sceneGraph in-place: update transforms/properties
      // of existing leaf nodes while preserving group hierarchy.
      let beforeSceneGraph = null;
      let afterSceneGraph = null;

      const slides = state.slides.map((s) => {
        if (s.id !== action.id) return s;

        beforeSceneGraph = s.sceneGraph;

        const sg = s.sceneGraph;
        if (!sg) {
          // Fallback: build from scratch if no sceneGraph exists
          const rootId = `${s.id}-root`;
          afterSceneGraph = figureToSceneGraph(action.figure, rootId);
          return { ...s, sceneGraph: afterSceneGraph };
        }

        // Build a lookup from the incoming flat figure array
        const figureById = {};
        action.figure.forEach(shape => { figureById[shape.id] = shape; });

        const updatedNodes = { ...sg.nodes };

        // Update every leaf node that appears in the figure array
        Object.keys(updatedNodes).forEach(nodeId => {
          const incoming = figureById[nodeId];
          if (!incoming) return; // group / root node – leave untouched

          const existing = updatedNodes[nodeId];
          const { id: _id, type, x, y, rotation, scaleX, scaleY,
            _groupId, _isInGroup, ...properties } = incoming;

          // If the node is inside a group we need to convert world coords
          // back to local coords relative to its parent.
          // For root-level nodes local == world so just assign directly.
          const isInGroup = existing.parent && existing.parent !== sg.root;

          let localX = x || 0;
          let localY = y || 0;

          if (isInGroup) {
            // The figure array carries world coordinates (produced by
            // localToWorld during sceneGraphToFigure). We must NOT
            // overwrite the local transform with world values – the
            // group's own transform already accounts for the offset.
            // So only apply the delta that was made to the world coords.
            // However, most call-sites that touch grouped shapes already
            // go through UPDATE_SCENE_GRAPH, so we skip transform updates
            // for grouped nodes here to avoid clobbering local coords.
            updatedNodes[nodeId] = {
              ...existing,
              properties: {
                ...existing.properties,
                ...properties,
                opacity: properties.opacity ?? existing.properties.opacity ?? 1,
                visible: properties.visible ?? existing.properties.visible ?? true,
                draggable: properties.draggable ?? existing.properties.draggable ?? true,
                locked: properties.locked ?? existing.properties.locked ?? false
              },
              metadata: {
                ...existing.metadata,
                modifiedAt: new Date().toISOString()
              }
            };
          } else {
            updatedNodes[nodeId] = {
              ...existing,
              type: type || existing.type,
              transform: {
                ...existing.transform,
                x: localX,
                y: localY,
                rotation: rotation || 0,
                scaleX: scaleX || 1,
                scaleY: scaleY || 1
              },
              properties: {
                ...existing.properties,
                ...properties,
                opacity: properties.opacity ?? existing.properties.opacity ?? 1,
                visible: properties.visible ?? existing.properties.visible ?? true,
                draggable: properties.draggable ?? existing.properties.draggable ?? true,
                locked: properties.locked ?? existing.properties.locked ?? false
              },
              metadata: {
                ...existing.metadata,
                modifiedAt: new Date().toISOString()
              }
            };
          }
        });

        // Handle new nodes not yet in the sceneGraph (e.g. dropped shapes)
        const rootNode = updatedNodes[sg.root];
        let rootChildren = [...rootNode.children];
        action.figure.forEach(shape => {
          if (!updatedNodes[shape.id]) {
            const { id, type, x, y, rotation, scaleX, scaleY,
              _groupId, _isInGroup, ...properties } = shape;
            updatedNodes[id] = {
              id,
              type,
              parent: sg.root,
              children: [],
              transform: {
                x: x || 0,
                y: y || 0,
                rotation: rotation || 0,
                scaleX: scaleX || 1,
                scaleY: scaleY || 1,
                skewX: 0,
                skewY: 0
              },
              properties: {
                ...properties,
                opacity: properties.opacity ?? 1,
                visible: properties.visible ?? true,
                draggable: properties.draggable ?? true,
                locked: properties.locked ?? false
              },
              metadata: {
                createdAt: new Date().toISOString(),
                modifiedAt: new Date().toISOString()
              }
            };
            rootChildren.push(id);
          }
        });

        // Handle deleted nodes: remove leaf nodes that are root-level
        // children but no longer in the figure array
        const figureIdSet = new Set(action.figure.map(s => s.id));
        rootChildren = rootChildren.filter(childId => {
          const child = updatedNodes[childId];
          // Keep groups (their children are managed separately)
          if (child && child.type === 'group') return true;
          // Keep if still in figure
          if (figureIdSet.has(childId)) return true;
          // Otherwise remove the node
          delete updatedNodes[childId];
          return false;
        });

        updatedNodes[sg.root] = { ...rootNode, children: rootChildren };
        afterSceneGraph = { ...sg, nodes: updatedNodes };

        return {
          ...s,
          sceneGraph: afterSceneGraph
        };
      });

      const nextState = {
        ...state,
        slides
      };

      if (action.trackHistory === false) {
        return nextState;
      }

      const historyEntry = createHistoryEntry({
        slideId: action.id,
        beforeSceneGraph: action.historyBeforeSceneGraph || beforeSceneGraph,
        afterSceneGraph,
        label: action.historyLabel || "update-figure",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "REORDER_SLIDES": {
      const slides = [...state.slides];
      const [moved] = slides.splice(action.from, 1);
      slides.splice(action.to, 0, moved);
      return { ...state, slides: normalizeOrder(slides) };
    }

    case "RENAME_SLIDE": {
      return {
        ...state,
        slides: state.slides.map(s =>
          s.id === action.id ? { ...s, title: action.title } : s
        )
      };
    }

    case "UPDATE_ILLUSTRATION_NAME": {
      const nextName = (action.name || "").trim() || state.name || "Untitled Illustration";

      return {
        ...state,
        name: nextName,
      };
    }

    case "UPDATE_FIGURE_POS_ON_ALL_SLIDES": {
      const { width, height, activeAnchor } = action;

      return {
        ...state,
        width,
        height,
        slides: state.slides.map(slide => ({
          ...slide,
          width,
          height,
          sceneGraph: recalculateNodePositions(
            slide.sceneGraph,
            slide.width,
            slide.height,
            width,
            height,
            activeAnchor
          )
        }))
      };
    }

    case "UNDO": {
      const history = state.history || createInitialHistory();
      if (!history.undoStack.length) return state;

      const entry = history.undoStack[history.undoStack.length - 1];
      const limit = history.limit || HISTORY_LIMIT;

      return {
        ...state,
        slides: replaceSlideSceneGraph(
          state.slides,
          entry.slideId,
          cloneSceneGraph(entry.beforeSceneGraph),
        ),
        history: {
          ...history,
          limit,
          undoStack: history.undoStack.slice(0, -1),
          redoStack: [...history.redoStack, entry].slice(-limit),
        },
      };
    }

    case "REDO": {
      const history = state.history || createInitialHistory();
      if (!history.redoStack.length) return state;

      const entry = history.redoStack[history.redoStack.length - 1];
      const limit = history.limit || HISTORY_LIMIT;

      return {
        ...state,
        slides: replaceSlideSceneGraph(
          state.slides,
          entry.slideId,
          cloneSceneGraph(entry.afterSceneGraph),
        ),
        history: {
          ...history,
          limit,
          redoStack: history.redoStack.slice(0, -1),
          undoStack: [...history.undoStack, entry].slice(-limit),
        },
      };
    }

    case "HYDRATE": {
      // Replace entire state with cloud-loaded data.
      // Resets history so undo/redo doesn't cross session boundaries.
      const { payload } = action;
      if (!payload) return state;
      const jsonData = payload?.layers?.length ? payload : null;
      // Re-use slide creation logic inline for simplicity
      if (!jsonData || !Array.isArray(jsonData.layers)) {
        const slideId = `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const rootId  = `${slideId}-root`;
        return {
          ...ensureHistory({}),
          name:   payload?.name ?? "Untitled Illustration",
          slides: [{
            id: slideId, order: 0, title: 'Slide 1', active: true,
            colour: payload?.colour ?? '#FFFFFF',
            width:  payload?.width  ?? 960,
            height: payload?.height ?? 672,
            sceneGraph: {
              root: rootId,
              nodes: {
                [rootId]: {
                  id: rootId, type: 'root', parent: null, children: [],
                  transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
                  properties: {}, metadata: { createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString() },
                },
              },
            },
          }],
          colour: payload?.colour ?? '#FFFFFF',
          width:  payload?.width  ?? 960,
          height: payload?.height ?? 672,
          history: { undoStack: [], redoStack: [], limit: 10 },
        };
      }
      const slides = jsonData.layers.map((layer, index) => ({
        id:     layer.id    ?? `slide-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        order:  index,
        title:  layer.title ?? `Slide ${index + 1}`,
        active: index === 0,
        colour: layer.colour ?? (jsonData.colour ?? '#FFFFFF'),
        // A slide keeps its own size when it has one (the canvas bar's "Apply to All Slides" can turn that off), else the sketch's.
        // Reading only the sketch-wide size here made a resize from that bar, or a per-slide size, revert on reload.
        width:  Number.isFinite(layer.width)  ? layer.width  : (jsonData.width  ?? 960),
        height: Number.isFinite(layer.height) ? layer.height : (jsonData.height ?? 672),
        ...(layer.sceneGraph && { sceneGraph: layer.sceneGraph }),
      }));
      return {
        name:   jsonData.name   ?? "Untitled Illustration",
        slides,
        colour: jsonData.colour ?? '#FFFFFF',
        width:  jsonData.width  ?? 960,
        height: jsonData.height ?? 672,
        history: { undoStack: [], redoStack: [], limit: 10 },
      };
    }

    case "UPDATE_ILLUSTRATION_NAME":
      return { ...state, name: action.name };

    default:
      return state;
  }
};
