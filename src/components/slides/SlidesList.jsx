import SlideCard from "./SlideCard";

export default function SlidesList({
  slides,
  activeSlideId,
  onSelect,
  onRename,
  onMove
}) {
  return (
    <div className="px-2 pb-2 space-y-3 max-h-[60vh] overflow-y-auto">
      {slides.map((slide, index) => (
        <SlideCard
          key={slide.id}
          slide={slide}
          index={index}
          active={slide.id === activeSlideId}
          onSelect={onSelect}
          onRename={onRename}
          onMove={onMove}
        />
      ))}
    </div>
  );
}