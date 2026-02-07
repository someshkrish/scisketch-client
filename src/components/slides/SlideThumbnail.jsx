import { SVGShapeRenderer, getSVGDefinitions } from '../utils/ShapeUtils';

function flattenFigure(figure) {
  if (!Array.isArray(figure)) return [];
  const out = [];
  for (const item of figure) {
    if (item.type === 'group' && item.children?.length) {
      out.push(...flattenFigure(item.children));
    } else {
      out.push(item);
    }
  }
  return out;
}

function renderShapeForThumbnail(shape) {
  if (shape.type === 'group' && shape.children?.length) {
    return (
      <g key={shape.id} transform={`translate(${shape.x}, ${shape.y})`}>
        {shape.children.map(child => renderShapeForThumbnail(child))}
      </g>
    );
  }
  return SVGShapeRenderer.render(shape);
}

// Mini canvas renderer component for thumbnails
export default function SlideThumbnail({ figure, canvasWidth, canvasHeight, colour, slideId }) {
  const flatFigure = flattenFigure(figure || []);
  const { gradientDefs, arrowMarkers } = getSVGDefinitions(flatFigure);
  const clipId = `canvas-clip-${slideId || 'default'}`;

  return (
    <svg 
      viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
      className="w-full h-full"
      preserveAspectRatio="xMidYMid meet"
    > 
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
            markerUnits="userSpaceOnUse"  // ← Changed from "strokeWidth"
            viewBox={`0 0 ${marker.pointerLength} ${marker.pointerWidth}`}
          >
            <polygon
              points={`0 0, ${marker.pointerLength} ${marker.pointerWidth / 2}, 0 ${marker.pointerWidth}`}
              fill={marker.fill}
            />
          </marker>
        ))}

        {/* Clip path for canvas bounds */}
        <clipPath id={clipId}>
          <rect
            x="0"
            y="0"
            width={canvasWidth}
            height={canvasHeight}
          />
        </clipPath>
      </defs>

      {/* Background */}
      <rect
        x="0"
        y="0"
        width={canvasWidth}
        height={canvasHeight}
        fill={colour}
      />

      {/* Group with clipping applied - this clips everything outside canvas bounds */}
      <g clipPath={`url(#${clipId})`}>
        {(figure || []).map(shape => renderShapeForThumbnail(shape))}
      </g>
      {/* Render all shapes - uncomment below and comment above for deb-purposes */}
      {/* {figure.map(shape => SVGShapeRenderer.render(shape))} */}
    </svg>
  );
}