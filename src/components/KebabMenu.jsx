import { useState, useRef, useEffect } from "react";
import { MdContentCopy, MdEdit, MdDelete } from "react-icons/md";

export default function KebabMenu({ type, color }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const menuRef = useRef();

  const handleOpen = (e) => {
    e.stopPropagation();
    setPos({ x: e.clientX, y: e.clientY });
    setOpen(!open);
  };

  useEffect(() => {
    const handleClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <>
      {/* Button */}
      <button
        onClick={handleOpen}
        className={`px-2 py-1 ${color} ${type === "dataset" ? "hover:text-black" : ""} text-lg`}
      >
        ⋮
      </button>

      {/* Floating Menu */}
      {open && (
        <div
          ref={menuRef}
          style={{ top: pos.y, left: pos.x }}
          className="fixed w-36 bg-white rounded-lg shadow-lg z-50"
        >
          <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-black hover:bg-gray-100 cursor-pointer">
            <MdContentCopy size={14} />
            Duplicate
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-black hover:bg-gray-100 cursor-pointer">
            <MdEdit size={14} />
            Rename
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-red-600 hover:bg-red-100 cursor-pointer">
            <MdDelete size={14} />
            Delete
          </div>

          {type === "dataset" && (
            <>
              <hr className="border-gray-200" />
              <div className="px-2 py-1.5 text-sm hover:bg-green-100 text-green-700 cursor-pointer">
                + Add Graph
              </div>
              <div className="px-2 py-1.5 text-sm hover:bg-green-100 text-green-700 cursor-pointer">
                + Add Analysis
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
