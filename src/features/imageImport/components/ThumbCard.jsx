import { ImageOff, Loader2 } from 'lucide-react';

/**
 * ThumbCard -- one selectable card in a picker grid: a preview image (or a neutral placeholder
 * when there is none), a title and a subtitle, optional corner chip and badge.
 *
 * `placeholder`: node shown when `imageUrl` is missing (default: an image-off icon). `loading`
 * overlays a spinner (e.g. while this card's item is being imported).
 */
export default function ThumbCard({
    imageUrl,
    title,
    subtitle,
    chip,
    badge,
    selected = false,
    loading = false,
    disabled = false,
    placeholder,
    imageHeight = 92,
    onClick,
    onDoubleClick,
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            onDoubleClick={onDoubleClick}
            disabled={disabled}
            className={`group flex w-full flex-col overflow-hidden rounded-[10px] border bg-white text-left transition-all disabled:cursor-default disabled:opacity-60 ${selected
                ? 'border-[#2D4A3E] outline outline-2 outline-[#2D4A3E]'
                : 'border-[#D1D5D0] enabled:hover:-translate-y-px enabled:hover:border-[#2F8F6A]'}`}
        >
            <div className="relative flex items-center justify-center bg-gradient-to-br from-[#F2FBF7] to-white" style={{ height: imageHeight }}>
                {imageUrl ? (
                    <img src={imageUrl} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                ) : (
                    placeholder ?? <ImageOff size={22} className="text-gray-300" />
                )}
                {chip && (
                    <span className="absolute bottom-1.5 right-1.5 rounded-full bg-gray-900/75 px-2 py-px text-[10.5px] text-white">{chip}</span>
                )}
                {loading && (
                    <span className="absolute inset-0 flex items-center justify-center bg-white/70"><Loader2 size={18} className="animate-spin text-[#2D4A3E]" /></span>
                )}
            </div>
            <div className="px-2 py-1.5">
                <div className="flex items-center gap-1 text-[12.5px] font-semibold text-gray-800">
                    <span className="truncate">{title}</span>
                    {badge}
                </div>
                {subtitle && <div className="truncate text-[11px] text-gray-500">{subtitle}</div>}
            </div>
        </button>
    );
}

/** Small pill used for "Shared · View" and similar. */
export function Badge({ children }) {
    return <span className="shrink-0 rounded-full bg-indigo-50 px-1.5 py-px text-[10px] font-medium text-indigo-700">{children}</span>;
}
