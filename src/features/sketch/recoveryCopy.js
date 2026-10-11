/**
 * Local recovery copy of a signed-in user's unsaved sketch, written when autosave learns the session has
 * expired (a 401) so closing the tab cannot lose the work (AS1). One slot per mode + sketch id, separate
 * from the anonymous draft slot (anonDraft.js). Cleared on the next successful save; offered back on the
 * next open of the same sketch, never restored silently.
 */

const KEY_PREFIX = 'scisketch:recovery:';

function storageKey(mode, id) {
    return `${KEY_PREFIX}${mode === 'poster' ? 'poster' : 'illustration'}:${id}`;
}

/** Returns `{ id, state, updatedAt }`, or null if there is none / it is corrupt (never throws). */
export function readRecoveryCopy(mode, id) {
    try {
        const raw = localStorage.getItem(storageKey(mode, id));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !parsed.state) return null;
        return parsed;
    } catch {
        return null;
    }
}

export function writeRecoveryCopy(mode, id, state) {
    try {
        localStorage.setItem(storageKey(mode, id), JSON.stringify({ id, state, updatedAt: Date.now() }));
    } catch {
        // Storage full/blocked: the copy simply will not exist; the banner still warns the user.
    }
}

export function clearRecoveryCopy(mode, id) {
    try {
        localStorage.removeItem(storageKey(mode, id));
    } catch {
        // no-op
    }
}
