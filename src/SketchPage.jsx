import { useState, useRef, useCallback, useEffect, useReducer } from 'react';
import './App.css';
import { TopBar as TopNav, CanvaSlide } from '@/components';
import { ShortcutsHelp } from '@/ui';
import { createSketch, fetchSceneGraph, syncSceneGraph, uploadThumbnail } from '@/sketch';
import * as SketchActions from '@/sketch/sketchActions';
import { slidesReducer, createDefaultIllustrationState } from '@/components/slides/slidesReducer';
import { posterReducer, createDefaultPosterState } from '@/components/poster/posterReducer';

/**
 * SketchPage
 *
 * URL contract:
 *   /illustration         → new illustration (type 1)
 *   /poster               → new poster (type 3)
 *   /sketch?id=xxx        → open existing sketch (any type) from cloud
 *
 * Responsibilities:
 *  - Resolve sketch id from URL params (create or open).
 *  - Fetch initial state from the cloud and hydrate the reducer.
 *  - Own useReducer so all canvas state lives here.
 *  - Run periodic cloud sync and expose a manual trigger to TopNav.
 *  - Pass state + dispatch down to CanvaSlide (no localStorage anywhere).
 */
function SketchPage({ mode = 'illustration' }) {
    const DEFAULT_NAME = mode === 'poster' ? 'Untitled Poster' : 'Untitled Illustration';

    // ── Cloud / loading state ─────────────────────────────────────────────────
    const [sketchId, setSketchId]     = useState(null);
    const [loading, setLoading]       = useState(true);
    const [cloudError, setCloudError] = useState(null);

    // ── UI state managed here ─────────────────────────────────────────────────
    const [showRuler, setShowRuler]       = useState(false);
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const [sketchName, setSketchName]     = useState(DEFAULT_NAME);
    const [syncStatus, setSyncStatus]     = useState('idle');

    // ── Refs ──────────────────────────────────────────────────────────────────
    const initRef      = useRef(false);
    const sketchIdRef  = useRef(null);
    const captureRef   = useRef(null);

    // ── Reducer ───────────────────────────────────────────────────────────────
    // Default state comes from the reducer module; cloud data is pushed in
    // later via dispatch(SketchActions.hydrate(payload)).

    const reducer      = mode === 'poster' ? posterReducer : slidesReducer;
    const defaultState = mode === 'poster'
        ? createDefaultPosterState(DEFAULT_NAME)
        : createDefaultIllustrationState(DEFAULT_NAME);
    const [state, dispatch] = useReducer(reducer, defaultState);

    // Keep a ref so sync interval always reads latest state
    const stateRef = useRef(state);
    useEffect(() => { stateRef.current = state; }, [state]);

    // ── Step 1: Resolve sketch id, create or fetch from cloud ─────────────────
    useEffect(() => {
        if (initRef.current) return;
        initRef.current = true;

        const params     = new URLSearchParams(window.location.search);
        const existingId = params.get('id');

        if (existingId) {
            (async () => {
                try {
                    setLoading(true);
                    setSyncStatus('syncing');
                    const cloudData = await fetchSceneGraph(existingId);
                    // Push cloud data into the reducer
                    dispatch(SketchActions.hydrate(cloudData));
                    setSketchId(existingId);
                    sketchIdRef.current = existingId;
                    if (cloudData?.name) setSketchName(cloudData.name);
                    setSyncStatus('idle');
                } catch (err) {
                    console.error('[SketchPage] fetch failed:', err);
                    setCloudError(err.message);
                    setSyncStatus('error');
                } finally {
                    setLoading(false);
                }
            })();
        } else {
            (async () => {
                try {
                    setLoading(true);
                    setSyncStatus('syncing');
                    const type = mode === 'poster' ? 3 : 1;
                    const dto  = await createSketch(DEFAULT_NAME, type);
                    setSketchId(dto.id);
                    sketchIdRef.current = dto.id;
                    window.history.replaceState({}, '', `${window.location.pathname}?id=${dto.id}`);
                    setSyncStatus('idle');
                } catch (err) {
                    console.error('[SketchPage] create failed:', err);
                    setSyncStatus('error');
                } finally {
                    setLoading(false);
                }
            })();
        }
    }, [mode]);

    // ── Mirror state-derived values to TopNav ─────────────────────────────────
    useEffect(() => {
        const undoDepth = state.history?.undoStack?.length || 0;
        const redoDepth = state.history?.redoStack?.length || 0;
        setHistoryState({ canUndo: undoDepth > 0, canRedo: redoDepth > 0, undoDepth, redoDepth });
    }, [state.history]);

    useEffect(() => {
        if (state.name) setSketchName(state.name);
    }, [state.name]);

    // ── Cloud sync ────────────────────────────────────────────────────────────
    const buildSyncPayload = useCallback((s) => {
        if (mode === 'poster') {
            const { history: _h, ...rest } = s;
            return { ...rest, version: '2.0' };
        }
        const { slides, history: _h, ...rest } = s;
        return { ...rest, version: '2.0', layers: slides };
    }, [mode]);

    const b64toBlob = (b64Data, contentType = '', sliceSize = 512) => {
        const byteCharacters = atob(b64Data.split(',')[1]);
        const byteArrays = [];
        for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
            const slice       = byteCharacters.slice(offset, offset + sliceSize);
            const byteNumbers = new Array(slice.length);
            for (let i = 0; i < slice.length; i++) byteNumbers[i] = slice.charCodeAt(i);
            byteArrays.push(new Uint8Array(byteNumbers));
        }
        return new Blob(byteArrays, { type: contentType });
    };

    const isSyncingRef = useRef(false);

    const runSync = useCallback(async () => {
        if (isSyncingRef.current) return;

        const id = sketchIdRef.current;
        if (!id) return;

        const currentState = stateRef.current;
        if (!currentState) return;

        isSyncingRef.current = true;
        setSyncStatus('syncing');
        try {
            const payload = buildSyncPayload(currentState);
            const uploadPromises = [syncSceneGraph(id, payload, currentState.name)];

            if (captureRef.current) {
                try {
                    const dataUrl = await captureRef.current();
                    if (dataUrl) {
                        uploadPromises.push(uploadThumbnail(id, b64toBlob(dataUrl, 'image/png')));
                    }
                } catch (e) {
                    console.warn('[SketchPage] Thumbnail capture failed:', e);
                }
            }

            await Promise.all([
                Promise.all(uploadPromises),
                new Promise(r => setTimeout(r, 1000)),
            ]);
            setSyncStatus('idle');
        } catch (err) {
            console.error('[SketchPage] sync failed:', err);
            setSyncStatus('error');
            setTimeout(() => setSyncStatus('idle'), 5000);
        } finally {
            isSyncingRef.current = false;
        }
    }, [buildSyncPayload]);

    // Periodic auto-sync every 60 s
    useEffect(() => {
        const id = setInterval(runSync, 60_000);
        return () => clearInterval(id);
    }, [runSync]);

    // ── Loading / error screens ───────────────────────────────────────────────
    if (loading) {
        return (
            <div style={{
                position: 'fixed', inset: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: '#F4F5F0', fontFamily: 'Inter, sans-serif',
                fontSize: '14px', color: '#5C7264',
            }}>
                Loading {mode === 'poster' ? 'poster' : 'illustration'}…
            </div>
        );
    }

    if (cloudError) {
        return (
            <div style={{
                position: 'fixed', inset: 0,
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                background: '#F4F5F0', fontFamily: 'Inter, sans-serif', gap: '12px',
            }}>
                <p style={{ fontSize: '15px', color: '#C0392B', margin: 0 }}>
                    Could not load {mode === 'poster' ? 'poster' : 'illustration'}: {cloudError}
                </p>
                <button
                    onClick={() => window.history.back()}
                    style={{
                        padding: '8px 20px', borderRadius: '8px', border: 'none',
                        background: '#1E3D2F', color: '#fff', cursor: 'pointer', fontSize: '13px',
                    }}
                >
                    ← Back to dashboard
                </button>
            </div>
        );
    }

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            <TopNav
                showRuler={showRuler}
                canUndo={historyState.canUndo}
                canRedo={historyState.canRedo}
                onUndo={()  => dispatch(SketchActions.undo())}
                onRedo={()  => dispatch(SketchActions.redo())}
                fileName={sketchName}
                onFileNameChange={(name) => dispatch(
                    mode === 'poster'
                        ? SketchActions.updatePosterName(name)
                        : SketchActions.updateIllustrationName(name)
                )}
                syncStatus={syncStatus}
                onSyncClick={runSync}
            />

            <CanvaSlide
                mode={mode}
                showRuler={showRuler}
                setShowRuler={setShowRuler}
                state={state}
                dispatch={dispatch}
                onRegisterCapture={(fn) => { captureRef.current = fn; }}
                illustrationId={sketchId}
            />

            <ShortcutsHelp showRuler={showRuler} />
        </div>
    );
}

export default SketchPage;
