/**
 * sketchActions.js
 *
 * Action-creator functions for all sketch reducer actions.
 *
 * Design principles:
 *  - Every action is a plain object with a `type` string (FSA-compliant).
 *  - Action creators live here; dispatching stays in component handlers.
 *  - Names are SCREAMING_SNAKE_CASE to match reducer switch cases.
 *  - Payload is kept minimal — only what the reducer needs.
 *
 * Usage:
 *   import * as SketchActions from '@/sketch/sketchActions';
 *   dispatch(SketchActions.undo());
 *   dispatch(SketchActions.addSlide());
 */

// ─── Shared / Illustration ────────────────────────────────────────────────────

/** Undo the last tracked history entry. */
export const undo = () => ({ type: 'UNDO' });

/** Redo the last undone history entry. */
export const redo = () => ({ type: 'REDO' });

/** Add a fresh slide (illustration mode). */
export const addSlide = () => ({ type: 'ADD_SLIDE' });

/** Activate a slide by id. */
export const selectSlide = (id) => ({ type: 'SELECT_SLIDE', id });

/** Remove a slide by id. */
export const removeSlide = (id) => ({ type: 'REMOVE_SLIDE', id });

/** Move a slide from one index to another. */
export const reorderSlides = (from, to) => ({ type: 'REORDER_SLIDES', from, to });

/** Rename a slide. */
export const renameSlide = (id, title) => ({ type: 'RENAME_SLIDE', id, title });

/**
 * Update the scene graph for a given slide.
 * @param {string} slideId
 * @param {object} sceneGraph
 * @param {object} [options] - trackHistory, historyBeforeSceneGraph, historyLabel
 */
export const updateSceneGraph = (slideId, sceneGraph, options = {}) => ({
  type: 'UPDATE_SCENE_GRAPH',
  slideId,
  sceneGraph,
  ...options,
});

/** Add a shape to the active slide's scene graph. */
export const addShape = (id, shape) => ({ type: 'ADD_SHAPE', id, shape });

/** Change the background colour of a slide. */
export const changeSlideColour = (id, colour) => ({ type: 'CHANGE_SLIDE_COLOUR', id, colour });

/**
 * Resize the canvas (applies to all slides or a specific one).
 * @param {number} width
 * @param {number} height
 * @param {boolean} [syncAll=true]
 * @param {string|null} [slideId]
 */
export const updateCanvaSize = (width, height, syncAll = true, slideId = null) => ({
  type: 'UPDATE_CANVA_SIZE',
  width,
  height,
  syncAll,
  slideId,
});

/** Recalculate figure positions across all slides after a canvas resize. */
export const updateFigurePosOnAllSlides = (width, height, activeAnchor) => ({
  type: 'UPDATE_FIGURE_POS_ON_ALL_SLIDES',
  width,
  height,
  activeAnchor,
});

/** Rename the illustration. */
export const updateIllustrationName = (name) => ({ type: 'UPDATE_ILLUSTRATION_NAME', name });

/** Set the background image for a slide. */
export const setSlideBackgroundImage = (id, imageUrl) => ({
  type: 'SET_SLIDE_BACKGROUND_IMAGE',
  id,
  imageUrl,
});

// ─── Poster-specific ─────────────────────────────────────────────────────────

/** Rename the poster. */
export const updatePosterName = (name) => ({ type: 'UPDATE_POSTER_NAME', name });

/** Set the poster background image. */
export const setPosterBackgroundImage = (id, imageUrl) => ({
  type: 'SET_BACKGROUND_IMAGE',
  id,
  imageUrl,
});

/**
 * Add a poster section at a given (col, row) cell.
 * @param {number} col
 * @param {number} row
 * @param {object} [options] - headerText, subType, etc.
 */
export const addSection = (col, row, options = {}) => ({
  type: 'ADD_SECTION',
  col,
  row,
  ...options,
});

/**
 * Insert a poster section using an explicit insertion descriptor.
 * @param {object} insertion - { type, targetIds, outer, … }
 * @param {object} [options] - headerText, subType, etc.
 */
export const insertSection = (insertion, options = {}) => ({
  type: 'INSERT_SECTION',
  insertion,
  ...options,
});

/**
 * Update the poster section layout after a drag-resize.
 * @param {object} layoutState
 */
export const resizeSections = (layoutState) => ({
  type: 'RESIZE_SECTIONS',
  layoutState,
});

/**
 * Insert content inside a poster section.
 * @param {string} parentId
 * @param {string} contentType
 * @param {object} insertion
 * @param {object} [options]
 */
export const insertContent = (parentId, contentType, insertion, options = {}) => ({
  type: 'INSERT_CONTENT',
  parentId,
  contentType,
  insertion,
  ...options,
});

/**
 * Resize the nested content layout inside a section.
 * @param {string} parentId
 * @param {object} layoutState
 */
export const resizeContentLayout = (parentId, layoutState) => ({
  type: 'RESIZE_CONTENT_LAYOUT',
  parentId,
  layoutState,
});

/** Attach an auto-caption to an image container. */
export const attachCaption = (imageId) => ({ type: 'ATTACH_CAPTION', imageId });

/**
 * Update arbitrary properties on a scene-graph node.
 * @param {string} slideId  - for illustration: active slide id; for poster: ignored by reducer
 * @param {string} nodeId
 * @param {object} properties
 */
export const updateNodeProperties = (slideId, nodeId, properties) => ({
  type: 'UPDATE_NODE_PROPERTIES',
  slideId,
  nodeId,
  properties,
});

/**
 * Update poster-level settings (gap, headerHeight, contentMargin, …).
 * @param {string} slideId
 * @param {object} settings
 */
export const updatePosterSettings = (slideId, settings) => ({
  type: 'UPDATE_POSTER_SETTINGS',
  slideId,
  settings,
});

/**
 * Bulk-update properties on all nodes matching given subTypes.
 * @param {string} slideId
 * @param {string[]} subTypes
 * @param {object} properties
 */
export const bulkUpdateNodes = (slideId, subTypes, properties) => ({
  type: 'BULK_UPDATE_NODES',
  slideId,
  subTypes,
  properties,
});

/**
 * Apply a theme preset to the poster.
 * @param {string} slideId
 * @param {object} theme
 */
export const updatePosterTheme = (slideId, theme) => ({
  type: 'UPDATE_POSTER_THEME',
  slideId,
  theme,
});

/**
 * Delete a node (and its children) from the scene graph.
 * layoutPayload carries pre-computed healed layout from the server:
 *   { healedLayoutState }               for top-level sections
 *   { healedContentLayoutState,          for content nodes
 *     captionIdsToDelete, parentId }
 */
export const deleteNode = (nodeId, layoutPayload = {}) => ({ type: 'DELETE_NODE', nodeId, ...layoutPayload });

/**
 * Hydrate the reducer from a cloud-fetched scene-graph JSON.
 * This replaces the full reducer state and resets undo/redo history.
 * @param {object} payload - raw scene-graph JSON returned by fetchSceneGraph
 */
export const hydrate = (payload) => ({ type: 'HYDRATE', payload });
