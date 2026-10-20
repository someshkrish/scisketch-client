/**
 * Lean export renderer: the whole page. It only has Konva (no React, no editor) and draws what the server's KonvaTranslator
 * (scisketch-server, `export/konva`) produced. Bundled by webpack.lean.config.js into scisketch-platform/app/static/lean/ and
 * driven by the platform through the same `window.scisketchExport` contract the old /export-renderer page implements, so the
 * platform's Playwright code is unchanged apart from the URL. See LEAN_EXPORT_PLAN.md.
 *
 * Payload for `loadSketch`:
 *   { lean: 1, slides: [{ id, title, mode, width, height, colour, stage: <Konva JSON of the whole slide>, defs: { nodeId: { type } } }] }
 *
 * What the translator cannot put in JSON, this page does at runtime (Konva's documented serialization limits):
 *   - pictures: every Image node carries its picture as a data URL in `attrs.url`; it is loaded and attached here.
 *   - filters / caching: nodes carry `leanFilters: [names]` and `leanCache: { pixelRatio, padding }`; applied here, in the same order as the editor.
 *   - text wrapping: re-done once fonts are in (Konva wraps once and keeps the lines).
 */
import Konva from 'konva';

import { measureSlideOnStage } from '@/features/sketch/lint/measureSlide';
import { generateEditableSlideXml } from '@/features/export/components/konva-to-pptx-editable';

// ── custom filters (same algorithms as the editor's ShapeUtils.jsx) ─────────────────────────────────────────────────────────────

const hexToRgb = (hex) => {
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  const fullHex = hex.replace(shorthandRegex, (m, r, g, b) => r + r + g + g + b + b);
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(fullHex);
  return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : null;
};

function TintFilter(imageData) {
  const colorOverlay = this.getAttr('colorOverlay');
  if (!colorOverlay) return;
  const rgb = hexToRgb(colorOverlay);
  if (!rgb) return;
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0) {
      data[i] = Math.round((data[i] * rgb.r) / 255);
      data[i + 1] = Math.round((data[i + 1] * rgb.g) / 255);
      data[i + 2] = Math.round((data[i + 2] * rgb.b) / 255);
    }
  }
}

function InnerShadowFilter(imageData) {
  const { width, height, data } = imageData;
  const shadowColor = this.getAttr('innerShadowColor') || '#000000';
  const blur = Math.max(1, this.getAttr('innerShadowBlur') || 10);
  const offsetX = this.getAttr('innerShadowOffsetX') || 0;
  const offsetY = this.getAttr('innerShadowOffsetY') || 0;
  const opacity = this.getAttr('innerShadowOpacity') || 0.5;
  const hex = shadowColor.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16) || 0;
  const g = parseInt(hex.substr(2, 2), 16) || 0;
  const b = parseInt(hex.substr(4, 2), 16) || 0;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = width; srcCanvas.height = height;
  srcCanvas.getContext('2d').putImageData(imageData, 0, 0);

  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = width; overlayCanvas.height = height;
  const overlayCtx = overlayCanvas.getContext('2d');
  overlayCtx.drawImage(srcCanvas, 0, 0);
  overlayCtx.globalCompositeOperation = 'source-atop';
  overlayCtx.fillStyle = `rgba(${r},${g},${b},1)`;
  overlayCtx.shadowColor = `rgba(${r},${g},${b},${opacity})`;
  overlayCtx.shadowBlur = blur;
  const pad = blur * 2 + Math.abs(offsetX) + Math.abs(offsetY) + 10;
  overlayCtx.shadowOffsetX = offsetX;
  overlayCtx.shadowOffsetY = offsetY;
  overlayCtx.fillRect(-pad, -pad, width + pad * 2, pad);
  overlayCtx.fillRect(-pad, height, width + pad * 2, pad);
  overlayCtx.fillRect(-pad, -pad, pad, height + pad * 2);
  overlayCtx.fillRect(width, -pad, pad, height + pad * 2);

  const resultCanvas = document.createElement('canvas');
  resultCanvas.width = width; resultCanvas.height = height;
  const resultCtx = resultCanvas.getContext('2d');
  resultCtx.drawImage(srcCanvas, 0, 0);
  resultCtx.drawImage(overlayCanvas, 0, 0);
  const result = resultCtx.getImageData(0, 0, width, height);
  for (let i = 0; i < data.length; i++) data[i] = result.data[i];
}

