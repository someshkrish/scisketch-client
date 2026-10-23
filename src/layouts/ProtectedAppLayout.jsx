import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { useI18n } from '@/features/i18n';
import { peekPostLoginDestination, takePostLoginDestination } from '@/features/auth/postLoginDestination';
import { brand } from '@/theme/colors';
import { CommandPaletteProvider, CommandPalette } from '@/features/commandPalette';

export default function ProtectedAppLayout() {
    const location = useLocation();
    const { status, profile } = useAuth();
    const { t } = useI18n();

    // After a social sign-in the server lands on /dashboard; resume a pending OAuth consent request. This is decided
    // while rendering, and the page underneath is not rendered meanwhile: when the dashboard mounted first, its own
    // redirect to ?view=my-files won the race and the consent page was lost.
    const pendingConsent = status === 'authenticated' && !location.pathname.startsWith('/oauth/authorize') ? peekPostLoginDestination() : null;
    useEffect(() => {
        if (pendingConsent) takePostLoginDestination();
    }, [pendingConsent]);

    // Only gate on the very first load (no profile yet) -- a later refreshSession() call
    // (e.g. after changing a password) also passes through 'loading' momentarily, and
    // gating on that too would unmount every already-authenticated page underneath this
    // layout for that instant, wiping their local state (a just-set success message, an
    // in-progress form) for no reason -- the already-fetched profile is still valid to
    // render against while the refresh is in flight.
    if (status === 'loading' && !profile) {
        return (
            <div className="min-h-screen flex items-center justify-center" style={{ background: brand.surface }}>
                <div className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-white shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
                    <Loader2 className="w-5 h-5 animate-spin" style={{ color: brand.primary }} />
                    <span className="text-sm font-medium" style={{ color: brand.primary }}>
                        {t('common.restoringSession')}
                    </span>
                </div>
            </div>
        );
    }

    // Only a confirmed 'anonymous' result redirects -- 'loading' with a still-present
    // profile (a background refreshSession(), not the initial load) must NOT hit this,
    // or it would briefly navigate to /login and back the instant any page calls
    // refreshSession() while already authenticated, remounting everything under this
    // layout for nothing every time (this was happening silently: a full round-trip
    // through /login and back is fast enough to never show in the URL bar, but it still
    // unmounts and remounts the whole subtree, wiping local component state).
    if (status === 'anonymous') {
        return <Navigate to="/login" replace state={{ from: location }} />;
    }

    if (pendingConsent) {
        return <Navigate to={pendingConsent} replace />;
    }

    return (
        <CommandPaletteProvider>
            <div className="relative min-h-screen">
                <Outlet />
            </div>
            <CommandPalette />
        </CommandPaletteProvider>
    );
}
