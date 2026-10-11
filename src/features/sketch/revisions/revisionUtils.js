/**
 * Pure helpers for the revision UI (no React), unit tested in revisionUtils.test.js.
 */

/**
 * The history of one revision: itself, the revision it was based on, and so on back to the first, following
 * `parentId`. Stops at a missing parent (deleted) or a loop, so bad data can never hang the UI.
 * @returns {Array<object>} [self, parent, grandparent, ...] (empty if `id` is unknown)
 */
export function lineageOf(revisions, id) {
    const byId = new Map(revisions.map((r) => [r.id, r]));
    const chain = [];
    const seen = new Set();
    let current = byId.get(id);
    while (current && !seen.has(current.id)) {
        chain.push(current);
        seen.add(current.id);
        current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return chain;
}

/** "420 KB" / "1.3 MB": a size in MB as the user reads it. */
export function formatSize(mb) {
    const value = Number(mb) || 0;
    if (value < 1) return `${Math.max(1, Math.round(value * 1024))} KB`;
    return `${value.toFixed(1)} MB`;
}

/** Total size of the given revisions, for "this frees X". */
export function totalSizeMb(revisions, ids) {
    const wanted = new Set(ids);
    return revisions.filter((r) => wanted.has(r.id)).reduce((sum, r) => sum + (Number(r.sizeMb) || 0), 0);
}
