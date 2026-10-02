import { shapes as shapeColors } from '@/theme/colors';
import { shapeToPathDescriptors } from './PathGeometry';

/**
 * SVG counterparts of the Konva line-like renderers (pencil/freehand, pattern-line brush,
 * and points-based line/polyline/connector/arrow). They feed the slide thumbnail
 * (SVGShapeRenderer in ShapeUtils.jsx), which otherwise has no case for these types and
 * silently drops them. Geometry mirrors ShapeUtils.jsx's Konva components -- keep in sync.
 */

const PENCIL_TENSION = 0.4; // hard-coded in the Konva 'pencil' case, ignores shape.tension
const OFFSET_DISTANCE = 3;  // gap between the parallel strokes of 'double' / 'multiple' pencils

// ── geometry ────────────────────────────────────────────────────────────────

/** Konva Line's control points for the spline through (x0,y0),(x1,y1),(x2,y2). */
function getControlPoints(x0, y0, x1, y1, x2, y2, t) {
    const d01 = Math.hypot(x1 - x0, y1 - y0);
    const d12 = Math.hypot(x2 - x1, y2 - y1);
    const fa = (t * d01) / (d01 + d12);
    const fb = (t * d12) / (d01 + d12);
    return [x1 - fa * (x2 - x0), y1 - fa * (y2 - y0), x1 + fb * (x2 - x0), y1 + fb * (y2 - y0)];
}

/** SVG path `d` equivalent to Konva's <Line points tension> (open). */
export function splinePathD(p, tension) {
    const len = p.length;
    if (len < 4) return '';
    let d = `M${p[0]} ${p[1]}`;
    if (tension === 0 || len <= 4) {
        for (let n = 2; n < len; n += 2) d += `L${p[n]} ${p[n + 1]}`;
        return d;
    }
    const tp = [];
    for (let n = 2; n < len - 2; n += 2) {
        const cp = getControlPoints(p[n - 2], p[n - 1], p[n], p[n + 1], p[n + 2], p[n + 3], tension);
        if (Number.isNaN(cp[0])) continue;
        tp.push(cp[0], cp[1], p[n], p[n + 1], cp[2], cp[3]);
    }
    if (!tp.length) {
        for (let n = 2; n < len; n += 2) d += `L${p[n]} ${p[n + 1]}`;
        return d;
    }
    d += `Q${tp[0]} ${tp[1]} ${tp[2]} ${tp[3]}`;
    let n = 4;
    while (n < tp.length - 2) {
        d += `C${tp[n]} ${tp[n + 1]} ${tp[n + 2]} ${tp[n + 3]} ${tp[n + 4]} ${tp[n + 5]}`;
        n += 6;
    }
    d += `Q${tp[tp.length - 2]} ${tp[tp.length - 1]} ${p[len - 2]} ${p[len - 1]}`;
    return d;
}

function getOffsetPoints(points, offset) {
    const out = [];
    for (let i = 0; i < points.length - 2; i += 2) {
        const dx = points[i + 2] - points[i];
        const dy = points[i + 3] - points[i + 1];
        const len = Math.hypot(dx, dy);
        const nx = (-dy / len) * offset;
        const ny = (dx / len) * offset;
        out.push(points[i] + nx, points[i + 1] + ny);
        if (i === points.length - 4) out.push(points[i + 2] + nx, points[i + 3] + ny);
    }
    return out;
}

/** Icon stamp positions along a polyline for the pattern brush (shared with the Konva component). */
export function computePatternStamps(points, spacing) {
    const samples = [];
    let carry = 0;
    for (let i = 0; i < points.length - 2; i += 2) {
        const x1 = points[i];
        const y1 = points[i + 1];
        const dx = points[i + 2] - x1;
        const dy = points[i + 3] - y1;
        const len = Math.hypot(dx, dy);
        if (!len) continue;

        let dist = carry === 0 ? 0 : spacing - carry;
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        while (dist <= len) {
            const t = dist / len;
            samples.push({ x: x1 + dx * t, y: y1 + dy * t, angle });
            dist += spacing;
        }
        carry = (len + carry) % spacing;
    }
    if (!samples.length) samples.push({ x: points[0], y: points[1], angle: 0 });
    return samples;
}

// ── helpers ─────────────────────────────────────────────────────────────────

