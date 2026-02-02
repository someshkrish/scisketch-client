import { Arrow as KonvaArrow} from "react-konva";

// Shared utility to handle gradient fills for both SVG and Konva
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
      return typeof shape.fill === 'string' 
        ? { fill: shape.fill }
        : { fill: '#000' };
    }

    const radius = shape.radius || (shape.width ? shape.width / 2 : 50);
    
    return {
      fillLinearGradientStartPoint: { x: 0, y: -radius },
      fillLinearGradientEndPoint: { x: 0, y: radius },
      fillLinearGradientColorStops: shape.fill.colorStops || []
    };
  }
};

export const getArrowBox = (points) => {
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

const CanvasArrow = ({ shape, commonProps }) => {
  return <KonvaArrow {...commonProps} points={shape.points} pointerLength={shape.pointerLength} pointerWidth={shape.pointerWidth} />;
};

// Mini canvas renderer component for thumbnails
export default function SlideThumbnail({ figure, canvasWidth, canvasHeight, colour }) {
  // Collect all gradient definitions
  const gradientDefs = figure
    .map(shape => GradientUtils.getSVGGradient(shape))
    .filter(Boolean);

  // Arrow marker definitions
  const arrowMarkers = figure
    .filter(s => s.type === 'arrow')
    .map(shape => ({
      id: `arrow-${shape.id}`,
      pointerLength: shape.pointerLength || 10,
      pointerWidth: shape.pointerWidth || 10,
      fill: shape.stroke || '#000'
    }));

  const getTransform = (shape) => {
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
  };

  const renderShape = (shape) => {
    const gradient = GradientUtils.getSVGGradient(shape);
    const fillValue = gradient 
      ? gradient.fillValue 
      : (typeof shape.fill === 'string' ? shape.fill : 'transparent');

    const commonProps = {
      key: shape.id,
      fill: fillValue,
      stroke: shape.stroke || 'transparent',
      strokeWidth: shape.strokeWidth || 1,
      opacity: shape.opacity ?? 1,
    };

    switch (shape.type) {
      case 'rectangle':
      case 'rect':
        return (
          <rect
            {...commonProps}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            rx={shape.cornerRadius || shape.rx || 0}
            transform={getTransform(shape)}
          />
        );
      
      case 'circle':
        return (
          <circle
            {...commonProps}
            cx={shape.x}
            cy={shape.y}
            r={shape.radius || shape.r}
            transform={getTransform(shape)}
          />
        );
      
      case 'ellipse':
        return (
          <ellipse
            {...commonProps}
            cx={shape.cx || shape.x}
            cy={shape.cy || shape.y}
            rx={shape.rx}
            ry={shape.ry}
            transform={getTransform(shape)}
          />
        );
      
      case 'line':
        return (
          <line
            {...commonProps}
            x1={shape.x1}
            y1={shape.y1}
            x2={shape.x2}
            y2={shape.y2}
            transform={getTransform(shape)}
          />
        );
      
      case 'arrow': {
        console.log("inside thumbnail");
        const bbox = getArrowBox(shape.points);
          return (
              <CanvasArrow
                  commonProps={{
                    ...commonProps,
                    offsetX: bbox.offsetX,
                    offsetY: bbox.offsetY,
                    rotation: shape.rotation || 0,
                    stroke: shape.stroke || selectionStroke,
                    strokeWidth: shape.strokeWidth ?? selectionStrokeWidth,
                  }}
                  shape={shape}
                />
          );
      }
      
      case 'path':
        return (
          <path
            {...commonProps}
            d={shape.d}
            transform={getTransform(shape)}
          />
        );
      
      case 'text': {
        const fontSize = shape.fontSize || 16;
        return (
          <text
            {...commonProps}
            x={shape.x}
            y={shape.y + fontSize * 0.75}
            fontSize={fontSize}
            fontFamily={shape.fontFamily || 'Arial'}
            fontWeight={shape.fontStyle === 'bold' ? 'bold' : 'normal'}
            fontStyle={shape.fontStyle === 'italic' ? 'italic' : 'normal'}
            textAnchor={shape.align === 'center' ? 'middle' : shape.align === 'right' ? 'end' : 'start'}
            transform={getTransform(shape)}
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
            transform={getTransform(shape)}
            preserveAspectRatio="none"
          />
        );
      }
      
      default:
        return null;
    }
  };

  return (
    <svg 
      viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
      className="w-full h-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Background */}
      <rect
        x="0"
        y="0"
        width={canvasWidth}
        height={canvasHeight}
        fill={colour}
      />
      <defs>
        {/* Gradient definitions */}
        {gradientDefs.map(({ def }) => (
          <linearGradient
            key={def.id}
            id={def.id}
            x1={def.x1}
            y1={def.y1}
            x2={def.x2}
            y2={def.y2}
          >
            {def.stops.map((stop, idx) => (
              <stop
                key={idx}
                offset={stop.offset}
                stopColor={stop.color}
              />
            ))}
          </linearGradient>
        ))}
        
        {/* Arrow markers */}
        {arrowMarkers.map(marker => (
          <marker
            key={marker.id}
            id={marker.id}
            markerWidth={marker.pointerLength}
            markerHeight={marker.pointerWidth}
            refX={marker.pointerLength}
            refY={marker.pointerWidth / 2}
            orient="auto"
            markerUnits="strokeWidth"
          >
            <polygon
              points={`0 0, ${marker.pointerLength} ${marker.pointerWidth / 2}, 0 ${marker.pointerWidth}`}
              fill={marker.fill}
            />
          </marker>
        ))}
      </defs>

      {figure.map(shape => renderShape(shape))}
    </svg>
  );
}