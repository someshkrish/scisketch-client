/**
 * oauthApi.js
 * The consent screen's two calls (see features/oauth). Both need the signed-in session cookie;
 * the global fetch wrapper adds the X-Requested-With header the server's CSRF filter requires.
 * Errors carry the OAuth `error` code and, when the server verified the app and its redirect
 * address, a `redirectTo` that sends the user back to the app with that error.
 */

const BASE = '/api/oauth/v1';

async function oauthError(res) {
    let payload = null;
    try {
        payload = await res.json();
    } catch {
        payload = null;
    }
    const err = new Error(payload?.error_description || `OAuth request failed (${res.status})`);
    err.status = res.status;
    err.code = payload?.error || 'generic';
    err.redirectTo = payload?.redirectTo || null;
    return err;
}

/** `params` are the raw OAuth query parameters the app sent. -> { client, scopes, workspaces } */
export async function getAuthorizeInfo(params) {
    const res = await fetch(`${BASE}/authorize-info?${new URLSearchParams(params)}`, { credentials: 'include' });
    if (!res.ok) throw await oauthError(res);
    return res.json();
}

/** `decision`: 'allow' | 'deny'. -> { redirectTo } the address to send the browser to next. */
export async function submitAuthorizeDecision({ params, decision, scopes, orgId }) {
    const res = await fetch(`${BASE}/authorize`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            clientId: params.client_id,
            redirectUri: params.redirect_uri,
            scope: params.scope,
            responseType: params.response_type,
            codeChallenge: params.code_challenge,
            codeChallengeMethod: params.code_challenge_method,
            state: params.state,
            resource: params.resource,
            decision,
            scopes,
            orgId,
        }),
    });
    if (!res.ok) throw await oauthError(res);
    return res.json();
}
