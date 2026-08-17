import ReactDOMServer from 'react-dom/server';
import { renderSceneGraphSVG, getSVGDefinitionsFromSceneGraph } from './SVGSceneRenderer';

const ICON_ROOT_ID = '__icon_root__';

// renderSceneGraphSVG/getSVGDefinitionsFromSceneGraph both expect a real
// scene graph (`{ root, nodes }`), but an icon artifact/symbol stores its
// top level as `rootIds` (plural, no single root node) -- wrap it in a
// throwaway root so both functions work unmodified.
function toRenderableSceneGraph(artifact) {
  return {
    root: ICON_ROOT_ID,
    nodes: {
      ...artifact.nodes,
      [ICON_ROOT_ID]: {
        id: ICON_ROOT_ID,
        type: 'root',
        parent: null,
        children: artifact.rootIds || [],
        transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
        properties: {},
      },
    },
  };
}

/** Render an icon artifact (or a live symbol -- same shape) to a standalone, self-contained SVG string. */
export function iconArtifactToSvgString(artifact) {
  const idPrefix = 'icon-';
  const sceneGraph = toRenderableSceneGraph(artifact);
  const { gradientDefs, arrowMarkers } = getSVGDefinitionsFromSceneGraph(sceneGraph, { idPrefix });
  const width = artifact.width || 100;
  const height = artifact.height || 100;

  const svgElement = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${width} ${height}`} width={width} height={height}>
      <defs>
        {gradientDefs.map(({ def }) => (
          <linearGradient key={def.id} id={def.id} x1={def.x1} y1={def.y1} x2={def.x2} y2={def.y2}>
            {def.stops.map((stop, idx) => (
              <stop key={idx} offset={stop.offset} stopColor={stop.color} />
            ))}
          </linearGradient>
        ))}
        {arrowMarkers.map((marker) => (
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
            <polygon points={`0 0, ${marker.pointerLength} ${marker.pointerWidth / 2}, 0 ${marker.pointerWidth}`} fill={marker.fill} />
          </marker>
        ))}
      </defs>
      {renderSceneGraphSVG(sceneGraph, { idPrefix })}
    </svg>
  );

  return ReactDOMServer.renderToStaticMarkup(svgElement);
}
