import { addNodeToSceneGraph } from "@/utils";
import { canDrop } from "../../scisketch/engine/ruleEngine";
import { applySectionInsertion } from "../../scisketch/engine/layoutEngine";

const HISTORY_LIMIT = 20;

const createInitialHistory = () => ({
  undoStack: [],
  redoStack: [],
  limit: HISTORY_LIMIT
});

const ensureHistory = (state) =>
  state.history ? state : { ...state, history: createInitialHistory() };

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
  const limit = history.limit || HISTORY_LIMIT;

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
    settings: state.settings || {
      gap: 0.75 * 96, // Default GAP in layoutEngine
      headerHeight: 0.75 * 96,
      contentMargin: 0.25 * 96,
      themeName: "Forest Green"
    }
  };
};

const getSectionIds = (sceneGraph) =>
  Object.values(sceneGraph?.nodes || {})
    .filter((node) => node.subType === "section")
    .map((node) => node.id);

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
      properties: { text: headerText || "HEADER" },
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

    case "ADD_CONTENT": {
      const { parentId, contentType } = action;
      const parent = state.sceneGraph.nodes[parentId];
      if (!parent) return state;

      const children = parent.children.map(id => state.sceneGraph.nodes[id]);
      if (!canDrop(parent, contentType, children)) {
        console.warn(`Rule Violation: Cannot add ${contentType} to ${parentId}`);
        return state;
      }

      const id = `${contentType}-${Date.now()}`;
      const newNode = {
        id,
        type: contentType === 'text' || contentType === 'header' || contentType === 'caption' ? 'text' : 'imageContainer',
        subType: contentType,
        parent: parentId,
        children: [],
        transform: { x: 0, y: 0 },
        properties: { text: action.text || "" },
        metadata: { createdAt: new Date().toISOString() }
      };

      const nextSceneGraph = {
        ...state.sceneGraph,
        nodes: {
          ...state.sceneGraph.nodes,
          [id]: newNode,
          [parentId]: {
            ...parent,
            children: [...parent.children, id]
          }
        }
      };

      return withHistoryEntry({
        ...state,
        sceneGraph: nextSceneGraph
      }, createHistoryEntry({
        beforeSceneGraph: state.sceneGraph,
        afterSceneGraph: nextSceneGraph,
        label: `add-${contentType}`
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

    default:
      return state;
  }
};
