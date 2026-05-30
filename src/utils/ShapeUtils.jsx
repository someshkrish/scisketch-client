import { Circle, Rect, Text, Image as KonvaImage, Arrow as KonvaArrow, Line, Group } from "react-konva";
import useImage from "use-image";
import { shapes as shapeColors } from '@/theme/colors';

// ============================================================================
// MATHEMATICAL OFFSET HELPER FOR PARALLEL CURVES
// ============================================================================

export function getParallelPoints(points, offset) {
  if (!points || points.length < 4) return points;
  const result = [];
  const numPoints = points.length / 2;
  
  // 1. Compute normal vectors for each segment (pointing left of travel)
  const segNormals = [];
  for (let i = 0; i < numPoints - 1; i++) {
    const x1 = points[2 * i];
    const y1 = points[2 * i + 1];
    const x2 = points[2 * (i + 1)];
    const y2 = points[2 * (i + 1) + 1];
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) {
      segNormals.push({ x: 0, y: 0 });
    } else {
      segNormals.push({ x: -dy / len, y: dx / len });
    }
  }
  
  // 2. Compute vertex normals by averaging adjacent segments
  for (let i = 0; i < numPoints; i++) {
    const x = points[2 * i];
    const y = points[2 * i + 1];
    
    let nx = 0;
    let ny = 0;
    
    if (i === 0) {
      nx = segNormals[0].x;
      ny = segNormals[0].y;
    } else if (i === numPoints - 1) {
      nx = segNormals[segNormals.length - 1].x;
      ny = segNormals[segNormals.length - 1].y;
    } else {
      nx = (segNormals[i - 1].x + segNormals[i].x) / 2;
      ny = (segNormals[i - 1].y + segNormals[i].y) / 2;
      const len = Math.sqrt(nx * nx + ny * ny);
      if (len > 0) {
        nx /= len;
        ny /= len;
      }
    }
    
    result.push(x + nx * offset, y + ny * offset);
  }
  
  return result;
}


// ============================================================================
// SHARED GRADIENT UTILITIES
// ============================================================================

export const GradientUtils = {
  // Check if fill is a gradient object
  isGradient: (fill) => {
    return fill && typeof fill === 'object' && fill.type === 'linear-gradient';
  },

  // Get gradient for SVG (returns gradient definition and fill URL)
  getSVGGradient: (shape, idPrefix = '') => {
    if (!GradientUtils.isGradient(shape.fill)) return null;

    const gradientId = `${idPrefix}gradient-${shape.id}`;
    const { startPoint = [0, 0], endPoint = [0, 100], colorStops = [] } = shape.fill;
    
    const gradientDef = {
      id: gradientId,
      x1: `${startPoint[0]}%`,
      y1: `${startPoint[1]}%`,
      x2: `${endPoint[0]}%`,
      y2: `${endPoint[1]}%`,
      stops: []
    };

    // Parse colorStops format: [offset, color, offset, color, ...]
    for (let i = 0; i < colorStops.length; i += 2) {
      if (i + 1 < colorStops.length) {
        gradientDef.stops.push({
          offset: `${colorStops[i] * 100}%`,
          color: colorStops[i + 1]
        });
      }
    }

    return {
      def: gradientDef,
      fillValue: `url(#${gradientId})`
    };
  },

  // Get gradient props for Konva
  getKonvaGradientProps: (shape) => {
    if (!GradientUtils.isGradient(shape.fill)) {
      // For solid colors, return the fill directly
      return { 
        fill: typeof shape.fill === 'string' ? shape.fill : shapeColors.fallbackFill 
      };
    }

    const radius = shape.radius || (shape.width ? shape.width / 2 : 50);
    
    return {
      fillLinearGradientStartPoint: { x: 0, y: -radius },
      fillLinearGradientEndPoint: { x: 0, y: radius },
      fillLinearGradientColorStops: shape.fill.colorStops || []
    };
  }
};

// ============================================================================
// SHARED SHAPE UTILITIES
// ============================================================================

