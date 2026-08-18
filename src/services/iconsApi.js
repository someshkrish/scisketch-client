/**
 * iconsApi.js
 * Phase 3e -- read-only published-icons listing for any signed-in user
 * (not admin-gated, unlike adminApi.js's listPublishedIcons which hits the
 * /admin/v1/icons management endpoint).
 */

export async function fetchPublishedIcons() {
    const res = await fetch('/api/icons/v1/published');
    if (!res.ok) {
        throw new Error(`Failed to load published icons (${res.status})`);
    }
    return res.json();
}
