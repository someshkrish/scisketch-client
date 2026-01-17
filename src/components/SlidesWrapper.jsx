import { useEffect, useState } from "react";
import SlidesInfo from "./SlidesInfo";
import SlidesPanel from "./SlidesPanel";
import CanvaAndZoom from "./CanvaAndZoom";
import initialFigure from "./shapes.json";

const LS_KEY = "slidesState";

// ---------- helpers ----------
const createInitialSlide = (id = 1) => ({
  id,
  title: `Slide ${id}`,
  figure: JSON.parse(JSON.stringify(initialFigure)),
});

// Split initial figure layers into multiple slides
const createSlidesFromInitialFigure = () => {
  if (!initialFigure?.layers || initialFigure.layers.length === 0) {
    return [createInitialSlide(1)];
  }

  return initialFigure.layers.map((layer, index) => {
    const slideFigure = {
      ...initialFigure,
      layers: [
        {
          ...layer,
          id: `slide-${index + 1}-layer`
        }
      ]
    };

    return {
      id: index + 1,
      title: `Slide ${index + 1}`,
      figure: JSON.parse(JSON.stringify(slideFigure))
    };
  });
};

const loadFromLocalStorage = () => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.slides) || !parsed.slides.length) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
};
// --------------------------------

export function SlidesWrapper({showRuler, setShowRuler, canvasSize, setCanvasSize, isCanvasSizeEditing, setCanvaSettingInputState}) {
  const savedState = loadFromLocalStorage();

  const [slides, setSlides] = useState(
    savedState?.slides ?? createSlidesFromInitialFigure()
  );

  const [selectedSlideId, setSelectedSlideId] = useState(
    savedState?.selectedSlideId ??
      (savedState?.slides?.[0]?.id ?? 1)
  );

  // Persist to localStorage
  useEffect(() => {
    localStorage.setItem(
      LS_KEY,
      JSON.stringify({ slides, selectedSlideId })
    );
  }, [slides, selectedSlideId]);

  /**
   * ✅ FIXED: addSlide
   * - Compute nextId once
   * - Update slides and selectedSlideId in sync
   */
  const addSlide = () => {
    setSlides((prev) => {
      const nextId = prev.length + 1;
      setSelectedSlideId(nextId);
      return [...prev, createInitialSlide(nextId)];
    });
  };

  /**
   * ✅ SAFE selection fallback
   */
  const selectedSlide =
    slides.find((s) => s.id === selectedSlideId) ?? slides[0];

  /**
   * Canvas setter (unchanged behavior)
   */
  const handleSetFigureForSelected = (newFigOrUpdater) => {
    setSlides((prevSlides) =>
      prevSlides.map((s) => {
        if (s.id !== selectedSlideId) return s;

        const nextFigure =
          typeof newFigOrUpdater === "function"
            ? newFigOrUpdater(s.figure)
            : newFigOrUpdater;

        return nextFigure ? { ...s, figure: nextFigure } : s;
      })
    );
  };

  return (
    <>
      <SlidesInfo
        current={selectedSlideId}
        total={slides.length}
        onAdd={addSlide}
        showRuler={showRuler}
      />

      <SlidesPanel
        slides={slides}
        activeSlideId={selectedSlideId}
        onAdd={addSlide}
        onSelect={setSelectedSlideId}
      />

      <CanvaAndZoom
        figure={selectedSlide?.figure}
        setFigure={handleSetFigureForSelected}
        showRuler={showRuler}
        setShowRuler={setShowRuler}
        canvasSize={canvasSize}
        setCanvasSize={setCanvasSize}
        isCanvasSizeEditing={isCanvasSizeEditing}
        setCanvaSettingInputState={setCanvaSettingInputState}
      />
    </>
  );
}

export default SlidesWrapper;