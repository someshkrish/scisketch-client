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
 * Fetch one sketch by id -- access-checked (owner or a share), not owner-only.
 * Used by the share-link redirect page to learn `type` before routing into an editor.
 * @param {string} id
 */
export async function getSketch(id) {
    const res = await fetch(`${BASE}/${id}`, { credentials: 'include' });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to load sketch (${res.status})`);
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
        const body = await res.json().catch(() => ({}));
        // status lets callers tell an expired session (401) from a server error (AS1).
        throw Object.assign(new Error(body.error || `Sync failed (${res.status})`), { status: res.status });
    }
    return res.json();
}

// Browsers cap keepalive request bodies (64 KiB in the spec, lower in practice: Chrome here rejects
// between 30 and 40 KB), and a rejected keepalive fetch used to be swallowed, so a large sketch lost its
// closing save without a trace (KA1). Above this size we do not even try keepalive.
const KEEPALIVE_MAX_BYTES = 30_000;

/**
 * Push the current scene-graph state to S3 as the page unloads (used in beforeunload).
 * Tries a keepalive request first, which can outlive the page. If the body is too large for keepalive or
 * the browser rejects it, falls back to a normal request: beforeunload keeps the page alive while the
 * browser's "Leave site?" prompt is open, so it usually has time to finish.
 * @param {string} id
 * @param {object} stateJson
 * @param {string} [name]
 */
export async function syncSceneGraphKeepalive(id, stateJson, name) {
    const url = new URL(`${BASE}/${id}/scenegraph`, window.location.origin);
    if (name) url.searchParams.set('name', name);

    const init = {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stateJson),
    };

    if (init.body.length <= KEEPALIVE_MAX_BYTES) {
        try {
            return await fetch(url.toString(), { ...init, keepalive: true });
        } catch {
            // keepalive refused (quota or size): retry below without it
        }
    }
    return fetch(url.toString(), init).catch(() => {});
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
 * Folders shared directly with the current user (by name or by org) -- backs the
 * sidebar's "Shared with me" tree. Each entry is `{id, name, permission, sharedBy: {name}}`.
 */
export async function listSharedFolders() {
    const res = await fetch(`${BASE}/folders/shared-with-me`, { credentials: 'include' });
    if (!res.ok) {
        throw new Error(`Failed to load shared folders (${res.status})`);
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

// ── Sharing (folders and sketches) ──────────────────────────────────────────
// See FILE_FOLDER_SHARING_DESIGN.md server-side. `resourceType` is 'FOLDER' or
// 'SKETCH' -- the two share exactly the same request/response shapes, just
// different URL prefixes, so one small set of functions covers both rather
// than duplicating each one twice.

function shareCollectionUrl(resourceType, resourceId) {
    return resourceType === 'FOLDER' ? `${BASE}/folders/${resourceId}/shares` : `${BASE}/${resourceId}/shares`;
}

function shareResourceUrl(resourceType, shareId) {
    return resourceType === 'FOLDER' ? `${BASE}/folders/shares/${shareId}` : `${BASE}/shares/${shareId}`;
}

/** Active shares on a folder/sketch -- the share dialog's "People with access" list.
 * Each entry is `{ id, permission, createdAt, user?: {id,name,email}, org?: {id,name} }`
 * (exactly one of `user`/`org` is present). Requires owner-or-EDIT access. */
export async function listShares(resourceType, resourceId) {
    const res = await fetch(shareCollectionUrl(resourceType, resourceId), { credentials: 'include' });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to load shares (${res.status})`);
    }
    return res.json();
}

/** Exactly one of `userId` (picked from OrgMemberPicker), `email` (typed for someone
 * outside the org -- a 404 means no account exists for it yet), or `orgId` (share with
 * every active member of an org you belong to) must be set, alongside `permission`
 * ('VIEW' | 'EDIT'). A 403 with an "External sharing is off for..." message means the
 * org's allowExternalSharing flag blocked an external-email share -- show it inline,
 * don't treat it as a generic failure. */
export async function createShare(resourceType, resourceId, { userId, email, orgId, permission }) {
    const res = await fetch(shareCollectionUrl(resourceType, resourceId), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, email, orgId, permission }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const shareError = new Error(err.error || `Failed to share (${res.status})`);
        shareError.status = res.status;
        throw shareError;
    }
    return res.json();
}

