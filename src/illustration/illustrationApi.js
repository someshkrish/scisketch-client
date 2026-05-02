/**
 * illustrationApi.js
 * Client-side wrappers for the illustration cloud persistence API.
 *
 * All functions throw on non-OK responses so callers can catch and surface errors.
 */

const BASE = '/api/illustration/v1';

/**
 * Creates a new illustration record on the server.
 * @param {string} name - initial illustration name
 * @returns {Promise<{id, name, s3Key, sceneGraphUrl, ...}>}
 */
export async function createIllustration(name = 'Untitled Illustration') {
    const res = await fetch(`${BASE}/create`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Create failed (${res.status})`);
    }
    return res.json();
}

/**
 * Push the current scene-graph state to S3.
 * @param {string} illustrationId
 * @param {object} stateJson - the full slides state object
 * @param {string} [name]    - optional updated illustration name
 * @returns {Promise<{synced, s3Key}>}
 */
export async function syncSceneGraph(illustrationId, stateJson, name) {
    const url = new URL(`${BASE}/${illustrationId}/scenegraph`, window.location.origin);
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
 * Fetch the scene-graph JSON from S3 for an existing illustration.
 * @param {string} illustrationId
 * @returns {Promise<object>} parsed scene graph state
 */
export async function fetchSceneGraph(illustrationId) {
    const res = await fetch(`${BASE}/${illustrationId}/scenegraph`, {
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
 * @param {string} illustrationId
 * @param {Blob} thumbBlob - the PNG blob to upload
 * @returns {Promise<{thumbnailKey, thumbnailUrl}>}
 */
export async function uploadThumbnail(illustrationId, thumbBlob) {
    const formData = new FormData();
    formData.append('file', thumbBlob, 'thumbnail.png');

    const res = await fetch(`${BASE}/${illustrationId}/thumbnail`, {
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
 * Delete an illustration.
 * @param {string} illustrationId
 * @returns {Promise<{message, id}>}
 */
export async function deleteIllustration(illustrationId) {
    const res = await fetch(`${BASE}/${illustrationId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Delete failed (${res.status})`);
    }
    return res.json();
}
