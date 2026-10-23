/**
 * revisionsApi.js
 * Client wrappers for a sketch's saved revisions (named snapshots of an illustration, private to the user who
 * saved them). Server side: RevisionController. Every function throws a RevisionApiError on a non-OK response;
 * the server answers {error, code}, and callers translate `code` with revisionErrorKey() instead of showing
 * server text.
 */

const BASE = '/api/sketch/v1';

const KNOWN_CODES = [
    'NAME_REQUIRED', 'NAME_TOO_LONG', 'NAME_INVALID', 'REVISION_LIMIT', 'STORAGE_QUOTA_EXCEEDED',
    'NOTHING_SAVED', 'NOT_FOUND', 'REVISION_IS_FINAL', 'OWNER_ONLY',
];

export class RevisionApiError extends Error {
    constructor(status, code, message) {
        super(message || `Request failed (${status})`);
        this.name = 'RevisionApiError';
        this.status = status;
        this.code = code || null;
    }
}

/** i18n key for an error: known server codes have their own wording, a lost connection says so, anything else is generic. */
export function revisionErrorKey(error) {
    if (error?.status === 0) return 'revision.error.offline';
    return KNOWN_CODES.includes(error?.code) ? `revision.error.${error.code}` : 'revision.error.generic';
}

async function request(sketchId, suffix = '', options = {}, path = '/revisions') {
    const url = `${BASE}/${encodeURIComponent(sketchId)}${path}${suffix}`;
    const headers = options.body ? { 'Content-Type': 'application/json' } : undefined;
    let res;
    try {
        res = await fetch(url, { credentials: 'include', headers, ...options });
    } catch (e) {
        throw new RevisionApiError(0, null, e.message);
    }
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new RevisionApiError(res.status, body.code, body.error);
    }
    return res.status === 204 ? null : res.json();
}

/** { revisions: [...newest first], baseRevisionId, totalMb, cap } */
export function listRevisions(sketchId) {
    return request(sketchId);
}

/** Saves the sketch as last saved on the server (save pending edits first). */
export function createRevision(sketchId, name) {
    return request(sketchId, '', { method: 'POST', body: JSON.stringify({ name }) });
}

/** The revision's saved document; also makes it the base of the next revision. */
export function restoreRevision(sketchId, revisionId) {
    return request(sketchId, `/${encodeURIComponent(revisionId)}/restore`, { method: 'POST' });
}

export function renameRevision(sketchId, revisionId, name) {
    return request(sketchId, `/${encodeURIComponent(revisionId)}`, { method: 'PATCH', body: JSON.stringify({ name }) });
}

export function deleteRevision(sketchId, revisionId) {
    return request(sketchId, `/${encodeURIComponent(revisionId)}`, { method: 'DELETE' });
}

/** { deleted: [ids], skipped: [{id, code}] } */
export function deleteRevisions(sketchId, ids) {
    return request(sketchId, '/delete', { method: 'POST', body: JSON.stringify({ ids }) });
}

/** Owner only: makes this revision the one viewers and publishing use; null clears it. */
export function setFinalRevision(sketchId, revisionId) {
    return request(sketchId, '', { method: 'PUT', body: JSON.stringify({ revisionId }) }, '/final');
}

/** URL of one slide of a revision drawn as a PNG, for an <img> (the browser sends the session cookie itself). */
export function revisionPreviewUrl(sketchId, revisionId, slideIndex = 0, dpi = 72) {
    return `${BASE}/${encodeURIComponent(sketchId)}/revisions/${encodeURIComponent(revisionId)}/render?slideIndex=${slideIndex}&dpi=${dpi}`;
}