export const getNodeBox = (node, shape) => {
  if (shape.type === 'text') {
    return {
      width: node.width(),
      height: node.height()
    };
  }

  return {
    width: shape.width || 0,
    height: shape.height || 0
  };
};

// ============================================================================
// SVG SHAPE CONFIGURATION
// ============================================================================

export const SVGShapeRenderer = {
  getTransform: (shape) => {
    const parts = [];
    
    // Compute center point based on shape type
    let cx, cy;
    if (shape.type === 'circle') {
      cx = shape.x;
      cy = shape.y;
    } else if (['rect', 'rectangle', 'image', 'img'].includes(shape.type)) {
      // Konva rotates Rect/Image around their origin (x, y), not their center.
      // The Transformer adjusts x,y during rotation so the visual effect is
      // center-based, but the stored transform still pivots at (x, y).
      cx = shape.x;
      cy = shape.y;
    } else if (shape.type === 'text') {
      cx = shape.x;
      cy = shape.y;
    } else if (shape.type === 'arrow' || shape.type === 'line' || shape.type === 'pattern-line') {
      // Konva rotates arrows around their node origin (x, y),
      // so the SVG transform center must match.
      cx = shape.x;
      cy = shape.y;
    }

    if (shape.rotation && cx !== undefined && cy !== undefined) {
      parts.push(`rotate(${shape.rotation} ${cx} ${cy})`);
    }
    
    if ((shape.scaleX && shape.scaleX !== 1) || (shape.scaleY && shape.scaleY !== 1)) {
      const sx = shape.scaleX || 1;
      const sy = shape.scaleY || 1;
      
      if (cx !== undefined && cy !== undefined) {
        parts.push(`translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`);
      }
    }
    
    return parts.length > 0 ? parts.join(' ') : undefined;
  },

  render: (shape, options = {}) => {
    const { idPrefix = '' } = options;
    const gradient = GradientUtils.getSVGGradient(shape, idPrefix);
    const offsetX = Number(shape.x) || 0;
    const offsetY = Number(shape.y) || 0;
    const pointsWithOffset = (points = []) =>
      points.map((point, idx) => point + (idx % 2 === 0 ? offsetX : offsetY));
    const fillValue = gradient 
      ? gradient.fillValue 
      : (typeof shape.fill === 'string' ? shape.fill : 'transparent');

    const commonProps = {
      // key: shape.id,
      fill: fillValue,
      stroke: shape.stroke || 'transparent',
      strokeWidth: shape.strokeWidth || 1,
      opacity: shape.opacity ?? 1,
    };

    const transform = SVGShapeRenderer.getTransform(shape);

    switch (shape.type) {
      case 'rectangle':
      case 'rect':
        return (
          <rect
            {...commonProps}
            key={shape.id}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            rx={shape.cornerRadius || shape.rx || 0}
            transform={transform}
          />
        );
      
      case 'circle':
        return (
          <circle
            {...commonProps}
            key={shape.id}
            cx={shape.x}
            cy={shape.y}
            r={shape.radius || shape.r}
            transform={transform}
          />
        );
      
      case 'ellipse':
        return (
          <ellipse
            {...commonProps}
            key={shape.id}
            cx={shape.cx || shape.x}
            cy={shape.cy || shape.y}
            rx={shape.rx}
            ry={shape.ry}
            transform={transform}
          />
        );
      
      case 'line': {
        const points = shape.points ? pointsWithOffset(shape.points) : [];
        const lineStyle = shape.lineStyle || 'single';
        const offsetVal = 10;
        
        if (lineStyle === 'double') {
          return (
            <g key={shape.id} transform={transform}>
              <polyline
                {...commonProps}
                points={getParallelPoints(points, -offsetVal).join(',')}
                fill="none"
              />
              <polyline
                {...commonProps}
                points={getParallelPoints(points, offsetVal).join(',')}
                fill="none"
              />
            </g>
          );
        } else if (lineStyle === 'multiple') {
          return (
            <g key={shape.id} transform={transform}>
              <polyline
                {...commonProps}
                points={getParallelPoints(points, -offsetVal * 1.2).join(',')}
                fill="none"
              />
              <polyline
                {...commonProps}
                points={points.join(',')}
                fill="none"
              />
              <polyline
                {...commonProps}
                points={getParallelPoints(points, offsetVal * 1.2).join(',')}
                fill="none"
              />
            </g>
          );
        }
        
        return (
          <polyline
            {...commonProps}
            key={shape.id}
            points={points.join(',')}
            fill="none"
            transform={transform}
          />
        );
      }
      
      case 'pattern-line': {
        if (!shape.points || shape.points.length < 4) return null;
        return (
          <KonvaPatternLineSVG 
            key={shape.id}
            shape={{ ...shape, points: pointsWithOffset(shape.points) }}
            commonProps={commonProps}
            transform={transform}
          />
        );
      }
      
      case 'arrow': {
        if (!shape.points || shape.points.length < 4) return null;
        const [x1, y1, x2, y2] = shape.points;
        const markerId = `${idPrefix}arrow-${shape.id}`;
        return(
          <line
            {...commonProps}
            key={shape.id}
            x1={x1 + shape.x}
            y1={y1 + shape.y}
            x2={x2 + shape.x}
            y2={y2 + shape.y}
            transform={transform}
            markerEnd={`url(#${markerId})`}
            stroke={shape.stroke}
            strokeWidth={shape.strokeWidth}
            opacity={shape.opacity ?? 1}
          />
        );
      }
      
      case 'path':
        return (
          <path
            {...commonProps}
            key={shape.id}
            d={shape.d}
            transform={transform}
          />
        );
      
      case 'text': {
        const textValue = typeof shape.text === 'string' ? shape.text : '';
        const fontSize = Number.isFinite(Number(shape.fontSize)) ? Number(shape.fontSize) : 16;
        const textWidth = Number(shape.width) || textValue.length * fontSize * 0.6;
        const textHeight = fontSize;
        const offsetX = textWidth / 2;
        const offsetY = textHeight / 2;

        return (
          <text
            {...commonProps}
            key={shape.id}
            x={shape.x - offsetX}
            y={shape.y - offsetY + fontSize * 0.81}
            fontSize={fontSize}
            fontFamily={shape.fontFamily || 'Arial'}
            fontWeight={shape.fontStyle === 'bold' ? 'bold' : 'normal'}
            fontStyle={shape.fontStyle === 'italic' ? 'italic' : 'normal'}
            textAnchor="start"
            transform={transform}
            stroke="none"
          >
            {textValue}
          </text>
        );
      }
      
      case 'image':
      case 'img': {
        return (
          <image
            key={shape.id}
            href={shape.url}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            opacity={shape.opacity ?? 1}
            transform={transform}
            preserveAspectRatio="none"
          />
        );
      }
      
      default:
        return null;
    }
  }
};

