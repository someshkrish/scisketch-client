/**
 * installCsrfFetch
 *
 * The backend protects its cookie-authenticated, state-changing endpoints by requiring a custom
 * `X-Requested-With` header (see CsrfHeaderFilter on the server). Browsers will not let a
 * cross-site attacker set that header on a forged request, so its presence proves the call came
 * from our own SPA.
 *
 * Rather than touch every `fetch(...)` call site, we install a one-time wrapper around the global
 * `fetch` that attaches the header (and `credentials: 'include'`) to same-origin requests. Existing
 * callers keep working unchanged.
 */
export function installCsrfFetch() {
    if (typeof window === 'undefined' || window.__scisketchCsrfFetchInstalled) {
        return;
    }

    const originalFetch = window.fetch.bind(window);

    window.fetch = (input, init) => {
        const opts = init ? { ...init } : {};
        try {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            const sameOrigin = url.startsWith('/') || url.startsWith(window.location.origin);

            if (sameOrigin) {
                const headers = new Headers(
                    opts.headers || (typeof input !== 'string' && input ? input.headers : undefined)
                );
                if (!headers.has('X-Requested-With')) {
                    headers.set('X-Requested-With', 'XMLHttpRequest');
                }
                opts.headers = headers;
                if (!opts.credentials) {
                    opts.credentials = 'include';
                }
            }
        } catch (_) {
            // If anything goes wrong building headers, fall back to the original call untouched.
            return originalFetch(input, init);
        }
        return originalFetch(input, opts);
    };

    window.__scisketchCsrfFetchInstalled = true;
}