/** `cascade` also revokes anyone who got access re-shared from this share --
 * see AccessControlService's lineage-tracked cascading revocation. */
export async function revokeShare(resourceType, shareId, { cascade = false } = {}) {
    const res = await fetch(`${shareResourceUrl(resourceType, shareId)}?cascade=${cascade}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to remove access (${res.status})`);
    }
    return res.json();
}

/** Can only lower a permission (VIEW from EDIT) -- raising one is a new createShare()
 * call instead, since "highest grant wins" resolves correctly even with two share rows
 * for the same person. */
export async function downgradeShare(resourceType, shareId, permission, { cascade = false } = {}) {
    const res = await fetch(`${shareResourceUrl(resourceType, shareId)}?cascade=${cascade}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permission }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to update permission (${res.status})`);
    }
    return res.json();
}

// ── Share links ("General access") ──────────────────────────────────────────
// See SHARING_LINKS_DESIGN.md server-side. At most one active link exists per
// resource -- getShareLink returns null when general access is off.

function shareLinkUrl(resourceType, resourceId) {
    return resourceType === 'FOLDER' ? `${BASE}/folders/${resourceId}/share-link` : `${BASE}/${resourceId}/share-link`;
}

/** `{token, permission, createdAt, restrictedToOrg?: {id,name}}`, or `null` if
 * general access is currently off for this resource. Requires owner-or-EDIT access. */
export async function getShareLink(resourceType, resourceId) {
    const res = await fetch(shareLinkUrl(resourceType, resourceId), { credentials: 'include' });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to load share link (${res.status})`);
    }
    // The server sends an empty body (not the literal `null`) when general access is
    // off -- res.json() throws on an empty string, so read as text first.
    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

/** Turns general access on, or changes its permission/org-restriction -- either
 * always issues a fresh token (see AccessControlService.createShareLink), same
 * "raise = new grant, not an upsert" pattern named sharing already uses. Pass
 * `restrictToOrgId: null` for a fully public link, or an org id the caller
 * belongs to for "Anyone at {org} with the link". A 403 here means the org's
 * allowExternalSharing flag blocked a public link -- show it inline. */
export async function createShareLink(resourceType, resourceId, { permission, restrictToOrgId = null } = {}) {
    const res = await fetch(shareLinkUrl(resourceType, resourceId), {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permission, restrictToOrgId }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const linkError = new Error(err.error || `Failed to create share link (${res.status})`);
        linkError.status = res.status;
        throw linkError;
    }
    return res.json();
}

/** Turns general access back off. Anyone who already redeemed the link keeps the
 * access they were granted -- see SHARING_LINKS_DESIGN.md's "revoke is explicit"
 * convention; this doesn't cascade-revoke those shares. */
export async function revokeShareLink(resourceType, resourceId) {
    const res = await fetch(shareLinkUrl(resourceType, resourceId), {
        method: 'DELETE',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to turn off the link (${res.status})`);
    }
    return res.json();
}

/** Redeems a link token -- provisions a share for the caller if they don't already
 * have enough access, and returns where to navigate: `{resourceType, resourceId, permission}`. */
export async function resolveShareLink(token) {
    const res = await fetch(`${BASE}/share-links/resolve/${token}`, {
        method: 'POST',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const linkError = new Error(err.error || `Failed to open link (${res.status})`);
        linkError.status = res.status;
        throw linkError;
    }
    return res.json();
}

/**
 * "Shared files" -- sketches shared with the current user (directly, via an org,
 * or inherited from a shared folder), excluding anything they own themselves.
 * Each item is a normal sketch DTO plus `permission` and `owner: {name, email}`.
 */
export async function listSharedWithMe({ page = 0, size = 12, search } = {}) {
    const params = new URLSearchParams();
    params.append('page', page);
    params.append('size', size);
    if (search !== undefined && search !== null && search !== '') params.append('search', search);

    const res = await fetch(`${BASE}/shared-with-me?${params.toString()}`, { credentials: 'include' });
    if (!res.ok) {
        throw new Error(`Failed to load shared files (${res.status})`);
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
 * Fetches a published creation's public provenance record -- the target of a
 * citable "verification link," reachable without a session.
 */
export async function getVerification(publishedSketchId) {
    const res = await fetch(`${BASE}/verify/${publishedSketchId}`, {
        method: 'GET',
        credentials: 'include',
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to fetch verification record (${res.status})`);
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




