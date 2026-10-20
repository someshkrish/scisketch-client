import React, { useState, useEffect, useRef } from 'react';
import Canvas from '@/features/sketch/components/Canvas';
import { measureSlideOnStage } from '@/features/sketch/lint/measureSlide';
import { generateEditableSlideXml } from '@/features/export/components/konva-to-pptx-editable';

const toGrayscale = (dataUrl, mimeType = "image/png", quality = 1.0) =>
  new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const d  = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        d[i] = d[i + 1] = d[i + 2] = l;
      }
      ctx.putImageData(id, 0, 0);
      res(c.toDataURL(mimeType, quality));
    };
    img.src = dataUrl;
  });

export const ExportRendererPage = () => {
  const [activeSlide, setActiveSlide] = useState(null);
  const stageRef = useRef(null);
  
  // Track state in a ref to avoid stale closures in the contract
  const stateRef = useRef({ slideById: {}, activeSlide: null });

  useEffect(() => {
    // Expose the contract to the window object for Playwright to consume ONCE
    window.scisketchExport = {
      loadSketch: async (payload) => {
        console.log('[ExportRenderer] Payload loaded');

        // Normalize any nested sceneGraph properties to standard camelCase sceneGraph
        // Do NOT overwrite if it contains layoutState or dimensions at the root of payload.sceneGraph (representing a poster)
        if (
          payload.sceneGraph &&
          payload.sceneGraph.sceneGraph &&
          !payload.sceneGraph.layoutState &&
          !payload.sceneGraph.width &&
          !payload.sceneGraph.height
        ) {
          payload.sceneGraph = payload.sceneGraph.sceneGraph;
        }

        let normalizedSlides = [];
        
        const normalizeSlide = (slide, fallbackId) => {
          if (!slide) return null;
          
          let root = slide.sceneGraph?.root;
          let nodes = slide.sceneGraph?.nodes;
          
          // If sceneGraph is just the nodes object itself
          if (!root && slide.sceneGraph && slide.sceneGraph.root) {
            root = slide.sceneGraph.root;
            nodes = slide.sceneGraph.nodes;
          }

          if (!nodes) {
            throw new Error(`Invalid sceneGraph in slide ${slide.id || fallbackId}`);
          }

          if (!root) {
            root = Object.values(nodes).find((node) => node?.type === 'root')?.id || 'root';
          }

          if (!nodes[root]) {
            throw new Error(`Invalid sceneGraph in slide ${slide.id || fallbackId}: missing root node "${root}"`);
          }

          return {
            ...slide,
            mode: slide.mode || (slide.layoutState ? 'poster' : 'illustration'),
            id: slide.id || fallbackId,
            title: slide.title || 'Export',
            width: slide.width || 1920,
            height: slide.height || 1080,
            colour: slide.colour || '#ffffff',
            sceneGraph: { root, nodes },
            layoutState: slide.layoutState
          };
        };

        if (payload.slides && Array.isArray(payload.slides)) {
          // Full saved illustration state
          normalizedSlides = payload.slides.map((s, i) => normalizeSlide(s, `slide-${i}`));
        } else if (payload.layers && Array.isArray(payload.layers)) {
          // Persisted illustration state from SketchPage.buildSyncPayload()
          normalizedSlides = payload.layers.map((s, i) => normalizeSlide(s, `slide-${i}`));
        } else if (payload.sceneGraph?.slides && Array.isArray(payload.sceneGraph.slides)) {
          // Wrapped payload
          normalizedSlides = payload.sceneGraph.slides.map((s, i) => normalizeSlide(s, `slide-${i}`));
        } else if (payload.sceneGraph?.layers && Array.isArray(payload.sceneGraph.layers)) {
          // Wrapped persisted illustration state
          normalizedSlides = payload.sceneGraph.layers.map((s, i) => normalizeSlide(s, `slide-${i}`));
        } else if (payload.sceneGraph?.sceneGraph?.nodes) {
          // Poster/Single Slide mode where nodes are nested inside payload.sceneGraph.sceneGraph
          normalizedSlides = [normalizeSlide(payload.sceneGraph, 'slide-0')];
        } else if (payload.sceneGraph?.nodes) {
          // Single active slide where nodes are direct child of payload.sceneGraph
          normalizedSlides = [normalizeSlide(payload, 'slide-0')];
        } else if (payload.nodes) {
          // Raw scene graph
          normalizedSlides = [normalizeSlide({ sceneGraph: payload }, 'slide-0')];
        } else if (
          payload.sceneGraph &&
          typeof payload.sceneGraph === 'object' &&
          !payload.sceneGraph.nodes &&
          !payload.sceneGraph.slides &&
          !payload.sceneGraph.layers
        ) {
          // Wrapped uninitialized sketch (e.g. from server payload.sceneGraph where S3 JSON is empty/metadata only)
          const rootId = 'root';
          const defaultSceneGraph = {
            root: rootId,
            nodes: {
              [rootId]: {
                id: rootId,
                type: 'root',
                parent: null,
                children: [],
                transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
                properties: {}
              }
            }
          };
          const slide = {
            ...payload.sceneGraph,
            sceneGraph: defaultSceneGraph
          };
          normalizedSlides = [normalizeSlide(slide, 'slide-0')];
        } else if (payload && typeof payload === 'object') {
          // Direct uninitialized sketch
          const rootId = 'root';
          const defaultSceneGraph = {
            root: rootId,
            nodes: {
              [rootId]: {
                id: rootId,
                type: 'root',
                parent: null,
                children: [],
                transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 },
                properties: {}
              }
            }
          };
          const slide = {
            ...payload,
            sceneGraph: defaultSceneGraph
          };
          normalizedSlides = [normalizeSlide(slide, 'slide-0')];
        } else {
          const keys = payload && typeof payload === 'object' ? Object.keys(payload).join(', ') : typeof payload;
          throw new Error(`Unsupported payload format. Expected { layers: [...] }, { slides: [...] }, or { sceneGraph: { nodes } }. Received keys: ${keys}`);
        }

        const slideById = {};
        normalizedSlides.forEach(s => {
          if (s) slideById[s.id] = s;
        });
        
        stateRef.current.slideById = slideById;
      },
      
      renderSlide: async (slideId) => {
        const { slideById } = stateRef.current;
        const availableIds = Object.keys(slideById);

        // BF7 -- the id the client asked for and the id(s) this sceneGraph
        // actually normalized to can legitimately disagree (the client's
        // slideIds reflect the live document; the sceneGraph reflects the
        // last save, see ensureSavedForExport upstream). When there is
        // exactly one real slide, render it regardless of the id mismatch
        // rather than failing the whole export over a naming difference --
        // but warn loudly so a genuine mismatch stays visible in this log,
        // not silent. Still a hard throw when the request is genuinely
        // ambiguous (missing id, more than one slide available).
        let slide = slideById[slideId];
        if (!slide && availableIds.length === 1) {
          slide = slideById[availableIds[0]];
          console.warn(`[ExportRenderer] Requested slide "${slideId}" not found; substituting the only available slide "${availableIds[0]}".`);
        }

        if (!slide) {
          throw new Error(`Slide ${slideId} not found. Available slides: ${availableIds.join(', ')}`);
        }
        
        console.log(`[ExportRenderer] Rendering slide ${slide.id}`);
        console.log('[ExportRenderer] Slide properties:', JSON.stringify({ mode: slide.mode, width: slide.width, height: slide.height, hasLayoutState: !!slide.layoutState, numCols: slide.numCols, numRows: slide.numRows, keys: Object.keys(slide) }));
        stateRef.current.activeSlide = slide;
        setActiveSlide(slide);
      },
      
      waitUntilReady: async () => {
        // Wait up to 10s for the React Konva Stage to mount and attach the ref
        let isReady = false;
        for (let i = 0; i < 100; i++) {
            const hasKonva = !!document.querySelector('.konvajs-content');
            if (stageRef.current && hasKonva) {
                isReady = true;
                break;
            }
            await new Promise(r => setTimeout(r, 100));
        }
        
        if (!isReady) {
            throw new Error(`Timeout waiting for Canvas to mount. StageRef: ${!!stageRef.current}, DOM: ${!!document.querySelector('.konvajs-content')}`);
        }
        
        // Gather and wait for all image URLs and font families in the activeSlide sceneGraph/backgroundImage to load/cache
        const activeSlide = stateRef.current.activeSlide;
        const urlsToLoad = [];
        const fontFamilies = [];
        if (activeSlide) {
          if (activeSlide.backgroundImage) {
            urlsToLoad.push(activeSlide.backgroundImage);
          }
          if (activeSlide.sceneGraph?.nodes) {
            Object.values(activeSlide.sceneGraph.nodes).forEach(node => {
              if (node.properties?.url) {
                urlsToLoad.push(node.properties.url);
              }
              if (node.properties?.iconUrl) {
                urlsToLoad.push(node.properties.iconUrl);
              }
              if (node.properties?.fontFamily) {
                fontFamilies.push(node.properties.fontFamily);
              }
            });
          }
        }

        const uniqueUrls = Array.from(new Set(urlsToLoad.filter(Boolean)));
        await Promise.all(
          uniqueUrls.map(url => new Promise(resolve => {
            const img = new window.Image();
            img.crossOrigin = 'anonymous';
            img.onload = img.onerror = resolve;
            img.src = url;
          }))
        );

        // Wait for all Konva images to be present and complete
        for (let attempt = 0; attempt < 50; attempt++) {
          const konvaImages = stageRef.current.find('Image');
          const allComplete = konvaImages.every(kImg => {
            const nativeImg = kImg.image();
            return nativeImg && nativeImg.complete;
          });
          const expectedCount = uniqueUrls.length;
          if (allComplete && konvaImages.length >= expectedCount) {
            break;
          }
          await new Promise(r => setTimeout(r, 100));
        }

        // Preload and wait for all used font families to load
        const uniqueFonts = Array.from(new Set(fontFamilies.filter(Boolean)));
        await Promise.all(
          uniqueFonts.flatMap(font => ['normal', 'bold', 'italic', 'italic bold'].map(style =>
            document.fonts.load(`${style} 12px "${font}"`)
              .catch(err => console.warn(`[ExportRenderer] Failed to load font ${font}:`, err))
          ))
        );
        await document.fonts.ready;

        // Konva wraps text once and keeps the lines: text measured before its web font loaded was wrapped with fallback metrics and then
        // drawn in the real (wider) font, so lines run past their box. Re-wrap every text node now that the fonts are in, then redraw.
        if (stageRef.current) {
          stageRef.current.find('Text').forEach(t => t._setTextData && t._setTextData());
          stageRef.current.draw();
        }

        // Wait for all standard HTML <img> elements to finish loading before capturing
        await Promise.all(
          Array.from(document.images).map(img =>
            img.complete
              ? Promise.resolve()
              : new Promise(r => { img.onload = img.onerror = r; })
          )
        );
        // Then grant two rAF cycles so Konva repaints with the loaded images and fonts
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        console.log('[ExportRenderer] Stage ready');
      },
      getCanvasInfo: async ({ pixelRatio = 1, maxTilePixels = 64000000 }) => {
        if (!stageRef.current) {
          throw new Error('Stage not ready in getCanvasInfo.');
        }
        const bg = stageRef.current.findOne('.canvas-background') || stageRef.current.findOne('Rect');
        const W = bg ? bg.width() : (stateRef.current.activeSlide?.width || stageRef.current.width());
        const H = bg ? bg.height() : (stateRef.current.activeSlide?.height || stageRef.current.height());
        const X = bg ? bg.x() : 0;
        const Y = bg ? bg.y() : 0;

        const totalPixels = (W * pixelRatio) * (H * pixelRatio);
        const needsTiling = totalPixels > maxTilePixels;

        const tiles = [];
        if (needsTiling) {
          const maxSide = Math.floor(Math.sqrt(maxTilePixels) / pixelRatio);
          const cols = Math.ceil(W / maxSide);
          const rows = Math.ceil(H / maxSide);

          const tileW = Math.ceil(W / cols);
          const tileH = Math.ceil(H / rows);

          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const x = X + c * tileW;
              const y = Y + r * tileH;
              const w = Math.min(tileW, W - (c * tileW));
              const h = Math.min(tileH, H - (r * tileH));
              
              tiles.push({
                x,
                y,
                width: w,
                height: h,
                col: c,
                row: r
              });
            }
          }
        } else {
          tiles.push({
            x: X,
            y: Y,
            width: W,
            height: H,
            col: 0,
            row: 0
          });
        }

        return {
          logicalWidth: W,
          logicalHeight: H,
          originX: X,
          originY: Y,
          needsTiling,
          tiles
        };
      },

      /**
       * Where everything really is on the rendered slide (used by the MCP lint tool, through the platform's /internal/slides/measure). The
       * measuring itself is shared with the editor's lint button: features/sketch/lint/measureSlide.js.
       */
      measureSlide: async () => {
        const slide = stateRef.current.activeSlide;
        return measureSlideOnStage(stageRef.current, slide?.sceneGraph?.nodes || {}, { width: slide?.width, height: slide?.height });
      },

      /**
       * The drawn stage as Konva JSON (what `stage.toJSON()` gives). Diagnostic: the lean renderer's translator is checked against this
       * (see LEAN_EXPORT_PLAN.md), so the editor stays the reference for what a slide looks like.
       */
      getStageJson: async () => (stageRef.current ? JSON.parse(stageRef.current.toJSON()) : null),

      captureTile: async ({ x, y, width, height, pixelRatio = 1, mimeType = 'image/png', quality = 1, grayscale }) => {
        if (!stageRef.current) {
          throw new Error('Stage not ready in captureTile. Did the component unmount?');
        }

        const bg = stageRef.current.findOne('.canvas-background') || stageRef.current.findOne('Rect');
        const W = bg ? bg.width() : (stateRef.current.activeSlide?.width || stageRef.current.width());
        const H = bg ? bg.height() : (stateRef.current.activeSlide?.height || stageRef.current.height());

        const prevW = stageRef.current.width();
        const prevH = stageRef.current.height();
        const px = stageRef.current.x(), py = stageRef.current.y();
        const sx = stageRef.current.scaleX(), sy = stageRef.current.scaleY();

        stageRef.current.width(W);
        stageRef.current.height(H);
        stageRef.current.x(0); 
        stageRef.current.y(0); 
        stageRef.current.scaleX(1); 
        stageRef.current.scaleY(1);
        stageRef.current.draw();

        let dataUrl;
        try {
          dataUrl = stageRef.current.toDataURL({
            mimeType: mimeType || 'image/png',
            quality: quality || 1,
            x,
            y,
            width,
            height,
            pixelRatio
          });
        } catch (err) {
          stageRef.current.width(prevW);
          stageRef.current.height(prevH);
          stageRef.current.x(px);
          stageRef.current.y(py);
          stageRef.current.scaleX(sx);
          stageRef.current.scaleY(sy);
          stageRef.current.draw();
          throw err;
        }

        if (!dataUrl || dataUrl === 'data:,' || dataUrl.length < 100) {
          stageRef.current.width(prevW);
          stageRef.current.height(prevH);
          stageRef.current.x(px);
          stageRef.current.y(py);
          stageRef.current.scaleX(sx);
          stageRef.current.scaleY(sy);
          stageRef.current.draw();
          throw new Error(`Tile capture failed: browser returned empty dataUrl (tile ${Math.round(width * pixelRatio)}×${Math.round(height * pixelRatio)} may exceed limits or canvas is tainted)`);
        }
        
        if (grayscale) {
          try {
            dataUrl = await toGrayscale(dataUrl, mimeType, quality);
          } catch (err) {
            console.error('[ExportRenderer] Grayscale conversion failed', err);
          }
        }

        stageRef.current.width(prevW);
        stageRef.current.height(prevH);
        stageRef.current.x(px);
        stageRef.current.y(py);
        stageRef.current.scaleX(sx);
        stageRef.current.scaleY(sy);
        stageRef.current.draw();

        const bgX = bg ? bg.x() : 0;
        const bgY = bg ? bg.y() : 0;

        console.log(`[ExportRenderer] Tile capture complete: ${Math.round(width * pixelRatio)}×${Math.round(height * pixelRatio)} px (at logical x=${x}, y=${y})`);
        return {
          logicalX: x - bgX,
          logicalY: y - bgY,
          logicalWidth: width,
          logicalHeight: height,
          width: Math.round(width * pixelRatio),
          height: Math.round(height * pixelRatio),
          dataUrl
        };
      },

      capturePng: async ({ pixelRatio, grayscale }) => {
        if (!stageRef.current) {
           throw new Error('Stage not ready in capturePng. Did the component unmount?');
        }
        
        const bg = stageRef.current.findOne('.canvas-background') || stageRef.current.findOne('Rect');
        const W = bg ? bg.width() : (stateRef.current.activeSlide?.width || stageRef.current.width());
        const H = bg ? bg.height() : (stateRef.current.activeSlide?.height || stageRef.current.height());
        const X = bg ? bg.x() : 0;
        const Y = bg ? bg.y() : 0;

        const effectiveRatio = pixelRatio || 1;

        const prevW = stageRef.current.width();
        const prevH = stageRef.current.height();
        const px = stageRef.current.x(), py = stageRef.current.y();
        const sx = stageRef.current.scaleX(), sy = stageRef.current.scaleY();

        stageRef.current.width(W);
        stageRef.current.height(H);
        stageRef.current.x(0); 
        stageRef.current.y(0); 
        stageRef.current.scaleX(1); 
        stageRef.current.scaleY(1);
        stageRef.current.draw();

        // Debug logging for empty PDF issue
        try {
          const children = stageRef.current.find('Node');
          const types = children.map(n => n.className()).reduce((acc, type) => {
             acc[type] = (acc[type] || 0) + 1;
             return acc;
          }, {});
          console.log(`[ExportRenderer] Stage nodes: ${children.length}, types: ${JSON.stringify(types)}`);
          console.log(`[ExportRenderer] Canvas Mode passed to CanvasArea: ${stateRef.current.activeSlide?.mode}`);
        } catch(e) {
          console.error('[ExportRenderer] Debug log failed', e);
        }

        let dataUrl;
        try {
          dataUrl = stageRef.current.toDataURL({
            mimeType: 'image/png',
            quality: 1,
            x: X,
            y: Y,
            width: W,
            height: H,
            pixelRatio: effectiveRatio
          });
        } finally {
          stageRef.current.width(prevW);
          stageRef.current.height(prevH);
          stageRef.current.x(px);
          stageRef.current.y(py);
          stageRef.current.scaleX(sx);
          stageRef.current.scaleY(sy);
          stageRef.current.draw();
        }

        if (!dataUrl || dataUrl === 'data:,' || dataUrl.length < 100) {
          throw new Error(`PNG capture failed: browser returned empty dataUrl (canvas ${Math.round(W * effectiveRatio)}×${Math.round(H * effectiveRatio)} may exceed limits)`);
        }
        
        if (grayscale) {
          dataUrl = await toGrayscale(dataUrl);
        }

        console.log(`[ExportRenderer] PNG capture complete: ${Math.round(W * effectiveRatio)}×${Math.round(H * effectiveRatio)} px (ratio ${effectiveRatio.toFixed(3)})`);
        return {
          title: stateRef.current.activeSlide?.title || 'Slide',
          logicalWidth: W,
          logicalHeight: H,
          width: Math.round(W * effectiveRatio),
          height: Math.round(H * effectiveRatio),
          dataUrl
        };
      },

      captureJpeg: async ({ pixelRatio, quality = 0.92, grayscale }) => {
        if (!stageRef.current) {
           throw new Error('Stage not ready in captureJpeg. Did the component unmount?');
        }
        
        const bg = stageRef.current.findOne('.canvas-background') || stageRef.current.findOne('Rect');
        const W = bg ? bg.width() : (stateRef.current.activeSlide?.width || stageRef.current.width());
        const H = bg ? bg.height() : (stateRef.current.activeSlide?.height || stageRef.current.height());
        const X = bg ? bg.x() : 0;
        const Y = bg ? bg.y() : 0;

        const effectiveRatio = pixelRatio || 1;

        const prevW = stageRef.current.width();
        const prevH = stageRef.current.height();
        const px = stageRef.current.x(), py = stageRef.current.y();
        const sx = stageRef.current.scaleX(), sy = stageRef.current.scaleY();

        stageRef.current.width(W);
        stageRef.current.height(H);
        stageRef.current.x(0); 
        stageRef.current.y(0); 
        stageRef.current.scaleX(1); 
        stageRef.current.scaleY(1);
        stageRef.current.draw();

        let dataUrl;
        try {
          dataUrl = stageRef.current.toDataURL({
            mimeType: 'image/jpeg',
            quality: quality || 0.92,
            x: X,
            y: Y,
            width: W,
            height: H,
            pixelRatio: effectiveRatio
          });
        } finally {
          stageRef.current.width(prevW);
          stageRef.current.height(prevH);
          stageRef.current.x(px);
          stageRef.current.y(py);
          stageRef.current.scaleX(sx);
          stageRef.current.scaleY(sy);
          stageRef.current.draw();
        }

        if (!dataUrl || dataUrl === 'data:,' || dataUrl.length < 100) {
          throw new Error(`JPEG capture failed: browser returned empty dataUrl (canvas ${Math.round(W * effectiveRatio)}×${Math.round(H * effectiveRatio)} may exceed limits)`);
        }
        
        if (grayscale) {
          dataUrl = await toGrayscale(dataUrl, 'image/jpeg', quality || 0.92);
        }

        console.log(`[ExportRenderer] JPEG capture complete: ${Math.round(W * effectiveRatio)}×${Math.round(H * effectiveRatio)} px (ratio ${effectiveRatio.toFixed(3)})`);
        return {
          title: stateRef.current.activeSlide?.title || 'Slide',
          logicalWidth: W,
          logicalHeight: H,
          width: Math.round(W * effectiveRatio),
          height: Math.round(H * effectiveRatio),
          dataUrl
        };
      },

      capturePptxSlide: async ({ grayscale, pixelRatio }) => {
        if (!stageRef.current) {
           throw new Error('Stage not ready in capturePptxSlide.');
        }

        const stage = stageRef.current;
        const bg = stage.findOne('Rect');
        const W = bg ? bg.width() : stage.width();
        const H = bg ? bg.height() : stage.height();

        // PowerPoint rejects pages larger than 56in (5376px @96dpi). Positions are computed as
        // (px / slideW) * EMU_W, so capping the page size scales the content down with it.
        const MAX_PAGE_PX = 5376;
        const fit = Math.min(1, MAX_PAGE_PX / Math.max(W, H));
        const EMU_W = Math.round(((W * fit) / 96) * 914400);
        const EMU_H = Math.round(((H * fit) / 96) * 914400);

        const stageJson = JSON.parse(stage.toJSON());
        const title = stateRef.current.activeSlide?.title || 'Slide';

        // This page draws the slide centred inside a larger stage (stage.x/y != 0), but every PPTX
        // coordinate must be relative to the slide's own top-left corner. Shifting the stage so the
        // slide sits at the origin makes all the exporter's absolute positions slide-relative;
        // it is put back afterwards so the page itself is unchanged.
        const origin = bg ? bg.getClientRect({ skipTransform: false }) : { x: 0, y: 0 };
        const prevX = stage.x();
        const prevY = stage.y();
        stage.position({ x: prevX - origin.x, y: prevY - origin.y });

        try {
          const { xml, mediaFiles } = await generateEditableSlideXml(
            stageJson,
            W,
            H,
            title,
            stage,
            EMU_W,
            EMU_H,
            grayscale,
            pixelRatio
          );

          return { xml, mediaFiles, emuW: EMU_W, emuH: EMU_H };
        } finally {
          stage.position({ x: prevX, y: prevY });
        }
      }
    };
  }, []); // Run only once!

  if (!activeSlide) {
    return <div style={{ width: '100vw', height: '100vh', background: '#e5e7eb' }} />;
  }

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <Canvas
        activeSlide={activeSlide}
        mode={activeSlide.mode}
        stageRef={stageRef}
        isExporting={true}
        // Mock required handlers to prevent crashes
        setSceneGraph={() => {}}
        setColour={() => {}}
        setDimensions={() => {}}
        setFigurePositionsOnAllSlides={() => {}}
        onAddSection={() => {}}
        onInsertSection={() => {}}
        onResizeLayout={() => {}}
        onInsertContent={() => {}}
        onResizeContentLayout={() => {}}
        onAttachCaption={() => {}}
        onSetBackgroundImage={() => {}}
        onRegisterCapture={() => {}}
        onSelectionChange={() => {}}
      />
    </div>
  );
};
