/**
 * apiBase
 *
 * By default the client calls the backend through a same-origin `/api/...` proxy (Vercel rewrite,
 * nginx, or the webpack dev server), which strips the `/api` prefix. Hosts with no proxy support
 * (e.g. Zoho Catalyst Slate) set the build-time env var `API_BASE_URL` (e.g.
 * `https://scisketch-server.onrender.com`) and the client talks to the server directly instead.
 *
 * When `API_BASE_URL` is empty every function here is a no-op, so proxied builds are unchanged.
 */
// Replaced textually by webpack's DefinePlugin (there is no `process` object in the browser).
const RAW = process.env.API_BASE_URL || '';

export const API_BASE_URL = RAW.replace(/\/+$/, '');

const API_PREFIX = '/api';

/** `/api/foo` -> `<API_BASE_URL>/foo`; anything that is not an `/api` path is returned as is. */
export function apiUrl(url) {
    if (!API_BASE_URL || typeof url !== 'string') return url;
    if (url === API_PREFIX || url.startsWith(`${API_PREFIX}/`) || url.startsWith(`${API_PREFIX}?`)) {
        return API_BASE_URL + url.slice(API_PREFIX.length);
    }
    return url;
}

/**
 * Rewrites `/api/...` for every call that does not go through a helper: `fetch`, and image loads
 * (`<img src>`, Konva/`new Image()`), including `/api/s3/download/...` paths that are stored inside
 * saved scene graphs. Install BEFORE installCsrfFetch so the CSRF/credentials wrapper still sees
 * the original same-origin path and adds its header and `credentials: 'include'`.
 */
export function installApiBase() {
    if (!API_BASE_URL || typeof window === 'undefined' || window.__scisketchApiBaseInstalled) {
        return;
    }

    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
        if (typeof input === 'string') {
            return originalFetch(apiUrl(input), init);
        }
        if (input instanceof Request) {
            const { origin, pathname, search } = new URL(input.url);
            const rewritten = origin === window.location.origin ? apiUrl(pathname + search) : input.url;
            if (rewritten !== input.url) {
                return originalFetch(new Request(rewritten, input), init);
            }
        }
        return originalFetch(input, init);
    };

    const srcDescriptor = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (srcDescriptor && srcDescriptor.set) {
        Object.defineProperty(HTMLImageElement.prototype, 'src', {
            ...srcDescriptor,
            set(value) {
                srcDescriptor.set.call(this, apiUrl(value));
            },
        });
    }

    const originalSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
        if (this instanceof HTMLImageElement && name === 'src') {
            return originalSetAttribute.call(this, name, apiUrl(value));
        }
        return originalSetAttribute.call(this, name, value);
    };

    window.__scisketchApiBaseInstalled = true;
}
