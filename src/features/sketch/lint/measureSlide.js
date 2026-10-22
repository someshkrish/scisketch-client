/**
 * Where everything really is on a rendered slide: the input of the slide lint (slideLint.js).
 *
 * Shared by the headless export renderer (MCP's lint_slide, via the platform's /internal/slides/measure) and the editor's lint button, so both
 * lint the same numbers. For each scene-graph object: its drawn bounding box in canvas px (text wrapped, rotation and groups included, strokes
 * excluded except on thin lines), draw order, and for every text inside it the font, wrapped line count, widest line and the colour actually
 * drawn behind it. That colour is read from a render with all text hidden, so images, gradients and overlapping shapes count.
 *
 * It resets the stage to scale 1 / offset 0 while it reads (and restores everything in `finally`), all synchronously, so nothing is painted in
 * between and the user's zoom and pan are untouched. It never changes the document.
 */
const LINE_TYPES = new Set(['line', 'arrow', 'freehand', 'connector']);
const round = (n) => Math.round(n * 100) / 100;
const lum = (r, g, b) => {
  const f = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const isText = (n) => n.className === 'Text' || n.className === 'TextPath';

/**
 * @param stage    the Konva stage showing the slide
 * @param defs     the slide's scene-graph nodes ({ id: node }), to tell scene objects from helpers (transformers, guides)
 * @param fallback { width, height } of the slide, used if the canvas background can't be found
 * @returns { canvas: { width, height }, nodes: [{ id, type, z, visible, opacity, rect, texts: [...] }] }
 */
export function measureSlideOnStage(stage, defs, fallback = {}) {
  if (!stage) throw new Error('Stage not ready for measureSlide.');
  const bg = stage.findOne('.canvas-background') || stage.findOne('Rect');
  const W = bg ? bg.width() : (fallback.width || stage.width());
  const H = bg ? bg.height() : (fallback.height || stage.height());

  const prev = { w: stage.width(), h: stage.height(), x: stage.x(), y: stage.y(), sx: stage.scaleX(), sy: stage.scaleY() };
  stage.width(W); stage.height(H); stage.x(0); stage.y(0); stage.scaleX(1); stage.scaleY(1);
  stage.draw();

  const hiddenTexts = [];
  try {
    const layer = (bg && bg.getLayer && bg.getLayer()) || stage.getLayers()[0];
    const origin = bg ? bg.getClientRect({ relativeTo: layer }) : { x: 0, y: 0 };
    const rectOf = (n, opts = {}) => {
      const r = n.getClientRect({ relativeTo: layer, skipShadow: true, ...opts });
      return { x: round(r.x - origin.x), y: round(r.y - origin.y), width: round(r.width), height: round(r.height) };
    };

    // draw order (z) and the Konva node behind each scene-graph id
    const order = new Map();
    const byId = new Map();
    let z = 0;
    const walk = (n) => {
      const id = typeof n.id === 'function' ? n.id() : '';
      if (id && defs[id] && !byId.has(id)) { byId.set(id, n); order.set(id, z++); }
      if (n.getChildren) n.getChildren().forEach(walk);
    };
    // the canvas background lives in its own layer, the scene objects in another: walk them all, in stacking order
    stage.getLayers().forEach((l) => l.getChildren().forEach(walk));

    const nodes = [];
    const allTexts = [];
    byId.forEach((k, id) => {
      const def = defs[id];
      if (def.type === 'root') return;
      const texts = isText(k) ? [k] : (k.find ? k.find((c) => isText(c)) : []);
      const entry = {
        id,
        type: def.type,
        z: order.get(id),
        visible: k.isVisible(),
        opacity: round(k.getAbsoluteOpacity()),
        // a stroke is not layout: a 2px outline would shift an edge by 1px and fake a misalignment (thin lines keep theirs, it is all they have)
        rect: rectOf(k, LINE_TYPES.has(def.type) ? {} : { skipStroke: true }),
        texts: [],
      };
      texts.forEach((t) => {
        const item = {
          text: String(t.text ? t.text() : '').slice(0, 160),
          fontSize: round(t.fontSize ? t.fontSize() : 0),
          fontFamily: t.fontFamily ? t.fontFamily() : '',
          fontStyle: t.fontStyle ? t.fontStyle() : '',
          align: t.align ? t.align() : 'left',
          fill: typeof t.fill === 'function' && typeof t.fill() === 'string' ? t.fill() : null,
          lines: t.textArr ? t.textArr.length : 1,
          maxLineWidth: t.getTextWidth ? round(t.getTextWidth()) : null,
          rect: rectOf(t, { skipStroke: true }),
          background: null,
        };
        entry.texts.push(item);
        allTexts.push({ t, item });
      });
      nodes.push(entry);
    });

    // the colour behind every text: draw once with all text hidden, sample inside each text box
    if (allTexts.length) {
      // a text inside a group is collected once for the group and again for itself (and once per ancestor group): hide and remember each
      // Konva node ONCE, or its second entry would record the already-hidden state and `finally` would restore it hidden
      const seen = new Set();
      allTexts.forEach(({ t }) => {
        if (seen.has(t)) return;
        seen.add(t);
        hiddenTexts.push([t, t.visible()]);
        t.visible(false);
      });
      stage.draw();
      let ctx = null;
      let pixels = null;
      try {
        const canvas = stage.toCanvas({ x: origin.x, y: origin.y, width: W, height: H, pixelRatio: 1 });
        ctx = canvas.getContext('2d', { willReadFrequently: true });
        pixels = ctx.getImageData(0, 0, canvas.width, canvas.height); // one read: per-pixel getImageData calls are slow
      } catch (err) {
        console.warn('[measureSlide] could not read pixels', err);
      }
      if (pixels) {
        allTexts.forEach(({ item }) => {
          const r = item.rect;
          const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y));
          const x1 = Math.min(pixels.width - 1, Math.ceil(r.x + r.width)), y1 = Math.min(pixels.height - 1, Math.ceil(r.y + r.height));
          if (x1 <= x0 || y1 <= y0) return;
          let sr = 0, sg = 0, sb = 0, n = 0, lmin = 1, lmax = 0;
          const steps = 7;
          for (let i = 0; i < steps; i += 1) {
            for (let j = 0; j < steps; j += 1) {
              const px = Math.round(x0 + ((x1 - x0) * (i + 0.5)) / steps);
              const py = Math.round(y0 + ((y1 - y0) * (j + 0.5)) / steps);
              const o = (py * pixels.width + px) * 4;
              const d = pixels.data;
              if (d[o + 3] < 8) continue; // transparent: nothing drawn here
              sr += d[o]; sg += d[o + 1]; sb += d[o + 2]; n += 1;
              const l = lum(d[o], d[o + 1], d[o + 2]);
              lmin = Math.min(lmin, l); lmax = Math.max(lmax, l);
            }
          }
          if (n) item.background = { hex: hex(sr / n, sg / n, sb / n), luminance: round(lum(sr / n, sg / n, sb / n) * 1000) / 1000, spread: round((lmax - lmin) * 1000) / 1000 };
        });
      }
    }
    return { canvas: { width: round(W), height: round(H) }, nodes };
  } finally {
    hiddenTexts.forEach(([t, v]) => t.visible(v));
    stage.width(prev.w); stage.height(prev.h); stage.x(prev.x); stage.y(prev.y); stage.scaleX(prev.sx); stage.scaleY(prev.sy);
    stage.draw();
  }
}
