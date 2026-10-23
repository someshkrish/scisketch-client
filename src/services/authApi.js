/**
 * authApi.js
 * Client-side wrappers for the authentication and user accounts APIs.
 */

async function parseJson(response) {
    const text = await response.text();
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

export async function getProviders() {
    const response = await fetch('/api/auth/v1/providers', { credentials: 'include' });
    if (!response.ok) {
        throw new Error(`Failed to load providers (${response.status})`);
    }
    return parseJson(response);
}

export async function getMe() {
    const response = await fetch('/api/auth/v1/me', { credentials: 'include' });
    if (!response.ok) {
        throw new Error(`Failed to refresh session (${response.status})`);
    }
    const profile = await parseJson(response);
    // A host that answers unknown paths with index.html (200) is not a signed-in session.
    if (!profile || typeof profile !== 'object') {
        throw new Error('Failed to refresh session (response was not a profile)');
    }
    return profile;
}

export async function login({ email, password }) {
    const response = await fetch('/api/auth/v1/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailId: email, password }),
    });
    const payload = await parseJson(response);
    if (!response.ok) {
        throw new Error(payload?.error || 'Unable to sign in.');
    }
    return payload;
}

export async function register({ displayName, email, password }) {
    const response = await fetch('/api/accounts/v1/create', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userName: displayName, emailId: email, password }),
    });
    const payload = await parseJson(response);
    if (!response.ok) {
        throw new Error(payload?.error || 'Unable to create account.');
    }
    return payload;
}

/** Switches the session's active org server-side -- the server reissues the
 * `jwt_token` cookie with the new `activeOrgId` claim (the old token is simply
 * superseded, never blocklisted, same as every other re-login). Every
 * workspace-scoped request after this resolves the new org via that claim,
 * not anything the client sends -- so callers must force a full reload after
 * this succeeds (see OrganizationContext.switchTo) rather than just updating
 * local state, or already-mounted components (the sidebar's fetched folders,
 * in particular) would keep showing the old workspace's data. */
export async function switchWorkspace(orgId) {
    const response = await fetch(`/api/accounts/v1/workspace/${encodeURIComponent(orgId)}`, {
        method: 'POST',
        credentials: 'include',
    });
    const payload = await parseJson(response);
    if (!response.ok) {
        throw new Error(payload?.error || 'Unable to switch workspace.');
    }
    return payload;
}

/** Sets a password (an OAuth-only account with none yet -- omit `currentPassword`) or
 * changes an existing one (`currentPassword` required, verified server-side). One
 * endpoint either way -- see AuthService.setOrChangePassword. The server reissues the
 * session cookie (sessionVersion bumps, invalidating every other open session/device),
 * so the caller should refresh auth state (useAuth().refreshSession) after this to pick
 * up the updated `hasPassword`/`providers`. */
export async function setPassword({ currentPassword, newPassword } = {}) {
    const response = await fetch('/api/auth/v1/password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
    });
    const payload = await parseJson(response);
    if (!response.ok) {
        throw new Error(payload?.error || 'Unable to update password.');
    }
    return payload;
}

/** Uploads (or replaces) the caller's profile photo -- see AuthService.uploadAvatar. The
 * server doesn't reissue the session cookie for this (unlike setPassword), so the caller
 * should refresh auth state (useAuth().refreshSession) after this to pick up the new
 * `avatarUrl`. */
export async function uploadAvatar(file) {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch('/api/auth/v1/avatar', {
        method: 'POST',
        credentials: 'include',
        body: formData,
    });
    const payload = await parseJson(response);
    if (!response.ok) {
        throw new Error(payload?.error || 'Unable to upload photo.');
    }
    return payload;
}

/** The signed-in user's persisted preferences (today just `language`, the small numeric
 * code from the server's Language enum -- 1=English, 2=Tamil, 3=Hindi, matching
 * I18nContext's SUPPORTED_LOCALES ordering). 401s for an anonymous caller -- I18nContext
 * treats that as "no server preference, use what's locally detected" rather than an error. */
export async function getLanguagePreference() {
    const response = await fetch('/api/auth/v1/preferences', { credentials: 'include' });
    if (!response.ok) {
        const err = new Error('Failed to load language preference');
        err.status = response.status;
        throw err;
    }
    return parseJson(response);
}

export async function setLanguagePreference(languageCode) {
    const response = await fetch('/api/auth/v1/preferences', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: languageCode }),
    });
    if (!response.ok) {
        const err = new Error('Failed to save language preference');
        err.status = response.status;
        throw err;
    }
    return parseJson(response);
}

export async function logout() {
    const response = await fetch('/api/auth/v1/logout', {
        method: 'POST',
        credentials: 'include',
    });
    if (!response.ok) {
        throw new Error(`Logout failed (${response.status})`);
    }
    return parseJson(response);
}
