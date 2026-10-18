/**
 * apiTokensApi.js
 * Client-side wrappers for personal access tokens (Account Settings -> API access), which let an
 * MCP client such as Claude act on the user's behalf. The secret is returned exactly once, by
 * createApiToken -- it can never be read again, so callers must show it immediately.
 */

const BASE = '/api/accounts/v1/tokens';

async function apiError(res, message) {
    const err = new Error(`${message} (${res.status})`);
    err.status = res.status;
    return err;
}

/** Hand-made tokens and the apps the user approved through OAuth: `{ tokens, apps }`. */
export async function listApiAccess() {
    const res = await fetch(BASE, { credentials: 'include' });
    if (!res.ok) throw await apiError(res, 'Failed to load API access');
    const body = await res.json();
    return { tokens: body.tokens || [], apps: body.apps || [] };
}

export async function listApiTokens() {
    return (await listApiAccess()).tokens;
}

/** The scope catalogue: [{ scope, group, destructive }]. */
export async function listApiTokenScopes() {
    const res = await fetch(`${BASE}/scopes`, { credentials: 'include' });
    if (!res.ok) throw await apiError(res, 'Failed to load API scopes');
    return (await res.json()).scopes || [];
}

/** `{ name, scopes: string[], expiresInDays, orgId }` -> the token plus its one-time `secret`. */
export async function createApiToken({ name, scopes, expiresInDays, orgId }) {
    const res = await fetch(BASE, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, scopes, expiresInDays, orgId }),
    });
    if (!res.ok) throw await apiError(res, 'Failed to create API token');
    return res.json();
}

/** Revokes a hand-made token or disconnects an approved app: both are one record on the server. */
export async function revokeApiToken(id) {
    const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
    if (!res.ok) throw await apiError(res, 'Failed to revoke API token');
}
