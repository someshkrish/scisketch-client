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

export const getArrowBBox = (points) => {
  const xs = points.filter((_, i) => i % 2 === 0);
  const ys = points.filter((_, i) => i % 2 === 1);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  return {
    width: maxX - minX,
    height: maxY - minY,
    offsetX: (minX + maxX) / 2,
    offsetY: (minY + maxY) / 2,
  };
};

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
        
        const markerId = `arrow-${shape.id}`;
        // const offsetX = shape.x || 0;
        // const offsetY = shape.y || 0;
        
        // const pointsStr = [];
        // for (let i = 0; i < shape.points.length; i += 2) {
        //   pointsStr.push(`${shape.points[i] + offsetX},${shape.points[i + 1] + offsetY}`);
        // }
        // Don't add offset here - points should be absolute
        const pointsStr = [];
        for (let i = 0; i < shape.points.length; i += 2) {
          pointsStr.push(`${shape.points[i]},${shape.points[i + 1]}`);
        }
        
        return (
          <polyline
            key={shape.id}
            points={pointsStr.join(' ')}
            stroke={shape.stroke || '#000'}
            strokeWidth={shape.strokeWidth || 2}
            fill="none"
            markerEnd={`url(#${markerId})`}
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
      points={shape.points} 
      pointerLength={shape.pointerLength} 
      pointerWidth={shape.pointerWidth} 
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
            stroke={"transparent"}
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
            stroke={"transparent"}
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
            stroke={undefined}
          />
        );
      }

      case "image":
      case "img":
        return <KonvaImageComponent commonProps={enhancedCommonProps} shape={shape} />;

      case "arrow": {
        const bbox = getArrowBBox(shape.points);
        return (
          <KonvaArrowComponent
            commonProps={{
              ...commonProps,
              offsetX: bbox.offsetX,
              offsetY: bbox.offsetY,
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
      fill: shape.stroke || '#000'
    }));

  return { gradientDefs, arrowMarkers };
};

// ============================================================================
// KONVA SHAPE POSITION HELPERS
// ============================================================================

export const recalculateShapePositions = (figures, oldWidth, oldHeight, newWidth, newHeight, anchor) => {
  console.log("layers: ", figures);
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