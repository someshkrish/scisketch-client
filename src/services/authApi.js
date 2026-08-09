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
    return parseJson(response);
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
