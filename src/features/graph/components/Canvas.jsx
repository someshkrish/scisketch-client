import { useState, useRef, useLayoutEffect, useEffect } from "react";
import CanvasArea from "@/features/sketch/components/canva/CanvasArea";
import ZoomSlider from "@/features/sketch/components/canva/ZoomSlider";
import { CanvasSettings } from "@/features/sketch/components/canva/CanvasSettings";

export default function Canvas({
  showRuler, 
  setShowRuler,
  activeSlide,
  setSceneGraph,
  setColour,
  setDimensions,
  setFigurePositionsOnAllSlides,
  stageRef,          // ← ADD: received from CanvaSlide → IllustrationPage
}) {
  const MIN_SCALE = 0.1;
  const [gridSize, setGridSize] = useState(50);
  const [zoom, setZoom] = useState(100);
  const [showGrid, setShowGrid] = useState(false);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [enableSnapping, setEnableSnapping] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [snapToRuler, setSnapToRuler] = useState(true);
  const [snapToGuidelines, setSnapToGuidelines] = useState(true);
  const [stagePosition, setStagePosition] = useState({ x: 0, y: 0 });
  const [isCanvasSizeEditing, setIsCanvasSizeEditing] = useState(false);
  const [canvasSize, setCanvasSize] = useState({
      widthPx: activeSlide.width,
      heightPx: activeSlide.height,
      unit: "px",
      lockAspect: true
  });
  const [canvaSettingInputState, setCanvaSettingInputState] = useState({
      widthPx: activeSlide.width,
      heightPx: activeSlide.height
  });
  const [viewport, setViewport] = useState({ w: 1, h: 1 });

  const viewportOffsetRef = useRef({ offsetX: 0, offsetY: 0 });
  const containerRef = useRef(null);
  const scaleRef = useRef(1);
  const pivotWorldRef = useRef(null);

  const resize = () => {
      setViewport({
        w: containerRef.current?.clientWidth,
        h: containerRef.current?.clientHeight
      });
      viewportOffsetRef.current = {
        offsetX: ((containerRef.current?.clientWidth - (canvasSize.widthPx * MIN_SCALE)) / 2) * 10,
        offsetY: ((containerRef.current?.clientHeight - (canvasSize.heightPx * MIN_SCALE)) / 2) * 10
      }
    };

   useEffect(() => {
    resize();
   }, [canvasSize]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    setCanvasSize({
      widthPx: activeSlide.width,
      heightPx: activeSlide.height,
      unit: canvasSize.unit || "px",
      lockAspect: true
    });
    setCanvaSettingInputState({
      widthPx: activeSlide.width,
      heightPx: activeSlide.height
    });
  }, [activeSlide.id, activeSlide.width, activeSlide.height]);

  const resetZoom = () => {
    if(zoom == 100) {
      setStagePosition({
        x: viewport.w / 2 - (canvasSize.widthPx / 2) * (zoom/100),
        y: viewport.h / 2 - (canvasSize.heightPx / 2) * (zoom/100)
      })
    } else {
      setZoom(100);
    }
    pivotWorldRef.current = null;
  };

  return (
    <>
      <CanvasArea
        setSceneGraph={setSceneGraph}
        viewport={viewport}
        viewportOffsetRef={viewportOffsetRef}
        zoom={zoom}
        canvaColour={activeSlide.colour}
        activeSlide={activeSlide}
        setDimensions={setDimensions}
        setZoom={setZoom}
        containerRef={containerRef}
        scaleRef={scaleRef}
        pivotWorldRef={pivotWorldRef}
        showGrid={showGrid}
        showRuler={showRuler}
        setShowRuler={setShowRuler}
        showGuidelines={showGuidelines}
        gridSize={gridSize}
        enableSnapping={enableSnapping}
        snapToGrid={snapToGrid}
        snapToRuler={snapToRuler}
        snapToGuidelines={snapToGuidelines}
        setCanvasSize={setCanvasSize}
        canvasSize={canvasSize}
        isCanvasSizeEditing={isCanvasSizeEditing}
        setStagePosition={setStagePosition}
        stagePosition={stagePosition}
        setCanvaSettingInputState={setCanvaSettingInputState}
        setFigurePositionsOnAllSlides={setFigurePositionsOnAllSlides}
        stageRef={stageRef}    // ← ADD: forward to CanvasArea
      />
      {!isCanvasSizeEditing && (
        <ZoomSlider
          zoom={zoom}
          setZoom={setZoom}
          resetZoom={resetZoom}
          setShowGrid={setShowGrid}
          setShowRuler={setShowRuler}
          setShowGuidelines={setShowGuidelines}
          showGrid={showGrid}
          showRuler={showRuler}
          showGuidelines={showGuidelines}
          gridSize={gridSize}
          setGridSize={setGridSize}
          enableSnapping={enableSnapping}
          setEnableSnapping={setEnableSnapping}
          snapToGrid={snapToGrid}
          setSnapToGrid={setSnapToGrid}
          snapToRuler={snapToRuler}
          setSnapToRuler={setSnapToRuler}
          snapToGuidelines={snapToGuidelines}
          setSnapToGuidelines={setSnapToGuidelines}
        />
      )}
      <CanvasSettings
        canvasSize={canvasSize}
        setCanvasSize={setCanvasSize}
        isCanvasSizeEditing={isCanvasSizeEditing}
        setIsCanvasSizeEditing={setIsCanvasSizeEditing}
        canvaSettingInputState={canvaSettingInputState}
        setDimensions={setDimensions}
        activeSlide={activeSlide}
        setColour={setColour}
      />
    </>
  );
}