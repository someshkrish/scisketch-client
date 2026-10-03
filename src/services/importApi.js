/**
 * importApi.js
 * Client wrappers for the image-import API: the paginated pickers (illustrations, their slides, graphs,
 * uploads) and the two imports (slide / graph rendered at a chosen resolution into a new upload).
 * Server side: ImportPickerController, ImageImportController, S3Controller.listUploads.
 *
 * Every function throws an ImportApiError on a non-OK response. The server answers with Spring's
 * default error body (no message text), so callers map `status` to a translated message with
 * importErrorKey() instead of showing server text.
 */

const BASE = '/api/import/v1';

export class ImportApiError extends Error {
    constructor(status, message) {
        super(message || `Request failed (${status})`);
        this.name = 'ImportApiError';
        this.status = status;
    }
}

/** i18n key for an error: 403/404/413/422/429/502 have their own wording, anything else is generic. */
export function importErrorKey(error) {
    const status = error?.status;
    return [400, 403, 404, 413, 422, 429, 502].includes(status)
        ? `imageImport.error.${status}`
        : 'imageImport.error.generic';
}

async function request(url, options = {}) {
    let res;
    try {
        res = await fetch(url, { credentials: 'include', ...options });
    } catch (e) {
        throw new ImportApiError(0, e.message);
    }
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ImportApiError(res.status, body.error || body.message);
    }
    return res.json();
}

function query(params) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') q.append(k, v);
    });
    return q.toString();
}

/** Illustrations the caller owns (scope 'mine') or that are shared with them ('shared'), one page. */
export function listImportIllustrations({ scope = 'mine', search, page = 0, size = 12, sort = 'updatedAt', dir = 'desc' } = {}) {
    return request(`${BASE}/illustrations?${query({ scope, search, page, size, sort, dir })}`);
}

/** One page of an illustration's slides, in slide order. */
export function listImportSlides(illustrationId, { page = 0, size = 6 } = {}) {
    return request(`${BASE}/illustrations/${encodeURIComponent(illustrationId)}/slides?${query({ page, size })}`);
}

/** Graphs (with a rendered image) in sketches the caller owns ('mine') or that are shared with them ('shared'). */
export function listImportGraphs({ scope = 'mine', search, datasetId, page = 0, size = 12, sort = 'updatedAt', dir = 'desc' } = {}) {
    return request(`${BASE}/graphs?${query({ scope, search, datasetId, page, size, sort, dir })}`);
}

/** The caller's own uploaded images, one page (the paged form of GET /s3/uploads). */
export function listUploadsPage({ page = 0, size = 12, search } = {}) {
    return request(`/api/s3/uploads?${query({ page, size, search })}`);
}

/**
 * Renders one slide as a new PNG upload.
 * With frameWidthIn/frameHeightIn (the poster image frame, inches) dpi is the resolution inside that
 * frame; without them dpi is relative to the slide's own size (96 = native).
 * @returns {Promise<{fileId, url, width, height, dpi, requestedDpi, capped, sizeMb, name}>}
 */
export function importSlide({ targetSketchId, sketchId, slideId, dpi, frameWidthIn, frameHeightIn }) {
    return request(`${BASE}/slide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetSketchId, sketchId, slideId, dpi, frameWidthIn, frameHeightIn }),
    });
}

/** Re-draws one graph from the chart request the client built, as a new PNG upload. Same result shape as importSlide. */
export function importGraph({ targetSketchId, graphId, chartType, body, dpi }) {
    return request(`${BASE}/graph`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetSketchId, graphId, chartType, body, dpi }),
    });
}
