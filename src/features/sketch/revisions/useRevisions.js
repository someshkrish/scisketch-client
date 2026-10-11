import { useCallback, useEffect, useRef, useState } from 'react';
import {
    listRevisions, createRevision, restoreRevision, renameRevision, deleteRevision, deleteRevisions, setFinalRevision,
} from '@/services';

const EMPTY = { revisions: [], baseRevisionId: null, currentRevisionId: null, totalMb: 0, cap: 100, canSetFinal: false, liveMatchesFinal: null };

/**
 * The signed-in user's saved revisions of one sketch: the list plus the actions on it. Every action re-reads
 * the list afterwards, so what the panel shows is always what the server holds (the base pointer and the
 * storage total change on save, restore and delete). `enabled` false (guest, poster, view-only) keeps it inert.
 */
export function useRevisions({ sketchId, enabled }) {
    const [data, setData] = useState(EMPTY);
    const [status, setStatus] = useState('idle'); // idle | loading | ready | error
    const latest = useRef(0);

    const refresh = useCallback(async () => {
        if (!enabled || !sketchId) return null;
        const mine = ++latest.current;
        setStatus((s) => (s === 'ready' ? s : 'loading'));
        try {
            const next = await listRevisions(sketchId);
            if (mine === latest.current) { setData(next); setStatus('ready'); }
            return next;
        } catch (e) {
            if (mine === latest.current) setStatus('error');
            throw e;
        }
    }, [enabled, sketchId]);

    // A different sketch is a different list.
    useEffect(() => { setData(EMPTY); setStatus('idle'); latest.current += 1; }, [sketchId]);

    const afterChange = useCallback(() => refresh().catch(() => {}), [refresh]);

    const create = useCallback(async (name) => {
        const created = await createRevision(sketchId, name);
        await afterChange();
        return created;
    }, [sketchId, afterChange]);

    const restore = useCallback(async (revisionId) => {
        const doc = await restoreRevision(sketchId, revisionId);
        await afterChange();
        return doc;
    }, [sketchId, afterChange]);

    const rename = useCallback(async (revisionId, name) => {
        const renamed = await renameRevision(sketchId, revisionId, name);
        await afterChange();
        return renamed;
    }, [sketchId, afterChange]);

    /** @returns {Promise<{deleted: string[], skipped: {id, code}[]}>} */
    const remove = useCallback(async (ids) => {
        let result;
        if (ids.length === 1) {
            await deleteRevision(sketchId, ids[0]);
            result = { deleted: [ids[0]], skipped: [] };
        } else {
            result = await deleteRevisions(sketchId, ids);
        }
        await afterChange();
        return result;
    }, [sketchId, afterChange]);

    /** Owner only. Pass null to clear the final revision. */
    const setFinal = useCallback(async (revisionId) => {
        await setFinalRevision(sketchId, revisionId);
        await afterChange();
    }, [sketchId, afterChange]);

    const finalRevision = data.revisions.find((r) => r.isFinal) || null;

    return { ...data, finalRevision, status, enabled, refresh, create, restore, rename, remove, setFinal };
}
