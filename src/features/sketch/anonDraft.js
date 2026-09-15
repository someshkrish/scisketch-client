/**
 * Client-side-only persistence for an anonymous visitor's in-progress illustration/poster --
 * the entire mechanism behind "try the editor before you sign up." Nothing here ever touches
 * the network: SketchPage's mount effect and runSync both branch on auth status, and while
 * anonymous they read/write exclusively through this module instead of calling sketchApi.
 *
 * One draft slot per mode (illustration/poster), not per-document -- an anonymous visitor
 * gets exactly one of each, which is what backs the "1 poster" cap and (together with a
 * slide-count check at the call site) the "2 slides" cap. Both caps are enforced here only
 * in the sense that this module never stores more than one draft per mode; the actual UI
 * gates (ConfirmDialog prompts) live in SketchPage, since they need render state.
 */

const KEY_PREFIX = 'scisketch:anonDraft:';

function storageKey(mode) {
    return `${KEY_PREFIX}${mode === 'poster' ? 'poster' : 'illustration'}`;
}

export function makeLocalId() {
    return `local-${crypto.randomUUID()}`;
}

export function isLocalId(id) {
    return typeof id === 'string' && id.startsWith('local-');
}

/** Returns `{ id, state, updatedAt }` for the mode's stored draft, or null if
 * there isn't one / it's corrupt (never throws -- a bad localStorage entry
 * should never break the editor, just look like "no draft yet"). */
export function readAnonDraft(mode) {
    try {
        const raw = localStorage.getItem(storageKey(mode));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !parsed.id || !parsed.state) return null;
        return parsed;
    } catch {
        return null;
    }
}

export function writeAnonDraft(mode, id, state) {
    try {
        localStorage.setItem(storageKey(mode), JSON.stringify({ id, state, updatedAt: Date.now() }));
    } catch {
        // Storage full/blocked (private browsing) -- the draft simply won't survive a
        // refresh; editing itself still works entirely in memory either way.
    }
}

export function clearAnonDraft(mode) {
    try {
        localStorage.removeItem(storageKey(mode));
    } catch {
        // no-op
    }
}
