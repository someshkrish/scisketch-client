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
