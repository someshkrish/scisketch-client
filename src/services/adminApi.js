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

export async function publishIcon(file, name, category) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', name);
    formData.append('category', category);
    const res = await fetch(BASE, {
        method: 'POST',
        body: formData,
    });
    if (!res.ok) {
        throw new Error(`Failed to publish icon (${res.status})`);
    }
    return res.json();
}

// Phase 3g -- replaces a published icon's bytes in place (same fileId).
export async function replaceIcon(fileId, file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE}/${fileId}`, {
        method: 'PUT',
        body: formData,
    });
    if (!res.ok) {
        throw new Error(`Failed to republish icon (${res.status})`);
    }
    return res.json();
}

// Phase 3g -- renames/recategorises a published icon.
export async function renameIcon(fileId, name, category) {
    const formData = new FormData();
    formData.append('name', name);
    formData.append('category', category);
    const res = await fetch(`${BASE}/${fileId}`, {
        method: 'PATCH',
        body: formData,
    });
    if (!res.ok) {
        throw new Error(`Failed to rename icon (${res.status})`);
    }
    return res.json();
}

// Phase 3g -- unpublishes an icon (removes both the object and its row).
export async function deleteIcon(fileId) {
    const res = await fetch(`${BASE}/${fileId}`, {
        method: 'DELETE',
    });
    if (!res.ok) {
        throw new Error(`Failed to delete icon (${res.status})`);
    }
}
