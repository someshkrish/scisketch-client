/**
 * exportApi.js
 * Client-side wrappers for triggering and polling backend exports.
 */

const BASE = '/api/sketch/v1';

/**
 * `destination` is 'DOWNLOAD' (default) or a cloud provider enum ('GOOGLE_DRIVE', ...).
 * `cloudFolder` ({ id, name }) is only sent right after the user picked a folder.
 * A rejected cloud request carries the server's machine-readable `code` on the thrown error.
 */
export async function triggerExport(sketchId, { format, slideIds, options, destination, cloudFolder }) {
    const res = await fetch(`${BASE}/${sketchId}/exports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            format, slideIds, options,
            ...(destination && destination !== 'DOWNLOAD' && { destination }),
            ...(cloudFolder && { cloudFolder }),
        }),
    });
    if (!res.ok) {
        const err = new Error(`Download initiation failed (${res.status})`);
        err.status = res.status;
        try {
            const body = await res.json();
            if (body && typeof body.code === 'string') err.code = body.code;
        } catch {
            // Non-JSON error body -- the generic message above stands.
        }
        throw err;
    }
    const data = await res.json();
    if (data.status === 'FAILED') {
        throw new Error('Download initiation failed. Try again later');
    }
    return data;
}

export async function pollExportStatus(jobId) {
    const res = await fetch(`${BASE}/exports/${jobId}`);
    if (!res.ok) {
        throw new Error('Failed to poll job status');
    }
    return res.json();
}
