import { useState, useRef } from "react";
import { MoreHorizontal } from "lucide-react";
import SlideMenu from "./SlideMenu";

export default function SlideCard({
  slide,
  index,
  active,
  onSelect,
  onRename,
  onMove
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(slide.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const btnRef = useRef();

  const commitRename = () => {
    setEditing(false);
    if (title.trim() && title !== slide.title) {
      onRename(slide.id, title.trim());
    }
  };

  return (
    <div
      onClick={() => onSelect(slide.id)}
      className={"relative rounded-xl border cursor-pointer border-gray-200 bg-gray-50 hover:bg-gray-100"}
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

        {/* Three dots */}
        <button
          ref={btnRef}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen(!menuOpen);
          }}
          className="text-gray-400 hover:text-gray-600"
        >
          <MoreHorizontal size={16} />
        </button>
      </div>

      {/* THUMBNAIL */}
      <div className={`m-3 h-24 rounded-lg bg-white
      ${
          active
            ? "border-[#2ACC8B] border-2 bg-gray-50"
            : "border-gray-200 bg-gray-50"
        }`} />

      {/* MENU */}
      {menuOpen && (
        <SlideMenu
          anchorRef={btnRef}
          onClose={() => setMenuOpen(false)}
          onRename={() => {
            setMenuOpen(false);
            setEditing(true);
          }}
          onMove={onMove}
          index={index}
        />
      )}
    </div>
  );
}