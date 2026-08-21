import svgpath from "svgpath";

// Bezier circle/ellipse approximation constant: 4*(sqrt(2)-1)/3
const KAPPA = 0.5522847498307936;

const fmt = (n) => (Math.round(n * 1e6) / 1e6);

// ============================================================================
// segments <-> pathData
//
// properties.segments : [{ x, y, inX, inY, outX, outY }]  handles RELATIVE to anchor
// properties.closed   : boolean
// properties.pathData : string — DERIVED from segments, never hand-edited
// ============================================================================

/**
 * Serialize a segment list into an SVG path `d` string. Emits `L` for anchor
 * pairs with no handles (both zero) so straight edges stay simple, `C`
 * otherwise.
 *
 * Closing edge, deliberately not uniform: a straight closing edge is left
 * to the trailing `Z` (`closePath()` also gives stroked shapes a proper
 * corner join at the seam, not just two overlapping line caps — a bare
 * duplicate "L back to start" loses that). A *curved* closing edge can't be
 * expressed by `Z` at all, so it's drawn explicitly as `C` — but then no
 * trailing `Z` follows, because re-closing an already-explicitly-closed
 * curve creates a zero-length duplicate anchor at the start point that
 * confuses external path parsers (paper.js's boolean ops, Phase 8d,
 * produced degenerate slivers from exactly this on a converted circle,
 * until this was found). Round-trip safety either way:
 * pathDataToSegments already treats a path that ends exactly where it
 * started as closed even with no `Z` present.
 */
export function segmentsToPathData(segments, closed) {
  if (!Array.isArray(segments) || segments.length === 0) return "";
  const n = segments.length;
  let d = `M ${fmt(segments[0].x)} ${fmt(segments[0].y)}`;
  const steps = n - 1; // the closing edge (last -> first), only when closed, is handled separately below
  let closingEdgeIsCurve = false;

  for (let i = 0; i < steps; i++) {
    const cur = segments[i];
    const next = segments[(i + 1) % n];
    const outX = cur.outX || 0, outY = cur.outY || 0;
    const inX = next.inX || 0, inY = next.inY || 0;

    if (!outX && !outY && !inX && !inY) {
      d += ` L ${fmt(next.x)} ${fmt(next.y)}`;
    } else {
      const c1x = cur.x + outX, c1y = cur.y + outY;
      const c2x = next.x + inX, c2y = next.y + inY;
      d += ` C ${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(next.x)} ${fmt(next.y)}`;
    }
  }

  if (closed && n > 1) {
    const last = segments[n - 1];
    const first = segments[0];
    const outX = last.outX || 0, outY = last.outY || 0;
    const inX = first.inX || 0, inY = first.inY || 0;
    closingEdgeIsCurve = Boolean(outX || outY || inX || inY);
    if (closingEdgeIsCurve) {
      const c1x = last.x + outX, c1y = last.y + outY;
      const c2x = first.x + inX, c2y = first.y + inY;
      d += ` C ${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(first.x)} ${fmt(first.y)}`;
    }
  }

  if (closed && !closingEdgeIsCurve) d += " Z";
  return d;
}

/**
 * Parse an SVG path `d` string into { segments, closed }. Uses svgpath to
 * normalize arcs/shorthand/relative commands to absolute M/L/H/V/C/Q/Z first,
 * so this only ever has to walk that reduced command set. Quadratic (Q) is
 * elevated to cubic. A path that ends where it started (common for shapes
 * built from two half-arcs with no explicit Z, e.g. bioCell) is treated as
 * closed even without an explicit Z.
 */
export function pathDataToSegments(pathData) {
  if (!pathData || !pathData.trim()) return { segments: [], closed: false };

  const normalized = new svgpath(pathData).abs().unarc().unshort();
  const commands = normalized.segments;

  const segments = [];
  let closed = false;
  let cur = { x: 0, y: 0 };
  let start = { x: 0, y: 0 };

  const pushAnchor = (x, y) => {
    const seg = { x, y, inX: 0, inY: 0, outX: 0, outY: 0 };
    segments.push(seg);
    return seg;
  };

  for (const seg of commands) {
    const [cmd, ...args] = seg;
    switch (cmd) {
      case "M": {
        const [x, y] = args;
        pushAnchor(x, y);
        cur = { x, y };
        start = { x, y };
        break;
      }
      case "L": {
        const [x, y] = args;
        pushAnchor(x, y);
        cur = { x, y };
        break;
      }
      case "H": {
        const [x] = args;
        pushAnchor(x, cur.y);
        cur = { x, y: cur.y };
        break;
      }
      case "V": {
        const [y] = args;
        pushAnchor(cur.x, y);
        cur = { x: cur.x, y };
        break;
      }
      case "C": {
        const [c1x, c1y, c2x, c2y, x, y] = args;
        const prev = segments[segments.length - 1];
        prev.outX = c1x - prev.x;
        prev.outY = c1y - prev.y;
        const next = pushAnchor(x, y);
        next.inX = c2x - x;
        next.inY = c2y - y;
        cur = { x, y };
        break;
      }
      case "Q": {
        // Elevate quadratic control point to the equivalent cubic pair.
        const [qx, qy, x, y] = args;
        const prev = segments[segments.length - 1];
        const c1x = prev.x + (2 / 3) * (qx - prev.x);
        const c1y = prev.y + (2 / 3) * (qy - prev.y);
        const c2x = x + (2 / 3) * (qx - x);
        const c2y = y + (2 / 3) * (qy - y);
        prev.outX = c1x - prev.x;
        prev.outY = c1y - prev.y;
        const next = pushAnchor(x, y);
        next.inX = c2x - x;
        next.inY = c2y - y;
        cur = { x, y };
        break;
      }
      case "Z":
      case "z": {
        closed = true;
        cur = start;
        break;
      }
      default:
        break;
    }
  }

  // Shapes like bioCell's two-half-arc ellipse end exactly where they started
  // with no explicit Z — fold the duplicate closing anchor into the first one.
  if (segments.length > 1) {
    const last = segments[segments.length - 1];
    const first = segments[0];
    if (Math.abs(last.x - first.x) < 1e-6 && Math.abs(last.y - first.y) < 1e-6) {
      first.inX = last.inX;
      first.inY = last.inY;
      segments.pop();
      closed = true;
    }
  }

  return { segments, closed };
}

/**
 * Like pathDataToSegments, but correctly splits a *compound* path (multiple
 * M...Z subpaths, e.g. a shape with a hole) into one {segments, closed} group
 * per subpath instead of silently merging them into one corrupted segment
 * list. pathDataToSegments only ever sees single-subpath data from 8a/8b/8c
 * (the pen tool and shape converter never produce holes), so it stays as the
 * single-subpath API everything else already depends on; this is the one
 * Phase 8d needs for boolean-op results, which paper.js can legitimately
 * return as compound.
 */
