// Mini canvas renderer component
export default function SlideThumbnail({ figure }) {
  if (!figure || figure.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-gray-300 text-xs">
        Empty
      </div>
    );
  }

  // Canvas dimensions (adjust to match your actual canvas)
  const canvasWidth = 800;
  const canvasHeight = 600;
  const thumbnailWidth = 100; // Approximate width of thumbnail
  const thumbnailHeight = 96; // h-24 = 96px
  const scale = Math.min(thumbnailWidth / canvasWidth, thumbnailHeight / canvasHeight);

  return (
    <svg 
      viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
      className="w-full h-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {figure.map((shape) => {
        const commonProps = {
          key: shape.id,
          fill: shape.fill || 'transparent',
          stroke: shape.stroke || '#000',
          strokeWidth: shape.strokeWidth || 1,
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
                rx={shape.rx || 0}
              />
            );
          
          case 'circle':
            return (
              <circle
                {...commonProps}
                cx={shape.cx || shape.x}
                cy={shape.cy || shape.y}
                r={shape.r || shape.radius}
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
              />
            );
          
          case 'path':
            return (
              <path
                {...commonProps}
                d={shape.d}
              />
            );
          
          case 'text':
            return (
              <text
                {...commonProps}
                x={shape.x}
                y={shape.y}
                fontSize={shape.fontSize || 16}
                fontFamily={shape.fontFamily || 'sans-serif'}
              >
                {shape.text}
              </text>
            );
          
          default:
            return null;
        }
      })}
    </svg>
  );
}