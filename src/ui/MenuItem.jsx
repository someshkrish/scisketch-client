import { Check, ChevronRight } from "lucide-react";
import { tw } from '@/theme/colors';

export function MenuItem({ label, checked, onClick, hasSubmenu, leftIcon, className = "text-sm" }) {
  return (
    <button
      onClick={onClick}
      className={`
        w-full flex items-center justify-between
        px-3 py-1.5 ${className}
        hover:bg-gray-100
      `}
    >
      <div className="flex items-center gap-2 overflow-hidden">
        {leftIcon}
        <span className="truncate">{label}</span>
      </div>
      <div className="flex items-center gap-2">
        {checked && <Check size={14} className={tw.textPrimary} />}
        {hasSubmenu && <ChevronRight size={14} className="text-gray-400" />}
      </div>
    </button>
  );
}