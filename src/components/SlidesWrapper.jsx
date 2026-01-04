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

export function SlidesWrapper() {
  const savedState = loadFromLocalStorage();

  const [slides, setSlides] = useState(
    savedState?.slides ?? [createInitialSlide(1)]
  );

  const [selectedSlideId, setSelectedSlideId] = useState(
    savedState?.selectedSlideId ?? 1
  );

  // Persist to localStorage on any change
  useEffect(() => {
    localStorage.setItem(
      LS_KEY,
      JSON.stringify({ slides, selectedSlideId })
    );
  }, [slides, selectedSlideId]);

  const addSlide = () => {
    setSlides((prev) => {
      const nextId = prev.length + 1;
      return [...prev, createInitialSlide(nextId)];
    });
    setSelectedSlideId(slides.length + 1);
  };

  const selectedSlide = slides.find((s) => s.id === selectedSlideId);

  /**
   * Exposed setter for Canvas
   * Accepts:
   *  - newFigure object
   *  - updater(prevFigure => newFigure)
   */
  const handleSetFigureForSelected = (newFigOrUpdater) => {
    setSlides((prevSlides) =>
      prevSlides.map((s) => {
        if (s.id !== selectedSlideId) return s;

        const prevFigure = s.figure;
        const nextFigure =
          typeof newFigOrUpdater === "function"
            ? newFigOrUpdater(prevFigure)
            : newFigOrUpdater;

        if (!nextFigure || typeof nextFigure !== "object") {
          return s;
        }

        return { ...s, figure: nextFigure };
      })
    );
  };

  return (
    <>
      <SlidesInfo
        current={selectedSlideId}
        total={slides.length}
        onAdd={addSlide}
      />

      <SlidesPanel
        slides={slides}
        onAdd={addSlide}
        onSelect={setSelectedSlideId}
      />

      <CanvaAndZoom
        figure={selectedSlide?.figure}
        setFigure={handleSetFigureForSelected}
      />
    </>
  );
}

export default SlidesWrapper;