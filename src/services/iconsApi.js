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

// Phase 11a -- backend-served category/subcategory list (14 categories,
// each with its own subcategories), from SciSketch_Taxonomy_v1.docx §2.
// Any signed-in user can reach this -- same rule as fetchPublishedIcons.
export async function fetchIconTaxonomy() {
    const res = await fetch('/api/icons/v1/taxonomy');
    if (!res.ok) {
        throw new Error(`Failed to load icon taxonomy (${res.status})`);
    }
    return res.json();
}
