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

/**
 * Checks publication status and history for a given sketch ID.
 * @param {string} sketchId
 * @returns {Promise<{isPublished: boolean, publications: Array}>}
 */
export async function getSketchPublications(sketchId) {
    const res = await fetch(`${BASE}/${sketchId}/publications`, {
        method: 'GET',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to fetch publications history (${res.status})`);
    }
    return res.json();
}

/**
 * Publishes or republishes a sketch layout or slide template.
 * @param {object} payload - description, references, acknowledgements, activeSlideIndex, publishType, existingPublishedSketchId
 * @returns {Promise<{publishedSketchId, name, sketchPath, thumbnailPath}>}
 */
export async function publishSketch(payload) {
    const res = await fetch(`${BASE}/publish`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to publish template (${res.status})`);
    }
    return res.json();
}

/**
 * Fetches the predefined categories list from server.
 * @returns {Promise<Array<string>>}
 */
export async function listPredefinedCategories() {
    const res = await fetch(`${BASE}/published/categories`, {
        method: 'GET',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to fetch categories (${res.status})`);
    }
    return res.json();
}

/**
 * Fetch slide metadata from the database for an existing sketch.
 * @param {string} id
 * @returns {Promise<{slidesCount: number, slides: Array<{slideId: string, slideName: string}>}>}
 */
export async function fetchSketchMeta(id) {
    const res = await fetch(`${BASE}/${id}/meta`, {
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Fetch failed (${res.status})`);
    }
    return res.json();
}

/**
 * Fetches the community published templates.
 * @param {object} params - type, search, category, sortBy, page, size
 * @returns {Promise<{content: Array, totalElements, totalPages, number, size}>}
 */
export async function listPublishedTemplates({ type, search, category, sortBy, page = 0, size = 100 } = {}) {
    const params = new URLSearchParams();
    if (type !== undefined && type !== null) params.append('type', type);
    if (search) params.append('search', search);
    if (category) params.append('category', category);
    if (sortBy) params.append('sortBy', sortBy);
    params.append('page', page);
    params.append('size', size);

    const res = await fetch(`${BASE}/published?${params.toString()}`, {
        method: 'GET',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to list templates (${res.status})`);
    }
    return res.json();
}

/**
 * Fetches single published template details.
 */
export async function getPublishedTemplate(id) {
    const res = await fetch(`${BASE}/published/${id}`, {
        method: 'GET',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to fetch template details (${res.status})`);
    }
    return res.json();
}

/**
 * Clones a published template for the current user.
 */
export async function useTemplate(id) {
    const res = await fetch(`${BASE}/published/${id}/use`, {
        method: 'POST',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to use template (${res.status})`);
    }
    return res.json();
}

/**
 * Likes a template.
 */
export async function likeTemplate(id) {
    const res = await fetch(`${BASE}/published/${id}/like`, {
        method: 'POST',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to like template (${res.status})`);
    }
    return res.json();
}

/**
 * Lists all profiles/creators paginated.
 */
export async function listCreators({ page = 0, size = 10, search = '' } = {}) {
    const params = new URLSearchParams();
    params.append('page', page);
    params.append('size', size);
    if (search) {
        params.append('search', search);
    }
    const res = await fetch(`/api/creator/v1?${params.toString()}`, {
        method: 'GET',
        credentials: 'include',
    });
    if (!res.ok) {
        throw new Error(`Failed to list creators (${res.status})`);
    }
    return res.json();
}




