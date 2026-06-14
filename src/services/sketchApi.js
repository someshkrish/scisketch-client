/**
 * sketchApi.js
 * Client-side wrappers for the sketch cloud persistence API (Illustrations, Graphs, Posters).
 *
 * All functions throw on non-OK responses so callers can catch and surface errors.
 */

const BASE = '/api/sketch/v1';

/**
 * Creates a new sketch record on the server.
 * @param {string} name - initial name
 * @param {number} type - 1: Illustration, 2: Graph, 3: Poster
 * @returns {Promise<{id, name, s3Key, sceneGraphUrl, type, ...}>}
 */
export async function createSketch(name = 'Untitled Sketch', type = 1) {
    const res = await fetch(`${BASE}/create`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, type }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Create failed (${res.status})`);
    }
    return res.json();
}

/**
 * Fetch all sketch records for the current user.
 * @returns {Promise<Array>} list of sketches
 */
export async function listSketches({ page = 0, size = 12, sortBy = 'updatedAt', sortDir = 'desc', search, category, folderId } = {}) {
    const params = new URLSearchParams();
    params.append('page', page);
    params.append('size', size);
    params.append('sortBy', sortBy);
    params.append('sortDir', sortDir);
    if (search !== undefined && search !== null && search !== '') params.append('search', search);
    if (category !== undefined && category !== null && category !== '') params.append('category', category);
    if (folderId !== undefined && folderId !== null && folderId !== '') params.append('folderId', folderId);

    const res = await fetch(`${BASE}/list?${params.toString()}`, { credentials: 'include' });
    if (!res.ok) {
        throw new Error(`Failed to load sketches (${res.status})`);
    }
    return res.json();
}

/**
 * Rename a sketch.
 * @param {string} id
 * @param {string} name
 * @returns {Promise<{id, name, ...}>}
 */
export async function renameSketch(id, name) {
    const res = await fetch(`${BASE}/${id}/rename`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
    });
    if (!res.ok) {
        throw new Error(`Rename failed (${res.status})`);
    }
    return res.json();
}

/**
 * Push the current scene-graph state to S3.
 * @param {string} id
 * @param {object} stateJson - the full state object (slides or poster)
 * @param {string} [name]    - optional updated name
 * @returns {Promise<{synced, s3Key}>}
 */
export async function syncSceneGraph(id, stateJson, name) {
    const url = new URL(`${BASE}/${id}/scenegraph`, window.location.origin);
    if (name) url.searchParams.set('name', name);

    const res = await fetch(url.toString(), {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stateJson),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Sync failed (${res.status})`);
    }
    return res.json();
}

/**
 * Push the current scene-graph state to S3 with keepalive option (used in beforeunload).
 * @param {string} id
 * @param {object} stateJson
 * @param {string} [name]
 */
export async function syncSceneGraphKeepalive(id, stateJson, name) {
    const url = new URL(`${BASE}/${id}/scenegraph`, window.location.origin);
    if (name) url.searchParams.set('name', name);

    return fetch(url.toString(), {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stateJson),
        keepalive: true,
    }).catch(() => {});
}

/**
 * Fetch the scene-graph JSON from S3 for an existing sketch.
 * @param {string} id
 * @returns {Promise<object>} parsed scene graph state
 */
export async function fetchSceneGraph(id) {
    const res = await fetch(`${BASE}/${id}/scenegraph`, {
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Fetch failed (${res.status})`);
    }
    return res.json();
}

/**
 * Upload a PNG thumbnail to S3.
 * @param {string} id
 * @param {Blob} thumbBlob - the PNG blob to upload
 * @returns {Promise<{thumbnailKey, thumbnailUrl}>}
 */
export async function uploadThumbnail(id, thumbBlob) {
    const formData = new FormData();
    formData.append('file', thumbBlob, 'thumbnail.png');

    const res = await fetch(`${BASE}/${id}/thumbnail`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Thumbnail upload failed (${res.status})`);
    }
    return res.json();
}

/**
 * Delete a sketch.
 * @param {string} id
 * @returns {Promise<{message, id}>}
 */
export async function deleteSketch(id) {
    const res = await fetch(`${BASE}/${id}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Delete failed (${res.status})`);
    }
    return res.json();
}

/**
 * Fetch all folders for the current user.
 * @returns {Promise<Array>} list of folders
 */
export async function listFolders() {
    const res = await fetch(`${BASE}/folders`, { credentials: 'include' });
    if (!res.ok) {
        throw new Error(`Failed to load folders (${res.status})`);
    }
    return res.json();
}

/**
 * Create a new folder.
 * @param {string} name
 * @returns {Promise<object>} created folder
 */
export async function createFolder(name) {
    const res = await fetch(`${BASE}/folders`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Create folder failed (${res.status})`);
    }
    return res.json();
}

/**
 * Rename a folder.
 * @param {string} id
 * @param {string} name
 * @returns {Promise<object>} updated folder
 */
export async function renameFolder(id, name) {
    const res = await fetch(`${BASE}/folders/${id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Rename folder failed (${res.status})`);
    }
    return res.json();
}

/**
 * Delete a folder.
 * @param {string} id
 * @returns {Promise<object>} status message
 */
export async function deleteFolder(id) {
    const res = await fetch(`${BASE}/folders/${id}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Delete folder failed (${res.status})`);
    }
    return res.json();
}

/**
 * Move a sketch to a folder (or out of a folder if folderId is null/empty).
 * @param {string} sketchId
 * @param {string|null} folderId
 * @returns {Promise<object>} updated sketch
 */
export async function moveSketch(sketchId, folderId) {
    const res = await fetch(`${BASE}/${sketchId}/move`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderId }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Move failed (${res.status})`);
    }
    return res.json();
}

