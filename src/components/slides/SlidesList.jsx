import { SlideCard } from "@/components/slides";

export default function SlidesList({
  slides,
  activeSlideId,
  onSelect,
  onDelete,
  onRename,
  onMove,
  openMenuSlideId,
  handleMenuOpen,
  handleMenuClose
}) {
  return (
    <div className="px-2 pb-6 space-y-3 max-h-[60vh] overflow-y-auto scrollbar-hide" onClick={(e) => {
        e.stopPropagation();
        handleMenuClose()
    }}
    onScroll={() => {
        handleMenuClose();
    }}
    >
      <style>{`
          .scrollbar-hide::-webkit-scrollbar {
              display: none;
          }
          .scrollbar-hide {
              -ms-overflow-style: none;
              scrollbar-width: none;
          }
      `}</style>
      {slides.map((slide, index) => (
        <SlideCard
          key={slide.id}
          slide={slide}
          index={index}
          active={slide.id === activeSlideId}
          isMenuOpen={openMenuSlideId === slide.id}
          onMenuOpen={() => handleMenuOpen(slide.id)}
          onMenuClose={handleMenuClose}
          onSelect={onSelect}
          onRename={onRename}
          onMove={onMove}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}