/**
 * posterConstants.js
 *
 * Single source of truth for all poster domain constants.
 *
 * Design notes:
 *  - DPI is measured at runtime once from the browser so all inch-based
 *    dimensions are always correct regardless of display density.
 *  - Every value here is expressed in its natural unit first (inches or
 *    whole numbers), then converted to pixels for layout use.
 *  - Import from this file instead of scattering raw numbers across reducers,
 *    page components, and engine helpers.
 */

// ── DPI / base unit ──────────────────────────────────────────────────────────

/**
 * Actual device DPI measured at runtime from the browser DOM.
 * Falls back to 96 in SSR / headless / Docker webpack environments.
 */
export const DPI = (() => {
  if (typeof document === 'undefined' || !document.body) return 96;
  try {
    const el = document.createElement('div');
    el.style.width = '1in';
    el.style.position = 'absolute';
    el.style.visibility = 'hidden';
    document.body.appendChild(el);
    const dpi = el.offsetWidth;
    document.body.removeChild(el);
    // offsetWidth === 0 happens in Docker webpack compilation — fall back to 96
    return dpi > 0 ? dpi : 96;
  } catch {
    return 96;
  }
})();

/** Default gap between sections (0.75 in), in pixels. */
export const GAP = 0.75 * DPI;

// ── Canvas dimensions (inches → px) ──────────────────────────────────────────

/** Default poster width in inches. Standard A0-landscape / 48 × 36 in format. */
export const POSTER_WIDTH_IN   = 48;
/** Default poster height in inches. */
export const POSTER_HEIGHT_IN  = 36;

/** Default poster width in pixels. */
export const POSTER_DEFAULT_WIDTH  = POSTER_WIDTH_IN  * DPI;
/** Default poster height in pixels. */
export const POSTER_DEFAULT_HEIGHT = POSTER_HEIGHT_IN * DPI;

// ── Layout spacing (inches → px) ─────────────────────────────────────────────

/** Gap between sections (and outer padding from canvas edge), in inches. */
export const POSTER_GAP_IN            = 0.75;
/** Header bar height inside each section, in inches. */
export const POSTER_HEADER_HEIGHT_IN  = 0.75;
/** Inner content margin within each section, in inches. */
export const POSTER_CONTENT_MARGIN_IN = 0.25;

/** Gap in pixels. */
export const POSTER_GAP            = POSTER_GAP_IN            * DPI;
/** Header height in pixels. */
export const POSTER_HEADER_HEIGHT  = POSTER_HEADER_HEIGHT_IN  * DPI;
/** Content margin in pixels. */
export const POSTER_CONTENT_MARGIN = POSTER_CONTENT_MARGIN_IN * DPI;

// ── History ───────────────────────────────────────────────────────────────────

/** Maximum number of undo/redo entries kept in memory for a poster. */
export const POSTER_HISTORY_LIMIT = 20;

// ── Defaults object (convenience) ────────────────────────────────────────────

/**
 * The default settings object used when initialising a new poster or when
 * a loaded poster has no saved settings.
 */
export const DEFAULT_POSTER_SETTINGS = {
  gap:           POSTER_GAP,
  headerHeight:  POSTER_HEADER_HEIGHT,
  contentMargin: POSTER_CONTENT_MARGIN,
};
