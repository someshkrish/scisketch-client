/**
 * i18nApi.js
 * Client-side wrapper for the backend-served UI-text bundles under /i18n/v1 -- mirrors
 * notificationsApi.js's requireJson() conventions (see that file's docstring for the full
 * reasoning: a "200 OK but not real JSON" response is treated as a failure, guarding
 * against a dev server's SPA fallback answering an unmatched /api/... path with index.html).
 */

const BASE = '/api/i18n/v1';

async function requireJson(response, label) {
    const text = await response.text();
    let parsed = null;
    if (text) {
        try {
            parsed = JSON.parse(text);
        } catch {
            // Not JSON — handled below, either as a masked-success case or ignored on error.
        }
    }

    if (!response.ok) {
        const err = new Error(parsed?.error || `${label} (${response.status})`);
        err.status = response.status;
        throw err;
    }
    if (text && parsed === null) {
        const err = new Error(`${label}: response was not JSON`);
        err.status = response.status;
        throw err;
    }
    return parsed;
}

/** Flat translation-key -> value map for one locale. Server falls back to English for an
 * unsupported locale code, so this never needs a client-side fallback of its own. */
export async function getBundle(locale) {
    const res = await fetch(`${BASE}/bundle/${locale}`, { credentials: 'include' });
    return requireJson(res, 'Failed to load translations');
}

/** [{code, nativeName}] for the language switcher. */
export async function getLocales() {
    const res = await fetch(`${BASE}/locales`, { credentials: 'include' });
    return requireJson(res, 'Failed to load locales');
}
