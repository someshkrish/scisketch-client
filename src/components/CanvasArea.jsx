import React, { useState, useEffect, useRef } from "react";
import { Stage, Layer, Rect, Circle, Text } from "react-konva";
import initialShapes from "./shapes.json";

// Add imports for the overlay UI components
import TopNav from "./TopBar";
import { SlidesInfo } from "./SlidesInfo";
import SideBar from "./SideBar";
import SlidesPanel from "./SlidesPanel";
import ZoomSlider from "./ZoomSlider";
import { CanvasSettings } from "./CanvasSettings";

const CanvasArea = ({ zoom, setZoom, onColorChange }) => {
  const stageRef = useRef();
  const containerRef = useRef();
  const pointerRef = useRef({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
  const skipZoomEffectRef = useRef(false);

  // zoom limits (scale values, where 1 === 100%)
  const MIN_SCALE = 0.1; // 10%
  const MAX_SCALE = 10; // 1000%

  // base canvas content size (used to decide when the canvas content is smaller than the container)
  const CONTENT_BASE_WIDTH = 960;
  const CONTENT_BASE_HEIGHT = 672;

  // keep the current scale inside state so zoom/pan calculations are consistent
  const initialScale = zoom / 100;
  // compute initial position centered for the initial scale
  const initialX = window.innerWidth / 2 - (window.innerWidth / 2) * initialScale;
  const initialY = window.innerHeight / 2 - (window.innerHeight / 2) * initialScale;

  const [stagePosition, setStagePosition] = useState({
    x: initialX,
    y: initialY,
    scale: initialScale,
  });

  // Clamp function: keeps stagePosition within allowed bounds depending on scale.
  // At MIN_SCALE movement is locked (content centered). As scale increases the
  // allowed pan envelope grows proportionally up to 2x viewport.
  const clampStagePosition = (pos) => {
    const container = containerRef.current;
    const cw = container ? container.clientWidth : window.innerWidth;
    const ch = container ? container.clientHeight : window.innerHeight;

    const scale = pos.scale || 1;

    // Content size on screen
    const contentW = CONTENT_BASE_WIDTH * scale;
    const contentH = CONTENT_BASE_HEIGHT * scale;

    // Center of viewport
    const cx = cw / 2;
    const cy = ch / 2;

    // Compute the screen offset of the content center relative to stage.x
    // When stage.x is such that content is centered, the content center on screen is cx.
    // The expression below converts a desired content center into corresponding stage.x.
    const contentCenterOffsetX = ((cw - CONTENT_BASE_WIDTH) / 2) * scale + contentW / 2;
    const contentCenterOffsetY = ((ch - CONTENT_BASE_HEIGHT) / 2) * scale + contentH / 2;

    // Allowed extra envelope around the viewport center. At MIN_SCALE = 0 => extra=0.
    // At scale = 1 => extra = viewport dimension (so envelope becomes 2x viewport as requested).
    const extraX = Math.max(0, ((scale - MIN_SCALE) / (1 - MIN_SCALE)) * cw);
    const extraY = Math.max(0, ((scale - MIN_SCALE) / (1 - MIN_SCALE)) * ch);

    const minContentCenterX = cx - extraX;
    const maxContentCenterX = cx + extraX;

    const minContentCenterY = cy - extraY;
    const maxContentCenterY = cy + extraY;

    const minStageX = minContentCenterX - contentCenterOffsetX;
    const maxStageX = maxContentCenterX - contentCenterOffsetX;

    const minStageY = minContentCenterY - contentCenterOffsetY;
    const maxStageY = maxContentCenterY - contentCenterOffsetY;

    // If the min/max collapse (e.g., at MIN_SCALE extraX=0) this centers the content.
    const clampedX = Math.min(Math.max(pos.x, minStageX), maxStageX);
    const clampedY = Math.min(Math.max(pos.y, minStageY), maxStageY);

    return { x: clampedX, y: clampedY, scale };
  };

  // API to set zoom centered at the current pointer position (pointerRef)
  const setZoomAtPointer = (newZoomPercent) => {
    const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, newZoomPercent / 100));
    setZoom(Math.round(newScale * 100));
    // setStagePosition((prev) => {
    //   const oldScale = prev.scale || 1;
    //   const pointer = pointerRef.current || { x: window.innerWidth / 2, y: window.innerHeight / 2 };

    //   const stagePointX = (pointer.x - prev.x) / oldScale;
    //   const stagePointY = (pointer.y - prev.y) / oldScale;

    //   const newX = pointer.x - stagePointX * newScale;
    //   const newY = pointer.y - stagePointY * newScale;

    //   // sync external zoom prop
    //   setZoom(Math.round(newScale * 100));

    //   return clampStagePosition({ x: newX, y: newY, scale: newScale });
    // });
  };

  // Keep pointer coordinates updated (relative to container) so slider-driven zoom can use mouse location
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handlePointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      pointerRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    // initialize to center
    pointerRef.current = { x: container.clientWidth / 2, y: container.clientHeight / 2 };

    // Attach to window so pointer position updates even when pointer is over overlay elements
    window.addEventListener("pointermove", handlePointerMove);
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, []);

  // When `zoom` changes we compute a new scale and update position so that the
  // point at the last known pointer location stays stationary (no jump). Formula:
  // newPos = pointer - (pointer - oldPos) * (newScale / oldScale)
  useEffect(() => {
    // If this zoom change originated from the ctrl+wheel handler which already
    // updated stagePosition directly, skip recomputing to avoid jitter.
    if (skipZoomEffectRef.current) {
      skipZoomEffectRef.current = false;
      return;
    }

    const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, zoom / 100));

    setStagePosition((prev) => {
      const oldScale = prev.scale || 1;

      // prefer pointer position if available; otherwise fall back to center
      const pointer = pointerRef.current || { x: window.innerWidth / 2, y: window.innerHeight / 2 };

      const newX = pointer.x - (pointer.x - prev.x) * (newScale / oldScale);
      const newY = pointer.y - (pointer.y - prev.y) * (newScale / oldScale);

      return clampStagePosition({ x: newX, y: newY, scale: newScale });
    });
  }, [zoom]);

  // --- Panning + ctrl-wheel Zoom Logic using Wheel Event ---
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e) => {
      // Zoom with Ctrl/Cmd + Wheel: perform pointer-centered zoom here and update external zoom state
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();

        // compute pointer relative to container
        const rect = container.getBoundingClientRect();
        const pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };

        // set pointerRef so the zoom effect (if fired) has accurate pointer coordinates
        pointerRef.current = pointer;

        setStagePosition((prev) => {
          const oldScale = prev.scale || 1;

          // choose multiplicative zoom factor per wheel notch
          const ZOOM_FACTOR = 1.1;
          const delta = e.deltaY > 0 ? -1 : 1; // -1 = zoom out, +1 = zoom in
          const rawNewScale = delta > 0 ? oldScale * ZOOM_FACTOR : oldScale / ZOOM_FACTOR;
          const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, rawNewScale));

          // compute stage point under pointer and derive new position so the stage point stays under cursor
          const stagePointX = (pointer.x - prev.x) / oldScale;
          const stagePointY = (pointer.y - prev.y) / oldScale;

          const newX = pointer.x - stagePointX * newScale;
          const newY = pointer.y - stagePointY * newScale;

          // sync external zoom prop (percentage)
          const newZoomPercent = Math.round(newScale * 100);

          // we've already computed and applied the new stagePosition here; to avoid
          // the zoom useEffect running again and doing the same calculation (which
          // can cause jitter), set the skip flag so the zoom effect ignores the
          // next zoom prop change.
          skipZoomEffectRef.current = true;

          // update external zoom percent
          setZoom(newZoomPercent);

          return clampStagePosition({ x: newX, y: newY, scale: newScale });
         });

        return;
      }

      // Treat wheel as a pan. Always allow panning so user can scroll the canvas in any direction
      // even when zoomed out. We moderate the pan speed so movement stays comfortable at low scales.
      // e.preventDefault();
      //
      // // Use the current scale from state to convert wheel deltas into stage movement; apply a multiplier to moderate sensitivity.
      // const PAN_MULTIPLIER = 1; // tweak to taste (lower = slower panning)
      // const panSpeed = Math.min(50, (PAN_MULTIPLIER / (stagePosition.scale || 1)));
      //
      // setStagePosition((prev) => {
      //   const deltaX = e.deltaX * panSpeed;
      //   const deltaY = e.deltaY * panSpeed;
      //
      //   return {
      //     ...prev,
      //     x: prev.x - deltaX,
      //     y: prev.y - deltaY,
      //   };
      // });

      // Always pan the canvas with wheel (so user can scroll the canvas in any direction
      // even when zoomed all the way out). We prevent default to stop page scrolling.
      e.preventDefault();

      // Use the current scale from state to convert wheel deltas into stage movement; apply a multiplier to moderate sensitivity.
      const PAN_MULTIPLIER = 1; // tweak to taste (lower = slower panning)
      const currentScale = stagePosition.scale || 1;
      const panSpeed = Math.min(50, PAN_MULTIPLIER / currentScale);

      setStagePosition((prev) => {
        const deltaX = e.deltaX * panSpeed;
        const deltaY = e.deltaY * panSpeed;

        return clampStagePosition({ x: prev.x - deltaX, y: prev.y - deltaY, scale: prev.scale });
      });
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, [stagePosition.scale, setZoom]);

  // --- Pointer drag panning (click-and-drag on canvas background) ---
  // useEffect(() => {
  //   const container = containerRef.current;
  //   if (!container) return;

  //   let dragging = false;
  //   let last = { x: 0, y: 0 };

  //   const onPointerDown = (e) => {
  //     // Only start drag if the pointer target is the Konva stage's container (the canvas area),
  //     // this prevents conflicts when clicking overlay UI or shapes.
  //     const stageContainer = stageRef.current && stageRef.current.container && stageRef.current.container();
  //     if (e.button !== 0 || !stageContainer) return;
  //     if (e.target !== stageContainer) return;

  //     dragging = true;
  //     last = { x: e.clientX, y: e.clientY };
  //     // capture pointer so we still receive pointermove/pointerup
  //     e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
  //     container.style.cursor = 'grabbing';
  //   };

  //   const onPointerMove = (e) => {
  //     if (!dragging) return;
  //     const dx = e.clientX - last.x;
  //     const dy = e.clientY - last.y;
  //     last = { x: e.clientX, y: e.clientY };

  //     // Update stage position by the same screen delta (movement of pointer moves content)
  //     setStagePosition((prev) => clampStagePosition({ x: prev.x + dx, y: prev.y + dy, scale: prev.scale }));
  //   };

  //   const onPointerUp = (e) => {
  //     if (!dragging) return;
  //     dragging = false;
  //     try { e.target.releasePointerCapture && e.target.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  //     container.style.cursor = '';
  //   };

  //   // Attach to window so drags survive leaving the container
  //   container.addEventListener('pointerdown', onPointerDown);
  //   window.addEventListener('pointermove', onPointerMove);
  //   window.addEventListener('pointerup', onPointerUp);

  //   return () => {
  //     container.removeEventListener('pointerdown', onPointerDown);
  //     window.removeEventListener('pointermove', onPointerMove);
  //     window.removeEventListener('pointerup', onPointerUp);
  //   };
  // }, []);

  // Load shapes
  const [shapes, setShapes] = useState(() => {
    const saved = localStorage.getItem("canvasShapes");
    return saved ? JSON.parse(saved) : initialShapes.shapes;
  });

  useEffect(() => {
    localStorage.setItem("canvasShapes", JSON.stringify(shapes));
  }, [shapes]);

  const handleDragEnd = (e, id) => {
    const { x, y } = e.target.position();
    setShapes((prev) =>
        prev.map((shape) => (shape.id === id ? { ...shape, x, y } : shape))
    );
  };

  const handleTransform = (e, id) => {
    const node = e.target;
    setShapes((prev) =>
        prev.map((shape) =>
            shape.id === id
                ? {
                  ...shape,
                  x: node.x(),
                  y: node.y(),
                  rotation: node.rotation(),
                  scaleX: node.scaleX(),
                  scaleY: node.scaleY(),
                }
                : shape
        )
    );
  };

  const renderShape = (shape) => {
    const commonProps = {
      key: shape.id,
      ...shape,
      draggable: true,
      onDragEnd: (e) => handleDragEnd(e, shape.id),
      onTransformEnd: (e) => handleTransform(e, shape.id),
    };

    switch (shape.type) {
      case "rect":
        return <Rect {...commonProps} />;
      case "circle":
        return <Circle {...commonProps} />;
      case "text":
        return <Text {...commonProps} />;
      default:
        return null;
    }
  };

  const stageWidth = window.innerWidth;
  const stageHeight = window.innerHeight;

  const offsetX = (stageWidth - CONTENT_BASE_WIDTH) / 2;
  const offsetY = (stageHeight - CONTENT_BASE_HEIGHT) / 2;

  // Use the stateful scale when rendering so Konva sees the same scale we use for calculations
  const scale = stagePosition.scale;

  return (
      <div
          className="flex-1 flex items-center justify-center h-screen"
          ref={containerRef}
          style={{ position: "relative", width: "100%", height: "100vh", zIndex: 0 }}
      >
        <Stage
            ref={stageRef}
            width={stageWidth}
            height={stageHeight}
            scaleX={scale}
            scaleY={scale}
            x={stagePosition.x}
            y={stagePosition.y}
            style={{ position: "absolute", left: 0, top: 0, zIndex: 1 }}
        >
          <Layer>
            <Rect
                x={offsetX}
                y={offsetY}
                width={CONTENT_BASE_WIDTH}
                height={CONTENT_BASE_HEIGHT}
                fill="white"
                cornerRadius={8}
            />
          </Layer>
          <Layer>{shapes.map((shape) => renderShape(shape))}</Layer>
        </Stage>
        {/* Overlay container: sits above the Stage. pointerEvents none on container so Stage can still receive some events; turn on pointerEvents on individual controls */}
        <div style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, zIndex: 50, pointerEvents: "none" }}>
          <div style={{ pointerEvents: "auto" }}>
            <TopNav />
          </div>

          <div style={{ pointerEvents: "auto" }}>
            <SlidesInfo />
          </div>

          <div style={{ pointerEvents: "auto" }}>
            <SideBar />
          </div>

          <div style={{ pointerEvents: "auto" }}>
            <SlidesPanel />
          </div>

          {/* CanvasSettings overlay (accepts optional onColorChange) */}
          <div style={{ pointerEvents: "auto" }}>
            <CanvasSettings onColorChange={onColorChange} />
          </div>

          <div style={{ position: "absolute", right: 0, bottom: 0, pointerEvents: "auto" }}>
            <ZoomSlider zoom={zoom} setZoom={setZoom} setZoomAtPointer={setZoomAtPointer} />
          </div>
        </div>
      </div>
  );
};

export default CanvasArea;
