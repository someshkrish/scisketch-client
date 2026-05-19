/**
 * posterApi.js
 *
 * Client-side wrappers for the poster layout computation API.
 * These endpoints run applySectionInsertion, canDrop, and healLayoutState
 * server-side so the algorithms are never shipped in the frontend bundle.
 */

const BASE = '/api/sketch/v1/poster';

/**
 * Compute the new layoutState after inserting a section or content node.
 *
 * Handles both root-level section insertion (INSERT_SECTION / ADD_SECTION)
 * and nested content insertion (INSERT_CONTENT).
 *
 * For content insertions, pass parentSubType and existingChildSubTypes so the
 * server can run the canDrop rule check before applying the layout.
 *
 * @param {object} payload
 * @param {object} payload.layoutState          - current layout state map
 * @param {number} payload.numCols
 * @param {number} payload.numRows
 * @param {object} payload.insertion            - SectionInsertion descriptor
 * @param {string} payload.newSectionId         - pre-generated ID for the new node
 * @param {string} payload.subType              - "section" | "title" | "text" | "imageContainer" | "caption"
 * @param {string} [payload.parentSubType]      - set for content insertions
 * @param {string[]} [payload.existingChildSubTypes] - set for content insertions
 *
 * @returns {Promise<{ layoutState, numCols, numRows, allowed, reason }>}
 * @throws if the network request fails
 */
export async function insertPosterSection(payload) {
    const res = await fetch(`${BASE}/insert-section`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.reason || `Insert failed (${res.status})`);
    }
    return res.json();
}

/**
 * Heal the layoutState after a node has been deleted.
 * Expands adjacent neighbors to fill the vacated grid cell.
 *
 * @param {object} layoutState   - layout state before deletion (with the deleted node still present)
 * @param {object} deletedNode   - the LayoutNode that was removed { id, row, col, rowSpan, colSpan }
 *
 * @returns {Promise<{ layoutState }>}
 * @throws if the network request fails
 */
export async function healPosterLayout(layoutState, deletedNode) {
    const res = await fetch(`${BASE}/heal-layout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ layoutState, deletedNode }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Heal failed (${res.status})`);
    }
    return res.json();
}