export function pathDataToSegmentGroups(pathData) {
  if (!pathData || !pathData.trim()) return [];
  const normalized = new svgpath(pathData).abs().unarc().unshort();
  const commands = normalized.segments;

  const groups = [];
  let segments = null;
  let closed = false;
  let cur = { x: 0, y: 0 };
  let start = { x: 0, y: 0 };

  const flush = () => {
    if (!segments || segments.length === 0) return;
    if (segments.length > 1) {
      const last = segments[segments.length - 1];
      const first = segments[0];
      if (Math.abs(last.x - first.x) < 1e-6 && Math.abs(last.y - first.y) < 1e-6) {
        first.inX = last.inX;
        first.inY = last.inY;
        segments.pop();
        closed = true;
      }
    }
    groups.push({ segments, closed });
  };

  const pushAnchor = (x, y) => {
    const seg = { x, y, inX: 0, inY: 0, outX: 0, outY: 0 };
    segments.push(seg);
    return seg;
  };

  for (const seg of commands) {
    const [cmd, ...args] = seg;
    switch (cmd) {
      case "M": {
        flush();
        segments = [];
        closed = false;
        const [x, y] = args;
        pushAnchor(x, y);
        cur = { x, y };
        start = { x, y };
        break;
      }
      case "L": {
        const [x, y] = args;
        pushAnchor(x, y);
        cur = { x, y };
        break;
      }
      case "H": {
        const [x] = args;
        pushAnchor(x, cur.y);
        cur = { x, y: cur.y };
        break;
      }
      case "V": {
        const [y] = args;
        pushAnchor(cur.x, y);
        cur = { x: cur.x, y };
        break;
      }
      case "C": {
        const [c1x, c1y, c2x, c2y, x, y] = args;
        const prev = segments[segments.length - 1];
        prev.outX = c1x - prev.x;
        prev.outY = c1y - prev.y;
        const next = pushAnchor(x, y);
        next.inX = c2x - x;
        next.inY = c2y - y;
        cur = { x, y };
        break;
      }
      case "Q": {
        const [qx, qy, x, y] = args;
        const prev = segments[segments.length - 1];
        const c1x = prev.x + (2 / 3) * (qx - prev.x);
        const c1y = prev.y + (2 / 3) * (qy - prev.y);
        const c2x = x + (2 / 3) * (qx - x);
        const c2y = y + (2 / 3) * (qy - y);
        prev.outX = c1x - prev.x;
        prev.outY = c1y - prev.y;
        const next = pushAnchor(x, y);
        next.inX = c2x - x;
        next.inY = c2y - y;
        cur = { x, y };
        break;
      }
      case "Z":
      case "z": {
        closed = true;
        cur = start;
        break;
      }
      default:
        break;
    }
  }
  flush();

  return groups;
}

/** Inverse of pathDataToSegmentGroups — joins each group's own pathData with a space, which is valid SVG/Konva `d` syntax for a compound (multi-subpath) path. */
export function segmentGroupsToPathData(groups) {
  return groups.map((g) => segmentsToPathData(g.segments, g.closed)).join(" ");
}

/** Local (node-relative) segments -> world-space segments, given the node's own transform. Handles are deltas, so they only need rotation+scale, not translation. */
export function transformSegments(segments, transform) {
  const rotation = transform?.rotation || 0;
  const scaleX = transform?.scaleX ?? 1;
  const scaleY = transform?.scaleY ?? 1;
  const tx = transform?.x || 0;
  const ty = transform?.y || 0;
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const transformDelta = (dx, dy) => {
    const sx = dx * scaleX;
    const sy = dy * scaleY;
    return { x: sx * cos - sy * sin, y: sx * sin + sy * cos };
  };

  return segments.map((s) => {
    const anchorDelta = transformDelta(s.x, s.y);
    const outD = transformDelta(s.outX || 0, s.outY || 0);
    const inD = transformDelta(s.inX || 0, s.inY || 0);
    return {
      x: tx + anchorDelta.x,
      y: ty + anchorDelta.y,
      outX: outD.x,
      outY: outD.y,
      inX: inD.x,
      inY: inD.y,
    };
  });
}

// ============================================================================
// Boolean operations (Phase 8d) — headless paper.js, dynamic-imported only
// inside this function so no user who never runs a boolean op downloads it.
// paper.js is the only mature JS library doing boolean ops on real bezier
// geometry (PathItem.unite/subtract/intersect/exclude) rather than flattening
// curves to polylines first — see handoff.md's Phase 8 spec for the full
// comparison against polygon-clipping/martinez (rejected: straight-line only).
// ============================================================================

/**
 * Runs one boolean op between two SVG path-data strings, both assumed to
 * already be in the same coordinate space (world space — see
 * transformSegments; paper.js has no notion of each input's own local
 * transform). Returns the result as a path-data string, which may be
 * compound (has a hole) — see pathDataToSegmentGroups for parsing that back.
 */
export async function booleanOpPathData(dataA, dataB, opType) {
  const paperModule = await import("paper");
  const paper = paperModule.default || paperModule;
  const project = new paper.Project();
  try {
    const pathA = paper.Path.create(dataA);
    const pathB = paper.Path.create(dataB);
    // paper.js's own SVG parser only calls closePath() on an explicit `Z`
    // command (verified in its source) -- it does NOT infer closure just
    // because the last drawn point coincides with the first. segmentsToPathData
    // deliberately omits the trailing `Z` when a path's closing edge is a
    // curve (needed to avoid feeding paper.js a duplicate zero-length anchor,
    // which produced degenerate slivers -- see the Phase 8d log), so a
    // circle/ellipse/smooth-closed shape's pathData string alone leaves
    // paper.js treating it as *open*, and boolean ops on an open path replace
    // the missing final edge with a straight chord instead of the real curve
    // -- the "cut" bug. closePath() (not just setting .closed = true) is the
    // fix: it's paper.js's own mechanism for exactly this "ends where it
    // started, now merge and close" case, matching what its SVG parser does
    // for `Z`. Boolean ops only make sense on closed/fillable shapes anyway,
    // so this is safe unconditionally, not just for the curved-closing case.
    pathA.closePath();
    pathB.closePath();
    let result;
    switch (opType) {
      case "unite": result = pathA.unite(pathB); break;
      case "subtract": result = pathA.subtract(pathB); break;
      case "intersect": result = pathA.intersect(pathB); break;
      case "exclude": result = pathA.exclude(pathB); break;
      default: throw new Error(`Unknown boolean op: ${opType}`);
    }
    const resultPathData = result.pathData;
    result.remove();
    pathA.remove();
    pathB.remove();
    return resultPathData;
  } finally {
    project.remove();
  }
}

/** Folds a boolean op left across 2+ path-data strings (all in the same coordinate space): op(op(op(a, b), c), d)... */
export async function booleanOpReduce(pathDataList, opType) {
  if (!pathDataList || pathDataList.length < 2) return pathDataList?.[0] || "";
  let result = pathDataList[0];
  for (let i = 1; i < pathDataList.length; i++) {
    result = await booleanOpPathData(result, pathDataList[i], opType);
  }
  return result;
}

// ============================================================================
// Bezier editing helpers (Phase 8c — direct-selection anchor/handle editing)
// ============================================================================

/** Point on the cubic bezier between two adjacent segments at parameter t (0..1). */
function cubicPointAt(a, b, t) {
  const p0x = a.x, p0y = a.y;
  const p1x = a.x + (a.outX || 0), p1y = a.y + (a.outY || 0);
  const p2x = b.x + (b.inX || 0), p2y = b.y + (b.inY || 0);
  const p3x = b.x, p3y = b.y;
  const mt = 1 - t;
  const mt2 = mt * mt, t2 = t * t;
  return {
    x: mt2 * mt * p0x + 3 * mt2 * t * p1x + 3 * mt * t2 * p2x + t2 * t * p3x,
    y: mt2 * mt * p0y + 3 * mt2 * t * p1y + 3 * mt * t2 * p2y + t2 * t * p3y,
  };
}

/**
 * Nearest point on the whole path (all segments, sampled) to a given local-space
 * point. Used to turn a click on a path's stroke into "insert an anchor here" —
 * returns which segment (the pair ending at segments[(segmentIndex+1)%n]) and the
 * bezier parameter t within it, so the caller can De Casteljau-split exactly there.
 */
export function findClosestPointOnPath(segments, closed, point, samplesPerSegment = 24) {
  if (!Array.isArray(segments) || segments.length < 2) return null;
  const n = segments.length;
  const count = closed ? n : n - 1;
  let best = null;

  for (let i = 0; i < count; i++) {
    const a = segments[i];
    const b = segments[(i + 1) % n];
    for (let s = 0; s <= samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const p = cubicPointAt(a, b, t);
      const distance = Math.hypot(p.x - point.x, p.y - point.y);
      if (!best || distance < best.distance) best = { segmentIndex: i, t, distance, point: p };
    }
  }

  return best;
}

/**
 * De Casteljau split of the cubic bezier between segments[segmentIndex] and its
 * neighbor at parameter t. Returns the three pieces of an "insert anchor" edit:
 * the updated out-handle of the start anchor, the brand-new anchor (with its own
 * in/out handles), and the updated in-handle of the end anchor. Degenerates
 * correctly for a straight (no-handle) segment — De Casteljau needs no special
 * case for a "flat" cubic where p1==p0 and p2==p3.
 */
