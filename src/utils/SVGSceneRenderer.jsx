/**
 * Hierarchical SVG Scene Renderer
 * Mirrors the Konva group-based rendering for SVG thumbnails
 */

import { SVGShapeRenderer } from './ShapeUtils';
import { shapes as shapeColors } from '@/theme/colors';

const TRANSFORM_LIKE_KEYS = new Set([
  'id',
  'type',
  'parent',
  'children',
  'transform',
  'metadata',
  'x',
  'y',
  'rotation',
  'scaleX',
  'scaleY',
  'skewX',
  'skewY'
]);

function sanitizeRenderableProperties(properties = {}) {
  const sanitized = {};
  Object.entries(properties).forEach(([key, value]) => {
    if (!TRANSFORM_LIKE_KEYS.has(key)) {
      sanitized[key] = value;
    }
  });
  return sanitized;
}

/**
 * Render scene graph hierarchically in SVG (like Konva Groups)
 * This properly handles group transforms and nesting
 */
export function renderSceneGraphSVG(sceneGraph, options = {}) {
  const { idPrefix = '' } = options;
  if (!sceneGraph || !sceneGraph.nodes || !sceneGraph.root) {
    return [];
  }
  
  const rootNode = sceneGraph.nodes[sceneGraph.root];
  if (!rootNode || !rootNode.children) {
    return [];
  }
  
  /**
   * Recursively render a node (group or shape) with proper transforms
   */
  const renderNode = (nodeId) => {
    const node = sceneGraph.nodes[nodeId];
    if (!node) return null;
    
    // Render group with SVG <g> element
    if (node.type === 'group') {
      const transform = node.transform;
      const transformAttr = buildSVGTransform(transform);
      
      return (
        <g
          key={node.id}
          id={node.id}
          transform={transformAttr}
          opacity={node.properties?.opacity ?? 1}
        >
          {/* Recursively render children */}
          {(node.children || []).map(childId => renderNode(childId))}
        </g>
      );
    } 
    // Render shape (leaf node)
    else if (node.type !== 'root') {
      // Convert node to shape object with LOCAL coordinates
      const shape = {
        id: node.id,
        type: node.type,
        ...sanitizeRenderableProperties(node.properties),
        x: node.transform.x,
        y: node.transform.y,
        rotation: node.transform.rotation || 0,
        scaleX: node.transform.scaleX || 1,
        scaleY: node.transform.scaleY || 1
      };
      
      return SVGShapeRenderer.render(shape, { idPrefix });
    }
    
    return null;
  };
  
  // Render all root children
  return rootNode.children.map(childId => renderNode(childId)).filter(Boolean);
}

/**
 * Build SVG transform attribute from scene graph transform
 */
function buildSVGTransform(transform) {
  const parts = [];
  
  // Translation
  if (transform.x || transform.y) {
    parts.push(`translate(${transform.x || 0} ${transform.y || 0})`);
  }
  
  // Rotation (around origin, since children use local coords)
  if (transform.rotation) {
    parts.push(`rotate(${transform.rotation})`);
  }
  
  // Scale
  if ((transform.scaleX && transform.scaleX !== 1) || (transform.scaleY && transform.scaleY !== 1)) {
    const sx = transform.scaleX || 1;
    const sy = transform.scaleY || 1;
    parts.push(`scale(${sx} ${sy})`);
  }
  
  // Skew (if needed)
  if (transform.skewX) {
    parts.push(`skewX(${transform.skewX})`);
  }
  if (transform.skewY) {
    parts.push(`skewY(${transform.skewY})`);
  }
  
  return parts.length > 0 ? parts.join(' ') : undefined;
}

/**
 * Get all gradient and arrow marker definitions from scene graph
 */
export function getSVGDefinitionsFromSceneGraph(sceneGraph, options = {}) {
  const { idPrefix = '' } = options;
  const gradientDefs = [];
  const arrowMarkers = [];
  
  if (!sceneGraph || !sceneGraph.nodes) {
    return { gradientDefs, arrowMarkers };
  }
  
  // Collect all shapes (recursively)
  const collectShapes = (nodeId) => {
    const node = sceneGraph.nodes[nodeId];
    if (!node) return;
    
    if (node.type === 'group') {
      (node.children || []).forEach(collectShapes);
    } else if (node.type !== 'root') {
      // Check for gradients
      if (node.properties?.fill && typeof node.properties.fill === 'object' && node.properties.fill.type === 'linear-gradient') {
        const gradientId = `${idPrefix}gradient-${node.id}`;
        const { startPoint = [0, 0], endPoint = [0, 100], colorStops = [] } = node.properties.fill;
        
        const gradientDef = {
          id: gradientId,
          x1: `${startPoint[0]}%`,
          y1: `${startPoint[1]}%`,
          x2: `${endPoint[0]}%`,
          y2: `${endPoint[1]}%`,
          stops: []
        };
        
        // Parse colorStops
        for (let i = 0; i < colorStops.length; i += 2) {
          if (i + 1 < colorStops.length) {
            gradientDef.stops.push({
              offset: `${colorStops[i] * 100}%`,
              color: colorStops[i + 1]
            });
          }
        }
        
        gradientDefs.push({ def: gradientDef });
      }
      
      // Check for arrows
      if (node.type === 'arrow') {
        arrowMarkers.push({
          id: `${idPrefix}arrow-${node.id}`,
          pointerLength: node.properties?.pointerLength || 10,
          pointerWidth: node.properties?.pointerWidth || 10,
          fill: node.properties?.fill || node.properties?.stroke || shapeColors.fallbackFill
        });
      }
    }
  };
  
  const rootNode = sceneGraph.nodes[sceneGraph.root];
  if (rootNode && rootNode.children) {
    rootNode.children.forEach(collectShapes);
  }
  
  return { gradientDefs, arrowMarkers };
}