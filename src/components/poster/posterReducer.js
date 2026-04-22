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

const ensurePosterLayoutDefaults = (state) => {
  if (state.layoutState && state.numCols && state.numRows) return state;

  return {
    ...state,
    layoutState: state.layoutState || {},
    numCols: state.numCols || 1,
    numRows: state.numRows || 1,
  };
};

const getSectionIds = (sceneGraph) =>
  Object.values(sceneGraph?.nodes || {})
    .filter((node) => node.subType === "section")
    .map((node) => node.id);

const createSectionSceneGraph = (sceneGraph, id, headerText, subType = "section") => {
  const createdAt = new Date().toISOString();
  const root = sceneGraph.nodes[sceneGraph.root];

  const sectionNode = {
    id,
    type: "group",
    subType,
    parent: sceneGraph.root,
    children: subType === "title" ? [] : [`${id}-header`],
    transform: { x: 0, y: 0 },
    properties: {},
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
  if (!sectionIds.length) return { type: "empty" };
  return { type: "bottom", targetIds: sectionIds, outer: true };
};

const insertSection = (state, action, label) => {
  const subType = action.subType || "section";
  const id = `${subType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const beforeSceneGraph = state.sceneGraph;
  const beforeLayoutState = state.layoutState;
  const insertion = action.insertion || getDefaultSectionInsertion(state);

  const layoutResult = applySectionInsertion(
    state.layoutState,
    state.numCols,
    state.numRows,
    insertion,
    id
  );

  const nextSceneGraph = createSectionSceneGraph(beforeSceneGraph, id, action.headerText, subType);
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

    default:
      return state;
  }
};
