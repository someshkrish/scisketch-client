// Layout and legibility checks for one illustration slide, on what the renderer MEASURED (see measureSlide.js) plus the saved scene graph.
//
// This is the client's port of scisketch-server .../mcp/lint/SlideLint.java (the rules behind the MCP lint_slide tool). The two must stay
// identical: LintParityTest runs the same fixtures through both and compares every issue. Tunables and message keys come from the shared
// rules.json (served at GET /lint/v1/rules, passed in as `config`); names ending in Px scale with canvasWidth / referenceWidth.
//
// Issues carry an i18n message KEY plus params (never prose): render with t(issue.key, issue.params).
import { parseColour, luminance, contrast, isVisibleFill, suggestColour } from './colours.js';

export const ERROR = 'error';
export const WARNING = 'warning';
export const INFO = 'info';

const LINE_TYPES = new Set(['line', 'arrow', 'freehand', 'connector']);
const r = (d) => Math.round(d);
const r1 = (d) => Math.round(d * 10) / 10;
// A coordinate for a fix that moves an object from `from` to `target`: whole pixels, rounded in the direction of travel so rounding can never undo the
// clearance it was moved for (13.44 rounds to 14 going right, not back to 13 inside the margin); an axis that doesn't move keeps its exact value.
const snap = (target, from) => (target === from ? from : target > from ? Math.ceil(target) : Math.floor(target));
const snippet = (s) => {
  const t = (s == null ? '' : String(s)).replace(/\s+/g, ' ').trim();
  return t.length > 40 ? `${t.slice(0, 40)}…` : t;
};
const kindOf = (type) => {
  if (type === 'text' || type === 'label') return 'text';
  if (LINE_TYPES.has(type)) return 'line';
  if (type === 'image' || type === 'img') return 'image';
  if (type === 'group') return 'group';
  return 'shape';
};

const rectOf = (o) => ({ x: Number(o?.x) || 0, y: Number(o?.y) || 0, width: Number(o?.width) || 0, height: Number(o?.height) || 0 });
const right = (b) => b.x + b.width;
const bottom = (b) => b.y + b.height;
const area = (b) => Math.max(0, b.width) * Math.max(0, b.height);
const intersection = (a, o) => {
  const l = Math.max(a.x, o.x), t = Math.max(a.y, o.y), rr = Math.min(right(a), right(o)), bb = Math.min(bottom(a), bottom(o));
  return rr > l && bb > t ? { x: l, y: t, width: rr - l, height: bb - t } : null;
};
const union = (a, o) => {
  const l = Math.min(a.x, o.x), t = Math.min(a.y, o.y), rr = Math.max(right(a), right(o)), bb = Math.max(bottom(a), bottom(o));
  return { x: l, y: t, width: rr - l, height: bb - t };
};
const contains = (b, px, py) => px >= b.x && px <= right(b) && py >= b.y && py <= bottom(b);
const distanceTo = (b, px, py) => Math.hypot(Math.max(Math.max(b.x - px, 0), px - right(b)), Math.max(Math.max(b.y - py, 0), py - bottom(b)));

/** Both ends of a line node: its transform is the END point, drawn at transform + p - 2*mid (see SceneOps.lineEnds). Returns [x1, y1, x2, y2]. */
export function lineEnds(def) {
  const pts = def.properties?.points || [];
  const n = pts.length;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i + 1 < n; i += 2) {
    minX = Math.min(minX, pts[i]); maxX = Math.max(maxX, pts[i]);
    minY = Math.min(minY, pts[i + 1]); maxY = Math.max(maxY, pts[i + 1]);
  }
  const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
  const tx = Number(def.transform?.x) || 0, ty = Number(def.transform?.y) || 0;
  return [tx + pts[0] - 2 * midX, ty + pts[1] - 2 * midY, tx + pts[n - 2] - 2 * midX, ty + pts[n - 1] - 2 * midY];
}

