/**
 * installApiErrorReporter
 *
 * Global API failure detection. Wraps `window.fetch` (install AFTER installCsrfFetch) and, for
 * same-origin calls, announces server failures -- any 5xx response, or a network-level failure --
 * on `window` as a `scisketch:api-error` CustomEvent. `GlobalApiErrorToast` listens and shows one
 * neutral toast, so no individual caller has to remember to surface "the server blew up".
 *
 * The response is returned untouched, so existing per-call handling keeps working. A call that
 * already shows its own UI for failures can opt out with `fetch(url, { suppressErrorToast: true })`.
 * Client errors (4xx) are deliberately NOT reported: they're expected control flow (validation,
 * 401 -> sign-in, 403, 404) and callers present them in context.
 */
export const API_ERROR_EVENT = 'scisketch:api-error';

export function installApiErrorReporter() {
    if (typeof window === 'undefined' || window.__scisketchApiErrorReporterInstalled) {
        return;
    }

    const originalFetch = window.fetch.bind(window);

    const report = (detail) => {
        window.dispatchEvent(new CustomEvent(API_ERROR_EVENT, { detail }));
    };

    window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        const sameOrigin = url.startsWith('/') || url.startsWith(window.location.origin);
        const suppress = !!(init && init.suppressErrorToast);

        let response;
        try {
            response = await originalFetch(input, init);
        } catch (err) {
            // AbortError = the caller cancelled on purpose (unmount, superseded request).
            if (sameOrigin && !suppress && err?.name !== 'AbortError') {
                report({ url, status: 0, networkError: true });
            }
            throw err;
        }

        if (sameOrigin && !suppress && response.status >= 500) {
            report({ url, status: response.status });
        }
        return response;
    };

    window.__scisketchApiErrorReporterInstalled = true;
}
