/**
 * Selection Manager Class
 * 
 * Automatically handles group detection and node selection.
 * When you add a node that belongs to a group, the entire group is selected.
 */

import { useRef, useEffect } from 'react';
import { getTopLevelGroup, getGroupNodes } from '@/utils';

export class Selection {
  // Phase 9b -- `isolationRootId`, when set, is the boundary add()/remove()'s
  // own climb-to-group stops at, so add()ing a node deep inside an isolated
  // group expands only to the direct child of the isolation root, not the
  // true outermost group. See getTopLevelGroup's own doc for why this needs
  // to be a stop-at-parent walk, not a different climb entirely.
  constructor(sceneGraph, isolationRootId = null) {
    this.sceneGraph = sceneGraph;
    this.isolationRootId = isolationRootId;
    this._selectedNodeIds = new Set(); // Individual node IDs
    this._selectedGroupIds = new Set(); // Group IDs
  }

  _debug(label, extra = {}) {
    console.debug('[Selection]', label, {
      selectedNodeIds: Array.from(this._selectedNodeIds),
      selectedGroupIds: Array.from(this._selectedGroupIds),
      ...extra,
    });
  }

  /**
   * Update the scene graph reference (call when scene graph changes)
   */
  updateSceneGraph(sceneGraph) {
    this.sceneGraph = sceneGraph;
  }

  /**
   * Add a node to selection (auto-detects groups)
   */
  add(nodeId) {
    if (!nodeId || !this.sceneGraph) return this;

    const directNode = this.sceneGraph.nodes[nodeId];
    if (directNode?.type === 'group') {
      this._selectedGroupIds.add(nodeId);
      const groupNodeIds = getGroupNodes(this.sceneGraph, nodeId);
      groupNodeIds.forEach(id => this._selectedNodeIds.add(id));
      this._debug('add-direct-group', { nodeId, groupNodeIds });
      return this;
    }

    const groupId = getTopLevelGroup(this.sceneGraph, nodeId, this.isolationRootId);

    if (groupId) {
      // Node belongs to a group - select entire group
      this._selectedGroupIds.add(groupId);
      const groupNodeIds = getGroupNodes(this.sceneGraph, groupId);
      groupNodeIds.forEach(id => this._selectedNodeIds.add(id));
      this._debug('add-node-in-group', { nodeId, groupId, groupNodeIds });
    } else {
      // Individual node
      this._selectedNodeIds.add(nodeId);
      this._debug('add-individual-node', { nodeId });
    }

    return this;
  }

  /**
   * Add multiple nodes to selection
   */
  addMultiple(nodeIds) {
    nodeIds.forEach(id => this.add(id));
    return this;
  }

  /**
   * Remove a node from selection
   */
  remove(nodeId) {
    if (!nodeId) return this;

    const directNode = this.sceneGraph?.nodes?.[nodeId];
    if (directNode?.type === 'group' && this._selectedGroupIds.has(nodeId)) {
      this._selectedGroupIds.delete(nodeId);
      const groupNodeIds = getGroupNodes(this.sceneGraph, nodeId);
      groupNodeIds.forEach(id => this._selectedNodeIds.delete(id));
      this._debug('remove-direct-group', { nodeId, groupNodeIds });
      return this;
    }

    const groupId = getTopLevelGroup(this.sceneGraph, nodeId, this.isolationRootId);

    if (groupId && this._selectedGroupIds.has(groupId)) {
      // Remove entire group
      this._selectedGroupIds.delete(groupId);
      const groupNodeIds = getGroupNodes(this.sceneGraph, groupId);
      groupNodeIds.forEach(id => this._selectedNodeIds.delete(id));
      this._debug('remove-node-in-group', { nodeId, groupId, groupNodeIds });
    } else {
      // Remove individual node
      this._selectedNodeIds.delete(nodeId);
      this._debug('remove-individual-node', { nodeId });
    }

    return this;
  }

