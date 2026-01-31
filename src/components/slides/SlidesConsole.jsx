import { useState } from "react";
import { Plus, Play, ChevronUp, ChevronDown } from "lucide-react";
import SlidesList from "./SlidesList";

export default function SlidesConsole({
  slides = [],
  activeSlideId = 0,
  onAdd,
  onSelect,
  onDelete,
  onMove,
  onRename
}) {
  const [expanded, setExpanded] = useState(true);

  const total = slides.length;

  return (
    <div
      className="fixed right-4 top-4 w-50 bg-white border border-gray-200
                 rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.08)]
                 z-40 overflow-hidden"
    >
      {/* HEADER : slides + + play + toggle */}
      <div className="flex items-center justify-between px-4 h-12 select-none">
        <div className="text-sm font-medium text-gray-800">
          Slides {activeSlideId}/{total}
        </div>

        <div className="flex items-center gap-1">
          <IconButton onClick={onAdd}>
            <Plus size={16} />
          </IconButton>

          <IconButton>
            <Play size={16} />
          </IconButton>

          <IconButton onClick={() => setExpanded(v => !v)}>
            {expanded ? (
              <ChevronUp size={16} />
            ) : (
              <ChevronDown size={16} />
            )}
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
        />
      </div>
    </div>
  );
}

function IconButton({ children, onClick }) {
  return (
    <button
      onClick={onClick}
      className="p-1.5 rounded-md text-gray-600
                 hover:bg-[#EBFFF7] hover:text-[#2ACC8B]
                 transition"
    >
      {children}
    </button>
  );
}