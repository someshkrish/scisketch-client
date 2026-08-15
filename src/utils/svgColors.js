/**
 * Utility to parse, extract colors, and override fills/strokes in an SVG.
 * Used for Color-Based Layer Grouping of complex biological assets.
 *
 * FIXES:
 *  1. extractSVGLayers now detects colors from <style> CSS blocks and fill="currentColor"
 *  2. overrideSVGColorsToDataUrl now rewrites <style> block rules and currentColor references
 *  3. Both functions share a unified color-resolution pipeline so they stay in sync
 */

// Reusable canvas context for fast color string standardization to hex
const ctx = document.createElement("canvas").getContext("2d");

/**
 * Standardize any color string to a lowercase 6-digit hex value.
 * Returns null for non-color values (none, transparent, url(...), currentColor).
 */
const standardizeColor = (colorStr) => {
    if (
        !colorStr ||
        colorStr === "none" ||
        colorStr === "transparent" ||
        colorStr === "currentColor" ||
        colorStr === "inherit" ||
        colorStr.includes("url(")
    )
        return null;

    ctx.fillStyle = "#000000"; // reset
    ctx.fillStyle = colorStr;
    const val = ctx.fillStyle;

    if (val.startsWith("rgba")) {
        const match = val.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
        if (match) {
            const r = parseInt(match[1], 10).toString(16).padStart(2, "0");
            const g = parseInt(match[2], 10).toString(16).padStart(2, "0");
            const b = parseInt(match[3], 10).toString(16).padStart(2, "0");
            return `#${r}${g}${b}`;
        }
    }

    return val; // guaranteed #rrggbb hex
};

// ---------------------------------------------------------------------------
// CSS <style> block parser
// ---------------------------------------------------------------------------

/**
 * Parse all rules from <style> blocks inside an SVG document.
 * Returns a Map<selector, { fill?, stroke? }> of resolved hex colors.
 *
 * Handles both:
 *   .cls-1 { fill: #ff0000; }
 *   #path42 { fill: currentColor; stroke: blue; }
 */
const parseStyleBlocks = (doc, currentColorFallback = "#000000") => {
    const ruleMap = new Map(); // selector → { fill, stroke }

    const styleEls = doc.querySelectorAll("style");
    styleEls.forEach((styleEl) => {
        const text = styleEl.textContent || "";

        // Match CSS rule blocks:  selector { ... }
        const ruleRegex = /([^{}]+)\{([^{}]*)\}/g;
        let m;
        while ((m = ruleRegex.exec(text)) !== null) {
            const selectors = m[1]
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            const body = m[2];

            const fillMatch = body.match(/(?:^|;)\s*fill\s*:\s*([^;]+)/i);
            const strokeMatch = body.match(/(?:^|;)\s*stroke\s*:\s*([^;]+)/i);

            let fill = fillMatch ? fillMatch[1].trim() : null;
            let stroke = strokeMatch ? strokeMatch[1].trim() : null;

            // Resolve currentColor to the fallback
            if (fill === "currentColor") fill = currentColorFallback;
            if (stroke === "currentColor") stroke = currentColorFallback;

            const stdFill = fill ? standardizeColor(fill) : null;
            const stdStroke = stroke ? standardizeColor(stroke) : null;

            selectors.forEach((sel) => {
                const existing = ruleMap.get(sel) || {};
                ruleMap.set(sel, {
                    fill: stdFill ?? existing.fill ?? null,
                    stroke: stdStroke ?? existing.stroke ?? null,
                    // keep original strings for rewriting later
                    rawFill: fill ?? existing.rawFill ?? null,
                    rawStroke: stroke ?? existing.rawStroke ?? null,
                });
            });
        }
    });

    return ruleMap;
};

/**
 * Given an element and the style-rule map, return the effective
 * { fill, stroke } hex colors (attribute takes priority over class rule).
 * Also handles fill="currentColor" on attributes.
 */
