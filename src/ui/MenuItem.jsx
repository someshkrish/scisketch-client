import { Check, ChevronRight } from "lucide-react";
import { tw } from '@/theme/colors';

export function MenuItem({ label, checked, onClick, hasSubmenu, className = "text-sm" }) {
  return (
    <button
      onClick={onClick}
      className={`
        w-full flex items-center justify-between
        px-3 py-1.5 ${className}
        hover:bg-gray-100
      `}
    >
      <span>{label}</span>
      <div className="flex items-center gap-2">
        {checked && <Check size={14} className={tw.textPrimary} />}
        {hasSubmenu && <ChevronRight size={14} className="text-gray-400" />}
      </div>
    </button>
  );
}