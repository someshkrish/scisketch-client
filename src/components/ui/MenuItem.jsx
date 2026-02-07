import { Check, ChevronRight } from "lucide-react";

export function MenuItem({ label, checked, onClick, hasSubmenu }) {
  return (
    <button
      onClick={onClick}
      className="
        w-full flex items-center justify-between
        px-3 py-2 text-sm
        hover:bg-gray-100
      "
    >
      <span>{label}</span>
      <div className="flex items-center gap-2">
        {checked && <Check size={14} className="text-[#2D4A3E]" />}
        {hasSubmenu && <ChevronRight size={14} className="text-gray-400" />}
      </div>
    </button>
  );
}