export function splitCubicBezierAt(a, b, t) {
  const p0 = { x: a.x, y: a.y };
  const p1 = { x: a.x + (a.outX || 0), y: a.y + (a.outY || 0) };
  const p2 = { x: b.x + (b.inX || 0), y: b.y + (b.inY || 0) };
  const p3 = { x: b.x, y: b.y };
  const lerp = (u, v) => ({ x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t });

  const p01 = lerp(p0, p1);
  const p12 = lerp(p1, p2);
  const p23 = lerp(p2, p3);
  const p012 = lerp(p01, p12);
  const p123 = lerp(p12, p23);
  const mid = lerp(p012, p123);

  return {
    updatedA: { ...a, outX: p01.x - a.x, outY: p01.y - a.y },
    newAnchor: {
      x: mid.x, y: mid.y,
      inX: p012.x - mid.x, inY: p012.y - mid.y,
      outX: p123.x - mid.x, outY: p123.y - mid.y,
    },
    updatedB: { ...b, inX: p23.x - b.x, inY: p23.y - b.y },
  };
}

// ============================================================================
// shape -> path descriptors
//
// A shape becomes one or more path descriptors — one per visually distinct
// sub-element (fill/stroke/opacity all belong to a single Path in this
// renderer, so a compound shape like bioCell, whose body and nucleus have
// different fills, becomes two descriptors, not one). Coordinates are baked
// relative to the shape's own local origin (its node position), matching how
// ShapeUtils.jsx already draws each primitive — verified against ShapeUtils.jsx's
// actual JSX (`rect`/`rectangle` draws top-left-anchored per its own commonProps
// comment; every other type is centered at local (0,0)) rather than assumed.
// ============================================================================

const ellipseD = (rx, ry, cx = 0, cy = 0) => {
  const k = KAPPA;
  return [
    `M ${fmt(cx - rx)} ${fmt(cy)}`,
    `C ${fmt(cx - rx)} ${fmt(cy - k * ry)} ${fmt(cx - k * rx)} ${fmt(cy - ry)} ${fmt(cx)} ${fmt(cy - ry)}`,
    `C ${fmt(cx + k * rx)} ${fmt(cy - ry)} ${fmt(cx + rx)} ${fmt(cy - k * ry)} ${fmt(cx + rx)} ${fmt(cy)}`,
    `C ${fmt(cx + rx)} ${fmt(cy + k * ry)} ${fmt(cx + k * rx)} ${fmt(cy + ry)} ${fmt(cx)} ${fmt(cy + ry)}`,
    `C ${fmt(cx - k * rx)} ${fmt(cy + ry)} ${fmt(cx - rx)} ${fmt(cy + k * ry)} ${fmt(cx - rx)} ${fmt(cy)}`,
    "Z",
  ].join(" ");
};

const rectD = (w, h, cornerRadius = 0, ox = 0, oy = 0) => {
  if (!cornerRadius) {
    return `M ${fmt(ox)} ${fmt(oy)} L ${fmt(ox + w)} ${fmt(oy)} L ${fmt(ox + w)} ${fmt(oy + h)} L ${fmt(ox)} ${fmt(oy + h)} Z`;
  }
  const r = Math.min(cornerRadius, w / 2, h / 2);
  const k = KAPPA;
  const x0 = ox, y0 = oy;
  return [
    `M ${fmt(x0 + r)} ${fmt(y0)}`,
    `L ${fmt(x0 + w - r)} ${fmt(y0)}`,
    `C ${fmt(x0 + w - r + k * r)} ${fmt(y0)} ${fmt(x0 + w)} ${fmt(y0 + r - k * r)} ${fmt(x0 + w)} ${fmt(y0 + r)}`,
    `L ${fmt(x0 + w)} ${fmt(y0 + h - r)}`,
    `C ${fmt(x0 + w)} ${fmt(y0 + h - r + k * r)} ${fmt(x0 + w - r + k * r)} ${fmt(y0 + h)} ${fmt(x0 + w - r)} ${fmt(y0 + h)}`,
    `L ${fmt(x0 + r)} ${fmt(y0 + h)}`,
    `C ${fmt(x0 + r - k * r)} ${fmt(y0 + h)} ${fmt(x0)} ${fmt(y0 + h - r + k * r)} ${fmt(x0)} ${fmt(y0 + h - r)}`,
    `L ${fmt(x0)} ${fmt(y0 + r)}`,
    `C ${fmt(x0)} ${fmt(y0 + r - k * r)} ${fmt(x0 + r - k * r)} ${fmt(y0)} ${fmt(x0 + r)} ${fmt(y0)}`,
    "Z",
  ].join(" ");
};

// Matches Konva.RegularPolygon._getPoints() exactly: x = r*sin(n*2pi/sides), y = -r*cos(n*2pi/sides)
const regularPolygonD = (sides, radius) => {
  const pts = [];
  for (let n = 0; n < sides; n++) {
    const a = (n * 2 * Math.PI) / sides;
    pts.push([radius * Math.sin(a), -radius * Math.cos(a)]);
  }
  return `M ${fmt(pts[0][0])} ${fmt(pts[0][1])} ` +
    pts.slice(1).map((p) => `L ${fmt(p[0])} ${fmt(p[1])}`).join(" ") + " Z";
};

// Matches Konva.Star._sceneFunc() exactly: moveTo(0,-outerRadius), then alternating radii
const starD = (numPoints, innerRadius, outerRadius) => {
  const pts = [[0, -outerRadius]];
  for (let n = 1; n < numPoints * 2; n++) {
    const r = n % 2 === 0 ? outerRadius : innerRadius;
    const a = (n * Math.PI) / numPoints;
    pts.push([r * Math.sin(a), -r * Math.cos(a)]);
  }
  return `M ${fmt(pts[0][0])} ${fmt(pts[0][1])} ` +
    pts.slice(1).map((p) => `L ${fmt(p[0])} ${fmt(p[1])}`).join(" ") + " Z";
};

// Matches Konva.Wedge._sceneFunc(): arc(0,0,radius,0,angleRad,clockwise) then lineTo(0,0)
const wedgeD = (radius, angleDeg, clockwise = false) => {
  const angleRad = (angleDeg * Math.PI) / 180;
  const x2 = radius * Math.cos(angleRad);
  const y2 = radius * Math.sin(angleRad);
  const largeArc = Math.abs(angleDeg) > 180 ? 1 : 0;
  const sweep = clockwise ? 0 : 1; // canvas ccw=false (clockwise sweep) == SVG sweep-flag 1
  return `M 0 0 L ${fmt(radius)} 0 A ${fmt(radius)} ${fmt(radius)} 0 ${largeArc} ${sweep} ${fmt(x2)} ${fmt(y2)} Z`;
};

const lineD = (pts) => {
  if (!pts || pts.length < 4) return null;
  let d = `M ${fmt(pts[0])} ${fmt(pts[1])}`;
  for (let i = 2; i < pts.length; i += 2) d += ` L ${fmt(pts[i])} ${fmt(pts[i + 1])}`;
  return d;
};

const style = (shape, overrides = {}) => ({
  fill: shape.fillConfig ? undefined : (overrides.fill ?? shape.fill ?? "#c8c8e8"),
  stroke: overrides.stroke ?? shape.stroke ?? "#a0a0c8",
  strokeWidth: overrides.strokeWidth ?? shape.strokeWidth ?? 2,
  opacity: overrides.opacity ?? shape.opacity ?? 1,
  ...overrides,
});

const strokeOnly = (shape, overrides = {}) => ({
  // null, not "none" -- Konva's fillStyle setter silently no-ops on an
  // unparseable CSS color string, leaving whatever fillStyle the canvas had
  // left over (often solid black), rather than skipping the fill. null is
  // GradientUtils.getKonvaGradientProps's signal for "genuinely no fill."
  fill: null,
  stroke: overrides.stroke ?? shape.stroke ?? "#a0a0c8",
  strokeWidth: overrides.strokeWidth ?? shape.strokeWidth ?? 2,
  opacity: overrides.opacity ?? shape.opacity ?? 1,
  ...overrides,
});

