import SlideCard from "./SlideCard";
import { useState } from "react";

export default function SlidesList({
  slides,
  activeSlideId,
  onSelect,
  onDelete,
  onRename,
  onMove
}) {
  const [openMenuSlideId, setOpenMenuSlideId] = useState(null);
  console.log("active: ", activeSlideId);
  console.log(slides);
  return (
    <div className="px-2 pb-2 space-y-3 max-h-[60vh] overflow-y-auto">
      {slides.map((slide, index) => (
        <SlideCard
          key={slide.id}
          slide={slide}
          index={index}
          active={slide.id === activeSlideId}
          isMenuOpen={openMenuSlideId === slide.id}
          onMenuOpen={() => openMenuSlideId === slide.id ? setOpenMenuSlideId(null) : setOpenMenuSlideId(slide.id)}
          onMenuClose={() => setOpenMenuSlideId(null)}
          onSelect={onSelect}
          onRename={onRename}
          onMove={onMove}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}