/** Konva nodes rotate/scale around their own origin (x, y); points are local to it. */
function originTransform(shape) {
    const parts = [`translate(${shape.x || 0} ${shape.y || 0})`];
    if (shape.rotation) parts.push(`rotate(${shape.rotation})`);
    const sx = shape.scaleX ?? 1;
    const sy = shape.scaleY ?? 1;
    if (sx !== 1 || sy !== 1) parts.push(`scale(${sx} ${sy})`);
    return parts.join(' ');
}

const dashArray = (dash) => (Array.isArray(dash) && dash.length ? dash.join(' ') : undefined);

// ── renderers ───────────────────────────────────────────────────────────────

export function renderPencilSVG(shape) {
    const pts = shape.points || [];
    if (pts.length < 4) return null;
    const lineStyle = shape.lineStyle || 'single';
    const strokeProps = {
        fill: 'none',
        stroke: shape.stroke || '#232323',
        strokeWidth: shape.strokeWidth || 3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        strokeDasharray: dashArray(shape.dash),
    };
    const lines = [pts];
    if (lineStyle === 'double') lines.push(getOffsetPoints(pts, OFFSET_DISTANCE));
    else if (lineStyle === 'multiple') lines.unshift(getOffsetPoints(pts, -OFFSET_DISTANCE)), lines.push(getOffsetPoints(pts, OFFSET_DISTANCE));

    return (
        <g key={shape.id} transform={originTransform(shape)} opacity={shape.opacity ?? 1}>
            {lines.map((line, i) => (
                <path key={i} d={splinePathD(line, PENCIL_TENSION)} {...strokeProps} />
            ))}
        </g>
    );
}

export function renderPatternLineSVG(shape) {
    const points = Array.isArray(shape.points) ? shape.points : [];
    if (points.length < 4) return null;
    const spacing = Math.max(8, Number(shape.spacing) || 30);
    const w = Math.max(8, Number(shape.iconWidth) || 30);
    const h = Math.max(8, Number(shape.iconHeight) || 30);
    const stamps = computePatternStamps(points, spacing);

    return (
        <g key={shape.id} transform={originTransform(shape)} opacity={shape.opacity ?? 1}>
            {shape.iconUrl && stamps.map((s, i) => (
                <image
                    key={i}
                    href={shape.iconUrl}
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    preserveAspectRatio="none"
                    transform={`translate(${s.x} ${s.y}) rotate(${s.angle})`}
                />
            ))}
        </g>
    );
}

