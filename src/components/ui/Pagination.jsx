/**
 * Pagination -- page controls for a server-paginated list.
 *
 * Props
 * ─────
 * page          : number    -- current page, 0-based (the same index the API takes)
 * totalPages    : number
 * totalElements : number    -- total items, for the "1-12 of 34" label
 * pageSize      : number
 * onPageChange  : (page: number) => void   -- 0-based
 * compact       : boolean   -- smaller buttons and label, for panels and popups
 * disabled      : boolean   -- e.g. while a page is loading
 *
 * Renders nothing when there is nothing to page through (zero pages) and shows only the label when
 * there is a single page. The numbered window comes from pageWindow(): first and last page always,
 * the neighbours of the current page, "..." for longer gaps.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '@/features/i18n';
import { pageWindow, rangeLabel } from '@/features/imageImport/utils/paging';

export default function Pagination({ page, totalPages, totalElements, pageSize, onPageChange, compact = false, disabled = false }) {
    const { t } = useI18n();
    if (!(totalPages > 0)) return null;

    const { from, to, total } = rangeLabel(page, pageSize, totalElements);
    const size = compact ? 'h-6 min-w-[24px] text-[11px]' : 'h-7 min-w-[28px] text-xs';
    const button = `${size} px-1.5 inline-flex items-center justify-center rounded-md border border-[#D1D5D0] bg-white text-gray-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed enabled:hover:bg-[#EFF1E9]`;

    return (
        <div className={`flex items-center justify-between gap-3 ${compact ? 'text-[11px]' : 'text-xs'} text-gray-500`}>
            <span>{t('common.pagination.range', { from, to, total })}</span>
            {totalPages > 1 && (
                <nav className="flex items-center gap-1" aria-label={t('common.pagination.label')}>
                    <button
                        type="button"
                        className={button}
                        disabled={disabled || page <= 0}
                        onClick={() => onPageChange(page - 1)}
                        aria-label={t('common.pagination.previous')}
                    >
                        <ChevronLeft size={compact ? 12 : 14} />
                    </button>
                    {pageWindow(page, totalPages).map((p, i) =>
                        p === null ? (
                            <span key={`gap-${i}`} className="px-1 select-none">…</span>
                        ) : (
                            <button
                                key={p}
                                type="button"
                                className={`${button} ${p === page ? '!bg-[#2D4A3E] !text-white !border-[#2D4A3E]' : ''}`}
                                disabled={disabled}
                                aria-current={p === page ? 'page' : undefined}
                                onClick={() => onPageChange(p)}
                            >
                                {p + 1}
                            </button>
                        ),
                    )}
                    <button
                        type="button"
                        className={button}
                        disabled={disabled || page >= totalPages - 1}
                        onClick={() => onPageChange(page + 1)}
                        aria-label={t('common.pagination.next')}
                    >
                        <ChevronRight size={compact ? 12 : 14} />
                    </button>
                </nav>
            )}
        </div>
    );
}
