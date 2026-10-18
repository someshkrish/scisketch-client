/**
 * Remembers where an OAuth consent request should resume after a *social* sign-in.
 *
 * A password login keeps the destination in the router (`location.state.from`), but Google and
 * Microsoft sign-in leave the app entirely and the server always sends the user back to
 * `/dashboard`, so the router's memory is gone. Before leaving, the login page stores the
 * consent address here (sessionStorage: one browser tab, so it survives the trip to the provider
 * and back, and never reaches another tab or the server); `ProtectedAppLayout` takes it back once
 * the user is signed in.
 *
 * Only `/oauth/authorize` addresses are kept, and only for a few minutes, so a stale entry can
 * never turn into a surprise redirect somewhere else.
 */

const KEY = 'scisketch.postLoginDestination';
const MAX_AGE_MS = 10 * 60 * 1000;
const ALLOWED_PREFIX = '/oauth/authorize';

/** `from` is the router location the login page was reached from ({ pathname, search }). */
export function rememberPostLoginDestination(from) {
    try {
        const pathname = from?.pathname;
        if (typeof pathname !== 'string' || !pathname.startsWith(ALLOWED_PREFIX)) return;
        const target = `${pathname}${from.search || ''}`;
        sessionStorage.setItem(KEY, JSON.stringify({ target, savedAt: Date.now() }));
    } catch {
        // Storage blocked: social sign-in still works, it just lands on the dashboard.
    }
}

/** Returns the remembered address once (and forgets it), or null if none or too old. */
export function takePostLoginDestination() {
    try {
        const raw = sessionStorage.getItem(KEY);
        if (!raw) return null;
        sessionStorage.removeItem(KEY);
        const { target, savedAt } = JSON.parse(raw);
        const fresh = typeof savedAt === 'number' && Date.now() - savedAt < MAX_AGE_MS;
        return fresh && typeof target === 'string' && target.startsWith(ALLOWED_PREFIX) ? target : null;
    } catch {
        return null;
    }
}