const resolveElementColors = (el, ruleMap, currentColorFallback = "#000000") => {
    // 1. Collect class/id selectors for this element
    const classes = Array.from(el.classList).map((c) => `.${c}`);
    const id = el.id ? `#${el.id}` : null;
    const tag = el.tagName.toLowerCase();

    // Build merged rule from matching selectors (class > tag, id wins all)
    let ruleResult = { fill: null, stroke: null };
    [tag, ...classes, id].forEach((sel) => {
        if (!sel) return;
        const rule = ruleMap.get(sel);
        if (rule) {
            ruleResult = {
                fill: rule.fill ?? ruleResult.fill,
                stroke: rule.stroke ?? ruleResult.stroke,
            };
        }
    });

    // 2. Inline style= attribute (overrides class rules)
    const styleStr = el.getAttribute("style") || "";
    const styleFillMatch = styleStr.match(/fill\s*:\s*([^;]+)/i);
    const styleStrokeMatch = styleStr.match(/stroke\s*:\s*([^;]+)/i);

    let styleFill = styleFillMatch ? styleFillMatch[1].trim() : null;
    let styleStroke = styleStrokeMatch ? styleStrokeMatch[1].trim() : null;
    if (styleFill === "currentColor") styleFill = currentColorFallback;
    if (styleStroke === "currentColor") styleStroke = currentColorFallback;

    // 3. Direct fill/stroke attributes (same priority as inline style in SVG spec)
    let attrFill = el.getAttribute("fill");
    let attrStroke = el.getAttribute("stroke");
    if (attrFill === "currentColor") attrFill = currentColorFallback;
    if (attrStroke === "currentColor") attrStroke = currentColorFallback;

    // Priority: attr / inline-style > class rule
    const effectiveFill = attrFill || styleFill || ruleResult.fill;
    const effectiveStroke = attrStroke || styleStroke || ruleResult.stroke;

    return {
        fill: standardizeColor(effectiveFill),
        stroke: standardizeColor(effectiveStroke),
    };
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const SHAPE_SELECTOR =
    "path, rect, circle, ellipse, polygon, polyline, line, use";

/**
 * Traverse the SVG DOM and extract all unique fill/stroke colors as layers.
 * Now handles:
 *  - inline fill/stroke attributes
 *  - inline style= attributes
 *  - <style> block CSS class/id/tag rules
 *  - fill="currentColor" and stroke="currentColor"
 *
 * Returns: Array<{ id: string, name: string, fill: string }>
 */
export const extractSVGLayers = (svgText, currentColorFallback = "#000000") => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");

    const errorNode = doc.querySelector("parsererror");
    if (errorNode) {
        console.error("SVG parse error", errorNode);
        return [];
    }

    const ruleMap = parseStyleBlocks(doc, currentColorFallback);
    const layers = [];
    doc.querySelectorAll(SHAPE_SELECTOR).forEach((el, index) => {
        const { fill, stroke } = resolveElementColors(el, ruleMap, currentColorFallback);
        const name = el.getAttribute("id") || el.getAttribute("name") || `${el.tagName} ${index + 1}`;
        layers.push({
            id: `layer_${index}`,
            name: name,
            fill: fill || "transparent",
            stroke: stroke || "transparent"
        });
    });

    return layers;
};

// ---------------------------------------------------------------------------
// Override & serialize
// ---------------------------------------------------------------------------

/**
 * Rewrite <style> block CSS so that any color in `colorOverrides` is replaced.
 * Handles both fill and stroke properties inside rule bodies.
 */
const rewriteStyleBlocks = (doc, colorOverrides, currentColorFallback) => {
    const ruleMap = parseStyleBlocks(doc, currentColorFallback);

    doc.querySelectorAll("style").forEach((styleEl) => {
        let text = styleEl.textContent || "";

        // For every CSS rule block, check if its resolved color is overridden
        const ruleRegex = /([^{}]+)\{([^{}]*)\}/g;
        let result = text;

        // We'll rebuild the string by replacing matched rule bodies
        result = text.replace(ruleRegex, (fullMatch, selectorPart, body) => {
            const selectors = selectorPart
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);

            let newBody = body;

            selectors.forEach((sel) => {
                const rule = ruleMap.get(sel);
                if (!rule) return;

                const override = colorOverrides[rule.fill] || colorOverrides[rule.stroke];
                if (!override) return;

                const isObj = typeof override === "object";

                if (rule.fill && colorOverrides[rule.fill]) {
                    const newFill = isObj ? override.fill : override;
                    if (newFill) {
                        newBody = newBody.replace(
                            /fill\s*:\s*[^;]+/i,
                            `fill:${newFill}`
                        );
                    }
                }
                if (rule.stroke && colorOverrides[rule.stroke]) {
                    const newStroke = isObj ? override.stroke : undefined;
                    if (newStroke) {
                        newBody = newBody.replace(
                            /stroke\s*:\s*[^;]+/i,
                            `stroke:${newStroke}`
                        );
                    }
                }
            });

            return `${selectorPart}{${newBody}}`;
        });

        styleEl.textContent = result;
    });
};