/** Shape types shapeToSegments() can convert. Kept in sync with the switch below. */
export const CONVERTIBLE_SHAPE_TYPES = new Set([
  "rect", "rectangle", "circle",
  "regularPolygon", "triangle", "pentagon", "hexagon",
  "star", "wedge",
  "diamond", "parallelogram", "trapezoid", "heart", "cloud", "cross",
  "arrowShape", "database", "document", "delay", "storedData", "flowOr",
  "path", "bioPath",
  "bioCell", "bioMitochondria", "bioProtein", "bioRibosome", "bioDNA",
  "bioChromosome", "bioNeuron", "bioVirus", "bioAntibody", "bioEnzyme",
  "bioAnimalCell", "bioPlantCell", "bioBasePair", "bioProteinChain",
]);

/**
 * Convert a shape (scene-graph flat node) into one or more path descriptors:
 * { d, closed, fill, stroke, strokeWidth, opacity }. Multiple descriptors
 * mean the shape is compound (different sub-elements need different fills) —
 * "Convert to path" turns those into a Group of path nodes, one per descriptor,
 * to stay pixel-identical rather than collapsing distinct colors into one.
 *
 * Geometry mirrors ShapeUtils.jsx's renderer formulas exactly (same constants,
 * same origin convention) so the result renders identically to the primitive
 * it replaces. Not every renderer type is covered — see the module doc at the
 * bottom of this file for what's deliberately out of scope and why.
 */
