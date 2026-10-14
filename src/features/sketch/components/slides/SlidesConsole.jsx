import { useState, useCallback } from "react";
import { Plus, Play, ChevronUp, ChevronDown } from "lucide-react";
import SlidesList from "./SlidesList";
import { tw } from '@/theme/colors';
import { Tooltip } from '@/components/ui';
import { useI18n } from '@/features/i18n';

export default function SlidesConsole({
  slides = [],
  activeSlideId = 0,
  order,
  showRuler,
  isHidden = false,
  onAdd,
  onSelect,
  onDelete,
  onMove,
  onRename,
  onPlay
}) {
  const { t } = useI18n();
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
      data-canvas-overlay=""
      className={`fixed right-0 ${showRuler ? "top-24" : "top-20"} w-52 bg-white/60 backdrop-blur-2xl 
                 border-y border-l border-gray-200/50
                 rounded-l-2xl shadow-[-8px_4px_30px_rgba(0,0,0,0.04)]
                 z-40 overflow-hidden`}
      style={{
        transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease',
        transform: isHidden ? 'translateX(110%)' : 'translateX(0)',
        opacity: isHidden ? 0 : 1,
        pointerEvents: isHidden ? 'none' : 'auto',
      }}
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
          <Tooltip label={t('slides.play.tooltip')}>
            <IconButton onClick={onPlay}><Play size={14} /></IconButton>
          </Tooltip>
          <IconButton onClick={() => setExpanded(v => !v)}>
            {expanded ? <ChevronUp size={21} /> : <ChevronDown size={21} />}
          </IconButton>
        </div>
      </div>

      {/* GLIDABLE SLIDES LIST */}
      <div
        className={`relative transition-all duration-300 ease-in-out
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
        {/* Gradient Overlay */}
        <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-white to-transparent pointer-events-none" />
      </div>
    </div>
  );
}

function IconButton({ children, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`p-1 rounded-md text-gray-600
                 ${tw.hoverTextSlideActive}`}
    >
      {children}
    </button>
  );
}