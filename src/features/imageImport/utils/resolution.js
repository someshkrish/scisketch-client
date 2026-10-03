/**
 * resolution.js -- the numbers behind the "Choose import resolution" dialog.
 *
 * planSlide() MIRRORS ImageImportService.planSlide in scisketch-server (same formula, same caps)
 * so the pixel sizes the dialog shows are what the server will really produce. If one changes the
 * other must; both are covered by tests with the same expected values.
 *
 * Keep this file free of `@/` alias imports so `node --test` can load it directly.
 */

/** Resolution choices offered in the dialog. `dpi` is what is sent to the server. */
export const RESOLUTION_OPTIONS = [
  { id: 'screen', dpi: 96, labelKey: 'imageImport.resolution.screen' },
  { id: 'standard', dpi: 150, labelKey: 'imageImport.resolution.standard' },
  { id: 'print', dpi: 300, labelKey: 'imageImport.resolution.print' },
  { id: 'maximum', dpi: 600, labelKey: 'imageImport.resolution.maximum' },
];

export const DEFAULT_RESOLUTION_ID = 'print';

// Same limits as the server (ImageImportService).
export const MAX_SCALE = 600 / 96;          // the platform renders at most dpi 600 = 6.25x native
export const MAX_SIDE_PX = 12000;
export const MAX_PIXELS = 100000000;
export const MB_PER_MEGAPIXEL = 0.5;        // slide PNGs: a generous 0.5 MB per megapixel (flat art is far smaller, photos larger)
export const MB_PER_MEGAPIXEL_CHART = 0.1;  // charts are flat colour and compress extremely well
export const DEFAULT_SLIDE_SIZE = { width: 960, height: 672 };
// Typical chart figure (most builders draw 9 x 5.5 in); only used for the approximate graph preview.
export const DEFAULT_GRAPH_FIGURE_IN = { width: 9, height: 5.5 };

/** The poster draws at 96 CSS px per inch (see posterConstants DPI): px / 96 = inches. */
export function pxToInches(px, pixelsPerInch = 96) {
  return px / pixelsPerInch;
}

/**
 * How a slide would be rendered: pixel size, the resolution it reaches, whether a size cap applied,
 * and the expected file size. `frameIn` = {width, height} in inches (poster) or null (illustration,
 * where dpi is relative to the slide's own size at 96 px per inch).
 */
export function planSlide(slideW, slideH, dpi, frameIn = null) {
  const hasFrame = !!frameIn && frameIn.width > 0 && frameIn.height > 0;
  let scale = hasFrame
    ? Math.min((frameIn.width * dpi) / slideW, (frameIn.height * dpi) / slideH)
    : dpi / 96;
  const cap = Math.min(MAX_SCALE, MAX_SIDE_PX / slideW, MAX_SIDE_PX / slideH, Math.sqrt(MAX_PIXELS / (slideW * slideH)));
  const capped = scale > cap;
  scale = Math.min(scale, cap);
  const width = Math.round(slideW * scale);
  const height = Math.round(slideH * scale);
  const placedWidthIn = hasFrame ? Math.min(frameIn.width, (frameIn.height * slideW) / slideH) : slideW / 96;
  return {
    width,
    height,
    effectiveDpi: Math.round(width / placedWidthIn),
    capped,
    estimatedMb: Math.max(0.2, (width * height) / 1e6 * MB_PER_MEGAPIXEL),
  };
}

/**
 * Approximate size of a chart imported at `dpi` (pixels = figure inches x dpi). The figure size varies
 * by chart type, so this is an estimate and the dialog labels it as such.
 */
export function planGraph(dpi, figureIn = DEFAULT_GRAPH_FIGURE_IN) {
  const width = Math.round(figureIn.width * dpi);
  const height = Math.round(figureIn.height * dpi);
  return { width, height, estimatedMb: Math.max(0.1, (width * height) / 1e6 * MB_PER_MEGAPIXEL_CHART) };
}

/** Whether a resolution option is available for this plan's highest allowed dpi. */
export function isOptionAllowed(option, maxDpi) {
  return !Number.isFinite(maxDpi) || option.dpi <= maxDpi;
}

/**
 * The default option: Print (300) if the plan allows it, else the highest the plan allows.
 * `isCapped(option)` (optional) says whether a size limit would cut that option short; options that
 * would be capped are skipped so the default is the best resolution that is actually delivered in full
 * (a huge poster frame can cap even Standard, in which case the lowest allowed option is used).
 */
export function defaultOptionFor(maxDpi, isCapped = () => false) {
  const allowed = RESOLUTION_OPTIONS.filter((o) => isOptionAllowed(o, maxDpi));
  const full = allowed.filter((o) => !isCapped(o));
  const pool = full.length > 0 ? full : allowed.slice(0, 1);
  return pool.find((o) => o.id === DEFAULT_RESOLUTION_ID) || pool[pool.length - 1] || RESOLUTION_OPTIONS[0];
}

/** "1.8 MB" / "620 KB" */
export function formatSizeMb(mb) {
  if (mb < 1) return `${Math.max(1, Math.round(mb * 1024))} KB`;
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`;
}

/**
 * Effective resolution of an image already placed in a frame: its pixels over the inches it occupies
 * (contain-fit), or null when it cannot be worked out. Used for the effective-dpi readout and the export warning.
 */
export function effectiveDpiInFrame(imagePxW, imagePxH, frameWidthPx, frameHeightPx, pixelsPerInch = 96) {
  if (!(imagePxW > 0 && imagePxH > 0 && frameWidthPx > 0 && frameHeightPx > 0)) return null;
  const placedWidthPx = Math.min(frameWidthPx, (frameHeightPx * imagePxW) / imagePxH);
  return Math.round(imagePxW / (placedWidthPx / pixelsPerInch));
}
