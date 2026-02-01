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
      <defs>
        {/* Generate gradient definitions for shapes that need them */}
        {figure.map((shape) => {
          if (shape.fill && typeof shape.fill === 'object' && shape.fill.type === 'linear-gradient') {
            const gradientId = `gradient-${shape.id}`;
            const { startPoint = [0, 0], endPoint = [0, 100], colorStops = [] } = shape.fill;
            
            return (
              <linearGradient
                key={gradientId}
                id={gradientId}
                x1={`${startPoint[0]}%`}
                y1={`${startPoint[1]}%`}
                x2={`${endPoint[0]}%`}
                y2={`${endPoint[1]}%`}
              >
                {/* colorStops format: [offset, color, offset, color, ...] */}
                {colorStops.reduce((acc, item, idx, arr) => {
                  if (idx % 2 === 0) {
                    acc.push(
                      <stop
                        key={idx}
                        offset={`${item * 100}%`}
                        stopColor={arr[idx + 1]}
                      />
                    );
                  }
                  return acc;
                }, [])}
              </linearGradient>
            );
          }
          return null;
        })}
        
        {/* Arrow markers */}
        {figure.filter(s => s.type === 'arrow').map((shape) => {
          const markerId = `arrow-${shape.id}`;
          const pointerLength = shape.pointerLength || 10;
          const pointerWidth = shape.pointerWidth || 10;
          
          return (
            <marker
              key={markerId}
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
          );
        })}
      </defs>

      {figure.map((shape) => {
        // Determine fill value
        let fillValue = 'transparent';
        if (shape.fill) {
          if (typeof shape.fill === 'string') {
            fillValue = shape.fill;
          } else if (shape.fill.type === 'linear-gradient') {
            fillValue = `url(#gradient-${shape.id})`;
          }
        }

        const commonProps = {
          key: shape.id,
          fill: fillValue,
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
            
            const markerId = `arrow-${shape.id}`;
            
            // Create polyline from all points
            const offsetX = shape.x || 0;
            const offsetY = shape.y || 0;
            
            const pointsStr = [];
            for (let i = 0; i < shape.points.length; i += 2) {
              pointsStr.push(`${shape.points[i] + offsetX},${shape.points[i + 1] + offsetY}`);
            }
            
            return (
              <polyline
                key={shape.id}
                points={pointsStr.join(' ')}
                stroke={shape.stroke || '#000'}
                strokeWidth={shape.strokeWidth || 2}
                fill="none"
                markerEnd={`url(#${markerId})`}
              />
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