export function shapeToPathDescriptors(shape) {
  const type = shape.type;

  switch (type) {
    case "rect":
    case "rectangle": {
      const w = shape.width || 0, h = shape.height || 0;
      return [{ d: rectD(w, h, shape.cornerRadius || 0), closed: true, ...style(shape) }];
    }

    case "circle": {
      const r = Number(shape.radius) || 0;
      return [{ d: ellipseD(r, r), closed: true, ...style(shape) }];
    }

    case "regularPolygon":
    case "triangle":
    case "pentagon":
    case "hexagon": {
      const sidesDefault = type === "triangle" ? 3 : type === "pentagon" ? 5 : type === "hexagon" ? 6 : 3;
      const sides = shape.sides || sidesDefault;
      const radius = shape.radius || 50;
      return [{ d: regularPolygonD(sides, radius), closed: true, ...style(shape) }];
    }

    case "star": {
      const numPoints = shape.numPoints || 5;
      const innerRadius = shape.innerRadius || 20;
      const outerRadius = shape.outerRadius || 50;
      return [{ d: starD(numPoints, innerRadius, outerRadius), closed: true, ...style(shape) }];
    }

    case "wedge": {
      const radius = shape.radius || 50;
      const angle = shape.angle || 60;
      return [{ d: wedgeD(radius, angle, !!shape.clockwise), closed: true, ...style(shape) }];
    }

    case "diamond": {
      const w = shape.width || 100, h = shape.height || 100;
      const d = `M 0 ${fmt(-h / 2)} L ${fmt(w / 2)} 0 L 0 ${fmt(h / 2)} L ${fmt(-w / 2)} 0 Z`;
      return [{ d, closed: true, ...style(shape, { fill: shape.fill || "#c8c8e8" }) }];
    }

    case "parallelogram": {
      const w = shape.width || 120, h = shape.height || 80, sk = shape.skewX || 20;
      const d = `M ${fmt(-w / 2 + sk)} ${fmt(-h / 2)} L ${fmt(w / 2)} ${fmt(-h / 2)} L ${fmt(w / 2 - sk)} ${fmt(h / 2)} L ${fmt(-w / 2)} ${fmt(h / 2)} Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "trapezoid": {
      const w = shape.width || 140, h = shape.height || 80, tw = shape.topWidth || 80;
      const d = `M ${fmt(-tw / 2)} ${fmt(-h / 2)} L ${fmt(tw / 2)} ${fmt(-h / 2)} L ${fmt(w / 2)} ${fmt(h / 2)} L ${fmt(-w / 2)} ${fmt(h / 2)} Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "heart": {
      const w = shape.width || 100, h = shape.height || 90;
      const hw = w / 2, hh = h / 2;
      const d = `M 0 ${fmt(hh * 0.5)} C ${fmt(-hw * 1.5)} ${fmt(-hh * 0.3)} ${fmt(-hw * 1.8)} ${fmt(-hh * 1.2)} ${fmt(-hw)} ${fmt(-hh * 0.8)} C ${fmt(-hw * 0.3)} ${fmt(-hh * 1.3)} 0 ${fmt(-hh * 0.6)} 0 ${fmt(-hh * 0.4)} C 0 ${fmt(-hh * 0.6)} ${fmt(hw * 0.3)} ${fmt(-hh * 1.3)} ${fmt(hw)} ${fmt(-hh * 0.8)} C ${fmt(hw * 1.8)} ${fmt(-hh * 1.2)} ${fmt(hw * 1.5)} ${fmt(-hh * 0.3)} 0 ${fmt(hh * 0.5)} Z`;
      return [{ d, closed: true, ...style(shape, { fill: shape.fill || "#e8c8c8", stroke: shape.stroke || "#c8a0a0" }) }];
    }

    case "cloud": {
      const w = shape.width || 140, h = shape.height || 90;
      const r1 = h * 0.35, r2 = h * 0.28, r3 = h * 0.22;
      const cx = -w * 0.2, cy = h * 0.05;
      const d = `M ${fmt(-w / 2 + r3)} ${fmt(h / 4)} A${fmt(r3)} ${fmt(r3)} 0 0 1 ${fmt(-w / 2 + r3)} ${fmt(h / 4 - r3 * 2)} A${fmt(r2)} ${fmt(r2)} 0 0 1 ${fmt(cx)} ${fmt(-h / 2 + r1)} A${fmt(r1)} ${fmt(r1)} 0 0 1 ${fmt(w * 0.15)} ${fmt(-h / 4)} A${fmt(r2)} ${fmt(r2)} 0 0 1 ${fmt(w / 2 - r3)} ${fmt(h / 4 - r3 * 2)} A${fmt(r3)} ${fmt(r3)} 0 0 1 ${fmt(w / 2 - r3)} ${fmt(h / 4)} Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "cross": {
      const w = shape.width || 100, h = shape.height || 100, aw = shape.armWidth || 30;
      const ax = aw / 2, ay = aw / 2;
      const d = `M ${fmt(-ax)} ${fmt(-h / 2)} H ${fmt(ax)} V ${fmt(-ay)} H ${fmt(w / 2)} V ${fmt(ay)} H ${fmt(ax)} V ${fmt(h / 2)} H ${fmt(-ax)} V ${fmt(ay)} H ${fmt(-w / 2)} V ${fmt(-ay)} H ${fmt(-ax)} Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "arrowShape": {
      const w = shape.width || 120, h = shape.height || 80;
      const neck = h * 0.55, tip = w * 0.6;
      const d = `M ${fmt(-w / 2)} ${fmt(-neck / 2)} H ${fmt(tip - w / 2)} V ${fmt(-h / 2)} L ${fmt(w / 2)} 0 L ${fmt(tip - w / 2)} ${fmt(h / 2)} V ${fmt(neck / 2)} H ${fmt(-w / 2)} Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "database": {
      const w = shape.width || 100, h = shape.height || 120, ry = h * 0.1;
      const bodyD = `M ${fmt(-w / 2)} ${fmt(-h / 2 + ry)} A ${fmt(w / 2)} ${fmt(ry)} 0 0 0 ${fmt(w / 2)} ${fmt(-h / 2 + ry)} L ${fmt(w / 2)} ${fmt(h / 2 - ry)} A ${fmt(w / 2)} ${fmt(ry)} 0 0 1 ${fmt(-w / 2)} ${fmt(h / 2 - ry)} Z`;
      const lidD = `M ${fmt(-w / 2)} ${fmt(-h / 2 + ry)} A ${fmt(w / 2)} ${fmt(ry)} 0 0 1 ${fmt(w / 2)} ${fmt(-h / 2 + ry)}`;
      return [
        { d: bodyD, closed: true, ...style(shape) },
        { d: lidD, closed: false, ...strokeOnly(shape) },
      ];
    }

    case "document": {
      const w = shape.width || 140, h = shape.height || 90;
      const d = `M ${fmt(-w / 2)} ${fmt(-h / 2)} H ${fmt(w / 2)} V ${fmt(h / 2 - h * 0.2)} Q ${fmt(w * 0.2)} ${fmt(h / 2 + h * 0.1)} 0 ${fmt(h / 2 - h * 0.1)} Q ${fmt(-w * 0.2)} ${fmt(h / 2 - h * 0.3)} ${fmt(-w / 2)} ${fmt(h / 2 - h * 0.1)} Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "delay": {
      const w = shape.width || 140, h = shape.height || 80, rr = h / 2;
      const d = `M ${fmt(-w / 2)} ${fmt(-h / 2)} H ${fmt(w / 2 - rr)} A ${fmt(rr)} ${fmt(rr)} 0 0 1 ${fmt(w / 2 - rr)} ${fmt(h / 2)} H ${fmt(-w / 2)} Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "storedData": {
      const w = shape.width || 140, h = shape.height || 80, rr = h / 4;
      const d = `M ${fmt(-w / 2 + rr)} ${fmt(-h / 2)} H ${fmt(w / 2)} A ${fmt(rr)} ${fmt(rr)} 0 0 1 ${fmt(w / 2)} ${fmt(h / 2)} H ${fmt(-w / 2 + rr)} A ${fmt(rr)} ${fmt(rr)} 0 0 0 ${fmt(-w / 2 + rr)} ${fmt(-h / 2)} Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "flowOr": {
      const r = Math.min(shape.width || 80, shape.height || 80) / 2;
      const sw = (shape.strokeWidth || 2) * 0.7;
      return [
        { d: ellipseD(r, r), closed: true, ...style(shape) },
        { d: lineD([-r, 0, r, 0]), closed: false, ...strokeOnly(shape, { strokeWidth: sw }) },
        { d: lineD([0, -r, 0, r]), closed: false, ...strokeOnly(shape, { strokeWidth: sw }) },
      ];
    }

    // Generic path type — already has real segment-capable geometry, passthrough.
    case "path":
    case "bioPath": {
      const d = shape.pathData || shape.data || "";
      return [{ d, closed: /z\s*$/i.test(d.trim()), ...style(shape, { fill: shape.fill }) }];
    }

    case "bioCell": {
      const w = shape.width || 140, h = shape.height || 100;
      const nrx = w * (shape.nucleusRx || 0.3), nry = h * (shape.nucleusRy || 0.3);
      return [
        { d: ellipseD(w / 2, h / 2), closed: true, ...style(shape, { fill: shape.fillConfig ? undefined : (shape.fill || "#c8c8e8") }) },
        { d: ellipseD(nrx, nry), closed: true, fill: shape.nucleusFill || "#8080c8", stroke: undefined, strokeWidth: 0, opacity: 0.5 },
      ];
    }

    case "bioMitochondria": {
      const w = shape.width || 130, h = shape.height || 70;
      const rx = w / 2, ry = h / 2, sw = shape.strokeWidth || 2;
      const descriptors = [{ d: ellipseD(rx, ry), closed: true, ...style(shape) }];
      [-rx * 0.3, 0, rx * 0.3].forEach((cx) => {
        const d = `M ${fmt(cx)} ${fmt(-ry * 0.6)} Q ${fmt(cx + rx * 0.2)} 0 ${fmt(cx)} ${fmt(ry * 0.6)}`;
        descriptors.push({ d, closed: false, ...strokeOnly(shape, { strokeWidth: sw * 0.7, opacity: 0.6 }) });
      });
      return descriptors;
    }

    case "bioProtein": {
      const w = shape.width || 100, h = shape.height || 80;
      const d = `M ${fmt(-w / 2)} 0 Q ${fmt(-w * 0.4)} ${fmt(-h * 0.5)} 0 ${fmt(-h * 0.25)} Q ${fmt(w * 0.4)} 0 ${fmt(w / 2)} ${fmt(-h * 0.25)} Q ${fmt(w * 0.6)} ${fmt(h * 0.5)} ${fmt(w * 0.3)} ${fmt(h / 2)} Q 0 ${fmt(h * 0.3)} ${fmt(-w * 0.4)} ${fmt(h / 2)} Q ${fmt(-w * 0.6)} ${fmt(h * 0.2)} ${fmt(-w / 2)} 0 Z`;
      return [{ d, closed: true, ...style(shape) }];
    }

    case "bioRibosome": {
      const w = shape.width || 80, h = shape.height || 70;
      const r1 = Math.min(w, h) * 0.35, r2 = r1 * 0.65;
      return [
        { d: ellipseD(r1, r1, -r2 * 0.3, r2 * 0.2), closed: true, ...style(shape) },
        { d: ellipseD(r2, r2, r1 * 0.5, -r1 * 0.4), closed: true, ...style(shape) },
      ];
    }

    case "bioDNA": {
      const w = shape.width || 80, h = shape.height || 160;
      const steps = 4, sw = shape.strokeWidth || 2;
      const pts = Array.from({ length: steps + 1 }, (_, i) => i / steps);
      const strandD = (sign) => pts.reduce((d, t, i) => {
        const y = -h / 2 + t * h;
        const x = sign * w * 0.3 * Math.sin(t * Math.PI * 2);
        return i === 0 ? `M ${fmt(x)} ${fmt(y)}` : `${d} Q ${fmt(x + sign * w * 0.4)} ${fmt(y - h / (steps * 2))} ${fmt(x)} ${fmt(y)}`;
      }, "");
      const descriptors = [
        { d: strandD(1), closed: false, ...strokeOnly(shape, { strokeWidth: sw }) },
        { d: strandD(-1), closed: false, ...strokeOnly(shape, { strokeWidth: sw }) },
      ];
      pts.filter((_, i) => i > 0 && i < pts.length - 1).forEach((t) => {
        const y = -h / 2 + t * h;
        const x1 = w * 0.3 * Math.sin(t * Math.PI * 2), x2 = -w * 0.3 * Math.sin(t * Math.PI * 2);
        descriptors.push({ d: lineD([x1, y, x2, y]), closed: false, ...strokeOnly(shape, { stroke: shape.fill || "#c8c8e8", strokeWidth: sw * 1.5 }) });
      });
      return descriptors;
    }

    case "bioChromosome": {
      const w = shape.width || 60, h = shape.height || 140, hw = w / 2, hh = h / 2;
      const armH = hh * 0.45, arm = hw * 0.45;
      const bodyD = `M ${fmt(-arm)} ${fmt(-hh)} A ${fmt(arm)} ${fmt(arm)} 0 0 0 ${fmt(arm)} ${fmt(-hh)} V ${fmt(-armH)} A ${fmt(hw)} ${fmt(hw)} 0 0 1 ${fmt(arm)} ${fmt(armH)} V ${fmt(hh)} A ${fmt(arm)} ${fmt(arm)} 0 0 1 ${fmt(-arm)} ${fmt(hh)} V ${fmt(armH)} A ${fmt(hw)} ${fmt(hw)} 0 0 0 ${fmt(-arm)} ${fmt(-armH)} Z`;
      return [
        { d: bodyD, closed: true, ...style(shape) },
        { d: ellipseD(hw * 0.8, hh * 0.06), closed: true, fill: shape.stroke || "#a0a0c8", stroke: undefined, strokeWidth: 0, opacity: 0.5 },
      ];
    }

    case "bioNeuron": {
      const w = shape.width || 140, h = shape.height || 140;
      const r = Math.min(w, h) * 0.12, sw = shape.strokeWidth || 2;
      const dendrites = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];
      const dLen = Math.min(w, h) * 0.34;
      const descriptors = dendrites.map(([dx, dy]) => ({
        d: lineD([0, 0, dx * dLen, dy * dLen]), closed: false, ...strokeOnly(shape, { strokeWidth: sw * 0.8 }),
      }));
      descriptors.push({ d: lineD([0, 0, 0, h * 0.45]), closed: false, ...strokeOnly(shape, { strokeWidth: sw * 1.4 }) });
      descriptors.push({ d: ellipseD(r, r), closed: true, ...style(shape, { strokeWidth: sw }) });
      return descriptors;
    }

    case "bioVirus": {
      const r = Math.min(shape.width || 120, shape.height || 120) / 2;
      const spikes = shape.spikes || 8, sw = shape.strokeWidth || 2;
      const spikeLen = r * 0.45;
      const descriptors = Array.from({ length: spikes }, (_, i) => {
        const a = (i / spikes) * Math.PI * 2;
        return {
          d: lineD([Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * (r + spikeLen), Math.sin(a) * (r + spikeLen)]),
          closed: false, ...strokeOnly(shape, { strokeWidth: sw }),
        };
      });
      descriptors.push({ d: ellipseD(r, r), closed: true, ...style(shape, { strokeWidth: sw }) });
      return descriptors;
    }

    case "bioAntibody": {
      const w = shape.width || 100, h = shape.height || 120, sw = shape.strokeWidth || 2;
      const aw = w * 0.4, ah = h * 0.35, stemH = h * 0.45, er = w * 0.16;
      return [
        { d: lineD([0, h / 2, 0, ah - h / 2 + stemH * 0.1]), closed: false, ...strokeOnly(shape, { strokeWidth: sw * 1.2 }) },
        { d: lineD([0, stemH * 0.1 - h / 2, aw, -h / 2 + ah * 0.3]), closed: false, ...strokeOnly(shape, { strokeWidth: sw }) },
        { d: lineD([0, stemH * 0.1 - h / 2, -aw, -h / 2 + ah * 0.3]), closed: false, ...strokeOnly(shape, { strokeWidth: sw }) },
        { d: ellipseD(er, er, aw, -h / 2 + ah * 0.3), closed: true, ...style(shape, { strokeWidth: sw }) },
        { d: ellipseD(er, er, -aw, -h / 2 + ah * 0.3), closed: true, ...style(shape, { strokeWidth: sw }) },
      ];
    }

    case "bioEnzyme": {
      const w = shape.width || 100, h = shape.height || 90, sw = shape.strokeWidth || 2;
      const hw = w / 2, hh = h / 2;
      const d = `M ${fmt(-hw)} 0 Q ${fmt(-hw * 0.8)} ${fmt(-hh * 1.4)} 0 ${fmt(-hh * 0.7)} Q ${fmt(hw * 0.8)} ${fmt(-hh * 0.3)} ${fmt(hw * 0.6)} ${fmt(-hh * 1.1)} Q ${fmt(hw * 1.4)} ${fmt(-hh * 0.4)} ${fmt(hw)} 0 Q ${fmt(hw * 1.4)} ${fmt(hh * 0.4)} ${fmt(hw * 0.6)} ${fmt(hh * 1.1)} Q 0 ${fmt(hh * 0.5)} ${fmt(-hw * 0.5)} ${fmt(hh * 1.0)} Q ${fmt(-hw * 1.2)} ${fmt(hh * 0.3)} ${fmt(-hw)} 0 Z`;
      return [{ d, closed: true, ...style(shape, { strokeWidth: sw }) }];
    }

    case "bioAnimalCell": {
      const w = shape.width || 140, h = shape.height || 140, r = Math.min(w, h) / 2;
      return [
        { d: ellipseD(r, r), closed: true, ...style(shape, { fill: shape.fillConfig ? undefined : (shape.fill || "#d8d8f0") }) },
        { d: ellipseD(r * 0.22, r * 0.22), closed: true, fill: shape.stroke || "#a0a0c8", stroke: undefined, strokeWidth: 0, opacity: 0.45 },
        { d: ellipseD(r * 0.12, r * 0.12, r * 0.4, -r * 0.4), closed: true, fill: shape.stroke || "#a0a0c8", stroke: undefined, strokeWidth: 0, opacity: 0.3 },
        { d: ellipseD(r * 0.08, r * 0.08, -r * 0.35, r * 0.4), closed: true, fill: shape.stroke || "#a0a0c8", stroke: undefined, strokeWidth: 0, opacity: 0.3 },
      ];
    }

    case "bioPlantCell": {
      const w = shape.width || 140, h = shape.height || 140, sw = shape.strokeWidth || 2;
      const hw = w / 2, hh = h / 2;
      return [
        { d: rectD(w, h, 6, -hw, -hh), closed: true, ...style(shape, { fill: shape.fillConfig ? undefined : (shape.fill || "#c8e8c8"), stroke: shape.stroke || "#80a880", strokeWidth: sw }) },
        { d: rectD(w * 0.85, h * 0.85, 4, -hw * 0.85, -hh * 0.85), closed: true, ...strokeOnly(shape, { stroke: shape.stroke || "#80a880", strokeWidth: sw * 0.6, opacity: 0.5 }) },
        { d: ellipseD(Math.min(w, h) * 0.18, Math.min(w, h) * 0.18), closed: true, fill: shape.stroke || "#80a880", stroke: undefined, strokeWidth: 0, opacity: 0.4 },
      ];
    }

    case "bioBasePair": {
      const w = shape.width || 140, h = shape.height || 40, sw = shape.strokeWidth || 2;
      const bw = w * 0.38, bh = h * 0.7;
      return [
        { d: rectD(bw, bh, 3, -w / 2, -bh / 2), closed: true, ...style(shape, { strokeWidth: sw }) },
        { d: rectD(bw, bh, 3, w / 2 - bw, -bh / 2), closed: true, ...style(shape, { fill: shape.fillConfig ? undefined : (shape.fill || "#c8e8c8"), stroke: shape.stroke || "#80a880", strokeWidth: sw }) },
        { d: lineD([-w / 2 + bw, 0, w / 2 - bw, 0]), closed: false, ...strokeOnly(shape, { strokeWidth: sw, dash: [4, 3] }) },
      ];
    }

    case "bioProteinChain": {
      const w = shape.width || 180, h = shape.height || 60, sw = shape.strokeWidth || 2;
      const n = shape.nodes || 6, step = w / (n - 1), r = Math.min(h * 0.3, step * 0.35);
      const pts = Array.from({ length: n }, (_, i) => ({ x: -w / 2 + i * step, y: Math.sin(i * 1.2) * h * 0.2 }));
      const descriptors = pts.slice(0, -1).map((p, i) => ({
        d: lineD([p.x, p.y, pts[i + 1].x, pts[i + 1].y]), closed: false, ...strokeOnly(shape, { strokeWidth: sw }),
      }));
      pts.forEach((p, i) => {
        descriptors.push({
          d: ellipseD(r, r, p.x, p.y), closed: true,
          ...style(shape, { fill: i % 2 === 0 ? (shape.fillConfig ? undefined : (shape.fill || "#c8c8e8")) : "#c8e8c8", strokeWidth: sw }),
        });
      });
      return descriptors;
    }

    default:
      return null;
  }
}

/**
 * shapeToSegments(shape) — the primary entry point for "Convert to path".
 * Returns an array of { segments, closed, fill, stroke, strokeWidth, opacity, dash }
 * or null if `shape.type` isn't convertible (see CONVERTIBLE_SHAPE_TYPES).
 */
export function shapeToSegments(shape) {
  const descriptors = shapeToPathDescriptors(shape);
  if (!descriptors) return null;

  return descriptors
    .filter((desc) => desc.d)
    .map(({ d, closed: hintClosed, ...rest }) => {
      const { segments, closed } = pathDataToSegments(d);
      return { segments, closed: closed || !!hintClosed, ...rest };
    });
}

/** Point p transformed by a scene-graph node's own {x,y,rotation,scaleX,scaleY} -- same translate/rotate/scale composition transformSegments above uses for handle deltas, extended here to full points (translation included). */
function applyNodeTransform(transform, x, y) {
  const rotation = transform?.rotation || 0;
  const scaleX = transform?.scaleX ?? 1;
  const scaleY = transform?.scaleY ?? 1;
  const tx = transform?.x || 0;
  const ty = transform?.y || 0;
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = x * scaleX;
  const sy = y * scaleY;
  return { x: tx + sx * cos - sy * sin, y: ty + sx * sin + sy * cos };
}

const BBOX_TYPES = new Set(['image', 'img', 'text', 'label']);
const POINTS_TYPES = new Set(['line', 'arrow', 'polyline', 'connector', 'freehand', 'pencil', 'patternLine', 'pattern-line']);

/**
 * Walk one node and its subtree, extending `bounds` with every leaf's real
 * rendered extent (not its transform origin), each point carried through
 * the full parent chain via nested applyNodeTransform calls -- `toLocal`
 * closes over everything from this node's parent upward, so a call inside
 * this function only has to apply this node's own transform on top of it.
 */
function accumulateNodeBounds(node, nodes, toLocal, bounds) {
  const toHere = (x, y) => {
    const p = applyNodeTransform(node.transform, x, y);
    return toLocal(p.x, p.y);
  };
  const extend = (x, y) => {
    const p = toHere(x, y);
    if (p.x < bounds.minX) bounds.minX = p.x;
    if (p.y < bounds.minY) bounds.minY = p.y;
    if (p.x > bounds.maxX) bounds.maxX = p.x;
    if (p.y > bounds.maxY) bounds.maxY = p.y;
  };

  if (node.type === 'group') {
    (node.children || []).forEach((childId) => {
      const child = nodes[childId];
      if (child) accumulateNodeBounds(child, nodes, toHere, bounds);
    });
    return;
  }

  const descriptors = shapeToPathDescriptors({ type: node.type, ...node.properties });
  if (descriptors) {
    descriptors.forEach((d) => {
      if (!d.d) return;
      pathDataToSegments(d.d).segments.forEach((seg) => extend(seg.x, seg.y));
    });
    return;
  }

  if (POINTS_TYPES.has(node.type)) {
    const pts = node.properties?.points || [];
    for (let i = 0; i + 1 < pts.length; i += 2) extend(pts[i], pts[i + 1]);
    return;
  }

  if (BBOX_TYPES.has(node.type)) {
    const w = node.properties?.width || 0;
    const h = node.properties?.height || 0;
    extend(0, 0);
    extend(w, h);
    return;
  }

  // Unknown/unhandled type -- contribute its own origin rather than
  // silently vanishing from the bounds.
  extend(0, 0);
}

/**
 * Real bounding box, in the coordinate frame `rootIds` themselves already
 * live in, of a set of sibling nodes and everything nested under them.
 * Replaces createSymbolFromNodes' old width/height computation (BF4 in
 * handoff.md), which took Math.max/min of *direct children's transform.x/y*
 * -- wrong on two counts: it measured each child's origin rather than its
 * rendered extent, and it never looked past the first level, so a
 * single-child group came out 0x0. Returns {width:0,height:0,...} for an
 * empty or fully-degenerate input rather than throwing.
 */
export function boundsOfNodes(nodes, rootIds) {
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const identity = (x, y) => ({ x, y });
  (rootIds || []).forEach((id) => {
    const node = nodes[id];
    if (node) accumulateNodeBounds(node, nodes, identity, bounds);
  });
  if (!Number.isFinite(bounds.minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  return { ...bounds, width: bounds.maxX - bounds.minX, height: bounds.maxY - bounds.minY };
}

// ============================================================================
// SVG import (Phase 8e) — parse an arbitrary imported SVG document into real
// path descriptors instead of rasterizing it. This is the correct fix for
// C9 (asset blur): the icon library's SVGs (require.context'd from
// Assets/Assets, exported from Affinity Designer per their xmlns:serif
// marker) are the actual "Affinity->product pipeline" the accept criterion
// refers to — there is no separate user-file-upload entry point in this
// codebase, so this is the one.
//
// One descriptor per top-level drawable element (path/rect/circle/ellipse/
// line/polyline/polygon), each becoming its own scene-graph path node (via
// the same Group-of-paths pattern shapeToPathDescriptors already uses for
// compound shapes) — so each region of an icon is individually selectable
// and editable, matching the accept criterion, and superseding the old
// colorOverrides/layers raster-recolor hack for anything imported this way
// (still left untouched for backward compat with already-saved sketches).
//
// A <path> with multiple M...Z subpaths (a donut/ring) follows the exact
// convention Phase 8d already shipped for compound boolean-op results:
// `segments`/`closed` (the editable anchors) reflect only the first
// subpath, but `pathData` (what actually renders) is the full compound
// string via segmentGroupsToPathData — so holes render correctly even
// though direct-selection editing only reaches the outer subpath. This is
// a deliberate, already-accepted trade-off, not a new one.
// ============================================================================

/** 2D affine transform helpers — SVG `transform` attribute -> [a,b,c,d,e,f] matrix (same layout as CSS/Canvas matrix()). */
const MATRIX_IDENTITY = [1, 0, 0, 1, 0, 0];
function matrixMultiply(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}
function parseSvgTransform(str) {
  if (!str) return MATRIX_IDENTITY;
  let m = MATRIX_IDENTITY;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let match;
  while ((match = re.exec(str))) {
    const fn = match[1];
    const args = match[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    let mm = MATRIX_IDENTITY;
    if (fn === "matrix" && args.length === 6) mm = args;
    else if (fn === "translate") mm = [1, 0, 0, 1, args[0] || 0, args[1] || 0];
    else if (fn === "scale") mm = [args[0] ?? 1, 0, 0, args.length > 1 ? args[1] : (args[0] ?? 1), 0, 0];
    else if (fn === "rotate") {
      const rad = ((args[0] || 0) * Math.PI) / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      const rot = [cos, sin, -sin, cos, 0, 0];
      mm = args.length === 3
        ? matrixMultiply(matrixMultiply([1, 0, 0, 1, args[1], args[2]], rot), [1, 0, 0, 1, -args[1], -args[2]])
        : rot;
    } else if (fn === "skewX") mm = [1, 0, Math.tan(((args[0] || 0) * Math.PI) / 180), 1, 0, 0];
    else if (fn === "skewY") mm = [1, Math.tan(((args[0] || 0) * Math.PI) / 180), 0, 1, 0, 0];
    m = matrixMultiply(m, mm);
  }
  return m;
}
const applyMatrixPoint = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
const applyMatrixVector = (m, x, y) => ({ x: m[0] * x + m[2] * y, y: m[1] * x + m[3] * y });

function parseSvgStyleAttr(str) {
  const out = {};
  if (!str) return out;
  str.split(";").forEach((decl) => {
    const idx = decl.indexOf(":");
    if (idx === -1) return;
    const key = decl.slice(0, idx).trim();
    const val = decl.slice(idx + 1).trim();
    if (key) out[key] = val;
  });
  return out;
}
function svgNumeric(v, fallback) {
  if (v == null || v === "") return fallback;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}
const svgEllipseD = (rx, ry, cx, cy) => {
  const k = KAPPA;
  return [
    `M ${fmt(cx - rx)} ${fmt(cy)}`,
    `C ${fmt(cx - rx)} ${fmt(cy - k * ry)} ${fmt(cx - k * rx)} ${fmt(cy - ry)} ${fmt(cx)} ${fmt(cy - ry)}`,
    `C ${fmt(cx + k * rx)} ${fmt(cy - ry)} ${fmt(cx + rx)} ${fmt(cy - k * ry)} ${fmt(cx + rx)} ${fmt(cy)}`,
    `C ${fmt(cx + rx)} ${fmt(cy + k * ry)} ${fmt(cx + k * rx)} ${fmt(cy + ry)} ${fmt(cx)} ${fmt(cy + ry)}`,
    `C ${fmt(cx - k * rx)} ${fmt(cy + ry)} ${fmt(cx - rx)} ${fmt(cy + k * ry)} ${fmt(cx - rx)} ${fmt(cy)}`,
    "Z",
  ].join(" ");
};

const SVG_SKIP_TAGS = new Set(["defs", "clippath", "mask", "symbol", "pattern", "marker", "style", "title", "desc", "metadata"]);
const SVG_CONTAINER_TAGS = new Set(["g", "svg", "a"]);
const SVG_DRAWABLE_TAGS = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);

/**
 * Parse a full SVG document (not just a `d` string) into path descriptors,
 * fitted to a target size. Walks <g> nesting composing `transform` matrices,
 * resolves fill/stroke/stroke-width/opacity with basic inheritance (element's
 * own `style="..."` wins over presentation attributes, which win over the
 * inherited value), and bakes every element's full transform directly into
 * its segment coordinates (points and handle deltas) rather than trying to
 * decompose an arbitrary matrix into this codebase's transform model
 * (x/y/rotation/scaleX/scaleY/skewX/skewY) — a general SVG transform
 * (nested rotate+non-uniform-scale, etc.) doesn't always decompose cleanly
 * into that shape, but segments are just points, so baking works unconditionally.
 *
 * Sizing deliberately ignores the SVG's own declared viewBox/width/height
 * (Affinity exports like the Growth cone icon use `width="100%"`, which is
 * meaningless as a pixel size) and instead fits the actual drawn content's
 * bounding box to `maxDimension` on its longer axis, preserving aspect ratio.
 */
export function svgStringToPathDescriptors(svgText, options = {}) {
  const { maxDimension = 120 } = options;
  if (typeof DOMParser === "undefined" || !svgText) return { descriptors: [], width: 0, height: 0 };

  const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) {
    return { descriptors: [], width: 0, height: 0 };
  }

  const resolveSvgStyle = (el, inherited) => {
    const styleDecl = parseSvgStyleAttr(el.getAttribute("style"));
    const pick = (name) => (styleDecl[name] != null ? styleDecl[name] : el.getAttribute(name));
    const fillRaw = pick("fill");
    const strokeRaw = pick("stroke");
    const strokeWidthRaw = pick("stroke-width");
    const opacityRaw = pick("opacity");
    return {
      fill: fillRaw === "none" ? null : (fillRaw != null ? fillRaw : inherited.fill),
      stroke: strokeRaw === "none" ? undefined : (strokeRaw != null ? strokeRaw : inherited.stroke),
      strokeWidth: strokeWidthRaw != null ? svgNumeric(strokeWidthRaw, inherited.strokeWidth) : inherited.strokeWidth,
      opacity: (opacityRaw != null ? svgNumeric(opacityRaw, 1) : 1) * inherited.opacity,
      displayNone: pick("display") === "none",
    };
  };

  const rawEntries = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const trackPoint = (x, y) => {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  };

  const walk = (el, parentMatrix, inheritedStyle) => {
    const tag = el.nodeName.toLowerCase();
    if (SVG_SKIP_TAGS.has(tag)) return;
    const localMatrix = matrixMultiply(parentMatrix, parseSvgTransform(el.getAttribute("transform")));
    const resolved = resolveSvgStyle(el, inheritedStyle);
    if (resolved.displayNone) return;

    if (SVG_CONTAINER_TAGS.has(tag)) {
      Array.from(el.children || []).forEach((child) => walk(child, localMatrix, resolved));
      return;
    }
    if (!SVG_DRAWABLE_TAGS.has(tag)) return;

    let d = null;
    if (tag === "path") {
      d = el.getAttribute("d") || "";
    } else if (tag === "rect") {
      const x = svgNumeric(el.getAttribute("x"), 0), y = svgNumeric(el.getAttribute("y"), 0);
      const w = svgNumeric(el.getAttribute("width"), 0), h = svgNumeric(el.getAttribute("height"), 0);
      if (w <= 0 || h <= 0) return;
      d = `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    } else if (tag === "circle") {
      const cx = svgNumeric(el.getAttribute("cx"), 0), cy = svgNumeric(el.getAttribute("cy"), 0);
      const r = svgNumeric(el.getAttribute("r"), 0);
      if (r <= 0) return;
      d = svgEllipseD(r, r, cx, cy);
    } else if (tag === "ellipse") {
      const cx = svgNumeric(el.getAttribute("cx"), 0), cy = svgNumeric(el.getAttribute("cy"), 0);
      const rx = svgNumeric(el.getAttribute("rx"), 0), ry = svgNumeric(el.getAttribute("ry"), 0);
      if (rx <= 0 || ry <= 0) return;
      d = svgEllipseD(rx, ry, cx, cy);
    } else if (tag === "line") {
      const x1 = svgNumeric(el.getAttribute("x1"), 0), y1 = svgNumeric(el.getAttribute("y1"), 0);
      const x2 = svgNumeric(el.getAttribute("x2"), 0), y2 = svgNumeric(el.getAttribute("y2"), 0);
      d = `M ${x1} ${y1} L ${x2} ${y2}`;
    } else if (tag === "polyline" || tag === "polygon") {
      const pts = (el.getAttribute("points") || "").trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (pts.length < 4) return;
      let pd = `M ${pts[0]} ${pts[1]}`;
      for (let i = 2; i < pts.length; i += 2) pd += ` L ${pts[i]} ${pts[i + 1]}`;
      if (tag === "polygon") pd += " Z";
      d = pd;
    }
    if (!d || !d.trim()) return;

    const groups = pathDataToSegmentGroups(d);
    if (!groups.length) return;

    const transformedGroups = groups.map((g) => ({
      closed: g.closed,
      segments: g.segments.map((s) => {
        const p = applyMatrixPoint(localMatrix, s.x, s.y);
        const out = applyMatrixVector(localMatrix, s.outX || 0, s.outY || 0);
        const inV = applyMatrixVector(localMatrix, s.inX || 0, s.inY || 0);
        trackPoint(p.x, p.y);
        return { x: p.x, y: p.y, outX: out.x, outY: out.y, inX: inV.x, inY: inV.y };
      }),
    }));

    rawEntries.push({
      transformedGroups,
      fill: resolved.fill,
      stroke: resolved.stroke,
      strokeWidth: resolved.strokeWidth,
      opacity: resolved.opacity,
    });
  };

  walk(svgEl, MATRIX_IDENTITY, { fill: "#000000", stroke: undefined, strokeWidth: 1, opacity: 1 });

  if (!rawEntries.length || !Number.isFinite(minX)) return { descriptors: [], width: 0, height: 0 };

  const contentW = Math.max(maxX - minX, 1e-6);
  const contentH = Math.max(maxY - minY, 1e-6);
  const scale = maxDimension / Math.max(contentW, contentH);
  const width = fmt(contentW * scale);
  const height = fmt(contentH * scale);

  const fitPoint = (x, y) => ({ x: (x - minX) * scale, y: (y - minY) * scale });
  const fitVector = (x, y) => ({ x: x * scale, y: y * scale });

  const descriptors = rawEntries.map(({ transformedGroups, fill, stroke, strokeWidth, opacity }) => {
    const fittedGroups = transformedGroups.map((g) => ({
      closed: g.closed,
      segments: g.segments.map((s) => {
        const p = fitPoint(s.x, s.y);
        const out = fitVector(s.outX, s.outY);
        const inV = fitVector(s.inX, s.inY);
        return { x: p.x, y: p.y, outX: out.x, outY: out.y, inX: inV.x, inY: inV.y };
      }),
    }));
    const primary = fittedGroups[0];
    return {
      segments: primary.segments,
      closed: primary.closed,
      pathData: fittedGroups.length > 1
        ? segmentGroupsToPathData(fittedGroups)
        : segmentsToPathData(primary.segments, primary.closed),
      fill,
      stroke,
      strokeWidth,
      opacity,
    };
  });

  return { descriptors, width, height };
}

// ============================================================================
// Deliberately NOT covered by shapeToSegments (documented, not silently
// dropped — see handoff.md Phase 8a log for the reasoning):
//   - ring, arc: the annulus/donut hole needs a fill-rule or multi-subpath
//     winding trick this data model doesn't support yet.
//   - text, label: converting to path means extracting font outlines, a
//     different problem (no font-outline library chosen) from shape geometry.
//   - image, img, sprite: raster content, not vector.
//   - line, polyline, connector, arrow: arrowhead decorations plus
//     curve/elbow/wavy/zigzag routing modes are a genuinely separate
//     conversion problem from filled-shape geometry.
//   - pattern-line, freehand, pencil: stroke-effect variants (double/dashed
//     line styles, brush patterns) layered on top of raw point arrays.
// ============================================================================
