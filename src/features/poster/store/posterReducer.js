import { addNodeToSceneGraph } from "@/utils";
import { canDrop } from "@/features/poster/engine/ruleEngine";
import { applySectionInsertion, healLayoutState, DPI } from "@/features/poster/engine/layoutEngine";
import { brand } from "@/theme/colors";
import {
  POSTER_DEFAULT_WIDTH,
  POSTER_DEFAULT_HEIGHT,
  POSTER_HEADER_HEIGHT,
  POSTER_HISTORY_LIMIT,
  DEFAULT_POSTER_SETTINGS,
} from "@/features/poster/posterConstants";



const createInitialHistory = () => ({
  undoStack: [],
  redoStack: [],
  limit: POSTER_HISTORY_LIMIT,
});

const ensureHistory = (state) =>
  state.history ? state : { ...state, history: createInitialHistory() };

const getAttachedCaptionIds = (sceneGraph, parentId, imageId) => {
  const parent = sceneGraph?.nodes?.[parentId];
  if (!parent) return [];

  return (parent.children || []).filter((childId) => {
    const childNode = sceneGraph.nodes[childId];
    return childNode?.subType === 'caption' && childNode.properties?.imageId === imageId;
  });
};

const splitLayoutForCaption = (contentLayoutState, imageId, captionId) => {
  const imageLayout = contentLayoutState?.[imageId];
  if (!imageLayout) return null;

  const topRowSpan = Math.max(0.5, imageLayout.rowSpan / 2);
  const bottomRowSpan = Math.max(0.5, imageLayout.rowSpan - topRowSpan);
  const totalRowSpan = topRowSpan + bottomRowSpan;

  return {
    ...contentLayoutState,
    [imageId]: {
      ...imageLayout,
      rowSpan: topRowSpan,
    },
    [captionId]: {
      id: captionId,
      col: imageLayout.col,
      row: imageLayout.row + topRowSpan,
      colSpan: imageLayout.colSpan,
      rowSpan: totalRowSpan - topRowSpan,
    },
  };
};

const getCombinedLayoutBounds = (layouts) => {
  const validLayouts = layouts.filter(Boolean);
  if (validLayouts.length === 0) return null;

  const minCol = Math.min(...validLayouts.map((layout) => layout.col));
  const minRow = Math.min(...validLayouts.map((layout) => layout.row));
  const maxCol = Math.max(...validLayouts.map((layout) => layout.col + layout.colSpan));
  const maxRow = Math.max(...validLayouts.map((layout) => layout.row + layout.rowSpan));

  return {
    id: validLayouts[0].id,
    col: minCol,
    row: minRow,
    colSpan: maxCol - minCol,
    rowSpan: maxRow - minRow,
  };
};

/**
 * Returns a fresh default poster state.
 * Exported so page-level components can initialise useReducer without
 * duplicating the shape definition.
 *
 * @param {string} [name='Untitled Poster']
 * @returns {object}
 */
export const createDefaultPosterState = (name = 'Untitled Poster') => ({
  name,
  version:     '2.0',
  colour:      brand.white,
  width:       POSTER_DEFAULT_WIDTH,
  height:      POSTER_DEFAULT_HEIGHT,
  layoutState: {},
  numCols:     1,
  numRows:     1,
  settings:    DEFAULT_POSTER_SETTINGS,
  sceneGraph: {
    root: 'root',
    nodes: {
      root: {
        id:        'root',
        type:      'root',
        parent:    null,
        children:  [],
        transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
        properties: {},
        metadata:  { createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString() },
      },
    },
  },
  history: createInitialHistory(),
});

const cloneSceneGraph = (sceneGraph) => {
  if (!sceneGraph) return null;
  if (typeof structuredClone === "function") {
    return structuredClone(sceneGraph);
  }
  return JSON.parse(JSON.stringify(sceneGraph));
};

