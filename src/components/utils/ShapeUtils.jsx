import { Circle, Rect, Text, Image as KonvaImage, Arrow as KonvaArrow } from "react-konva";
import useImage from "use-image";

// ============================================================================
// SHARED GRADIENT UTILITIES
// ============================================================================

export const GradientUtils = {
  // Check if fill is a gradient object
  isGradient: (fill) => {
    return fill && typeof fill === 'object' && fill.type === 'linear-gradient';
  },

  // Get gradient for SVG (returns gradient definition and fill URL)
  getSVGGradient: (shape) => {
    if (!GradientUtils.isGradient(shape.fill)) return null;
    
    const gradientId = `gradient-${shape.id}`;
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
        fill: typeof shape.fill === 'string' ? shape.fill : '#000' 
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
  if (shape.type === 'group') {
    const box = node.getClientRect();
    return {
      width: box.width || 0,
      height: box.height || 0
    };
  }

  return {
    width: shape.width || 0,
    height: shape.height || 0
  };
};

/** Get bounding box { minX, minY, maxX, maxY } in the shape's stored coordinate system (for root shapes = world; for group children = relative to group). */
export const getShapeBounds = (shape) => {
  if (shape.type === 'group') {
    if (!shape.children?.length) {
      return { minX: shape.x, minY: shape.y, maxX: shape.x, maxY: shape.y };
    }
    const childBounds = shape.children.map((c) => getShapeBounds(c));
    const minX = Math.min(...childBounds.map((b) => b.minX));
    const minY = Math.min(...childBounds.map((b) => b.minY));
    const maxX = Math.max(...childBounds.map((b) => b.maxX));
    const maxY = Math.max(...childBounds.map((b) => b.maxY));
    return {
      minX: shape.x + minX,
      minY: shape.y + minY,
      maxX: shape.x + maxX,
      maxY: shape.y + maxY,
    };
  }
  if (shape.type === 'circle') {
    const r = shape.radius || 0;
    return {
      minX: shape.x - r,
      minY: shape.y - r,
      maxX: shape.x + r,
      maxY: shape.y + r,
    };
  }
  if (shape.type === 'text') {
    const w = shape.width || 0;
    const h = shape.height || 0;
    return {
      minX: shape.x - w / 2,
      minY: shape.y - h / 2,
      maxX: shape.x + w / 2,
      maxY: shape.y + h / 2,
    };
  }
  if (shape.type === 'arrow' && shape.points && shape.points.length >= 4) {
    const xs = shape.points.filter((_, i) => i % 2 === 0);
    const ys = shape.points.filter((_, i) => i % 2 === 1);
    const minX = shape.x + Math.min(...xs);
    const minY = shape.y + Math.min(...ys);
    const maxX = shape.x + Math.max(...xs);
    const maxY = shape.y + Math.max(...ys);
    return { minX, minY, maxX, maxY };
  }
  // rect, image, etc. (center-based with width/height)
  const w = shape.width || 0;
  const h = shape.height || 0;
  return {
    minX: shape.x - w / 2,
    minY: shape.y - h / 2,
    maxX: shape.x + w / 2,
    maxY: shape.y + h / 2,
  };
};

export const getShapeCenter = (shape) => {
  return { cx: shape.x, cy: shape.y };
};

/** Find an item by id in figure (recursive). */
export const findInFigure = (figure, id) => {
  if (!Array.isArray(figure)) return null;
  for (const item of figure) {
    if (item.id === id) return item;
    if (item.type === "group" && item.children?.length) {
      const found = findInFigure(item.children, id);
      if (found) return found;
    }
  }
  return null;
};

/** Update a single shape by id anywhere in the figure tree. */
export const updateShapeInFigure = (figure, shapeId, updates) => {
  if (!Array.isArray(figure)) return figure;
  return figure.map((item) => {
    if (item.id === shapeId) return { ...item, ...updates };
    if (item.type === "group" && item.children) {
      return { ...item, children: updateShapeInFigure(item.children, shapeId, updates) };
    }
    return item;
  });
};

// ============================================================================
// SVG SHAPE CONFIGURATION
// ============================================================================

export const SVGShapeRenderer = {
  getTransform: (shape) => {
    const parts = [];
    
    if (shape.rotation) {
      let cx, cy;
      if (shape.type === 'circle') {
        cx = shape.x;
        cy = shape.y;
      } else if (['rect', 'rectangle', 'image', 'img'].includes(shape.type)) {
        cx = shape.x + (shape.width || 0) / 2;
        cy = shape.y + (shape.height || 0) / 2;
      } else if (shape.type === 'text') {
        cx = shape.x;
        cy = shape.y;
      }
      if (cx !== undefined && cy !== undefined) {
        parts.push(`rotate(${shape.rotation} ${cx} ${cy})`);
      }
    }
    
    if (shape.scaleX || shape.scaleY) {
      const sx = shape.scaleX || 1;
      const sy = shape.scaleY || 1;
      
      let cx, cy;
      if (shape.type === 'circle') {
        cx = shape.x;
        cy = shape.y;
      } else {
        cx = shape.x + (shape.width || 0) / 2;
        cy = shape.y + (shape.height || 0) / 2;
      }
      
      if (cx !== undefined && cy !== undefined) {
        parts.push(`translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`);
      }
    }
    
    return parts.length > 0 ? parts.join(' ') : undefined;
  },

  render: (shape) => {
    const gradient = GradientUtils.getSVGGradient(shape);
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
      
      case 'line':
        return (
          <line
            {...commonProps}
            key={shape.id}
            x1={shape.x1}
            y1={shape.y1}
            x2={shape.x2}
            y2={shape.y2}
            transform={transform}
          />
        );
      
      case 'arrow': {
        if (!shape.points || shape.points.length < 4) return null;
        const [x1, y1, x2, y2] = shape.points;
        const markerId = `arrow-${shape.id}`;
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
        const fontSize = shape.fontSize || 16;
        return (
          <text
            {...commonProps}
            key={shape.id}
            x={shape.x}
            y={shape.y + fontSize * 0.75}
            fontSize={fontSize}
            fontFamily={shape.fontFamily || 'Arial'}
            fontWeight={shape.fontStyle === 'bold' ? 'bold' : 'normal'}
            fontStyle={shape.fontStyle === 'italic' ? 'italic' : 'normal'}
            textAnchor={shape.align === 'center' ? 'middle' : shape.align === 'right' ? 'end' : 'start'}
            transform={transform}
            stroke="none"
          >
            {shape.text}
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

// ============================================================================
// KONVA SHAPE CONFIGURATION
// ============================================================================

export const KonvaShapeRenderer = {
  render: (shape, commonProps) => {
    const supportsBox = ['rect', 'image', 'img'].includes(shape.type);
    const width = supportsBox ? Number(shape.width) || 0 : 0;
    const height = supportsBox ? Number(shape.height) || 0 : 0;

    const enhancedCommonProps = {
      ...commonProps,
      ...(supportsBox && {
        x: shape.x + width / 2,
        y: shape.y + height / 2,
        offsetX: width / 2,
        offsetY: height / 2,
      }),
    };

    switch (shape.type) {
      case "rect":
        return (
          <Rect
            {...enhancedCommonProps}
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
        const fill = typeof shape.fill === "string" ? shape.fill : "#000";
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
        return <KonvaImageComponent commonProps={enhancedCommonProps} shape={shape} />;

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
      fill: shape.fill || '#000'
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