import { useState, useCallback } from "react";
import { Plus, Play, ChevronUp, ChevronDown } from "lucide-react";
import SlidesList from "./SlidesList";

export default function SlidesConsole({
  slides = [],
  activeSlideId = 0,
  order,
  showRuler,
  onAdd,
  onSelect,
  onDelete,
  onMove,
  onRename
}) {
  const [expanded, setExpanded] = useState(true);
  const [openMenuSlideId, setOpenMenuSlideId] = useState(null);
    
  // Memoize handlers to prevent unnecessary re-renders of SlideCard
  const handleMenuOpen = useCallback((slideId) => {
    setOpenMenuSlideId(prev => prev === slideId ? null : slideId);
  }, []);

  const handleMenuClose = useCallback(() => {
    setOpenMenuSlideId(null);
  }, []);

  const total = slides.length;
  return (
    <div
      className={`fixed right-4 ${showRuler ? "top-6" : "top-3"} w-50 bg-white border border-gray-200
                 rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.08)]
                 z-40 overflow-hidden`}
      onClick={(e) => {
        e.stopPropagation();
        handleMenuClose();
      }}           
    >
      {/* HEADER : slides + + play + toggle */}
      <div className="flex items-center justify-between px-4 h-10 select-none overflow-hidden w-full">
  
        {/* 1. THE WINDOW: This stays fixed and hides whatever overflows */}
        <div className="flex-1 min-w-0 overflow-hidden mr-2 revolving-window"> 
          
          {/* 2. THE TEXT: This is the element that actually moves/scrolls */}
          <div className="text-sm font-dark text-gray-800 whitespace-nowrap revolving-text inline-block">
            {order+1} / {total} Slides
          </div>
          
        </div>

        {/* 3. THE ICONS: shrink-0 ensures they never get squashed */}
        <div className="flex items-center gap-1 shrink-0">
          <IconButton onClick={onAdd}><Plus size={16} /></IconButton>
          <IconButton><Play size={14} /></IconButton>
          <IconButton onClick={() => setExpanded(v => !v)}>
            {expanded ? <ChevronUp size={21} /> : <ChevronDown size={21} />}
          </IconButton>
        </div>
      </div>

      {/* GLIDABLE SLIDES LIST */}
      <div
        className={`overflow-hidden transition-all duration-300 ease-in-out
          ${expanded ? "max-h-[65vh] opacity-100" : "max-h-0 opacity-0"}
        `}
      >
        <SlidesList
          slides={slides}
          activeSlideId={activeSlideId}
          onSelect={onSelect}
          onDelete={onDelete}
          onMove={onMove}
          onRename={onRename}
          openMenuSlideId={openMenuSlideId}
          handleMenuOpen={handleMenuOpen}
          handleMenuClose={handleMenuClose}
        />
      </div>
    </div>
  );
}

function IconButton({ children, onClick }) {
  return (
    <button
      onClick={onClick}
      className="p-1 rounded-md text-gray-600
                 hover:text-[#2ACC8B]"
    >
      {children}
    </button>
  );
}