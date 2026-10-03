import { useCallback, useEffect, useRef, useState } from 'react';
import { clampPage } from '../utils/paging';

/**
 * Loads one page of a server-paginated list.
 *
 *   const list = usePagedList((page) => listImportGraphs({ scope, search, page, size }), [scope, search]);
 *
 * - `fetchPage(page)` returns a Spring Page ({content, totalElements, totalPages, number}).
 * - The list goes back to the first page whenever `deps` change (tab, search, filter).
 * - A response that arrives after the inputs changed again is discarded, so a slow earlier request can
 *   never overwrite a newer one.
 * - If the current page no longer exists (items removed elsewhere) it moves back to the last one.
 * - `reload()` refetches the current page (e.g. to poll previews that are still rendering).
 */
export default function usePagedList(fetchPage, deps = []) {
    const [page, setPage] = useState(0);
    const [state, setState] = useState({ items: [], totalPages: 0, totalElements: 0, loading: true, error: null });
    const [reloadToken, setReloadToken] = useState(0);
    const requestId = useRef(0);
    const fetchRef = useRef(fetchPage);
    fetchRef.current = fetchPage;

    // New inputs: back to page 0 (and show the loading state straight away).
    useEffect(() => {
        setPage(0);
        setState((s) => ({ ...s, loading: true }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    useEffect(() => {
        const id = ++requestId.current;
        setState((s) => ({ ...s, loading: true, error: null }));
        fetchRef.current(page)
            .then((res) => {
                if (id !== requestId.current) return;
                const totalPages = res.totalPages ?? 0;
                if (page > 0 && page >= totalPages) {
                    setPage(clampPage(page, totalPages));
                    return;
                }
                setState({
                    items: res.content ?? [],
                    totalPages,
                    totalElements: res.totalElements ?? 0,
                    loading: false,
                    error: null,
                });
            })
            .catch((error) => {
                if (id !== requestId.current) return;
                setState((s) => ({ ...s, items: [], loading: false, error }));
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, reloadToken, ...deps]);

    const reload = useCallback(() => setReloadToken((n) => n + 1), []);

    return { ...state, page, setPage, reload };
}
