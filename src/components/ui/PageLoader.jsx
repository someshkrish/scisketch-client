import { Loader2 } from 'lucide-react';
import { useI18n } from '@/features/i18n';
import { brand } from '@/theme/colors';

/**
 * Generic Suspense fallback for lazy routes/panels.
 * `fullscreen` (default) fills the viewport; pass `false` to fill only its container.
 */
export default function PageLoader({ fullscreen = true }) {
    const { t } = useI18n();
    return (
        <div
            role="status"
            aria-live="polite"
            className={`${fullscreen ? 'min-h-screen' : 'h-full min-h-[200px]'} flex items-center justify-center`}
            style={{ background: brand.surface }}
        >
            <div className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-white shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
                <Loader2 className="w-5 h-5 animate-spin" style={{ color: brand.primary }} />
                <span className="text-sm font-medium" style={{ color: brand.primary }}>
                    {t('common.loadingEllipsis')}
                </span>
            </div>
        </div>
    );
}
