/**
 * adminApi.js
 * Client-side wrapper for the admin icon-publishing API (Phase 3b).
 */

const BASE = '/api/admin/v1/icons';

export async function listPublishedIcons() {
    const res = await fetch(BASE);
    if (!res.ok) {
        throw new Error(`Failed to load published icons (${res.status})`);
    }
    return res.json();
}

export async function publishIcon(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(BASE, {
        method: 'POST',
        body: formData,
    });
    if (!res.ok) {
        throw new Error(`Failed to publish icon (${res.status})`);
    }
    return res.json();
}