// ============================================================================
// KONVA SHAPE COMPONENTS
// ============================================================================

const walkSpline = (points, tension, spacing, fn) => {
  const getPoint = (pts, i, t, tension) => {
    const p0x = pts[i - 2] ?? pts[i], p0y = pts[i - 1] ?? pts[i + 1];
    const p1x = pts[i], p1y = pts[i + 1];
    const p2x = pts[i + 2], p2y = pts[i + 3];
    const p3x = pts[i + 4] ?? p2x, p3y = pts[i + 5] ?? p2y;

    const t2 = t * t, t3 = t2 * t;
    const c1 = -tension * t3 + 2 * tension * t2 - tension * t;
    const c2 = (2 - tension) * t3 + (tension - 3) * t2 + 1;
    const c3 = (tension - 2) * t3 + (3 - 2 * tension) * t2 + tension * t;
    const c4 = tension * t3 - tension * t2;

    return {
      x: c1 * p0x + c2 * p1x + c3 * p2x + c4 * p3x,
      y: c1 * p0y + c2 * p1y + c3 * p2y + c4 * p3y
    };
  };

  let currentDistance = 0;
  for (let i = 0; i < points.length - 3; i += 2) {
    const steps = 20;
    let lastP = { x: points[i], y: points[i+1] };
    
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const currP = getPoint(points, i, t, tension);
      const dx = currP.x - lastP.x, dy = currP.y - lastP.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      
      if (i === 0 && s === 1) {
         fn(lastP.x, lastP.y, Math.atan2(dy, dx));
      }

      let distOnSeg = spacing - currentDistance;
      while (distOnSeg <= d) {
         const frac = distOnSeg / d;
         fn(lastP.x + dx * frac, lastP.y + dy * frac, Math.atan2(dy, dx));
         distOnSeg += spacing;
      }
      currentDistance = d - (distOnSeg - spacing);
      lastP = currP;
    }
  }
};

