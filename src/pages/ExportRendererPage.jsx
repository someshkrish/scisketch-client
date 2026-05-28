import React, { useState, useEffect, useRef } from 'react';
import Canvas from '@/features/sketch/components/Canvas';
import { generateEditableSlideXml } from '@/components/konva-to-pptx-editable';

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
        } else if (payload.sceneGraph?.nodes) {
          // Single active slide
          normalizedSlides = [normalizeSlide(payload, 'slide-0')];
        } else if (payload.nodes) {
          // Raw scene graph
          normalizedSlides = [normalizeSlide({ sceneGraph: payload }, 'slide-0')];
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
        
        // Find slide or default to poster-root if it's the only one available
        let slide = slideById[slideId];
        if (!slide && slideId === 'poster-root' && Object.keys(slideById).length === 1) {
          slide = Object.values(slideById)[0];
        }

        if (!slide) {
          throw new Error(`Slide ${slideId} not found. Available slides: ${Object.keys(slideById).join(', ')}`);
        }
        
        console.log(`[ExportRenderer] Rendering slide ${slide.id}`);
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
        
        // Wait for fonts, images, and Konva to finish rendering
        await new Promise((r) => setTimeout(r, 1000));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        console.log('[ExportRenderer] Stage ready');
      },
      capturePng: async ({ pixelRatio, grayscale }) => {
        if (!stageRef.current) {
           throw new Error('Stage not ready in capturePng. Did the component unmount?');
        }
        
        // Find actual drawing layer/background to get exact dimensions
        const bg = stageRef.current.findOne('Rect');
        const W = bg ? bg.width() : stageRef.current.width();
        const H = bg ? bg.height() : stageRef.current.height();
        const X = bg ? bg.x() : 0;
        const Y = bg ? bg.y() : 0;

        // Reset stage transform temporarily to get a clean, unscaled capture
        const px = stageRef.current.x(), py = stageRef.current.y();
        const sx = stageRef.current.scaleX(), sy = stageRef.current.scaleY();
        stageRef.current.x(0); 
        stageRef.current.y(0); 
        stageRef.current.scaleX(1); 
        stageRef.current.scaleY(1);
        
        stageRef.current.batchDraw();

        let dataUrl = stageRef.current.toDataURL({
          mimeType: 'image/png',
          quality: 1,
          x: X,
          y: Y,
          width: W,
          height: H,
          pixelRatio: pixelRatio || 1
        });
        
        if (grayscale) {
          dataUrl = await toGrayscale(dataUrl);
        }

        // Restore transform
        stageRef.current.x(px);
        stageRef.current.y(py);
        stageRef.current.scaleX(sx);
        stageRef.current.scaleY(sy);
        stageRef.current.batchDraw();

        console.log('[ExportRenderer] Capture complete');
        return {
          title: stateRef.current.activeSlide?.title || 'Slide',
          logicalWidth: W,
          logicalHeight: H,
          width: Math.round(W * (pixelRatio || 1)),
          height: Math.round(H * (pixelRatio || 1)),
          dataUrl
        };
      },

      captureJpeg: async ({ pixelRatio, quality = 0.92, grayscale }) => {
        if (!stageRef.current) {
           throw new Error('Stage not ready in captureJpeg. Did the component unmount?');
        }
        
        const bg = stageRef.current.findOne('Rect');
        const W = bg ? bg.width() : stageRef.current.width();
        const H = bg ? bg.height() : stageRef.current.height();
        const X = bg ? bg.x() : 0;
        const Y = bg ? bg.y() : 0;

        const px = stageRef.current.x(), py = stageRef.current.y();
        const sx = stageRef.current.scaleX(), sy = stageRef.current.scaleY();
        stageRef.current.x(0); 
        stageRef.current.y(0); 
        stageRef.current.scaleX(1); 
        stageRef.current.scaleY(1);
        
        stageRef.current.batchDraw();

        let dataUrl = stageRef.current.toDataURL({
          mimeType: 'image/jpeg',
          quality: quality || 0.92,
          x: X,
          y: Y,
          width: W,
          height: H,
          pixelRatio: pixelRatio || 1
        });
        
        if (grayscale) {
          dataUrl = await toGrayscale(dataUrl, 'image/jpeg', quality || 0.92);
        }

        stageRef.current.x(px);
        stageRef.current.y(py);
        stageRef.current.scaleX(sx);
        stageRef.current.scaleY(sy);
        stageRef.current.batchDraw();

        console.log('[ExportRenderer] JPEG Capture complete');
        return {
          title: stateRef.current.activeSlide?.title || 'Slide',
          logicalWidth: W,
          logicalHeight: H,
          width: Math.round(W * (pixelRatio || 1)),
          height: Math.round(H * (pixelRatio || 1)),
          dataUrl
        };
      },

      capturePptxSlide: async ({ grayscale }) => {
        if (!stageRef.current) {
           throw new Error('Stage not ready in capturePptxSlide.');
        }

        const stage = stageRef.current;
        const bg = stage.findOne('Rect');
        const W = bg ? bg.width() : stage.width();
        const H = bg ? bg.height() : stage.height();

        const EMU_W = Math.round((W / 96) * 914400);
        const EMU_H = Math.round((H / 96) * 914400);

        const stageJson = JSON.parse(stage.toJSON());
        const title = stateRef.current.activeSlide?.title || 'Slide';

        const { xml, mediaFiles } = await generateEditableSlideXml(
          stageJson,
          W,
          H,
          title,
          stage,
          EMU_W,
          EMU_H,
          grayscale
        );

        return { xml, mediaFiles };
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