const FILTERS = {
  HSL: Konva.Filters.HSL,
  Blur: Konva.Filters.Blur,
  Brighten: Konva.Filters.Brighten,
  Contrast: Konva.Filters.Contrast,
  Grayscale: Konva.Filters.Grayscale,
  Invert: Konva.Filters.Invert,
  Enhance: Konva.Filters.Enhance,
  Tint: TintFilter,
  InnerShadow: InnerShadowFilter,
};

const toGrayscale = (dataUrl, mimeType = 'image/png', quality = 1.0) =>
  new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        d[i] = d[i + 1] = d[i + 2] = l;
      }
      ctx.putImageData(id, 0, 0);
      resolve(c.toDataURL(mimeType, quality));
    };
    img.src = dataUrl;
  });

// ── state ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const state = { slideById: {}, activeSlide: null, stage: null, host: null };

const loadImage = (src) =>
  new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // like the editor: a broken picture is simply not drawn
    img.src = src;
  });

/**
 * A poster picture is placed inside its frame from its natural size (the editor's ImageNode): fill stretches, contain and cover keep the
 * aspect ratio and centre, then the user's scale and offset apply. The translator only knows the frame, so it is computed here.
 */
function placeInFrame(node, img) {
  const fit = node.getAttr('leanFit');
  const { width, height, inv } = fit;
  const imgW = img.width;
  const imgH = img.height;
  let drawW = width;
  let drawH = height;
  let drawX = 0;
  let drawY = 0;
  if (fit.objectFit === 'contain') {
    const ratio = Math.min(width / imgW, height / imgH);
    drawW = imgW * ratio; drawH = imgH * ratio;
    drawX = (width - drawW) / 2; drawY = (height - drawH) / 2;
  } else if (fit.objectFit === 'cover') {
    const ratio = Math.max(width / imgW, height / imgH);
    drawW = imgW * ratio; drawH = imgH * ratio;
    drawX = (width - drawW) / 2; drawY = (height - drawH) / 2;
  }
  const finalW = drawW * fit.imageScale;
  const finalH = drawH * fit.imageScale;
  node.setAttrs({
    x: drawX + fit.offsetX * inv + (drawW - finalW) / 2,
    y: drawY + fit.offsetY * inv + (drawH - finalH) / 2,
    width: finalW,
    height: finalH,
  });
}

/** Attach pictures, filters and caches that JSON cannot carry (see the file header). */
async function hydrate(stage) {
  const images = stage.find('Image');
  await Promise.all(images.map(async (node) => {
    const src = node.getAttr('url');
    if (!src) return;
    const img = await loadImage(src);
    if (img) {
      node.image(img);
      if (node.getAttr('leanFit')) placeInFrame(node, img);
    } else if (node.getAttr('leanFit')) {
      node.destroy(); // a poster frame whose picture did not load draws nothing, like the editor
    }
  }));
  // find('Node') does not match every node in Konva; a function selector does
  stage.find(() => true).forEach((node) => {
    const names = node.getAttr('leanFilters');
    const cache = node.getAttr('leanCache');
    if (cache) node.cache({ pixelRatio: cache.pixelRatio ?? 2, padding: cache.padding ?? 0 });
    if (Array.isArray(names) && names.length) node.filters(names.map((n) => FILTERS[n]).filter(Boolean));
  });
}

/** A text background is a Rect sized from its sibling Text once measured (the editor's KonvaTextWithBg): width/height plus padding on each side. */
function fitTextBackgrounds(stage) {
  stage.find(() => true).forEach((rect) => {
    const pad = rect.getAttr('leanFitText');
    if (pad === undefined || pad === null) return;
    const text = rect.getParent() && rect.getParent().findOne('Text');
    if (!text) return;
    rect.width(text.width() + pad * 2);
    rect.height(text.height() + pad * 2);
  });
}

const slideSize = (stage, slide) => {
  const bg = stage.findOne('.canvas-background') || stage.findOne('Rect');
  return {
    W: bg ? bg.width() : (slide?.width || stage.width()),
    H: bg ? bg.height() : (slide?.height || stage.height()),
    X: bg ? bg.x() : 0,
    Y: bg ? bg.y() : 0,
  };
};