const KonvaImageComponent = ({ shape, commonProps }) => {
  const [img] = useImage(shape.url, "anonymous");
  return (
    <KonvaImage
      {...commonProps}
      key={shape.id}
      image={img}
      width={shape.width}
      height={shape.height}
    />
  );
};

const KonvaArrowComponent = ({ shape, commonProps }) => {
  return (
    <KonvaArrow 
      {...commonProps} 
      key={shape.id}
    />
  );
};

const KonvaPatternLineSVG = ({ shape, commonProps, transform }) => {
  const points = shape.points || [];
  const spacing = shape.spacing || 30;
  const iconUrl = shape.iconUrl;
  const iconWidth = shape.iconWidth || 30;
  const iconHeight = shape.iconHeight || 30;
  const lineStyle = shape.lineStyle || 'single';

  if (!iconUrl || points.length < 4) return null;

  const tension = shape.tension || 0;
  
  const renderPath = (pts) => {
    const icons = [];
    if (tension > 0) {
      walkSpline(pts, tension, spacing, (x, y, angle) => {
        icons.push({ x, y, angle: angle * (180 / Math.PI) });
      });
    } else {
      let currentDistance = 0;
      for (let i = 0; i < pts.length - 3; i += 2) {
        const x1 = pts[i], y1 = pts[i + 1];
        const x2 = pts[i + 2], y2 = pts[i + 3];
        const dx = x2 - x1, dy = y2 - y1;
        const segmentLength = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);

        if (i === 0) icons.push({ x: x1, y: y1, angle });

        let distOnSeg = spacing - currentDistance;
        while (distOnSeg <= segmentLength) {
          const t = distOnSeg / segmentLength;
          icons.push({ x: x1 + dx * t, y: y1 + dy * t, angle });
          distOnSeg += spacing;
        }
        currentDistance = segmentLength - (distOnSeg - spacing);
      }
    }
    return icons;
  };

  let allIcons = [];
  const offsetVal = 12;

  if (lineStyle === 'double') {
    const leftPts = getParallelPoints(points, -offsetVal);
    const rightPts = getParallelPoints(points, offsetVal);
    allIcons = [...renderPath(leftPts), ...renderPath(rightPts)];
  } else if (lineStyle === 'multiple') {
    const leftPts = getParallelPoints(points, -offsetVal * 1.25);
    const centerPts = points;
    const rightPts = getParallelPoints(points, offsetVal * 1.25);
    allIcons = [...renderPath(leftPts), ...renderPath(centerPts), ...renderPath(rightPts)];
  } else {
    allIcons = renderPath(points);
  }

  return (
    <g transform={transform}>
      {allIcons.map((icon, idx) => (
        <image
          key={idx}
          href={iconUrl}
          x={icon.x - iconWidth / 2}
          y={icon.y - iconHeight / 2}
          width={iconWidth}
          height={iconHeight}
          transform={`rotate(${icon.angle} ${icon.x} ${icon.y})`}
        />
      ))}
    </g>
  );
};