/**
 * @param layer    the slide: { sceneGraph: { root, nodes } }
 * @param measured what measureSlide returned: { canvas: {width,height}, nodes: [...] }
 * @param options  { marginPercent, minFontPx, ignore: [ruleId] } (defaults from config.global)
 * @param config   the parsed rules.json
 * @returns { width, height, objects, issues, omitted }; each issue { rule, severity, nodeIds, key, params, region, updates, adviceKey }
 */
export function lintSlide(layer, measured, options, config) {
  const G = config.global;
  const ruleIds = config.rules.map((x) => x.id);
  const R = Object.fromEntries(config.rules.map((x) => [x.id, x]));
  const ignore = new Set(options?.ignore || []);
  const marginPercent = options?.marginPercent ?? G.defaultMarginPercent;
  const minFontPx = options?.minFontPx ?? G.defaultMinFontPx;
  const W = measured.canvas?.width ?? 960;
  const H = measured.canvas?.height ?? 672;
  const scale = Math.max(G.minScale, W / G.referenceWidth);
  const n = (rule, name) => R[rule][name];
  const px = (rule, name) => R[rule][name] * scale;
  const on = (rule) => !ignore.has(rule);

  const defs = layer?.sceneGraph?.nodes || {};
  const rootId = layer?.sceneGraph?.root ?? '';
  const items = [];
  for (const m of measured.nodes || []) {
    const def = defs[m.id];
    if (!def || def.type === 'root') continue;
    const type = m.type ?? def.type ?? '';
    const it = {
      id: m.id, def, props: def.properties || {}, type, kind: kindOf(type), rect: rectOf(m.rect), z: Math.trunc(m.z) || 0,
      opacity: m.opacity ?? 1, parts: [],
    };
    it.visible = (m.visible ?? true) && it.opacity > G.invisibleOpacity;
    it.topLevel = rootId === (def.parent == null ? '' : String(def.parent));
    it.fullBleed = area(it.rect) >= G.fullBleedShare * W * H;
    for (const t of m.texts || []) {
      const bg = t.background;
      it.parts.push({
        text: t.text == null ? '' : String(t.text), fontSize: Number(t.fontSize) || 0, family: t.fontFamily ?? '', style: t.fontStyle ?? '',
        fill: typeof t.fill === 'string' ? t.fill : null, lines: t.lines ?? 1, maxLineWidth: Number(t.maxLineWidth) || 0, align: t.align ?? 'left',
        rect: rectOf(t.rect), bgLuminance: bg && typeof bg === 'object' ? (bg.luminance ?? 0.5) : 0.5, bgSpread: bg && typeof bg === 'object' ? (bg.spread ?? 0) : 0,
        hasBackground: !!bg && typeof bg === 'object',
      });
    }
    items.push(it);
  }
  items.sort((a, b) => a.z - b.z);

  const filled = (it) => typeof it.props.fill === 'string' && isVisibleFill(it.props.fill);
  const opaqueFill = (it) => {
    const p = typeof it.props.fill === 'string' ? parseColour(it.props.fill) : null;
    return p !== null && p[3] >= 0.95 && it.opacity >= 0.9;
  };
  const extentOf = (p) => {
    const w = p.maxLineWidth > 0 ? Math.min(p.rect.width, p.maxLineWidth + G.textExtentPaddingPx) : p.rect.width;
    let x = p.rect.x;
    if (p.align === 'center') x = p.rect.x + (p.rect.width - w) / 2;
    else if (p.align === 'right') x = right(p.rect) - w;
    return { x, y: p.rect.y, width: w, height: p.rect.height };
  };
  const label = (it) => {
    if (it.kind === 'text' && it.parts.length && it.parts[0].text.trim() !== '') return snippet(it.parts[0].text);
    const keep = G.labelIdSuffix;
    return `${it.type} …${it.id.length > keep ? it.id.slice(it.id.length - keep) : it.id}`;
  };

  const issues = [];
  const add = (rule, severity, nodeIds, key, params, region, updates, adviceKey) =>
    issues.push({ rule, severity, nodeIds, key, params, region, updates: updates || [], adviceKey: adviceKey ?? null });

  // where an object that sticks out of the canvas should sit instead: inside the safe margin, or flush if too big for a margin; null if bigger than the canvas
  const intoCanvas = (it, tol) => {
    const b = it.rect;
    if (b.width > W + tol || b.height > H + tol) return null;
    const m = (marginPercent / 100) * Math.min(W, H);
    const nx = b.width + 2 * m <= W ? Math.max(m, Math.min(b.x, W - m - b.width)) : Math.max(0, Math.min(b.x, W - b.width));
    const ny = b.height + 2 * m <= H ? Math.max(m, Math.min(b.y, H - m - b.height)) : Math.max(0, Math.min(b.y, H - b.height));
    return [{ nodeId: it.id, x: snap(nx, b.x), y: snap(ny, b.y) }];
  };

  const outOfBounds = () => {
    const rule = 'out-of-bounds';
    const tol = px(rule, 'tolerancePx');
    for (const it of items) {
      if (!it.visible || it.fullBleed) continue;
      const b = it.rect;
      if (right(b) <= 0 || bottom(b) <= 0 || b.x >= W || b.y >= H) {
        add(rule, WARNING, [it.id], 'lint.outOfBounds.outside', { label: label(it) }, b, it.kind === 'line' ? null : intoCanvas(it, tol), 'lint.outOfBounds.outsideAdvice');
        continue;
      }
      const left = -b.x, top = -b.y, rt = right(b) - W, bt = bottom(b) - H;
      const worst = Math.max(Math.max(left, top), Math.max(rt, bt));
      if (worst <= tol) continue;
      const sev = it.kind === 'text' || it.kind === 'image' ? ERROR : WARNING;
      let fix = null, adviceKey = null;
      if (it.kind !== 'line') {
        fix = intoCanvas(it, tol);
        if (fix === null) adviceKey = 'lint.outOfBounds.tooBigAdvice';
      }
      add(rule, sev, [it.id], 'lint.outOfBounds.cutOff', { label: label(it), amount: r(worst) }, b, fix, adviceKey);
    }
  };

  const textCovered = () => {
    const rule = 'text-covered';
    for (const t of items) {
      if (!t.visible || t.kind !== 'text' || !t.parts.length) continue;
      const ext = extentOf(t.parts[0]);
      if (area(ext) < 1) continue;
      for (const c of items) {
        if (c.z <= t.z || !c.visible || c.kind !== 'shape' || !opaqueFill(c)) continue;
        const inter = intersection(ext, c.rect);
        if (inter && area(inter) >= n(rule, 'minCoveredShare') * area(ext)) {
          add(rule, ERROR, [t.id, c.id], 'lint.textCovered.message', { label: label(t), cover: label(c) }, inter, [{ nodeId: t.id, toFront: true }], 'lint.textCovered.advice');
          break;
        }
      }
    }
  };

  const textOverlap = () => {
    const rule = 'text-overlap';
    const texts = items.filter((it) => it.visible && it.kind === 'text' && it.parts.length && area(extentOf(it.parts[0])) >= 1);
    const max = n(rule, 'maxReported');
    let reported = 0;
    for (let i = 0; i < texts.length && reported < max; i += 1) {
      for (let j = i + 1; j < texts.length && reported < max; j += 1) {
        const a = extentOf(texts[i].parts[0]), b = extentOf(texts[j].parts[0]);
        const inter = intersection(a, b);
        if (!inter) continue;
        const minH = Math.min(a.height, b.height), minW = Math.min(a.width, b.width);
        if (inter.height < n(rule, 'minShare') * minH || inter.width < n(rule, 'minShare') * minW) continue;
        const lowerIsI = a.y >= b.y;
        const lower = lowerIsI ? texts[i] : texts[j];
        const lb = lowerIsI ? a : b;
        add(rule, ERROR, [texts[i].id, texts[j].id], 'lint.textOverlap.message',
          { a: label(texts[i]), b: label(texts[j]), width: r(inter.width), height: r(inter.height) }, inter,
          [{ nodeId: lower.id, y: r(lb.y + inter.height + px(rule, 'gapPx')) }], 'lint.textOverlap.advice');
        reported += 1;
      }
    }
  };

  const textOverflow = () => {
    const rule = 'text-overflow';
    const tol = px(rule, 'tolerancePx');
    for (const t of items) {
      if (!t.visible || t.kind !== 'text' || !t.parts.length) continue;
      const part = t.parts[0];
      const ext = extentOf(part);
      if (area(ext) < 1) continue;
      // the card is the shape the text STARTS in (aligned edge / centre): a long line that spills out has its middle outside already
      let ax;
      if (part.align === 'center') ax = ext.x + ext.width / 2;
      else if (part.align === 'right') ax = right(ext) - px(rule, 'anchorInsetPx');
      else ax = ext.x + px(rule, 'anchorInsetPx');
      const ay = ext.y + Math.min(ext.height, px(rule, 'anchorMaxHeightPx')) / 2;
      let card = null;
      for (const c of items) {
        if (c.z >= t.z || !c.visible || c.kind !== 'shape' || !filled(c) || c.fullBleed || area(c.rect) < area(ext) * n(rule, 'cardMinAreaShare')) continue;
        if (!contains(c.rect, ax, ext.y + 2) && !contains(c.rect, ax, ay)) continue;
        if (card === null || area(c.rect) < area(card.rect)) card = c;
      }
      if (card === null) continue;
      const c = card.rect;
      const overRight = right(ext) - right(c), overLeft = c.x - ext.x, overBottom = bottom(ext) - bottom(c), overTop = c.y - ext.y;
      if (Math.max(Math.max(overRight, overLeft), Math.max(overBottom, overTop)) <= tol) continue;
      const fix = [];
      const sideways = overRight > tol || overLeft > tol;
      const vertical = overBottom > tol || overTop > tol;
      const sideAmount = r(Math.max(overRight, overLeft)), vertAmount = r(Math.max(overBottom, overTop));
      if (sideways) {
        const room = right(c) - Math.max(ext.x, c.x) - px(rule, 'paddingPx');
        if (room > px(rule, 'minFixWidthPx')) fix.push({ nodeId: t.id, width: r(room) });
      }
      if (vertical && overBottom > tol) fix.push({ nodeId: card.id, height: r(c.height + overBottom + px(rule, 'paddingPx')) });
      const key = sideways && vertical ? 'lint.textOverflow.both' : sideways ? 'lint.textOverflow.sideways' : 'lint.textOverflow.vertical';
      const params = { label: snippet(part.text), card: label(card), fontSize: r(part.fontSize) };
      if (sideways && vertical) { params.sideways = sideAmount; params.vertical = vertAmount; } else { params.amount = sideways ? sideAmount : vertAmount; }
      add(rule, ERROR, [t.id, card.id], key, params, union(ext, c), fix, 'lint.textOverflow.advice');
    }
  };

  const lowContrast = () => {
    const rule = 'low-contrast';
    for (const it of items) {
      if (!it.visible) continue;
      for (const part of it.parts) {
        const fg = parseColour(part.fill);
        if (fg === null || fg[3] < n(rule, 'minTextAlpha') || !part.hasBackground || area(extentOf(part)) < 1) continue;
        const ratio = contrast(luminance(fg[0], fg[1], fg[2]), part.bgLuminance);
        const bold = part.style.includes('bold');
        const large = part.fontSize >= px(rule, 'largeFontPx') || (bold && part.fontSize >= px(rule, 'largeBoldFontPx'));
        const need = large ? n(rule, 'largeRatio') : n(rule, 'normalRatio');
        if (ratio >= need) {
          if (part.bgSpread > n(rule, 'busySpread') && ratio < n(rule, 'busyBelowRatio')) {
            add(rule, INFO, [it.id], 'lint.lowContrast.busy', { label: snippet(part.text) }, part.rect, null, 'lint.lowContrast.busyAdvice');
          }
          continue;
        }
        // the nearest colour to the text's own that reaches the required ratio (a hair over it, so rounding can't leave it short)
        const suggestion = suggestColour(fg, part.bgLuminance, need + n(rule, 'suggestMarginRatio'), n(rule, 'suggestStep'), n(rule, 'darkColour'), n(rule, 'lightColour'));
        const fix = it.kind === 'text' ? [{ nodeId: it.id, fill: suggestion.hex }] : null;
        add(rule, ratio < n(rule, 'errorBelowRatio') ? ERROR : WARNING, [it.id], 'lint.lowContrast.message',
          { label: snippet(part.text), ratio: r1(ratio), need, colour: suggestion.hex, better: r1(suggestion.ratio) }, part.rect, fix,
          fix === null ? 'lint.lowContrast.adviceNoFix' : 'lint.lowContrast.adviceFix');
      }
    }
  };

  const fontTooSmall = () => {
    const rule = 'font-too-small';
    const min = minFontPx * scale;
    for (const it of items) {
      if (!it.visible) continue;
      for (const part of it.parts) {
        if (part.fontSize <= 0 || part.fontSize >= min || part.text.trim() === '') continue;
        add(rule, part.fontSize < min * n(rule, 'errorBelowShare') ? ERROR : WARNING, [it.id], 'lint.fontTooSmall.message',
          { label: snippet(part.text), size: r(part.fontSize), min: r(min) }, part.rect,
          it.kind === 'text' ? [{ nodeId: it.id, fontSize: Math.ceil(min) }] : null, null);
      }
    }
  };

  const danglingArrows = () => {
    const rule = 'dangling-arrow';
    const tol = px(rule, 'touchPx');
    for (const l of items) {
      if (!l.visible || l.kind !== 'line' || !Array.isArray(l.props.points) || l.props.points.length < 4) continue;
      const startHead = String(l.props.arrowStart ?? 'none');
      const endHead = String(l.props.arrowEnd ?? (l.type === 'arrow' ? 'arrow' : 'none'));
      const e = lineEnds(l.def);
      for (let end = 0; end < 2; end += 1) {
        const head = end === 0 ? startHead : endHead;
        if (head === 'none' || head.trim() === '') continue;
        const ex = e[end * 2], ey = e[end * 2 + 1];
        let nearest = null, best = Number.MAX_VALUE, touches = false;
        for (const o of items) {
          if (o === l || !o.visible || o.kind === 'line' || o.fullBleed) continue;
          const d = distanceTo(o.rect, ex, ey);
          if (d <= tol) { touches = true; break; }
          if (d < best) { best = d; nearest = o; }
        }
        if (touches) continue;
        const half = px(rule, 'regionPx');
        const region = { x: ex - half, y: ey - half, width: 2 * half, height: 2 * half };
        let fix = null;
        const params = { label: label(l), x: r(ex), y: r(ey) };
        const near = nearest !== null && best <= px(rule, 'suggestWithinPx');
        if (near) {
          const nb = nearest.rect;
          const tx = Math.max(nb.x, Math.min(ex, right(nb))), ty = Math.max(nb.y, Math.min(ey, bottom(nb)));
          fix = [end === 1 ? { nodeId: l.id, x2: r(tx), y2: r(ty) } : { nodeId: l.id, x: r(tx), y: r(ty) }];
          params.near = label(nearest);
          params.distance = r(best);
        }
        // no object close enough to aim at: the alternative is to drop the arrowhead (it may be meant to point at empty space)
        if (fix === null) fix = [{ nodeId: l.id, [end === 1 ? 'arrowEnd' : 'arrowStart']: 'none' }];
        add(rule, WARNING, [l.id], `lint.danglingArrow.${end === 1 ? 'end' : 'start'}${near ? 'Near' : ''}`, params, region, fix, near ? null : 'lint.danglingArrow.advice');
      }
    }
  };

  const nearEdge = () => {
    const rule = 'near-edge';
    const margin = (marginPercent / 100) * Math.min(W, H);
    const tol = px(rule, 'tolerancePx');
    let reported = 0;
    for (const it of items) {
      if (reported >= n(rule, 'maxReported') || !it.visible || it.fullBleed || it.kind === 'line' || (it.kind === 'shape' && !it.topLevel)) continue;
      const b = it.rect;
      if (right(b) <= 0 || bottom(b) <= 0 || b.x >= W || b.y >= H) continue;
      if (-b.x > tol || -b.y > tol || right(b) - W > tol || bottom(b) - H > tol) continue; // already reported as cut off
      const wide = b.width >= n(rule, 'wideShare') * W, tall = b.height >= n(rule, 'wideShare') * H;
      let gap = Number.MAX_VALUE, dx = 0, dy = 0;
      if (!wide && b.x < margin) { gap = Math.min(gap, Math.max(0, b.x)); dx = margin - b.x; }
      else if (!wide && W - right(b) < margin) { gap = Math.min(gap, Math.max(0, W - right(b))); dx = -(margin - (W - right(b))); }
      if (!tall && b.y < margin) { gap = Math.min(gap, Math.max(0, b.y)); dy = margin - b.y; }
      else if (!tall && H - bottom(b) < margin) { gap = Math.min(gap, Math.max(0, H - bottom(b))); dy = -(margin - (H - bottom(b))); }
      if (gap === Number.MAX_VALUE) continue;
      const fits = b.width + 2 * margin <= W && b.height + 2 * margin <= H;
      add(rule, it.kind === 'text' ? WARNING : INFO, [it.id], 'lint.nearEdge.message', { label: label(it), gap: r(gap), margin: r(margin) }, b,
        fits ? [{ nodeId: it.id, x: snap(b.x + dx, b.x), y: snap(b.y + dy, b.y) }] : null, null);
      reported += 1;
    }
  };

  const narrowText = () => {
    const rule = 'narrow-text';
    for (const it of items) {
      if (!it.visible || it.kind !== 'text') continue;
      for (const part of it.parts) {
        const trimmed = part.text.trim();
        const words = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
        if (part.lines < n(rule, 'minLines') || words < n(rule, 'minWords') || part.maxLineWidth <= 0 || part.maxLineWidth >= n(rule, 'widthInFontSizes') * part.fontSize) continue;
        add(rule, WARNING, [it.id], 'lint.narrowText.message', { label: snippet(part.text), lines: part.lines, width: r(part.maxLineWidth) }, part.rect,
          [{ nodeId: it.id, width: r(Math.max(part.rect.width * 2, n(rule, 'fixWidthInFontSizes') * part.fontSize)) }], 'lint.narrowText.advice');
      }
    }
  };

  const textContent = () => {
    const placeholder = new RegExp(R['placeholder-text'].pattern, 'i');
    for (const it of items) {
      if (it.kind !== 'text') continue;
      const text = it.props.text == null ? '' : String(it.props.text);
      if (text.trim() === '') {
        if (on('empty-text')) add('empty-text', WARNING, [it.id], 'lint.emptyText.message', { label: label(it) }, it.rect, [{ nodeId: it.id, remove: true }], 'lint.emptyText.advice');
      } else if (on('placeholder-text') && placeholder.test(text.trim())) {
        add('placeholder-text', WARNING, [it.id], 'lint.placeholderText.message', { label: snippet(text) }, it.rect, [{ nodeId: it.id, remove: true }], 'lint.placeholderText.advice');
      }
    }
  };

  const boxShapes = new Set(R['shape-overlap'].boxShapes);
  // moves `b` (the shape drawn later) just clear of `a` by the smallest shift that keeps it on the canvas: right, down, left, up; null if none does
  const apart = (b, a, gap) => {
    const rb = b.rect;
    const shifts = [[right(a) - rb.x + gap, 0], [0, bottom(a) - rb.y + gap], [-(right(rb) - a.x + gap), 0], [0, -(bottom(rb) - a.y + gap)]];
    let best = null, bestLen = Number.MAX_VALUE;
    for (const sh of shifts) {
      const x = rb.x + sh[0], y = rb.y + sh[1];
      if (x < 0 || y < 0 || x + rb.width > W || y + rb.height > H) continue;
      const len = Math.abs(sh[0]) + Math.abs(sh[1]);
      if (len < bestLen) { bestLen = len; best = sh; }
    }
    return best === null ? null : [{ nodeId: b.id, x: r(rb.x + best[0]), y: r(rb.y + best[1]) }];
  };

  const shapeOverlap = () => {
    const rule = 'shape-overlap';
    const shapes = items.filter((it) => it.visible && it.topLevel && it.kind === 'shape' && boxShapes.has(it.type) && filled(it) && !it.fullBleed);
    const max = n(rule, 'maxReported');
    let reported = 0;
    for (let i = 0; i < shapes.length && reported < max; i += 1) {
      for (let j = i + 1; j < shapes.length && reported < max; j += 1) {
        const a = shapes[i].rect, b = shapes[j].rect;
        const inter = intersection(a, b);
        if (!inter) continue;
        const share = area(inter) / Math.min(area(a), area(b));
        if (share < n(rule, 'minShare') || share > n(rule, 'maxShare')) continue; // barely touching, or one sits inside the other
        add(rule, WARNING, [shapes[i].id, shapes[j].id], 'lint.shapeOverlap.message',
          { a: label(shapes[i]), b: label(shapes[j]), percent: Math.round(share * 100) }, inter, apart(shapes[j], a, px(rule, 'gapPx')), 'lint.shapeOverlap.advice');
        reported += 1;
      }
    }
  };

  const alignment = () => {
    const rule = 'near-miss-alignment';
    const windowPx = px(rule, 'windowPx');
    const maxReported = n(rule, 'maxReported');
    const cand = items.filter((it) => {
      if (!it.visible || !it.topLevel || it.fullBleed) return false;
      if (it.kind === 'text' && it.parts.length && it.parts[0].align !== 'left') return false;
      return it.kind === 'text' || it.kind === 'image' || (it.kind === 'shape' && boxShapes.has(it.type));
    });
    let reported = 0;
    for (let axis = 0; axis < 2 && reported < maxReported; axis += 1) {
      const coord = (i) => (axis === 0 ? i.rect.x : i.rect.y);
      const sorted = [...cand].sort((a, b) => coord(a) - coord(b));
      let start = 0;
      while (start < sorted.length && reported < maxReported) {
        const base = coord(sorted[start]);
        let end = start;
        while (end + 1 < sorted.length && coord(sorted[end + 1]) - base <= windowPx) end += 1;
        if (end > start) {
          const group = sorted.slice(start, end + 1);
          let min = Number.MAX_VALUE, max = -Number.MAX_VALUE;
          const counts = new Map();
          for (const g of group) {
            const v = coord(g);
            min = Math.min(min, v); max = Math.max(max, v);
            counts.set(r(v), (counts.get(r(v)) || 0) + 1);
          }
          if (max - min > n(rule, 'epsilon') && counts.size > 1) {
            let target = null, bestCount = -1;
            for (const [k, c] of counts) if (c > bestCount || (c === bestCount && k < target)) { target = k; bestCount = c; } // most common, ties to the smaller
            const fix = [], ids = [];
            for (const g of group) {
              ids.push(g.id);
              if (r(coord(g)) !== target) fix.push(axis === 0 ? { nodeId: g.id, x: target } : { nodeId: g.id, y: target });
            }
            add(rule, INFO, ids, axis === 0 ? 'lint.alignment.left' : 'lint.alignment.top', { spread: r(max - min), target }, null, fix,
              axis === 0 ? 'lint.alignment.leftAdvice' : 'lint.alignment.topAdvice');
            reported += 1;
          }
        }
        start = end + 1;
      }
    }
  };

  const tinyObjects = () => {
    const rule = 'tiny-object';
    for (const it of items) {
      if (it.kind === 'line') {
        const sw = it.props.strokeWidth == null ? 2 : Number(it.props.strokeWidth);
        if (it.visible && sw > 0 && sw < n(rule, 'hairlineBelow')) {
          add(rule, INFO, [it.id], 'lint.tinyObject.hairline', { label: label(it), width: sw }, it.rect, [{ nodeId: it.id, strokeWidth: 1 }], null);
        }
        continue;
      }
      if (it.opacity < n(rule, 'minOpacity')) {
        add(rule, INFO, [it.id], 'lint.tinyObject.transparent', { label: label(it) }, it.rect, [{ nodeId: it.id, remove: true }], null);
      } else if (it.visible && it.rect.width < n(rule, 'smallerThan') && it.rect.height < n(rule, 'smallerThan')) {
        add(rule, INFO, [it.id], 'lint.tinyObject.small', { label: label(it), width: r(it.rect.width), height: r(it.rect.height) }, it.rect, [{ nodeId: it.id, remove: true }], 'lint.tinyObject.advice');
      }
    }
  };

  const manyFonts = () => {
    const rule = 'many-fonts';
    const families = new Set(), sizes = new Set();
    for (const it of items) {
      if (!it.visible) continue;
      for (const part of it.parts) {
        if (part.text.trim() !== '') {
          families.add(part.family.replace(/"/g, '').split(',')[0].trim().toLowerCase());
          sizes.add(r(part.fontSize));
        }
      }
    }
    if (families.size > n(rule, 'maxFamilies')) add(rule, INFO, [], 'lint.manyFonts.families', { count: families.size, list: [...families].join(', ') }, null, null, null);
    if (sizes.size > n(rule, 'maxSizes')) add(rule, INFO, [], 'lint.manyFonts.sizes', { count: sizes.size }, null, null, null);
  };

  const density = () => {
    const rule = 'dense-slide';
    const top = items.filter((i) => i.topLevel && i.visible).length;
    let words = 0;
    for (const it of items) {
      if (it.kind === 'text' && it.visible) {
        const t = (it.props.text == null ? '' : String(it.props.text)).trim();
        if (t !== '') words += t.split(/\s+/).length;
      }
    }
    if (top > n(rule, 'maxObjects') || words > n(rule, 'maxWords')) add(rule, INFO, [], 'lint.denseSlide.message', { objects: top, words }, null, null, null);
  };

  if (on('out-of-bounds')) outOfBounds();
  if (on('text-covered')) textCovered();
  if (on('text-overlap')) textOverlap();
  if (on('text-overflow')) textOverflow();
  if (on('low-contrast')) lowContrast();
  if (on('font-too-small')) fontTooSmall();
  if (on('dangling-arrow')) danglingArrows();
  if (on('near-edge')) nearEdge();
  if (on('narrow-text')) narrowText();
  if (on('empty-text') || on('placeholder-text')) textContent();
  if (on('shape-overlap')) shapeOverlap();
  if (on('near-miss-alignment')) alignment();
  if (on('tiny-object')) tinyObjects();
  if (on('many-fonts')) manyFonts();
  if (on('dense-slide')) density();

  const sevOrder = G.severityOrder;
  const sorted = issues
    .map((issue, index) => ({ issue, index }))
    .sort((a, b) => (sevOrder.indexOf(a.issue.severity) - sevOrder.indexOf(b.issue.severity)) || (ruleIds.indexOf(a.issue.rule) - ruleIds.indexOf(b.issue.rule)) || (a.index - b.index))
    .map((x) => x.issue);
  const omitted = Math.max(0, sorted.length - G.maxIssues);
  return { width: Math.trunc(W), height: Math.trunc(H), objects: items.length, issues: omitted > 0 ? sorted.slice(0, G.maxIssues) : sorted, omitted };
}
