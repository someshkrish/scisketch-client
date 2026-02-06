import { useState, useRef } from "react";
import { MoreHorizontal } from "lucide-react";
import SlideMenu from "./SlideMenu";
import SlideThumbnail from "./SlideThumbnail";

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

  const commitRename = () => {
    setEditing(false);
    if (title.trim() && title !== slide.title) {
      onRename(slide.id, title.trim());
    }
  };
 
//   console.log(slide, index, active, isMenuOpen);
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
            className="text-sm font-medium text-gray-800
                       border-b border-[#2ACC8B]
                       outline-none bg-transparent flex-1 w-25"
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

        {/* Three dots - Positioned Absolute Top-Right */}
        <button
          ref={btnRef}
          onClick={(e) => {
            e.stopPropagation();
            onMenuOpen();
          }}
          /* 1. absolute top-2 right-2: sticks it to the top right corner 
             2. opacity-0 group-hover:opacity-100: hides it until the parent 'group' is hovered
             3. transition-opacity: makes the appearance smooth
          */
          className={`absolute top-2 right-2 p-1 rounded-md text-gray-1000
            cursor-pointer
            ${isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
        >
          <MoreHorizontal size={16} />
        </button>
      </div>

      {/* THUMBNAIL */}
      <div className={`m-3 h-24 rounded-lg bg-white border 
        ${active 
            ? "border-[#2ACC8B] border-2" 
            : "border-gray-200"
        }`} 
      >
        <SlideThumbnail figure={slide.figure} canvasWidth={slide.width} canvasHeight={slide.height} colour={slide.colour} slideId={slide.id}/>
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