const requireStage = (what) => {
  if (!state.stage) throw new Error(`Stage not ready in ${what}.`);
  return state.stage;
};

const normalize = (payload) => {
  if (!payload || !Array.isArray(payload.slides)) {
    throw new Error('Unsupported payload: the lean renderer needs { lean: 1, slides: [{ id, stage, ... }] }.');
  }
  const slideById = {};
  payload.slides.forEach((s, i) => {
    if (!s || !s.stage) throw new Error(`Slide ${s?.id ?? i} has no translated stage.`);
    const id = s.id || `slide-${i}`;
    slideById[id] = { ...s, id, title: s.title || 'Export', defs: s.defs || {} };
  });
  return slideById;
};

// ── the contract ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

window.scisketchExport = {
  loadSketch: async (payload) => {
    state.slideById = normalize(payload);
  },

  renderSlide: async (slideId) => {
    const ids = Object.keys(state.slideById);
    let slide = state.slideById[slideId];
    if (!slide && ids.length === 1) slide = state.slideById[ids[0]]; // same leniency as the old page: one real slide, render it
    if (!slide) throw new Error(`Slide ${slideId} not found. Available slides: ${ids.join(', ')}`);

    if (state.stage) { state.stage.destroy(); state.stage = null; }
    if (!state.host) {
      state.host = document.getElementById('stage-root') || document.body.appendChild(document.createElement('div'));
    }
    state.host.innerHTML = '';
    const stage = Konva.Node.create(typeof slide.stage === 'string' ? slide.stage : JSON.stringify(slide.stage), state.host);
    await hydrate(stage);
    state.stage = stage;
    state.activeSlide = slide;
    console.log(`[LeanRenderer] Rendering slide ${slide.id}`);
  },

  waitUntilReady: async () => {
    const stage = requireStage('waitUntilReady');
    const families = new Set();
    stage.find('Text').forEach((t) => { if (t.fontFamily()) families.add(t.fontFamily()); });
    stage.find('TextPath').forEach((t) => { if (t.fontFamily()) families.add(t.fontFamily()); });
    await Promise.all(Array.from(families).flatMap((font) => ['normal', 'bold', 'italic', 'italic bold'].map((style) =>
      document.fonts.load(`${style} 12px "${font}"`).catch((err) => console.warn(`[LeanRenderer] Failed to load font ${font}:`, err)))));
    await document.fonts.ready;
    // Konva wraps text once and keeps the lines: re-wrap now that the fonts are in, then redraw.
    stage.find('Text').forEach((t) => t._setTextData && t._setTextData());
    fitTextBackgrounds(stage);
    stage.draw();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    console.log('[LeanRenderer] Stage ready');
  },

  getCanvasInfo: async ({ pixelRatio = 1, maxTilePixels = 64000000 }) => {
    const stage = requireStage('getCanvasInfo');
    const { W, H, X, Y } = slideSize(stage, state.activeSlide);
    const needsTiling = (W * pixelRatio) * (H * pixelRatio) > maxTilePixels;
    const tiles = [];
    if (needsTiling) {
      const maxSide = Math.floor(Math.sqrt(maxTilePixels) / pixelRatio);
      const cols = Math.ceil(W / maxSide);
      const rows = Math.ceil(H / maxSide);
      const tileW = Math.ceil(W / cols);
      const tileH = Math.ceil(H / rows);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          tiles.push({ x: X + c * tileW, y: Y + r * tileH, width: Math.min(tileW, W - c * tileW), height: Math.min(tileH, H - r * tileH), col: c, row: r });
        }
      }
    } else {
      tiles.push({ x: X, y: Y, width: W, height: H, col: 0, row: 0 });
    }
    return { logicalWidth: W, logicalHeight: H, originX: X, originY: Y, needsTiling, tiles };
  },

  measureSlide: async () => {
    const stage = requireStage('measureSlide');
    const slide = state.activeSlide;
    return measureSlideOnStage(stage, slide?.defs || {}, { width: slide?.width, height: slide?.height });
  },

  getStageJson: async () => (state.stage ? JSON.parse(state.stage.toJSON()) : null),

  captureTile: async ({ x, y, width, height, pixelRatio = 1, mimeType = 'image/png', quality = 1, grayscale }) => {
    const stage = requireStage('captureTile');
    const { X, Y } = slideSize(stage, state.activeSlide);
    let dataUrl = stage.toDataURL({ mimeType: mimeType || 'image/png', quality: quality || 1, x, y, width, height, pixelRatio });
    if (!dataUrl || dataUrl === 'data:,' || dataUrl.length < 100) {
      throw new Error(`Tile capture failed: browser returned empty dataUrl (tile ${Math.round(width * pixelRatio)}×${Math.round(height * pixelRatio)} may exceed limits)`);
    }
    if (grayscale) {
      try { dataUrl = await toGrayscale(dataUrl, mimeType, quality); } catch (err) { console.error('[LeanRenderer] Grayscale conversion failed', err); }
    }
    if (window.gc) window.gc(); // the browser frees canvases lazily; one pass per tile keeps big exports inside small hosts
    return {
      logicalX: x - X,
      logicalY: y - Y,
      logicalWidth: width,
      logicalHeight: height,
      width: Math.round(width * pixelRatio),
      height: Math.round(height * pixelRatio),
      dataUrl,
    };
  },

  capturePng: async ({ pixelRatio, grayscale }) => {
    const stage = requireStage('capturePng');
    const { W, H, X, Y } = slideSize(stage, state.activeSlide);
    const ratio = pixelRatio || 1;
    let dataUrl = stage.toDataURL({ mimeType: 'image/png', quality: 1, x: X, y: Y, width: W, height: H, pixelRatio: ratio });
    if (!dataUrl || dataUrl === 'data:,' || dataUrl.length < 100) {
      throw new Error(`PNG capture failed: browser returned empty dataUrl (canvas ${Math.round(W * ratio)}×${Math.round(H * ratio)} may exceed limits)`);
    }
    if (grayscale) dataUrl = await toGrayscale(dataUrl);
    return { title: state.activeSlide?.title || 'Slide', logicalWidth: W, logicalHeight: H, width: Math.round(W * ratio), height: Math.round(H * ratio), dataUrl };
  },

  captureJpeg: async ({ pixelRatio, quality = 0.92, grayscale }) => {
    const stage = requireStage('captureJpeg');
    const { W, H, X, Y } = slideSize(stage, state.activeSlide);
    const ratio = pixelRatio || 1;
    let dataUrl = stage.toDataURL({ mimeType: 'image/jpeg', quality: quality || 0.92, x: X, y: Y, width: W, height: H, pixelRatio: ratio });
    if (!dataUrl || dataUrl === 'data:,' || dataUrl.length < 100) {
      throw new Error(`JPEG capture failed: browser returned empty dataUrl (canvas ${Math.round(W * ratio)}×${Math.round(H * ratio)} may exceed limits)`);
    }
    if (grayscale) dataUrl = await toGrayscale(dataUrl, 'image/jpeg', quality || 0.92);
    return { title: state.activeSlide?.title || 'Slide', logicalWidth: W, logicalHeight: H, width: Math.round(W * ratio), height: Math.round(H * ratio), dataUrl };
  },

  capturePptxSlide: async ({ grayscale, pixelRatio }) => {
    const stage = requireStage('capturePptxSlide');
    const { W, H } = slideSize(stage, state.activeSlide);
    // PowerPoint rejects pages larger than 56in (5376px @96dpi): cap the page; positions are (px / slideW) * EMU_W so the content scales with it.
    const MAX_PAGE_PX = 5376;
    const fit = Math.min(1, MAX_PAGE_PX / Math.max(W, H));
    const EMU_W = Math.round(((W * fit) / 96) * 914400);
    const EMU_H = Math.round(((H * fit) / 96) * 914400);
    const stageJson = JSON.parse(stage.toJSON());
    const title = state.activeSlide?.title || 'Slide';
    // The slide fills this stage from (0,0), so every position is already slide-relative (the old page had to shift its stage).
    const { xml, mediaFiles } = await generateEditableSlideXml(stageJson, W, H, title, stage, EMU_W, EMU_H, grayscale, pixelRatio);
    return { xml, mediaFiles, emuW: EMU_W, emuH: EMU_H };
  },
};
