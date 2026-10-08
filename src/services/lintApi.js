/**
 * lintApi.js
 * The slide lint rules' shared definition (thresholds + message keys) served by the backend at /lint/v1/rules. The Java rules behind the MCP
 * lint_slide tool read the same file, so the editor's lint button (features/sketch/lint) and the MCP tool use the same numbers.
 * Cached for the page's lifetime; a failed load is retried on the next call.
 */
const BASE = '/api/lint/v1';

let cached = null;

export function getLintRules() {
    if (!cached) {
        cached = fetch(`${BASE}/rules`, { credentials: 'include' })
            .then(async (res) => {
                const body = await res.json().catch(() => null);
                // same guard as i18nApi: a dev server answering an unknown /api path with index.html must not count as success
                if (!res.ok || !body || !Array.isArray(body.rules)) throw new Error(`Failed to load lint rules (${res.status})`);
                return body;
            })
            .catch((err) => {
                cached = null;
                throw err;
            });
    }
    return cached;
}
