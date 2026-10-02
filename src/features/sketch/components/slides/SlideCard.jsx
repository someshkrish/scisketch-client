import { useState, useRef } from "react";
import { MoreHorizontal } from "lucide-react";
import SlideMenu from "./SlideMenu";
import SlideThumbnail from "./SlideThumbnail";
import { tw } from '@/theme/colors';
import { useLiveSceneGraph } from '../../store/liveSceneGraph';

export default function SlideCard({
  slide,
  index,
  active,
  isMenuOpen,
  onMenuOpen,
  onMenuClose,
  onSelect,
  onRename,
  onMove,
  onDelete
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(slide.title);
  const btnRef = useRef();
  // In-flight drag preview: while an object is being dragged on this slide the committed
  // scene graph is stale, so the thumbnail renders the live one instead.
  const liveSceneGraph = useLiveSceneGraph(slide.id);
  const thumbSlide = liveSceneGraph ? { ...slide, sceneGraph: liveSceneGraph } : slide;

  const commitRename = () => {
    setEditing(false);
    if (title.trim() && title !== slide.title) {
      onRename(slide.id, title.trim());
    }
  };
 
  return (
    <div
      onClick={() => onSelect(slide.id)}
      className={"relative rounded-xl cursor-pointer group"}
    >
      {/* HEADER */}
      <div className="flex items-center gap-2 px-3 pt-2">
        {/* Slide number */}
        <span className="text-sm font-medium text-gray-800">
          {index + 1}
        </span>

        {/* Slide name */}
        {editing ? (
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => e.key === "Enter" && commitRename()}
            className={`text-sm font-medium text-gray-800
                       ${tw.borderSlideActive}
                       outline-none bg-transparent flex-1 w-25`}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span
            className="text-sm font-normal text-gray-500 truncate flex-1"
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditing(true);
            }}
          >
            {slide.title}
          </span>
        )}

        {/* Three dots */}
        <button
          ref={btnRef}
          onClick={(e) => {
            e.stopPropagation();
            onMenuOpen();
          }}
          className={`absolute top-2 right-2 p-1 rounded-md text-gray-1000
            cursor-pointer
            ${isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
        >
          <MoreHorizontal size={16} />
        </button>
      </div>

      {/* THUMBNAIL */}
      <div className={`m-3 h-24 rounded-lg bg-gray-100 border 
        ${active 
            ? `${tw.borderSlideActive} border-2` 
            : "border-gray-200"
        }`} 
      >
        {/* UPDATED: Pass slide object instead of figure */}
        <SlideThumbnail 
          slide={thumbSlide}
          canvasWidth={slide.width} 
          canvasHeight={slide.height} 
          colour={slide.colour} 
          slideId={slide.id}
        />
      </div>  

      {/* MENU */}
      {isMenuOpen && (
        <SlideMenu
          anchorRef={btnRef}
          onClose={onMenuClose}
          onRename={() => {
            onMenuClose();
            setEditing(true);
          }}
          onMove={onMove}
          index={index}
          id={slide.id}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}