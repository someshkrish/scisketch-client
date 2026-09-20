/**
 * cloudApi.js
 * Client-side wrappers for cloud storage connections (Google Drive now, OneDrive later).
 * The client never holds provider tokens here — the only token it ever sees is the
 * short-lived Picker access token returned by getGooglePickerConfig (Phase 5's picker).
 */

const BASE = '/api/cloud/v1';

async function apiError(res, message) {
    const err = new Error(`${message} (${res.status})`);
    err.status = res.status;
    try {
        const body = await res.json();
        if (body && typeof body.code === 'string') err.code = body.code;
    } catch {
        // Non-JSON error body -- the generic message stands.
    }
    return err;
}


export async function getCloudConnections() {
    const res = await fetch(`${BASE}/connections`);
    if (!res.ok) {
        throw new Error(`Failed to load cloud connections (${res.status})`);
    }
    return res.json();
}

export async function disconnectCloud(provider) {
    const res = await fetch(`${BASE}/connections/${provider}`, { method: 'DELETE' });
    if (!res.ok) {
        throw new Error(`Failed to disconnect ${provider} (${res.status})`);
    }
    return res.json();
}

export async function getGooglePickerConfig() {
    const res = await fetch(`${BASE}/google/picker-config`);
    if (!res.ok) {
        throw new Error(`Google Picker is unavailable (${res.status})`);
    }
    return res.json();
}

export function startCloudConnect(provider, returnTo = '/dashboard/account') {
    // Map the enum-style provider (GOOGLE_DRIVE / ONEDRIVE) to the backend route
    // segment (google / onedrive) so callers never need to know the wire spelling.
    const segment = String(provider).split('_')[0].toLowerCase();
    window.location.assign(
        `${BASE}/${segment}/connect?returnTo=${encodeURIComponent(returnTo)}`
    );
}

/** OneDrive folder browsing is proxied by the server (no provider token in the browser). parentId omitted = drive root. */
export async function listOneDriveFolders(parentId) {
    const qs = parentId ? `?parentId=${encodeURIComponent(parentId)}` : '';
    const res = await fetch(`${BASE}/onedrive/folders${qs}`);
    if (!res.ok) {
        throw await apiError(res, 'Failed to list OneDrive folders');
    }
    return res.json();
}

const routeSegment = (provider) => (String(provider).toUpperCase().startsWith('ONE') ? 'onedrive' : 'google');

/** Creates a folder (parentId omitted = drive root) and resolves { id, name }. */
export async function createCloudFolder(provider, { name, parentId }) {
    const res = await fetch(`${BASE}/${routeSegment(provider)}/folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, ...(parentId && { parentId }) }),
    });
    if (!res.ok) {
        throw await apiError(res, 'Failed to create folder');
    }
    return res.json();
}

/** Which connected drive Play opens slides in (account-wide). */
export async function setSlidesProvider(provider) {
    const res = await fetch(`${BASE}/preferences/slides-provider`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider }),
    });
    if (!res.ok) {
        throw new Error(`Failed to save preference (${res.status})`);
    }
    return res.json();
}