const KonvaPatternLineComponent = ({ shape, commonProps }) => {
  const [img] = useImage(shape.iconUrl, "anonymous");
  const points = shape.points || [];
  const spacing = shape.spacing || 30;
  const lineStyle = shape.lineStyle || 'single';

  if (!img || points.length < 4) return null;

  const tension = shape.tension || 0;

  const renderPath = (pts) => {
    const icons = [];
    if (tension > 0) {
      walkSpline(pts, tension, spacing, (x, y, angle) => {
        icons.push({ x, y, angle: angle * (180 / Math.PI) });
      });
    } else {
      let currentDistance = 0;
      for (let i = 0; i < pts.length - 3; i += 2) {
        const x1 = pts[i], y1 = pts[i + 1];
        const x2 = pts[i + 2], y2 = pts[i + 3];
        const dx = x2 - x1, dy = y2 - y1;
        const segmentLength = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);

        if (i === 0) icons.push({ x: x1, y: y1, angle });

        let distOnSeg = spacing - currentDistance;
        while (distOnSeg <= segmentLength) {
          const t = distOnSeg / segmentLength;
          icons.push({ x: x1 + dx * t, y: y1 + dy * t, angle });
          distOnSeg += spacing;
        }
        currentDistance = segmentLength - (distOnSeg - spacing);
      }
    }
    return icons;
  };

  let allIcons = [];
  const offsetVal = 12;

  if (lineStyle === 'double') {
    const leftPts = getParallelPoints(points, -offsetVal);
    const rightPts = getParallelPoints(points, offsetVal);
    allIcons = [...renderPath(leftPts), ...renderPath(rightPts)];
  } else if (lineStyle === 'multiple') {
    const leftPts = getParallelPoints(points, -offsetVal * 1.25);
    const centerPts = points;
    const rightPts = getParallelPoints(points, offsetVal * 1.25);
    allIcons = [...renderPath(leftPts), ...renderPath(centerPts), ...renderPath(rightPts)];
  } else {
    allIcons = renderPath(points);
  }

  return (
    <Group {...commonProps}>
      {/* Invisible wider line for robust hit detection along the path */}
      <Line
        points={points}
        stroke="transparent"
        strokeWidth={Math.max(28, shape.iconWidth || 30)}
        tension={tension}
        listening={true}
      />
      {allIcons.map((icon, idx) => (
        <KonvaImage
          key={idx}
          image={img}
          x={icon.x}
          y={icon.y}
          width={shape.iconWidth || 30}
          height={shape.iconHeight || 30}
          offsetX={(shape.iconWidth || 30) / 2}
          offsetY={(shape.iconHeight || 30) / 2}
          rotation={icon.angle}
        />
      ))}
    </Group>
  );
};

// ============================================================================
// KONVA SHAPE CONFIGURATION
// ============================================================================

