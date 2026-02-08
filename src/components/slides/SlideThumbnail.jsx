import { SVGShapeRenderer, getSVGDefinitions } from '../utils/ShapeUtils';
import { sceneGraphToFigure, hasSceneGraph } from '../utils/migration';

// Mini canvas renderer component for thumbnails
export default function SlideThumbnail({ slide, canvasWidth, canvasHeight, colour, slideId }) {
  // Get figure array - either from slide.figure or convert from sceneGraph
  const figure = hasSceneGraph(slide) 
    ? sceneGraphToFigure(slide.sceneGraph)
    : (slide.figure || []);
  
  // Get gradient and arrow definitions
  const { gradientDefs, arrowMarkers } = getSVGDefinitions(figure);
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
            markerUnits="userSpaceOnUse"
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

      {/* Group with clipping applied */}
      <g clipPath={`url(#${clipId})`}>
        {figure.map(shape => SVGShapeRenderer.render(shape))}
      </g>
    </svg>
  );
}