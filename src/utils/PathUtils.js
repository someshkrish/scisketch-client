/**
 * PathUtils — Shared math for walking and hit-testing paths.
 */

/**
 * Walk along a polyline/bezier path in increments of `stepPx`.
 * Calls fn(x, y, angle) for each tile centre.
 */
export function walkPath(pts, controls, curved, stepPx, fn) {
  if (!pts || pts.length < 2) return;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (curved && controls && controls[i] && controls[i]._custom) {
      const c = controls[i];
      segs.push({
        sample(t) {
          const u = 1 - t;
          return {
            x: u * u * u * p1.x + 3 * u * u * t * c.cp1x + 3 * u * t * t * c.cp2x + t * t * t * p2.x,
            y: u * u * u * p1.y + 3 * u * u * t * c.cp1y + 3 * u * t * t * c.cp2y + t * t * t * p2.y,
          };
        },
      });
    } else {
      segs.push({ sample: (t) => ({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t }) });
    }
  }

  const SUB = 80;
  let distAcc = 0;
  let nextDist = stepPx / 2;

  for (const seg of segs) {
    let prev = seg.sample(0);
    for (let s = 1; s <= SUB; s++) {
      const curr = seg.sample(s / SUB);
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const segLen = Math.sqrt(dx * dx + dy * dy);
      if (segLen === 0) { prev = curr; continue; }
      let walked = 0;
      while (distAcc + segLen - walked >= nextDist) {
        const frac = (nextDist - (distAcc - walked)) / segLen;
        fn(prev.x + dx * frac, prev.y + dy * frac, Math.atan2(dy, dx));
        nextDist += stepPx;
        walked = nextDist - stepPx - (distAcc - walked);
        if (frac >= 1) break;
      }
      distAcc += segLen;
      prev = curr;
    }
  }
}

/**
 * Nearest point on a line segment heuristic (for hit testing)
 */
export function ptNearSegment(px, py, p1, p2, controls, curved, segIdx, thresh) {
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let x, y;
    if (curved && controls && controls[segIdx] && controls[segIdx]._custom) {
      const c = controls[segIdx];
      const u = 1 - t;
      x = u*u*u*p1.x + 3*u*u*t*c.cp1x + 3*u*t*t*c.cp2x + t*t*t*p2.x;
      y = u*u*u*p1.y + 3*u*u*t*c.cp1y + 3*u*t*t*c.cp2y + t*t*t*p2.y;
    } else {
      x = p1.x + (p2.x - p1.x) * t;
      y = p1.y + (p2.y - p1.y) * t;
    }
    if (Math.hypot(px - x, py - y) < thresh) return true;
  }
  return false;
}