export const KonvaShapeRenderer = {
  render: (shape, commonProps) => {
    switch (shape.type) {
      case "rect":
        return (
          <Rect
            {...commonProps}
            key={shape.id}
          />
        );

      case "circle": {
        const radius = Number(shape.radius);
        if (!Number.isFinite(radius)) return null;

        const fillProps = GradientUtils.getKonvaGradientProps(shape);

        return (
          <Circle
            {...commonProps}
            key={shape.id}
            radius={radius}
            {...fillProps}
          />
        );
      }

      case "text": {
        const textValue = typeof shape.text === "string" ? shape.text : "";
        const fontSize = Number.isFinite(Number(shape.fontSize)) ? Number(shape.fontSize) : 16;
        const fill = typeof shape.fill === "string" ? shape.fill : shapeColors.fallbackFill;
        const textWidth = Number(shape.width) || textValue.length * fontSize * 0.6;
        const textHeight = fontSize;

        return (
          <Text
            {...commonProps}
            key={shape.id}
            text={textValue}
            fontSize={fontSize}
            fill={fill}
            align={shape.align || "left"}
            offsetX={textWidth / 2}
            offsetY={textHeight / 2}
            // stroke={undefined}
          />
        );
      }

      case "image":
      case "img":
        return <KonvaImageComponent commonProps={commonProps} shape={shape} />;

      case "arrow": {
        return (
          <KonvaArrowComponent
            commonProps={{
              ...commonProps,
              rotation: shape.rotation || 0,
            }}
            shape={shape}
          />
        );
      }

      case "line": {
        const lineStyle = shape.lineStyle || 'single';
        const offsetVal = 8;
        
        if (lineStyle === 'double') {
          return (
            <Group key={shape.id}>
              <Line
                {...commonProps}
                points={getParallelPoints(shape.points, -offsetVal)}
                stroke={shape.stroke || "black"}
                strokeWidth={shape.strokeWidth || 2}
              />
              <Line
                {...commonProps}
                points={getParallelPoints(shape.points, offsetVal)}
                stroke={shape.stroke || "black"}
                strokeWidth={shape.strokeWidth || 2}
              />
            </Group>
          );
        } else if (lineStyle === 'multiple') {
          return (
            <Group key={shape.id}>
              <Line
                {...commonProps}
                points={getParallelPoints(shape.points, -offsetVal * 1.2)}
                stroke={shape.stroke || "black"}
                strokeWidth={shape.strokeWidth || 2}
              />
              <Line
                {...commonProps}
                points={shape.points}
                stroke={shape.stroke || "black"}
                strokeWidth={shape.strokeWidth || 2}
              />
              <Line
                {...commonProps}
                points={getParallelPoints(shape.points, offsetVal * 1.2)}
                stroke={shape.stroke || "black"}
                strokeWidth={shape.strokeWidth || 2}
              />
            </Group>
          );
        }
        
        return (
          <Line
            {...commonProps}
            key={shape.id}
            points={shape.points}
            stroke={shape.stroke || "black"}
            strokeWidth={shape.strokeWidth || 2}
          />
        );
      }

      case "pattern-line":
        return <KonvaPatternLineComponent shape={shape} commonProps={commonProps} />;

      default:
        return null;
    }
  }
};

// ============================================================================
// SVG DEFINITIONS HELPERS
// ============================================================================

export const getSVGDefinitions = (figures) => {
  const gradientDefs = figures
    .map(shape => GradientUtils.getSVGGradient(shape))
    .filter(Boolean);

  const arrowMarkers = figures
    .filter(s => s.type === 'arrow')
    .map(shape => ({
      id: `arrow-${shape.id}`,
      pointerLength: shape.pointerLength || 10,
      pointerWidth: shape.pointerWidth || 10,
      fill: shape.fill || shapeColors.fallbackFill
    }));

  return { gradientDefs, arrowMarkers };
};

// ============================================================================
// KONVA SHAPE POSITION HELPERS
// ============================================================================

export const recalculateShapePositions = (figures, oldWidth, oldHeight, newWidth, newHeight, anchor) => {
  // Calculate the delta (difference in canvas size)
  const deltaX = newWidth - oldWidth;
  const deltaY = newHeight - oldHeight;

  // Determine if shapes should shift based on anchor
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

  // If anchor doesn't require shifting, return unchanged layers
  if (!shouldShiftX && !shouldShiftY) {
    return figures;
  }

  // Deep clone and update layers
  return figures.map(figure => {
        const updatedShape = { ...figure };

        // For arrows/lines with points array - shift points directly (no x,y shift needed)
        if (figure.points && Array.isArray(figure.points)) {
          updatedShape.points = figure.points.map((point, idx) =>
            idx % 2 === 0 ? point + (shouldShiftX ? deltaX : 0) : point + (shouldShiftY ? deltaY : 0)
          );
          // Don't shift x,y for arrows/lines since points are absolute
        } else {
          // For other shapes, update x and y positions
          updatedShape.x = figure.x + (shouldShiftX ? deltaX : 0);
          updatedShape.y = figure.y + (shouldShiftY ? deltaY : 0);
        }

      return updatedShape;
    });
};