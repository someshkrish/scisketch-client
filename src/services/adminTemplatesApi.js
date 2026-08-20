/**
 * adminTemplatesApi.js
 * Phase 5a -- admin oversight of published templates (PublishedSketch).
 * Publishing itself is unchanged and open to any signed-in user via the
 * existing POST /sketch/v1/publish; this only adds review + unpublish.
 */

const BASE = '/api/admin/v1/templates';

export async function listAdminTemplates() {
    const res = await fetch(BASE);
    if (!res.ok) {
        throw new Error(`Failed to load templates (${res.status})`);
    }
    return res.json();
}

export async function unpublishTemplate(id) {
    const res = await fetch(`${BASE}/${id}`, {
        method: 'DELETE',
    });
    if (!res.ok) {
        throw new Error(`Failed to unpublish template (${res.status})`);
    }
}