const cloneLayoutState = (layoutState) => {
  if (!layoutState) return null;
  if (typeof structuredClone === "function") {
    return structuredClone(layoutState);
  }
  return JSON.parse(JSON.stringify(layoutState));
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

const layoutStatesEqual = (a, b) => {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
};

const createHistoryEntry = ({
  beforeSceneGraph,
  afterSceneGraph,
  beforeLayoutState,
  afterLayoutState,
  beforeNumCols,
  afterNumCols,
  beforeNumRows,
  afterNumRows,
  label = "edit",
}) => {
  if (!beforeSceneGraph || !afterSceneGraph) return null;
  const sceneChanged = !sceneGraphsEqual(beforeSceneGraph, afterSceneGraph);
  const layoutChanged = beforeLayoutState || afterLayoutState
    ? !layoutStatesEqual(beforeLayoutState, afterLayoutState) ||
    beforeNumCols !== afterNumCols ||
    beforeNumRows !== afterNumRows
    : false;

  if (!sceneChanged && !layoutChanged) return null;

  return {
    beforeSceneGraph: cloneSceneGraph(beforeSceneGraph),
    afterSceneGraph: cloneSceneGraph(afterSceneGraph),
    beforeLayoutState: beforeLayoutState ? cloneLayoutState(beforeLayoutState) : undefined,
    afterLayoutState: afterLayoutState ? cloneLayoutState(afterLayoutState) : undefined,
    beforeNumCols,
    afterNumCols,
    beforeNumRows,
    afterNumRows,
    label,
    timestamp: Date.now(),
  };
};

const withHistoryEntry = (state, entry) => {
  const history = state.history || createInitialHistory();
  const limit = history.limit || POSTER_HISTORY_LIMIT;

  if (!entry) return state;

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

export const POSTER_THEMES = [
  { name: "Berry Purple", banner: "#5C1040", header: "#8B2060", contrast: "#FFFFFF" },
  { name: "Bright Blue", banner: "#0070CC", header: "#0070CC", contrast: "#FFFFFF" },
  { name: "Bright Red", banner: "#B52020", header: "#C42828", contrast: "#FFFFFF" },
  { name: "Bright Teal", banner: "#005F5F", header: "#006B6B", contrast: "#FFFFFF" },
  { name: "Classic Blue", banner: "#1A3A8F", header: "#2B5CE6", contrast: "#FFFFFF" },
  { name: "Classic Magenta", banner: "#8B2060", header: "#B03080", contrast: "#FFFFFF" },
  { name: "Classic Purple", banner: "#3D1A8F", header: "#5E30C8", contrast: "#FFFFFF" },
  { name: "Classic Red", banner: "#7A1010", header: "#A81A1A", contrast: "#FFFFFF" },
  { name: "Classic Teal", banner: "#0A4A4A", header: "#0D6B6B", contrast: "#FFFFFF" },
  { name: "Forest Green", banner: "#0F3320", header: "#1A5C35", contrast: "#FFFFFF" },
  { name: "Navy Blue", banner: "#0D1F4E", header: "#1A4CC8", contrast: "#FFFFFF" },
  { name: "Sunset Orange", banner: "#8F3010", header: "#9E5B00", contrast: "#FFFFFF" },
];

const ensurePosterLayoutDefaults = (state) => {
  const hasLayout = state.layoutState && state.numCols && state.numRows;
  const hasSettings = !!state.settings;

  if (hasLayout && hasSettings) return state;

  return {
    ...state,
    layoutState: state.layoutState || {},
    numCols: state.numCols || 1,
    numRows: state.numRows || 1,
    settings: state.settings || DEFAULT_POSTER_SETTINGS,
  };
};

const getSectionIds = (sceneGraph) =>
  Object.values(sceneGraph?.nodes || {})
    .filter((node) => node.subType === "section")
    .map((node) => node.id);

const getDefaultTextProperties = (subType, overrides = {}) => {
  const baseByType = {
    header: {
      text: "HEADER",
      fontFamily: "Roboto",
      fontSize: 48,
      fontWeight: "bold",
      textColor: "#FFFFFF",
      textAlign: "center",
      verticalAlign: "middle",
      lineHeight: 1, // Single
      // Note: no 'fill' here — SectionNode draws the header background via headerColor
      textDecoration: 'none',
      listStyle: 'none'
    },
    text: {
      text: "",
      fontFamily: "Roboto",
      fontSize: 30,
      fontWeight: "bold",
      textColor: "#000000",
      textAlign: "justify",
      verticalAlign: "top",
      lineHeight: 1.15,
      fill: "transparent",
      textDecoration: 'none',
      listStyle: 'none'
    },
    caption: {
      text: "",
      fontFamily: "Roboto",
      fontSize: 24,
      fontWeight: "bold",
      textColor: "#000000",
      textAlign: "left",
      verticalAlign: "top",
      lineHeight: 1, // Single
      fill: "transparent",
      textDecoration: 'none',
      listStyle: 'none'
    },
  };

  return {
    ...(baseByType[subType] || baseByType.text),
    ...overrides,
  };
};

const createSectionSceneGraph = (sceneGraph, id, headerText, subType = "section", theme = null, settings = null) => {
  const createdAt = new Date().toISOString();
  const root = sceneGraph.nodes[sceneGraph.root];

  const sectionNode = {
    id,
    type: "group",
    subType,
    parent: sceneGraph.root,
    children: subType === "title" ? [] : [`${id}-header`],
    transform: { x: 0, y: 0 },
    properties: {
      ...(subType === 'title' ? {
        fillColor: theme?.banner || brand.primary,
        textColor: theme?.contrast || "#ffffff",
        contentMargin: settings?.contentMargin
      } : {}),
      ...(subType === 'section' ? {
        fillColor: "#FFFFFF",
        headerColor: theme?.header || brand.primary,
        headerTextColor: theme?.contrast || "#ffffff",
        headerHeight: settings?.headerHeight,
        contentMargin: settings?.contentMargin
      } : {})
    },
    metadata: { createdAt },
  };

  const newNodes = {
    ...sceneGraph.nodes,
    [id]: sectionNode,
  };

  if (subType !== "title") {
    const headerId = `${id}-header`;
    const headerNode = {
      id: headerId,
      type: "text",
      subType: "header",
      parent: id,
      children: [],
      transform: { x: 0, y: 0 },
      properties: getDefaultTextProperties("header", { text: headerText || "HEADER" }),
      metadata: { createdAt },
    };
    newNodes[headerId] = headerNode;
  }

  return {
    ...sceneGraph,
    nodes: {
      ...newNodes,
      [sceneGraph.root]: {
        ...root,
        children: [...root.children, id],
      },
    },
  };
};

const getDefaultSectionInsertion = (state) => {
  const sectionIds = getSectionIds(state.sceneGraph);
  if (!sectionIds.length) {
    const hasTitle = Object.values(state.sceneGraph.nodes).some(n => n.subType === 'title');
    if (hasTitle) return { type: "bottom", targetIds: [], outer: true };
    return { type: "empty" };
  }
  return { type: "bottom", targetIds: sectionIds, outer: true };
};

const insertContent = (state, action, label) => {
  const { parentId, contentType, insertion } = action;
  const parent = state.sceneGraph.nodes[parentId];
  if (!parent) return state;

  const childrenIds = parent.children || [];
  const childrenNodes = childrenIds.map(id => state.sceneGraph.nodes[id]).filter(Boolean);

  if (!canDrop(parent, contentType, childrenNodes)) {
    console.warn(`Rule Violation: Cannot add ${contentType} to ${parentId}`);
    return state;
  }

  // ── Header special case ──────────────────────────────────────────────────
  // Headers are NOT part of the content layout grid — they are direct children
  // of the section with their own fixed slot. Restore headerHeight so the green
  // box reappears with its default height.
  if (contentType === 'header') {
    const headerId = `header-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const beforeSceneGraph = state.sceneGraph;
    const defaultHeaderHeight = state.settings?.headerHeight ?? POSTER_HEADER_HEIGHT;

    const headerNode = {
      id: headerId,
      type: 'text',
      subType: 'header',
      parent: parentId,
      children: [],
      transform: { x: 0, y: 0 },
      properties: getDefaultTextProperties('header', { text: action.text ?? 'HEADER' }),
      metadata: { createdAt: new Date().toISOString() }
    };

    const nextSceneGraph = {
      ...state.sceneGraph,
      nodes: {
        ...state.sceneGraph.nodes,
        [headerId]: headerNode,
        [parentId]: {
          ...parent,
          children: [headerId, ...parent.children], // header goes first
          properties: {
            ...parent.properties,
            headerHeight: defaultHeaderHeight
          }
        }
      }
    };

    return withHistoryEntry({
      ...state,
      sceneGraph: nextSceneGraph
    }, createHistoryEntry({
      beforeSceneGraph,
      afterSceneGraph: nextSceneGraph,
      label: label || 'insert-header'
    }));
  }
  // ────────────────────────────────────────────────────────────────────────

  const id = `${contentType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const beforeSceneGraph = state.sceneGraph;

  // Use existing layout state on parent or create new
  const contentLayoutState = parent.properties?.contentLayoutState || {};
  const contentNumCols = parent.properties?.contentNumCols || 1;
  const contentNumRows = parent.properties?.contentNumRows || 1;

  const layoutResult = applySectionInsertion(
    contentLayoutState,
    contentNumCols,
    contentNumRows,
    insertion || { type: "empty" },
    id,
    contentType
  );

  const nextNodes = { ...state.sceneGraph.nodes };

  // Create the new node
  const newNode = {
    id,
    type: contentType === 'imageContainer' ? 'group' : 'text',
    subType: contentType,
    parent: parentId,
    children: [],
    transform: { x: 0, y: 0 },
    properties: contentType === 'text'
      ? getDefaultTextProperties('text', { text: action.text ?? '' })
      : contentType === 'caption'
        ? getDefaultTextProperties('caption', { text: action.text ?? '' })
        : contentType === 'imageContainer'
          ? { fillColor: 'transparent' }
          : {},
    metadata: { createdAt: new Date().toISOString() }
  };
  nextNodes[id] = newNode;

  // Update parent with new child and new nested layout
  nextNodes[parentId] = {
    ...parent,
    children: [...parent.children, id],
    properties: {
      ...parent.properties,
      contentLayoutState: layoutResult.layoutState,
      contentNumCols: layoutResult.numCols,
      contentNumRows: layoutResult.numRows
    }
  };

  const nextSceneGraph = {
    ...state.sceneGraph,
    nodes: nextNodes
  };

  return withHistoryEntry({
    ...state,
    sceneGraph: nextSceneGraph
  }, createHistoryEntry({
    beforeSceneGraph,
    afterSceneGraph: nextSceneGraph,
    label: label || `insert-${contentType}`
  }));
};

const attachCaption = (state, action) => {
  const { imageId } = action;
  const imageNode = state.sceneGraph.nodes[imageId];
  if (!imageNode || imageNode.subType !== 'imageContainer') return state;
  const parent = state.sceneGraph.nodes[imageNode.parent];
  if (!parent?.properties?.contentLayoutState) return state;

  const captionIds = getAttachedCaptionIds(state.sceneGraph, parent.id, imageId);
  if (captionIds.length > 0) return state;

  const captionId = `caption-${Date.now()}`;
  const nextLayoutState = splitLayoutForCaption(parent.properties.contentLayoutState, imageId, captionId);
  if (!nextLayoutState) return state;

  const captionNode = {
    id: captionId,
    type: 'text',
    subType: 'caption',
    parent: parent.id,
    children: [],
    transform: { x: 0, y: 0 },
    properties: getDefaultTextProperties('caption', { imageId }),
    metadata: { createdAt: new Date().toISOString() }
  };

  const imageIndex = parent.children.findIndex((childId) => childId === imageId);
  const nextParentChildren = [...parent.children];
  nextParentChildren.splice(imageIndex + 1, 0, captionId);

  const nextSceneGraph = {
    ...state.sceneGraph,
    nodes: {
      ...state.sceneGraph.nodes,
      [captionId]: captionNode,
      [parent.id]: {
        ...parent,
        children: nextParentChildren,
        properties: {
          ...parent.properties,
          contentLayoutState: nextLayoutState,
        }
      }
    }
  };

  return withHistoryEntry({
    ...state,
    sceneGraph: nextSceneGraph
  }, createHistoryEntry({
    beforeSceneGraph: state.sceneGraph,
    afterSceneGraph: nextSceneGraph,
    label: "attach-caption"
  }));
};

const insertSection = (state, action, label) => {
  const subType = action.subType || "section";

  // Enforce single title constraint
  if (subType === "title") {
    const hasTitle = Object.values(state.sceneGraph.nodes).some(n => n.subType === 'title');
    if (hasTitle) return state;
  }

  const id = `${subType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const beforeSceneGraph = state.sceneGraph;
  const beforeLayoutState = state.layoutState;
  const insertion = action.insertion || getDefaultSectionInsertion(state);

  const layoutResult = applySectionInsertion(
    state.layoutState,
    state.numCols,
    state.numRows,
    insertion,
    id,
    subType
  );

  const themeName = state.settings?.themeName || "Forest Green";
  const theme = POSTER_THEMES.find(t => t.name === themeName);

  const nextSceneGraph = createSectionSceneGraph(beforeSceneGraph, id, action.headerText, subType, theme, state.settings);
  const nextState = {
    ...state,
    sceneGraph: nextSceneGraph,
    layoutState: layoutResult.layoutState,
    numCols: layoutResult.numCols,
    numRows: layoutResult.numRows,
  };

  return withHistoryEntry(nextState, createHistoryEntry({
    beforeSceneGraph,
    afterSceneGraph: nextSceneGraph,
    beforeLayoutState,
    afterLayoutState: layoutResult.layoutState,
    beforeNumCols: state.numCols,
    afterNumCols: layoutResult.numCols,
    beforeNumRows: state.numRows,
    afterNumRows: layoutResult.numRows,
    label,
  }));
};

export const posterReducer = (state, action) => {
  state = ensurePosterLayoutDefaults(ensureHistory(state));

  switch (action.type) {
    case "CHANGE_POSTER_COLOUR": {
      return {
        ...state,
        colour: action.colour
      };
    }

    case "SET_BACKGROUND_IMAGE": {
      return {
        ...state,
        backgroundImage: action.imageUrl
      };
    }

    case "UPDATE_CANVA_SIZE": {
      return {
        ...state,
        width: action.width,
        height: action.height
      };
    }

    case "UPDATE_SCENE_GRAPH": {
      const nextState = {
        ...state,
        sceneGraph: action.sceneGraph,
      };

      if (action.trackHistory === false) {
        return nextState;
      }

      const historyEntry = createHistoryEntry({
        beforeSceneGraph: action.historyBeforeSceneGraph || state.sceneGraph,
        afterSceneGraph: action.sceneGraph,
        label: action.historyLabel || "poster-update",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "ADD_CONTENT":
      return insertContent(state, action, `add-${action.contentType}`);

    case "INSERT_CONTENT":
      return insertContent(state, action, `insert-${action.contentType}`);

    case "ATTACH_CAPTION":
      return attachCaption(state, action);

    case "RESIZE_CONTENT_LAYOUT": {
      const { parentId, layoutState } = action;
      const parent = state.sceneGraph.nodes[parentId];
      if (!parent) return state;

      const nextSceneGraph = {
        ...state.sceneGraph,
        nodes: {
          ...state.sceneGraph.nodes,
          [parentId]: {
            ...parent,
            properties: {
              ...parent.properties,
              contentLayoutState: layoutState
            }
          }
        }
      };

      return withHistoryEntry({
        ...state,
        sceneGraph: nextSceneGraph
      }, createHistoryEntry({
        beforeSceneGraph: state.sceneGraph,
        afterSceneGraph: nextSceneGraph,
        label: "resize-content"
      }));
    }

    case "DELETE_NODE": {
      const { nodeId } = action;
      const node = state.sceneGraph.nodes[nodeId];
      if (!node) return state;

      const beforeSceneGraph = state.sceneGraph;
      const beforeLayoutState = state.layoutState;
      const nextNodes = { ...state.sceneGraph.nodes };
      let nextLayoutState = state.layoutState;

      // Recursive deletion helper
      const deleteRecursively = (id) => {
        const n = nextNodes[id];
        if (!n) return;
        if (n.children && n.children.length > 0) {
          n.children.forEach(childId => deleteRecursively(childId));
        }
        delete nextNodes[id];
      };

      // Heal the parent's layout if it exists
      const parent = nextNodes[node.parent];
      if (parent && parent.properties?.contentLayoutState) {
        const contentLayoutState = parent.properties.contentLayoutState;
        const attachedCaptionIds = node.subType === 'imageContainer'
          ? getAttachedCaptionIds({ ...state.sceneGraph, nodes: nextNodes }, parent.id, nodeId)
          : [];
        const deletedLayouts = [contentLayoutState[nodeId], ...attachedCaptionIds.map((captionId) => contentLayoutState[captionId])];
        const deletedNodeLayout = getCombinedLayoutBounds(deletedLayouts);

        let nextContentLayoutState = { ...contentLayoutState };
        attachedCaptionIds.forEach((captionId) => {
          delete nextContentLayoutState[captionId];
        });
        if (deletedNodeLayout) {
          nextContentLayoutState = healLayoutState(nextContentLayoutState, deletedNodeLayout);
        } else {
          delete nextContentLayoutState[nodeId];
        }

        // If the deleted node was a header, also clear the parent's headerHeight
        // so the green header box disappears from the section render
        const parentProps = { ...parent.properties, contentLayoutState: nextContentLayoutState };

        nextNodes[node.parent] = {
          ...parent,
          children: parent.children.filter(id => id !== nodeId && !attachedCaptionIds.includes(id)),
          properties: parentProps
        };

        attachedCaptionIds.forEach((captionId) => deleteRecursively(captionId));
      } else if (node.parent === state.sceneGraph.root) {
        // It's a top-level section, heal the global layoutState
        const deletedNodeLayout = state.layoutState?.[nodeId];
        if (deletedNodeLayout) {
          nextLayoutState = healLayoutState(state.layoutState, deletedNodeLayout);
        } else {
          nextLayoutState = { ...state.layoutState };
          delete nextLayoutState[nodeId];
        }

        // Update root children
        const rootNode = nextNodes[state.sceneGraph.root];
        if (rootNode) {
          nextNodes[state.sceneGraph.root] = {
            ...rootNode,
            children: rootNode.children.filter(id => id !== nodeId)
          };
        }
      } else if (parent) {
        // Normal scene graph update for nodes NOT in a layout grid
        // (e.g. header nodes which are direct children of a section)
        const updatedProps = { ...parent.properties };
        if (node.subType === 'header') {
          // Reset headerHeight so the green header box no longer renders
          updatedProps.headerHeight = 0;
        }
        nextNodes[node.parent] = {
          ...parent,
          children: parent.children.filter(id => id !== nodeId),
          properties: updatedProps
        };
      }

      // Perform the actual deletion (recursively if it has children)
      deleteRecursively(nodeId);

      const nextSceneGraph = {
        ...state.sceneGraph,
        nodes: nextNodes
      };

      return withHistoryEntry({
        ...state,
        sceneGraph: nextSceneGraph,
        layoutState: nextLayoutState
      }, createHistoryEntry({
        beforeSceneGraph,
        afterSceneGraph: nextSceneGraph,
        beforeLayoutState,
        afterLayoutState: nextLayoutState,
        label: "delete-node"
      }));
    }

    case "UPDATE_NODE_PROPERTIES": {
      const { nodeId, properties } = action;
      if (!state.sceneGraph || !state.sceneGraph.nodes[nodeId]) {
        return state;
      }

      const prevNode = state.sceneGraph.nodes[nodeId];
      const nextNode = {
        ...prevNode,
        properties: {
          ...(prevNode.properties || {}),
          ...properties
        }
      };

      const nextSceneGraph = {
        ...state.sceneGraph,
        nodes: {
          ...state.sceneGraph.nodes,
          [nodeId]: nextNode
        }
      };

      const nextState = {
        ...state,
        sceneGraph: nextSceneGraph
      };

      const historyEntry = createHistoryEntry({
        beforeSceneGraph: state.sceneGraph,
        afterSceneGraph: nextSceneGraph,
        label: "update-properties",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "INSERT_SECTION":
      return insertSection(state, action, "insert-section");

    case "ADD_SECTION":
      return insertSection(state, action, "add-section");

    case "RESIZE_SECTIONS": {
      const beforeLayoutState = state.layoutState;
      const nextState = {
        ...state,
        layoutState: action.layoutState,
      };
      return withHistoryEntry(nextState, createHistoryEntry({
        beforeSceneGraph: state.sceneGraph,
        afterSceneGraph: state.sceneGraph,
        beforeLayoutState,
        afterLayoutState: action.layoutState,
        beforeNumCols: state.numCols,
        afterNumCols: state.numCols,
        beforeNumRows: state.numRows,
        afterNumRows: state.numRows,
        label: "resize-sections",
      }));
    }



    case "ADD_SHAPE": {
      const beforeSceneGraph = state.sceneGraph;
      const afterSceneGraph = addNodeToSceneGraph(beforeSceneGraph, action.shape);

      const nextState = {
        ...state,
        sceneGraph: afterSceneGraph,
      };

      if (action.trackHistory === false) {
        return nextState;
      }

      const historyEntry = createHistoryEntry({
        beforeSceneGraph,
        afterSceneGraph,
        label: action.historyLabel || "add-object",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "UPDATE_POSTER_NAME": {
      return {
        ...state,
        name: (action.name || "").trim() || state.name || "Untitled Poster",
      };
    }

    case "UNDO": {
      const history = state.history || createInitialHistory();
      if (!history.undoStack.length) return state;

      const entry = history.undoStack[history.undoStack.length - 1];
      const limit = history.limit || HISTORY_LIMIT;

      return {
        ...state,
        sceneGraph: cloneSceneGraph(entry.beforeSceneGraph),
        layoutState: entry.beforeLayoutState ? cloneLayoutState(entry.beforeLayoutState) : state.layoutState,
        numCols: entry.beforeNumCols || state.numCols,
        numRows: entry.beforeNumRows || state.numRows,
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
        sceneGraph: cloneSceneGraph(entry.afterSceneGraph),
        layoutState: entry.afterLayoutState ? cloneLayoutState(entry.afterLayoutState) : state.layoutState,
        numCols: entry.afterNumCols || state.numCols,
        numRows: entry.afterNumRows || state.numRows,
        history: {
          ...history,
          limit,
          redoStack: history.redoStack.slice(0, -1),
          undoStack: [...history.undoStack, entry].slice(-limit),
        },
      };
    }

    case "UPDATE_POSTER_SETTINGS": {
      const nextSettings = {
        ...(state.settings || {}),
        ...action.settings
      };

      const nextState = {
        ...state,
        settings: nextSettings
      };

      const historyEntry = createHistoryEntry({
        beforeSceneGraph: state.sceneGraph,
        afterSceneGraph: state.sceneGraph,
        beforeLayoutState: state.layoutState,
        afterLayoutState: state.layoutState,
        label: "update-poster-settings",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "BULK_UPDATE_NODES": {
      const { subTypes, properties } = action;
      if (!state.sceneGraph) return state;

      const nextNodes = { ...state.sceneGraph.nodes };
      let changed = false;

      Object.keys(nextNodes).forEach(nodeId => {
        const node = nextNodes[nodeId];
        if (subTypes.includes(node.subType)) {
          nextNodes[nodeId] = {
            ...node,
            properties: {
              ...(node.properties || {}),
              ...properties
            }
          };
          changed = true;
        }
      });

      if (!changed) return state;

      const nextSceneGraph = {
        ...state.sceneGraph,
        nodes: nextNodes
      };

      const nextState = {
        ...state,
        sceneGraph: nextSceneGraph
      };

      const historyEntry = createHistoryEntry({
        beforeSceneGraph: state.sceneGraph,
        afterSceneGraph: nextSceneGraph,
        label: "bulk-update-properties",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "UPDATE_POSTER_THEME": {
      const { theme } = action;
      if (!theme) return state;

      const nextNodes = { ...state.sceneGraph.nodes };
      Object.keys(nextNodes).forEach(nodeId => {
        const node = nextNodes[nodeId];
        if (node.subType === "section") {
          nextNodes[nodeId] = {
            ...node,
            properties: {
              ...(node.properties || {}),
              fillColor: "#FFFFFF",
              headerColor: theme.header,
              headerTextColor: theme.contrast
            }
          };
        } else if (node.subType === "title") {
          nextNodes[nodeId] = {
            ...node,
            properties: {
              ...(node.properties || {}),
              fillColor: theme.banner,
              textColor: theme.contrast
            }
          };
        }
      });

      const nextState = {
        ...state,
        colour: "#FFFFFF",
        settings: {
          ...(state.settings || {}),
          themeName: theme.name
        },
        sceneGraph: {
          ...state.sceneGraph,
          nodes: nextNodes
        }
      };

      const historyEntry = createHistoryEntry({
        beforeSceneGraph: state.sceneGraph,
        afterSceneGraph: nextState.sceneGraph,
        label: "update-poster-theme",
      });

      return withHistoryEntry(nextState, historyEntry);
    }

    case "CHANGE_SLIDE_COLOUR": {
      return {
        ...state,
        colour: action.colour
      };
    }

    case "HYDRATE": {
      // Replace entire state with cloud-loaded data.
      // Resets history so undo/redo doesn't cross session boundaries.
      const { payload } = action;
      if (!payload || !payload.sceneGraph) return state;
      // Guard: old sessions saved width/height as 0 (DPI was 0 in Docker).
      // Fall back to current default dimensions if the saved values are invalid.
      const safeWidth  = (typeof payload.width  === 'number' && payload.width  > 0) ? payload.width  : POSTER_DEFAULT_WIDTH;
      const safeHeight = (typeof payload.height === 'number' && payload.height > 0) ? payload.height : POSTER_DEFAULT_HEIGHT;
      return {
        ...payload,
        width:        safeWidth,
        height:       safeHeight,
        layoutState:  payload.layoutState  || {},
        numCols:      payload.numCols      || 1,
        numRows:      payload.numRows      || 1,
        settings:     payload.settings     || DEFAULT_POSTER_SETTINGS,
        history: { undoStack: [], redoStack: [], limit: POSTER_HISTORY_LIMIT },
      };
    }

    case "UPDATE_POSTER_NAME":
      return { ...state, name: action.name };

    default:
      return state;
  }
};
