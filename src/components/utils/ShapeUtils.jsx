import { Circle, Rect, Text, Image as KonvaImage, Arrow as KonvaArrow } from "react-konva";
import useImage from "use-image";
import { shapes as shapeColors } from '../../theme/colors';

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
    } else if (shape.type === 'arrow' || shape.type === 'line') {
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