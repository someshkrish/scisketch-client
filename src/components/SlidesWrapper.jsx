// SlidesWrapper.jsx
import { useState } from "react";
import SlidesInfo from "./SlidesInfo";
import SlidesPanel from "./SlidesPanel";
import CanvasArea from "./CanvasArea";
import initialFigure from "./shapes.json";

export function SlidesWrapper() {
  const [slides, setSlides] = useState([
    {
      id: 1,
      title: "Slide 1",
      figure: JSON.parse(JSON.stringify(initialFigure)),
    },
  ]);

  const [selectedSlideId, setSelectedSlideId] = useState(1);

  const addSlide = () => {
    setSlides((prev) => [
      ...prev,
      {
        id: prev.length + 1,
        title: `Slide ${prev.length + 1}`,
        figure: JSON.parse(JSON.stringify(initialFigure)),
      },
    ]);
  };

  // Replace your previous updateSlideFigure usage with this
  // It updates a slide by id with a full new figure object
  const updateSlideFigure = (id, updatedFigure) => {
    setSlides((prev) =>
      prev.map((s) => (s.id === id ? { ...s, figure: updatedFigure } : s))
    );
  };

  const selectedSlide = slides.find((s) => s.id === selectedSlideId);

  // This is the important part: expose a setFigure prop that accepts either:
  // - a new figure object OR
  // - a function updater (prevFigure => newFigure)
  const handleSetFigureForSelected = (newFigOrUpdater) => {
    setSlides((prevSlides) =>
      prevSlides.map((s) => {
        if (s.id !== selectedSlideId) return s;

        const prevFigure = s.figure;

        // If caller passed a function, call it with previous figure
        const nextFigure =
          typeof newFigOrUpdater === "function"
            ? newFigOrUpdater(prevFigure)
            : newFigOrUpdater;

        // Guard: if updater returned falsy or invalid figure, keep previous
        if (!nextFigure || typeof nextFigure !== "object") {
          return s;
        }

        // Optional: if you want to ensure immutability / deep clone before storing:
        // const cloned = JSON.parse(JSON.stringify(nextFigure));
        // return { ...s, figure: cloned };

        return { ...s, figure: nextFigure };
      })
    );
  };

  return (
    <>
      <SlidesInfo current={selectedSlideId} total={slides.length} onAdd={addSlide} />

      <SlidesPanel
        slides={slides}
        onAdd={addSlide}
        onSelect={(id) => setSelectedSlideId(id)}
      />

      {/* Pass setter that accepts an object OR functional updater */}
      <CanvasArea
        figure={selectedSlide?.figure}
        setFigure={handleSetFigureForSelected}
      />
    </>
  );
}

export default SlidesWrapper;