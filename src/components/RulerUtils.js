// rulerUtils.js

export const RULER_INTERVALS = [
  1, 2, 5,
  10, 20, 50,
  100, 200, 500,
  1000, 2000, 5000,
  10000
];

export function getRulerInterval(scale) {
  const MIN_PIXEL_SPACING = 80; // 🔑 BioRender-like spacing

  for (const interval of RULER_INTERVALS) {
    if (interval * scale >= MIN_PIXEL_SPACING) {
      return interval;
    }
  }

  return RULER_INTERVALS[RULER_INTERVALS.length - 1];
}