  /**
   * Toggle a node in selection
   */
  toggle(nodeId) {
    if (this.hasNode(nodeId)) {
      this.remove(nodeId);
    } else {
      this.add(nodeId);
    }
    return this;
  }

  /**
   * Set selection (replaces current selection)
   */
  set(nodeIds) {
    this.clear();
    if (Array.isArray(nodeIds)) {
      this.addMultiple(nodeIds);
    } else if (nodeIds) {
      this.add(nodeIds);
    }
    this._debug('set-selection', { nodeIds });
    return this;
  }

  /**
   * Phase 9a -- select exactly this one node, however deeply nested, with no
   * group-climb. add()/set() intentionally expand to the whole top-level
   * group -- correct for a canvas click (you clicked *through* the group),
   * wrong for a layers-panel row click (you named one specific node).
   */
  setDirect(nodeId) {
    this.clear();
    if (nodeId) this._selectedNodeIds.add(nodeId);
    this._debug('set-direct', { nodeId });
    return this;
  }

  /**
   * Clear all selections
   */
  clear() {
    this._selectedNodeIds.clear();
    this._selectedGroupIds.clear();
    this._debug('clear-selection');
    return this;
  }

  /**
   * Check if a specific node is selected
   */
  hasNode(nodeId) {
    return this._selectedNodeIds.has(nodeId) || this._selectedGroupIds.has(nodeId);
  }

  /**
   * Check if a specific group is selected
   */
  hasGroup(groupId) {
    return this._selectedGroupIds.has(groupId);
  }

  /**
   * Check if selection is empty
   */
  isEmpty() {
    return this._selectedNodeIds.size === 0;
  }

  /**
   * Get all selected node IDs (as array)
   */
  getNodeIds() {
    return Array.from(this._selectedNodeIds);
  }

  /**
   * Get all selected group IDs (as array)
   */
  getGroupIds() {
    return Array.from(this._selectedGroupIds);
  }

  /**
   * Get the primary group ID (for single group selection)
   * Returns null if no groups or multiple groups selected
   */
  getPrimaryGroupId() {
    if (this._selectedGroupIds.size === 1) {
      return Array.from(this._selectedGroupIds)[0];
    }
    return null;
  }

  /**
   * Check if selection contains any groups
   */
  hasGroups() {
    return this._selectedGroupIds.size > 0;
  }

  /**
   * Check if selection is a single node (not in a group)
   */
  isSingleNode() {
    return this._selectedNodeIds.size === 1 && this._selectedGroupIds.size === 0;
  }

  /**
   * Check if selection is a single group
   */
  isSingleGroup() {
    return this._selectedGroupIds.size === 1;
  }

  /**
   * Get count of selected nodes
   */
  getNodeCount() {
    return this._selectedNodeIds.size;
  }

  /**
   * Get count of selected groups
   */
  getGroupCount() {
    return this._selectedGroupIds.size;
  }

  /**
   * Clone the selection
   */
  clone() {
    const cloned = new Selection(this.sceneGraph);
    cloned._selectedNodeIds = new Set(this._selectedNodeIds);
    cloned._selectedGroupIds = new Set(this._selectedGroupIds);
    return cloned;
  }

  /**
   * Convert to plain object for serialization
   */
  toObject() {
    return {
      nodeIds: this.getNodeIds(),
      groupIds: this.getGroupIds()
    };
  }

  /**
   * Create Selection from plain object
   */
  static fromObject(obj, sceneGraph) {
    const selection = new Selection(sceneGraph);
    selection._selectedNodeIds = new Set(obj.nodeIds || []);
    selection._selectedGroupIds = new Set(obj.groupIds || []);
    return selection;
  }
}

/**
 * Hook-friendly wrapper for React
 */
export function useSelection(sceneGraph) {
  const selectionRef = useRef(new Selection(sceneGraph));

  // Update scene graph reference when it changes
  useEffect(() => {
    selectionRef.current.updateSceneGraph(sceneGraph);
  }, [sceneGraph]);

  return selectionRef.current;
}