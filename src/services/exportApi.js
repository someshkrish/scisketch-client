/**
 * exportApi.js
 * Client-side wrappers for triggering and polling backend exports.
 */

const BASE = '/api/sketch/v1';

export async function triggerExport(sketchId, { format, slideIds, options }) {
    const res = await fetch(`${BASE}/${sketchId}/exports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format, slideIds, options }),
    });
    if (!res.ok) {
        throw new Error(`Download initiation failed (${res.status})`);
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
