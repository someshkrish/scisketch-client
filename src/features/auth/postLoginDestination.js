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
 * It is also copied to localStorage, because the provider's sign-in pages can switch the tab to another browsing
 * context group (the sign-in window the browser extension opens is such a tab), which empties sessionStorage on the way back.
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
        const value = JSON.stringify({ target, savedAt: Date.now() });
        sessionStorage.setItem(KEY, value);
        localStorage.setItem(KEY, value);
    } catch {
        // Storage blocked: social sign-in still works, it just lands on the dashboard.
    }
}

function read() {
    try {
        const raw = sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
        if (!raw) return null;
        const { target, savedAt } = JSON.parse(raw);
        const fresh = typeof savedAt === 'number' && Date.now() - savedAt < MAX_AGE_MS;
        return fresh && typeof target === 'string' && target.startsWith(ALLOWED_PREFIX) ? target : null;
    } catch {
        return null;
    }
}

/** The remembered address, if any and still fresh, without forgetting it (safe to call on every render). */
export function peekPostLoginDestination() {
    return read();
}

/** Returns the remembered address once (and forgets it), or null if none or too old. */
export function takePostLoginDestination() {
    const target = read();
    try {
        sessionStorage.removeItem(KEY);
        localStorage.removeItem(KEY);
    } catch {
        // nothing to forget
    }
    return target;
}