/**
 * Apply color overrides to an SVG and return a base64 data URI for Konva useImage().
 *
 * Handles:
 *  - inline fill/stroke attributes
 *  - inline style= attributes
 *  - <style> block CSS rules
 *  - fill="currentColor" / stroke="currentColor"
 *  - Per-layer: fill, stroke, strokeWidth, opacity overrides
 *
 * @param {string} svgText  Raw SVG markup
 * @param {Object} colorOverrides  { "#originalHex": "#newHex" | { fill, stroke, strokeWidth, opacity } }
 * @param {string} currentColorFallback  What currentColor resolves to (default black)
 * @param {{width: number, height: number}} [targetSize]  Render size in canvas units; sets explicit
 *   root width/height (× devicePixelRatio) so the browser rasterizes sharp instead of at intrinsic
 *   size for Konva to upscale
 * @returns {string} data:image/svg+xml;base64,...
 */
export const overrideSVGColorsToDataUrl = (
    svgText,
    colorOverrides,
    currentColorFallback = "#000000",
    targetSize = null
) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");

    const hasOverrides =
        colorOverrides && Object.keys(colorOverrides).length > 0;

    if (hasOverrides) {
        const ruleMap = parseStyleBlocks(doc, currentColorFallback);

        // 1. Rewrite <style> block rules
        rewriteStyleBlocks(doc, colorOverrides, currentColorFallback);

        // 2. Rewrite per-element attributes
        doc.querySelectorAll(SHAPE_SELECTOR).forEach((el, index) => {
            const layerId = `layer_${index}`;
            const override = colorOverrides[layerId];

            if (!override) return;

            const isObj = typeof override === "object";

            const newFill = isObj ? override.fill : override;
            const newStroke = isObj ? override.stroke : undefined;
            const newStrokeWidth = isObj ? override.strokeWidth : undefined;
            const newOpacity =
                isObj && typeof override.opacity === "number"
                    ? override.opacity
                    : undefined;

            // --- Apply fill ---
            if (newFill !== undefined && newFill !== null) {
                const attrFill = el.getAttribute("fill");
                let styleStr = el.getAttribute("style") || "";

                if (attrFill) {
                    el.setAttribute("fill", newFill);
                } else if (/fill\s*:/i.test(styleStr)) {
                    styleStr = styleStr.replace(/fill\s*:\s*[^;]+/i, `fill:${newFill}`);
                    el.setAttribute("style", styleStr);
                } else {
                    // Element got its color from a CSS class — add an inline override
                    // so it wins the specificity battle
                    el.setAttribute("fill", newFill);
                }

                // Also fix currentColor attribute directly
                if (el.getAttribute("fill") === "currentColor") {
                    el.setAttribute("fill", newFill);
                }
            }

            // --- Apply stroke ---
            if (newStroke !== undefined) {
                let styleStr = el.getAttribute("style") || "";
                if (el.getAttribute("stroke")) {
                    el.setAttribute("stroke", newStroke || "none");
                } else if (/stroke\s*:/i.test(styleStr)) {
                    styleStr = styleStr.replace(
                        /stroke\s*:\s*[^;]+/i,
                        `stroke:${newStroke || "none"}`
                    );
                    el.setAttribute("style", styleStr);
                } else if (newStroke) {
                    el.setAttribute("stroke", newStroke);
                }
            }

            // --- Apply stroke-width ---
            if (newStrokeWidth !== undefined && newStrokeWidth !== null) {
                let styleStr = el.getAttribute("style") || "";
                if (el.getAttribute("stroke-width")) {
                    el.setAttribute("stroke-width", newStrokeWidth);
                } else if (/stroke-width\s*:/i.test(styleStr)) {
                    styleStr = styleStr.replace(
                        /stroke-width\s*:\s*[^;]+/i,
                        `stroke-width:${newStrokeWidth}`
                    );
                    el.setAttribute("style", styleStr);
                } else {
                    el.setAttribute("stroke-width", newStrokeWidth);
                }
            }

            // --- Apply opacity ---
            if (newOpacity !== undefined && newOpacity !== null) {
                let styleStr = el.getAttribute("style") || "";
                if (el.getAttribute("opacity")) {
                    el.setAttribute("opacity", newOpacity);
                } else if (/(?:^|;)\s*opacity\s*:/i.test(styleStr)) {
                    styleStr = styleStr.replace(
                        /opacity\s*:\s*[^;]+/i,
                        `opacity:${newOpacity}`
                    );
                    el.setAttribute("style", styleStr);
                } else {
                    el.setAttribute("opacity", newOpacity);
                }
            }
        });
    }

    if (targetSize && targetSize.width > 0 && targetSize.height > 0) {
        const dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
        const root = doc.documentElement;
        root.setAttribute("width", String(targetSize.width * dpr));
        root.setAttribute("height", String(targetSize.height * dpr));
    }

    const serializer = new XMLSerializer();
    const modifiedSvgStr = serializer.serializeToString(doc);

    // Unicode-safe base64 encoding
    const base64 = btoa(unescape(encodeURIComponent(modifiedSvgStr)));
    return `data:image/svg+xml;base64,${base64}`;
};