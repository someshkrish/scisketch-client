// Phase 10e -- turns the filter values already persisted on an image node
// (10d) into a human-readable record: a live per-image summary for
// ImageEditPanel, and a per-figure methods paragraph aggregating every
// adjusted image in the sketch. No new storage -- these are read-only
// views over values that were already being saved.

const FILTER_DESCRIPTORS = [
  { key: "brightness", label: "Brightness", isDefault: (v) => !v, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: "contrast", label: "Contrast", isDefault: (v) => !v, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: "enhance", label: "Enhance", isDefault: (v) => !v, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: "hue", label: "Hue", isDefault: (v) => !v, format: (v) => `${v}°` },
  { key: "luminance", label: "Luminance", isDefault: (v) => !v, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: "saturation", label: "Saturation", isDefault: (v) => v === undefined || v === 100, format: (v) => `${v}%` },
  { key: "grayscale", label: "Grayscale", isDefault: (v) => !v, format: () => "on" },
  { key: "invert", label: "Invert", isDefault: (v) => !v, format: () => "on" },
  { key: "blur", label: "Blur", isDefault: (v) => !v, format: (v) => `${v}px` },
  { key: "glow", label: "Glow", isDefault: (v) => !v, format: (v) => `${v}%` },
];

/** Returns [{label, value}] for every non-default filter on a properties-like object. */
export function describeImageAdjustments(props) {
  if (!props) return [];
  return FILTER_DESCRIPTORS
    .filter((d) => !d.isDefault(props[d.key]))
    .map((d) => ({ label: d.label, value: d.format(props[d.key]) }));
}

/** One-line comma-joined summary, always naming the adjustment as whole-image. */
export function formatAdjustmentSummary(adjustments) {
  if (!adjustments.length) return "No adjustments";
  return adjustments.map((a) => `${a.label} ${a.value}`).join(", ") + " (whole image)";
}

function collectImageNodes(sceneGraph) {
  const nodes = sceneGraph?.nodes || {};
  return Object.values(nodes).filter((n) => n?.type === "image");
}

/**
 * Builds one copyable paragraph covering every adjusted image across every
 * slide in the sketch. `slides` is the reducer's own slide list, each with
 * its own `.sceneGraph` -- same shape CanvasArea already reads everywhere.
 */
export function buildMethodsParagraph(slides) {
  const entries = [];
  (slides || []).forEach((slide, slideIndex) => {
    collectImageNodes(slide.sceneGraph).forEach((node, imgIndex) => {
      const adjustments = describeImageAdjustments(node.properties);
      if (adjustments.length > 0) {
        entries.push({
          slideTitle: slide.title || `Slide ${slideIndex + 1}`,
          imageLabel: node.properties?.name || `Image ${imgIndex + 1}`,
          adjustments,
        });
      }
    });
  });

  if (entries.length === 0) {
    return "No image adjustments were made in this figure.";
  }

  const parts = entries.map(
    (e) => `the image “${e.imageLabel}” (${e.slideTitle}) was adjusted for ${formatAdjustmentSummary(e.adjustments)}`
  );

  return `Whole-image adjustments were applied uniformly using SciSketch: ${parts.join("; ")}.`;
}
