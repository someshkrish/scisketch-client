import { useState, useRef, useLayoutEffect, useEffect } from "react";
import { CanvasArea, ZoomSlider, CanvasSettings, ColourVisionFilters, COLOUR_VISION_MODES, colourVisionCssFilter } from "./canva";
import { useI18n } from "@/features/i18n";

export default function Canvas({
  sketchId = null,
  onRegisterImageImport,
  selectedBrush,
  onBrushComplete,
  mode = 'illustration',
  showRuler, 
  setShowRuler,
  activeSlide,
  setSceneGraph,
  setColour,
  setDimensions,
  setFigurePositionsOnAllSlides,
  onAddSection,
  onInsertSection,
  onResizeLayout,
  onInsertContent,
  onResizeContentLayout,
  onAttachCaption,
  onSetBackgroundImage,
  onRegisterCapture,
  onSelectionChange,
  onEditorPanelChange,
  onEditMasterChange,
  isPreviewing,
  setIsPreviewing,
  isAdjusting,
  stageRef,
  isExporting = false,
  adminMode = false,
  editIconFileId = null
}) {
  const MIN_SCALE = 0.1;
  const POSTER_INITIAL_ZOOM = 16;
  const { t } = useI18n();
  const [colourVision, setColourVision] = useState('off');
  const [gridSize, setGridSize] = useState(50);
  const [zoom, setZoom] = useState(mode === 'poster' ? POSTER_INITIAL_ZOOM : 100);
  const [showGrid, setShowGrid] = useState(false);
  const [showGuidelines, setShowGuidelines] = useState(true);
  const [enableSnapping, setEnableSnapping] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [snapToRuler, setSnapToRuler] = useState(true);
  const [snapToGuidelines, setSnapToGuidelines] = useState(true);
  const [stagePosition, setStagePosition] = useState({ x: 0, y: 0 });
  const [isCanvasSizeEditing, setIsCanvasSizeEditing] = useState(false);
  const [canvasSize, setCanvasSize] = useState({
      widthPx: activeSlide?.width || 960,
      heightPx: activeSlide?.height || 672,
      unit: mode === 'poster' ? "in" : "px",
      lockAspect: true
  });
  const [canvaSettingInputState, setCanvaSettingInputState] = useState({
      widthPx: activeSlide?.width || 960,
      heightPx: activeSlide?.height || 672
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

  // Flush canvas settings properties on slide change
  useEffect(() => {
    if (!activeSlide) return;
    const w = (typeof activeSlide.width  === 'number' && activeSlide.width  > 0) ? activeSlide.width  : canvasSize.widthPx;
    const h = (typeof activeSlide.height === 'number' && activeSlide.height > 0) ? activeSlide.height : canvasSize.heightPx;
    setCanvasSize(prev => ({
      ...prev,
      widthPx: w,
      heightPx: h,
    }));
    setCanvaSettingInputState({
      widthPx: w,
      heightPx: h
    });
  }, [activeSlide?.id, activeSlide?.width, activeSlide?.height]);

  const fitToScreen = () => {
    if (!viewport.w || !viewport.h) return;

    const padding = 70;
    const availableW = viewport.w - (padding * 2);
    const availableH = viewport.h - (padding * 2);
    
    const zoomX = (availableW / canvasSize.widthPx) * 100;
    const zoomY = (availableH / canvasSize.heightPx) * 100;
    const newZoom = Math.min(zoomX, zoomY, 1000); 
    
    setZoom(newZoom);
    
    const centerX = viewport.w / 2 - (canvasSize.widthPx * (newZoom/100)) / 2;
    const centerY = viewport.h / 2 - (canvasSize.heightPx * (newZoom/100)) / 2;
    setStagePosition({ x: centerX, y: centerY });
    
    pivotWorldRef.current = null;
  };

  // Colour-blind view: CSS filter on the Konva container only, so saved data and exports are untouched.
  // A MutationObserver re-applies it if the stage's container is remounted without a mode or slide change.
  useEffect(() => {
    const css = colourVisionCssFilter(colourVision);
    const apply = () => {
      const container = stageRef?.current?.container?.();
      if (container && container.style.filter !== css) container.style.filter = css;
    };
    apply();
    const root = containerRef.current;
    const observer = css && root ? new MutationObserver(apply) : null;
    if (observer) observer.observe(root, { childList: true, subtree: true });
    return () => {
      if (observer) observer.disconnect();
      const container = stageRef?.current?.container?.();
      if (container) container.style.filter = '';
    };
  }, [colourVision, stageRef, activeSlide?.id]);

  const activeCvdMode = COLOUR_VISION_MODES.find((m) => m.key === colourVision);

  // Open an illustration fitted to the screen instead of at 100%: once, as soon as the viewport is measured and the canvas size
  // has caught up with the slide. Posters keep their own initial zoom and exports must never move the camera.
  const hasAutoFitRef = useRef(false);
  useEffect(() => {
    if (hasAutoFitRef.current || isExporting || mode === 'poster' || !activeSlide?.id) return;
    if (!(viewport.w > 1) || !(viewport.h > 1)) return;
    const slideW = activeSlide.width > 0 ? activeSlide.width : canvasSize.widthPx;
    const slideH = activeSlide.height > 0 ? activeSlide.height : canvasSize.heightPx;
    if (canvasSize.widthPx !== slideW || canvasSize.heightPx !== slideH) return;
    hasAutoFitRef.current = true;
    fitToScreen();
  }, [activeSlide?.id, activeSlide?.width, activeSlide?.height, canvasSize.widthPx, canvasSize.heightPx, viewport.w, viewport.h, isExporting, mode]);

  return (
    <>
      <ColourVisionFilters />
      {/* Canvas Area */}
      <CanvasArea
        sketchId={sketchId}
        onRegisterImageImport={onRegisterImageImport}
        selectedBrush={selectedBrush}
        onBrushComplete={onBrushComplete}
        mode={mode}
        isPreviewing={isPreviewing}
        isAdjusting={isAdjusting}
        onRegisterCapture={onRegisterCapture}
        setSceneGraph={setSceneGraph}
        viewport={viewport}
        viewportOffsetRef={viewportOffsetRef}
        zoom={zoom}
        canvaColour={activeSlide?.colour}
        activeSlide={activeSlide}
        onAddSection={onAddSection}
        onInsertSection={onInsertSection}
        onResizeLayout={onResizeLayout}
        onInsertContent={onInsertContent}
        onResizeContentLayout={onResizeContentLayout}
        onAttachCaption={onAttachCaption}
        onSelectionChange={onSelectionChange}
        onEditorPanelChange={onEditorPanelChange}
        onEditMasterChange={onEditMasterChange}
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
        stageRef={stageRef}
        isExporting={isExporting}
        adminMode={adminMode}
        editIconFileId={editIconFileId}
      />
      {/* Zoom Slider */}
      {!isCanvasSizeEditing && !isExporting && (
        <ZoomSlider
          mode={mode}
          zoom={zoom}
          setZoom={setZoom}
          resetZoom={fitToScreen}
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
          colourVision={colourVision}
          setColourVision={setColourVision}
        />
      )}
      {activeCvdMode && !isExporting && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-white border border-gray-200 rounded-lg shadow-md px-3 py-1.5 text-xs text-gray-700 max-w-lg">
          <span>
            {activeCvdMode.kind === 'correct'
              ? t('colourVision.badgeCorrect', { mode: t(activeCvdMode.deficiencyLabelKey) })
              : t('colourVision.badge', { mode: t(activeCvdMode.labelKey) })}
          </span>
          <button type="button" onClick={() => setColourVision('off')} className="shrink-0 font-semibold text-blue-600 hover:underline">
            {t('colourVision.turnOff')}
          </button>
        </div>
      )}
      {/* Canvas Settings */}
      {!isExporting && (
        <CanvasSettings
          mode={mode}
          canvasSize={canvasSize} 
          setCanvasSize={setCanvasSize}
          isCanvasSizeEditing={isCanvasSizeEditing}
          setIsCanvasSizeEditing={setIsCanvasSizeEditing} 
          canvaSettingInputState={canvaSettingInputState}
          setDimensions={setDimensions}
          activeSlide={activeSlide}
          setColour={setColour}
          setBackgroundImage={onSetBackgroundImage}
          setIsPreviewing={setIsPreviewing}
        />
      )}
    </>
  );
}
