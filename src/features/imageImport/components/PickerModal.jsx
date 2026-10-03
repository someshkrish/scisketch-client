import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Search } from 'lucide-react';

/**
 * PickerModal -- the shared shell of the import pickers: backdrop, title bar, optional tabs and
 * search box, scrolling body, optional footer. Rendered in a portal so a canvas or scrolling
 * container can never clip it. Escape and a backdrop click close it.
 *
 * `stacked` puts it above another picker (the slide popup opens over the illustration list).
 */
export default function PickerModal({
    title,
    onClose,
    onBack,
    tabs,
    activeTab,
    onTabChange,
    search,
    onSearchChange,
    searchPlaceholder,
    toolbarExtra,
    footer,
    pager,
    children,
    width = 'min(860px, 94vw)',
    height = 'min(560px, 90vh)',
    stacked = false,
    closeLabel = 'Close',
}) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    return createPortal(
        <div
            className="fixed inset-0 flex items-center justify-center bg-black/35"
            style={{ zIndex: stacked ? 10060 : 10050 }}
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={typeof title === 'string' ? title : undefined}
                className="flex flex-col overflow-hidden rounded-xl border border-[#D1D5D0] bg-white shadow-[0_16px_48px_-12px_rgba(15,23,42,0.35)]"
                style={{ width, height }}
            >
                <div className="flex items-center justify-between gap-3 border-b border-[#D1D5D0] px-[18px] py-3.5">
                    <div className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-[#2D4A3E]">
                        {onBack && (
                            <button type="button" onClick={onBack} className="rounded-md px-1.5 py-0.5 text-lg leading-none text-gray-500 hover:bg-[#EFF1E9]" aria-label="Back">‹</button>
                        )}
                        <span className="truncate">{title}</span>
                    </div>
                    <button type="button" onClick={onClose} aria-label={closeLabel} className="rounded-md p-1 text-gray-500 hover:bg-[#EFF1E9]">
                        <X size={16} />
                    </button>
                </div>

                {tabs && (
                    <div className="flex gap-1 px-[18px] pt-2.5" role="tablist">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={tab.id === activeTab}
                                onClick={() => onTabChange?.(tab.id)}
                                className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${tab.id === activeTab ? 'bg-[#E8F5E9] text-[#2D4A3E]' : 'text-gray-500 hover:bg-[#EFF1E9]'}`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                )}

                {(onSearchChange || toolbarExtra) && (
                    <div className="flex items-center gap-2 px-[18px] py-2.5">
                        {onSearchChange && (
                            <label className="flex flex-1 items-center gap-2 rounded-lg border border-[#D1D5D0] bg-[#FAFAF8] px-2.5 py-1.5 text-sm text-gray-700 focus-within:border-[#2F8F6A]">
                                <Search size={14} className="text-gray-400" />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => onSearchChange(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    className="w-full bg-transparent outline-none placeholder:text-gray-400"
                                />
                            </label>
                        )}
                        {toolbarExtra}
                    </div>
                )}

                <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>

                {pager && <div className="border-t border-[#D1D5D0] px-[18px] py-2">{pager}</div>}
                {footer && <div className="flex items-center justify-between gap-3 border-t border-[#D1D5D0] px-[18px] py-3 text-xs text-gray-500">{footer}</div>}
            </div>
        </div>,
        document.body,
    );
}

/** Shared primary/secondary buttons for picker footers. */
export function PickerButton({ primary = false, disabled, onClick, children, type = 'button' }) {
    return (
        <button
            type={type}
            disabled={disabled}
            onClick={onClick}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${primary
                ? 'border-[#2D4A3E] bg-[#2D4A3E] text-white enabled:hover:bg-[#1f352c]'
                : 'border-[#D1D5D0] bg-white text-gray-700 enabled:hover:bg-[#EFF1E9]'}`}
        >
            {children}
        </button>
    );
}
