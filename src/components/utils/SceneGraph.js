/**
 * Scene Graph utility class for managing hierarchical node structures
 */
export class SceneGraph {
    constructor(root, nodes = {}) {
      this.root = root;
      this.nodes = nodes;
    }
  
    /**
     * Get node by ID - O(1) lookup
     */
    getNode(nodeId) {
      return this.nodes[nodeId];
    }
  
    /**
     * Add node to scene graph
     */
    addNode(node, parentId = this.root) {
      if (!node.id) throw new Error('Node must have an id');
      if (this.nodes[node.id]) throw new Error(`Node ${node.id} already exists`);
      
      node.parent = parentId;
      node.children = node.children || [];
      this.nodes[node.id] = node;
      
      const parent = this.nodes[parentId];
      if (parent) {
        parent.children = parent.children || [];
        parent.children.push(node.id);
      }
      
      return node.id;
    }
  
    /**
     * Remove node from scene graph
     */
    removeNode(nodeId) {
      const node = this.nodes[nodeId];
      if (!node) return;
      
      // Remove from parent's children
      const parent = this.nodes[node.parent];
      if (parent) {
        parent.children = parent.children.filter(id => id !== nodeId);
      }
      
      // Remove descendants
      const descendants = this.getDescendants(nodeId);
      descendants.forEach(id => delete this.nodes[id]);
      delete this.nodes[nodeId];
    }
  
    /**
     * Update node properties
     */
    updateNode(nodeId, updates) {
      const node = this.nodes[nodeId];
      if (!node) throw new Error(`Node ${nodeId} not found`);
      
      if (updates.transform) {
        node.transform = { ...node.transform, ...updates.transform };
      }
      if (updates.properties) {
        node.properties = { ...node.properties, ...updates.properties };
      }
      
      node.metadata = node.metadata || {};
      node.metadata.modifiedAt = new Date().toISOString();
      
      return node;
    }
  
    /**
     * Get parent node
     */
    getParent(nodeId) {
      const node = this.nodes[nodeId];
      if (!node || !node.parent) return null;
      return this.nodes[node.parent];
    }
  
    /**
     * Get direct children
     */
    getChildren(nodeId) {
      const node = this.nodes[nodeId];
      if (!node || !node.children) return [];
      return node.children.map(id => this.nodes[id]).filter(Boolean);
    }
  
    /**
     * Get all descendants (recursive)
     */
    getDescendants(nodeId) {
      const descendants = [];
      const node = this.nodes[nodeId];
      if (!node || !node.children) return descendants;
      
      for (const childId of node.children) {
        descendants.push(childId);
        descendants.push(...this.getDescendants(childId));
      }
      return descendants;
    }
  
    /**
     * Traverse tree (DFS generator)
     */
    *traverse(nodeId = this.root, order = 'pre') {
      const node = this.nodes[nodeId];
      if (!node) return;
      
      if (order === 'pre') yield node;
      
      for (const childId of node.children || []) {
        yield* this.traverse(childId, order);
      }
      
      if (order === 'post') yield node;
    }
  
    /**
     * Get path from root to node
     */
    getPath(nodeId) {
      const path = [];
      let currentId = nodeId;
      
      while (currentId) {
        path.unshift(currentId);
        const node = this.nodes[currentId];
        currentId = node ? node.parent : null;
      }
      
      return path;
    }
  
    /**
     * Serialize to JSON
     */
    toJSON() {
      return {
        root: this.root,
        nodes: this.nodes
      };
    }
  
    /**
     * Deserialize from JSON
     */
    static fromJSON(json) {
      return new SceneGraph(json.root, json.nodes);
    }
  }