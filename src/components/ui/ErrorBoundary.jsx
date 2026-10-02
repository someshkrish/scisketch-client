import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useI18n } from '@/features/i18n';
import { brand } from '@/theme/colors';

// A lazy chunk that 404s (new deploy) or can't be fetched (offline) -- retrying the render
// can't help because React.lazy caches the rejected promise, so these need a full reload.
const CHUNK_ERROR = /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed/i;
export const isChunkLoadError = (error) =>
    !!error && CHUNK_ERROR.test(`${error.name || ''} ${error.message || ''}`);

const buttonBase = 'px-4 py-2 rounded-lg text-sm font-medium transition-colors';

function ErrorFallback({ error, reset, variant }) {
    const { t } = useI18n();
    const chunk = isChunkLoadError(error);
    const reload = () => window.location.reload();

    if (variant === 'compact') {
        // Floating card for failed lazy modals/panels -- must not take over the whole page.
        return (
            <div role="alert" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[2000] flex items-center gap-3 px-4 py-3 rounded-xl bg-white shadow-[0_18px_60px_rgba(0,0,0,0.18)]" style={{ border: `1px solid ${brand.border}` }}>
                <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" />
                <span className="text-sm" style={{ color: brand.primary }}>{t('common.errorBoundary.modalFailed')}</span>
                <button type="button" onClick={chunk ? reload : reset} className={`${buttonBase} text-white`} style={{ background: brand.primary }}>
                    {t(chunk ? 'common.errorBoundary.reload' : 'common.errorBoundary.retry')}
                </button>
            </div>
        );
    }

    return (
        <div role="alert" className="min-h-screen flex items-center justify-center px-4" style={{ background: brand.surface }}>
            <div className="max-w-md w-full text-center p-8 rounded-2xl bg-white shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
                <AlertTriangle className="w-10 h-10 mx-auto mb-4 text-red-600" />
                <h1 className="text-lg font-semibold mb-2" style={{ color: brand.primary }}>
                    {t(chunk ? 'common.errorBoundary.chunkTitle' : 'common.errorBoundary.title')}
                </h1>
                <p className="text-sm mb-6 text-gray-600">
                    {t(chunk ? 'common.errorBoundary.chunkMessage' : 'common.errorBoundary.message')}
                </p>
                <div className="flex justify-center gap-3">
                    <button type="button" onClick={chunk ? reload : reset} className={`${buttonBase} text-white`} style={{ background: brand.primary }}>
                        {t(chunk ? 'common.errorBoundary.reload' : 'common.errorBoundary.retry')}
                    </button>
                    <a href="/" className={`${buttonBase} text-gray-700 bg-gray-100 hover:bg-gray-200`}>
                        {t('common.errorBoundary.goHome')}
                    </a>
                </div>
            </div>
        </div>
    );
}

/**
 * Catches render errors and failed lazy-chunk loads below it and shows a recoverable fallback.
 * `variant`: 'page' (default, full-screen) | 'compact' (floating card, for lazy modals).
 * Change `resetKey` (e.g. the route pathname) to clear a caught error automatically.
 */
export default class ErrorBoundary extends Component {
    state = { error: null };

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error, info) {
        console.error('[ErrorBoundary]', error, info?.componentStack);
    }

    componentDidUpdate(prevProps) {
        if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
            this.reset();
        }
    }

    reset = () => this.setState({ error: null });

    render() {
        if (this.state.error) {
            return <ErrorFallback error={this.state.error} reset={this.reset} variant={this.props.variant} />;
        }
        return this.props.children;
    }
}
