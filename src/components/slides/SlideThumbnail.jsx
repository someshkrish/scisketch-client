// Mini canvas renderer component
export default function SlideThumbnail({ figure }) {
  if (!figure || figure.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-gray-300 text-xs">
        Empty
      </div>
    );
  }

  console.log(JSON.stringify(figure));
  // Canvas dimensions (adjust to match your actual canvas)
  const canvasWidth = 960;
  const canvasHeight = 672;

  return (
    <svg 
      viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
      className="w-full h-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {figure.map((shape) => {
        const commonProps = {
          key: shape.id,
          fill: shape.fill && typeof shape.fill === 'string' ? shape.fill : 'transparent',
          stroke: shape.stroke || 'transparent',
          strokeWidth: shape.strokeWidth || 1,
          opacity: shape.opacity ?? 1,
        };

        // Handle rotation - SVG uses transform attribute
        const getTransform = () => {
          const parts = [];
          
          if (shape.rotation) {
            // Rotate around center of shape
            let cx, cy;
            if (shape.type === 'circle') {
              cx = shape.x;
              cy = shape.y;
            } else if (shape.type === 'rect' || shape.type === 'rectangle' || shape.type === 'image' || shape.type === 'img') {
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
                transform={getTransform()}
              />
            );
          
          case 'circle':
            return (
              <circle
                {...commonProps}
                cx={shape.x}
                cy={shape.y}
                r={shape.radius || shape.r}
                transform={getTransform()}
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
                transform={getTransform()}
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
                transform={getTransform()}
              />
            );
          
          case 'arrow': {
            if (!shape.points || shape.points.length < 4) return null;
            
            // Arrow is rendered as a line with a marker (arrowhead)
            const x1 = shape.points[0] + (shape.x || 0);
            const y1 = shape.points[1] + (shape.y || 0);
            const x2 = shape.points[shape.points.length - 2] + (shape.x || 0);
            const y2 = shape.points[shape.points.length - 1] + (shape.y || 0);
            
            const markerId = `arrow-${shape.id}`;
            const pointerLength = shape.pointerLength || 10;
            const pointerWidth = shape.pointerWidth || 10;
            
            return (
              <g key={shape.id}>
                <defs>
                  <marker
                    id={markerId}
                    markerWidth={pointerLength}
                    markerHeight={pointerWidth}
                    refX={pointerLength}
                    refY={pointerWidth / 2}
                    orient="auto"
                    markerUnits="strokeWidth"
                  >
                    <polygon
                      points={`0 0, ${pointerLength} ${pointerWidth / 2}, 0 ${pointerWidth}`}
                      fill={shape.stroke || '#000'}
                    />
                  </marker>
                </defs>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={shape.stroke || '#000'}
                  strokeWidth={shape.strokeWidth || 2}
                  markerEnd={`url(#${markerId})`}
                  fill="none"
                />
              </g>
            );
          }
          
          case 'path':
            return (
              <path
                {...commonProps}
                d={shape.d}
                transform={getTransform()}
              />
            );
          
          case 'text': {
            const fontSize = shape.fontSize || 16;
            // Adjust y position because SVG text baseline is different
            return (
              <text
                {...commonProps}
                x={shape.x}
                y={shape.y + fontSize * 0.75} // Approximate baseline adjustment
                fontSize={fontSize}
                fontFamily={shape.fontFamily || 'Arial'}
                fontWeight={shape.fontStyle === 'bold' ? 'bold' : 'normal'}
                fontStyle={shape.fontStyle === 'italic' ? 'italic' : 'normal'}
                textAnchor={shape.align === 'center' ? 'middle' : shape.align === 'right' ? 'end' : 'start'}
                transform={getTransform()}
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
                transform={getTransform()}
                preserveAspectRatio="none"
              />
            );
          }
          
          default:
            return null;
        }
      })}
    </svg>
  );
}