// Colour strings as scene graphs and the renderer write them, plus WCAG contrast. Port of scisketch-server .../mcp/lint/Colours.java (kept
// identical by LintParityTest); pure, so Node can run it for the parity fixtures.

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGB = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([0-9.]+)\s*)?\)$/;

/** [r, g, b, alpha] (r/g/b 0-255, alpha 0-1), or null when the string isn't a colour we can read. */
export function parseColour(c) {
  if (typeof c !== 'string') return null;
  const s = c.trim().toLowerCase();
  if (s === 'white') return [255, 255, 255, 1];
  if (s === 'black') return [0, 0, 0, 1];
  if (s === 'transparent' || s === 'none') return [0, 0, 0, 0];
  const h = HEX.exec(s);
  if (h) {
    let v = h[1];
    if (v.length <= 4) v = [...v].map((ch) => ch + ch).join('');
    const a = v.length === 8 ? parseInt(v.slice(6, 8), 16) / 255 : 1;
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), a];
  }
  const m = RGB.exec(s);
  if (m) {
    const alpha = m[4] === undefined ? 1 : Math.max(0, Math.min(1, parseFloat(m[4])));
    return [Math.min(255, parseInt(m[1], 10)), Math.min(255, parseInt(m[2], 10)), Math.min(255, parseInt(m[3], 10)), alpha];
  }
  return null;
}

const channel = (c) => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(r, g, b) {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio of two luminances, 1 to 21. */
export function contrast(l1, l2) {
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/** Whether a fill is visible at all: a readable colour with some alpha. */
export function isVisibleFill(c) {
  const p = parseColour(c);
  return p !== null && p[3] > 0.05;
}

// ---- nearest readable text colour ---------------------------------------------------------------------------------------------------------
// Port of Colours.suggest in scisketch-server (operation for operation: LintParityTest compares them).

/** [h in 0-360, s, l in 0-1] */
export function toHsl(r8, g8, b8) {
  const r = r8 / 255, g = g8 / 255, b = b8 / 255;
  const max = Math.max(r, Math.max(g, b)), min = Math.min(r, Math.min(g, b));
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

const hueChannel = (p, q, t0) => {
  const t = t0 < 0 ? t0 + 1 : t0 > 1 ? t0 - 1 : t0;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 0.5) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
};

/** [r, g, b] as rounded 0-255 integers */
export function fromHsl(h, s, l) {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hk = h / 360;
  return [Math.round(hueChannel(p, q, hk + 1 / 3) * 255), Math.round(hueChannel(p, q, hk) * 255), Math.round(hueChannel(p, q, hk - 1 / 3) * 255)];
}

const hex2 = (v) => v.toString(16).toUpperCase().padStart(2, '0');

function scan(hsl, bgLum, target, step, dir) {
  const n = Math.ceil(1.0 / step);
  for (let k = 1; k <= n; k += 1) {
    const l = Math.max(0, Math.min(1, hsl[2] + dir * k * step));
    const rgb = fromHsl(hsl[0], hsl[1], l);
    const ratio = contrast(luminance(rgb[0], rgb[1], rgb[2]), bgLum);
    if (ratio >= target) return { steps: k, hex: `#${hex2(rgb[0])}${hex2(rgb[1])}${hex2(rgb[2])}`, ratio };
    if (l <= 0 || l >= 1) break;
  }
  return null;
}

/**
 * The text colour closest to `fg` ([r,g,b,a]) that reads on a background of luminance `bgLum`: keeps its hue and saturation and moves only its HSL
 * lightness, in whichever direction needs the smaller change, until the contrast reaches `target`. If neither direction can (a mid-tone background
 * with a strongly coloured text) it falls back to whichever of the dark / light fallback colours contrasts more.
 * @returns { hex, ratio }
 */
export function suggestColour(fg, bgLum, target, step, darkHex, lightHex) {
  const hsl = toHsl(fg[0], fg[1], fg[2]);
  const darker = scan(hsl, bgLum, target, step, -1);
  const lighter = scan(hsl, bgLum, target, step, 1);
  if (darker && (!lighter || darker.steps <= lighter.steps)) return { hex: darker.hex, ratio: darker.ratio };
  if (lighter) return { hex: lighter.hex, ratio: lighter.ratio };
  const d = parseColour(darkHex), l = parseColour(lightHex);
  const dr = contrast(luminance(d[0], d[1], d[2]), bgLum), lr = contrast(luminance(l[0], l[1], l[2]), bgLum);
  return lr >= dr ? { hex: lightHex, ratio: lr } : { hex: darkHex, ratio: dr };
}