const angleOf = (x1, y1, x2, y2) => (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;

function endpointSVG(type, x, y, angle, sizeMultiplier, color, strokeWidth, key) {
    if (!type || type === 'none') return null;
    const size = 15 * ((sizeMultiplier ?? 100) / 100);
    const filled = type === 'filled' || type === 'arrow';
    const common = { fill: filled ? color : 'white', stroke: color, strokeWidth };
    const at = `translate(${x} ${y}) rotate(${angle})`;
    switch (type) {
        case 'arrow':
        case 'filled':
            return <polygon key={key} transform={at} points={`0 0 ${-size * 1.5} ${-size * 0.87} ${-size * 1.5} ${size * 0.87}`} {...common} />;
        case 'circle':
            return <circle key={key} cx={x} cy={y} r={size / 1.5} {...common} />;
        case 'square':
            return <rect key={key} transform={at} x={-size / 2} y={-size / 2} width={size} height={size} {...common} />;
        case 'diamond':
            return <polygon key={key} transform={at} points={`${size} 0 0 ${size} ${-size} 0 0 ${-size}`} {...common} />;
        case 'tee':
            return <line key={key} transform={at} x1="0" y1={-size * 1.2} x2="0" y2={size * 1.2} stroke={color} strokeWidth={strokeWidth + 2} strokeLinecap="round" />;
        case 'open':
            return <polyline key={key} transform={at} points={`${-size} ${-size * 0.7} 0 0 ${-size} ${size * 0.7}`} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />;
        case 'halfArrow':
            return <polyline key={key} transform={at} points={`${-size * 1.2} ${-size * 0.7} 0 0`} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />;
        default:
            return null;
    }
}

/** line / polyline / connector / arrow built from `points` (mirrors KonvaLineComponent). */
export function renderPointsLineSVG(shape) {
    const pts = shape.points;
    if (!Array.isArray(pts) || pts.length < 4) return null;

    const [sx, sy] = [pts[0], pts[1]];
    const [ex, ey] = [pts[pts.length - 2], pts[pts.length - 1]];
    const lineType = (shape.lineType || '').toLowerCase();
    const two = pts.length === 4;
    const color = shape.stroke || '#232323';
    const strokeWidth = shape.strokeWidth || 2;

    let d;
    let startAngle;
    let endAngle;
    if (lineType === 'elbow' && two) {
        d = `M${sx} ${sy}L${ex} ${sy}L${ex} ${ey}`;
        startAngle = angleOf(ex, sy, sx, sy);
        endAngle = angleOf(ex, sy, ex, ey);
    } else if (lineType === 'curve' && two) {
        const dx = ex - sx;
        const dy = ey - sy;
        const len = Math.max(Math.hypot(dx, dy), 1);
        const offset = Math.min(len * 0.2, 50);
        const cx = (sx + ex) / 2 - (dy / len) * offset;
        const cy = (sy + ey) / 2 + (dx / len) * offset;
        d = splinePathD([sx, sy, cx, cy, ex, ey], 0.35);
        startAngle = angleOf(cx, cy, sx, sy);
        endAngle = angleOf(cx, cy, ex, ey);
    } else if (lineType === 'zigzag' && two) {
        const len = Math.hypot(ex - sx, ey - sy) || 1;
        const zigs = Math.max(2, Math.round(len / 30));
        const amp = strokeWidth * 3;
        const nx = -(ey - sy) / len;
        const ny = (ex - sx) / len;
        const zp = [];
        for (let i = 0; i <= zigs; i++) {
            const t = i / zigs;
            const px = sx + (ex - sx) * t;
            const py = sy + (ey - sy) * t;
            const sign = i % 2 === 0 ? 1 : -1;
            zp.push(i === 0 || i === zigs ? [px, py] : [px + sign * amp * nx, py + sign * amp * ny]);
        }
        d = zp.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
        startAngle = angleOf(pts[2], pts[3], sx, sy);
        endAngle = angleOf(sx, sy, ex, ey);
    } else {
        d = splinePathD(pts, 0);
        startAngle = angleOf(pts[2], pts[3], sx, sy);
        endAngle = angleOf(pts[pts.length - 4], pts[pts.length - 3], ex, ey);
    }

    // Konva (KonvaLineComponent) draws line-likes in a Group whose offset is the points' bbox
    // centre while the points themselves are already centred (pts - mid) and x/y position the
    // group origin -- so on the canvas a node lands centred at (x - mid). Reproduce that exactly
    // (rotation/scale pivot at x,y, then the doubled -mid shift) so the thumbnail matches the canvas.
    const xs = pts.filter((_, i) => i % 2 === 0);
    const ys = pts.filter((_, i) => i % 2 === 1);
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const sxs = shape.scaleX ?? 1;
    const sys = shape.scaleY ?? 1;
    const parts = [`translate(${shape.x || 0} ${shape.y || 0})`];
    if (shape.rotation) parts.push(`rotate(${shape.rotation})`);
    if (sxs !== 1 || sys !== 1) parts.push(`scale(${sxs} ${sys})`);
    parts.push(`translate(${-2 * midX} ${-2 * midY})`);

    const arrowEnd = shape.arrowEnd || (shape.type === 'arrow' ? 'arrow' : 'none');
    return (
        <g key={shape.id} transform={parts.join(' ')} opacity={shape.opacity ?? 1}>
            <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeLinejoin={lineType === 'elbow' ? 'miter' : 'round'}
                strokeDasharray={dashArray(shape.dash)}
            />
            {endpointSVG(shape.arrowStart, sx, sy, startAngle, shape.arrowStartSize ?? shape.pointerWidth, color, strokeWidth, 'start')}
            {endpointSVG(arrowEnd, ex, ey, endAngle, shape.arrowEndSize ?? shape.pointerLength, color, strokeWidth, 'end')}
        </g>
    );
}

/**
 * `path` / `bioPath` -- pen-tool output and imported SVG icons (single path, or one child of
 * an imported multi-path group). Mirrors the Konva <Path>: data lives in `pathData`, the node
 * origin is (x, y), and fill is tri-state -- a string paints, `null` is a deliberate "no fill"
 * (open pen paths), and unset falls back to shapes.fallbackFill, exactly as the canvas does.
 */
export function renderPathSVG(shape) {
    const d = shape.pathData || shape.data || shape.d || '';
    if (!d) return null;
    const fill = typeof shape.fill === 'string'
        ? shape.fill
        : (shape.fill === null ? 'none' : shapeColors.fallbackFill);
    const hasStroke = typeof shape.stroke === 'string' && shape.stroke !== '';
    return (
        <path
            key={shape.id}
            d={d}
            transform={originTransform(shape)}
            fill={fill}
            stroke={hasStroke ? shape.stroke : 'none'}
            strokeWidth={hasStroke ? (shape.strokeWidth ?? 1) : undefined}
            strokeDasharray={dashArray(shape.dash)}
            opacity={shape.opacity ?? 1}
        />
    );
}

const num = (v) => Math.round(v * 1000) / 1000;

/** Konva <Ring>: annulus around the node origin (even-odd hole). */
function ringD(inner, outer) {
    const circle = (r, sweep) => `M${r} 0A${r} ${r} 0 1 ${sweep} ${-r} 0A${r} ${r} 0 1 ${sweep} ${r} 0Z`;
    return `${circle(outer, 0)}${circle(inner, 1)}`;
}

/** Konva <Arc>: annular sector from angle 0 sweeping `angle` degrees clockwise. */
function arcD(inner, outer, angle) {
    const a = (Math.min(angle, 359.99) * Math.PI) / 180;
    const large = angle > 180 ? 1 : 0;
    const p = (r) => `${num(r * Math.cos(a))} ${num(r * Math.sin(a))}`;
    return `M${outer} 0A${outer} ${outer} 0 ${large} 1 ${p(outer)}L${p(inner)}A${inner} ${inner} 0 ${large} 0 ${inner} 0Z`;
}

/** First colour of a gradient fill config, used as the flat stand-in when the thumbnail can't define gradients. */
function gradientFallback(shape) {
    const stops = shape.fillConfig?.stops || shape.fillConfig?.colorStops;
    const first = Array.isArray(stops) ? (typeof stops[0] === 'object' ? stops[0]?.color : stops[1]) : null;
    return typeof first === 'string' ? first : '#c8c8e8';
}

/**
 * Every shape type the Konva renderer builds from geometry (polygons, star, wedge, ring, arc,
 * flowchart + bio shapes, ...). Geometry comes from shapeToPathDescriptors (the same source
 * "Convert to path" uses, which mirrors the Konva formulas), drawn about the node origin like
 * Konva does. Returns undefined when the type isn't geometric so the caller can fall through.
 */
export function renderGeometricShapeSVG(shape) {
    let descriptors;
    if (shape.type === 'ring') {
        descriptors = [{ d: ringD(shape.innerRadius || 30, shape.outerRadius || 50), fill: shape.fill, stroke: shape.stroke, strokeWidth: shape.strokeWidth, fillRule: 'evenodd' }];
    } else if (shape.type === 'arc') {
        descriptors = [{ d: arcD(shape.innerRadius || 30, shape.outerRadius || 50, shape.angle || 60), fill: shape.fill, stroke: shape.stroke, strokeWidth: shape.strokeWidth }];
    } else {
        descriptors = shapeToPathDescriptors(shape);
    }
    if (!descriptors) return undefined;

    return (
        <g key={shape.id} transform={originTransform(shape)} opacity={shape.opacity ?? 1}>
            {descriptors.filter((desc) => desc.d).map((desc, i) => {
                const fill = typeof desc.fill === 'string'
                    ? desc.fill
                    : (desc.fill === null ? 'none' : (shape.fillConfig ? gradientFallback(shape) : shapeColors.fallbackFill));
                const hasStroke = typeof desc.stroke === 'string' && desc.stroke !== '';
                return (
                    <path
                        key={i}
                        d={desc.d}
                        fill={fill}
                        fillRule={desc.fillRule}
                        stroke={hasStroke ? desc.stroke : 'none'}
                        strokeWidth={hasStroke ? (desc.strokeWidth ?? 1) : undefined}
                        strokeDasharray={dashArray(shape.dash)}
                        opacity={desc.opacity ?? 1}
                    />
                );
            })}
        </g>
    );
}
