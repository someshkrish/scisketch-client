/**
 * cloudApi.js
 * Client-side wrappers for cloud storage connections (Google Drive now, OneDrive later).
 * The client never holds provider tokens here — the only token it ever sees is the
 * short-lived Picker access token returned by getGooglePickerConfig (Phase 5's picker).
 */

const BASE = '/api/cloud/v1';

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
