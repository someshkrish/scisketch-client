/**
 * uploadsApi.js
 * Phase 10a -- client wrapper for the ingest endpoints (POST /s3/upload,
 * GET /s3/uploads). The server side already existed and needed no backend
 * work beyond adding the listing endpoint -- this is the first client ever
 * to call POST /s3/upload.
 */

const BASE = '/api/s3';

export async function uploadImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE}/upload`, {
        method: 'POST',
        body: formData,
    });
    if (!res.ok) {
        let message = `Upload failed (${res.status})`;
        try {
            const body = await res.json();
            if (body?.error) message = body.error;
        } catch (e) {
            // Response body wasn't JSON (e.g. a container-level error page) -- fall back to the status.
        }
        throw new Error(message);
    }
    return res.json();
}

export async function listUploads() {
    const res = await fetch(`${BASE}/uploads`);
    if (!res.ok) {
        throw new Error(`Failed to load uploads (${res.status})`);
    }
    return res.json();
}
