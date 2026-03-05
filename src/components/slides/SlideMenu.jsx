import { createPortal } from "react-dom";
import { MenuItem } from "../../ui/MenuItem";

export default function SlideMenu({
  anchorRef,
  onClose,
  onRename,
  onMove,
  index,
  id,
  onDelete
}) {
  const rect = anchorRef.current?.getBoundingClientRect();
  if (!rect) return null;

  return createPortal(
    <div
      className="fixed z-50 bg-white rounded-xl shadow-lg w-50 py-1"
      style={{
        top: rect.bottom + 6,
        left: rect.left - 180
      }}
    >
      <MenuItem label="Rename" onClick={(e) => {
        e.stopPropagation();
        onRename();
        onClose();
      }} />

      <div className="h-px bg-gray-200 my-1" />

      <MenuItem
        label="Move up"
        onClick={(e) => { 
            e.stopPropagation();
            onMove(index, index - 1); 
            onClose(); }}
      />
      <MenuItem
        label="Move down"
        onClick={(e) => { 
            e.stopPropagation();
            onMove(index, index + 1); 
            onClose(); }}
      />

      <div className="h-px bg-gray-200 my-1" />

      <MenuItem
        label="Move to beginning"
        onClick={(e) => { 
            e.stopPropagation(); 
            onMove(index, 0); 
            onClose(); }}
      />
      <MenuItem
        label="Move to end"
        onClick={(e) => { 
            e.stopPropagation();
            onMove(index, Infinity); 
            onClose(); }}
      />

      <div className="h-px bg-gray-200 my-1" />

      <MenuItem
        label="Remove Slide"
        onClick={(e) => { 
            e.stopPropagation();
            onDelete(id);
            onClose(); }}
      />
    </div>,
    document.body
  );
}