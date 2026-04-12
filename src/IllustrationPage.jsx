import { useState, useRef, useCallback, useEffect } from 'react';
import './App.css';
import { TopBar as TopNav, CanvaSlide } from '@/components';
import { ShortcutsHelp } from '@/ui';
import { createIllustration, fetchSceneGraph } from '@/illustration';

/**
 * IllustrationPage
 *
 * URL contract:
 *   /illustration         → new illustration
 *   /illustration?id=xxx  → open existing illustration xxx from cloud
 *
 * On mount:
 *   - NEW: calls POST /illustration/v1/create, pushes ?id= into the URL
 *   - EXISTING: calls GET /illustration/v1/{id}/scenegraph, writes to LS
 */
function IllustrationPage() {
    const [showRuler, setShowRuler] = useState(false);
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const [illustrationName, setIllustrationName] = useState("Untitled Illustration");
    const [syncStatus, setSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'error'

    // illustrationId is null until the create/fetch round-trip completes
    const [illustrationId, setIllustrationId] = useState(null);
    const [loading, setLoading] = useState(true);         // show nothing while cloud call runs
    const [cloudError, setCloudError] = useState(null);   // fatal init error

    const initRef = useRef(false);
    const historyHandlersRef = useRef({ undo: null, redo: null });
    const fileNameHandlerRef = useRef(null);
    const syncHandlerRef = useRef(null);

    const registerUndoRedoHandlers = useCallback((handlers) => {
        historyHandlersRef.current = handlers || { undo: null, redo: null };
    }, []);

    const handleUndo = useCallback(() => historyHandlersRef.current?.undo?.(), []);
    const handleRedo = useCallback(() => historyHandlersRef.current?.redo?.(), []);

    const registerFileNameHandler = useCallback((handler) => {
        fileNameHandlerRef.current = handler || null;
    }, []);

    const handleFileNameChange = useCallback((name) => {
        fileNameHandlerRef.current?.(name);
    }, []);

    // ── Cloud init on mount ────────────────────────────────────────────────

    useEffect(() => {
        if (initRef.current) return;
        initRef.current = true;

        const params = new URLSearchParams(window.location.search);
        const existingId = params.get('id');

        if (existingId) {
            // OPEN EXISTING: fetch scene graph from cloud, flush LS
            (async () => {
                try {
                    setSyncStatus('syncing');
                    const sceneGraph = await fetchSceneGraph(existingId);

                    // Replace local cache with the cloud version
                    const lsKey = `slidesState_${existingId}`;
                    try { localStorage.removeItem(lsKey); } catch {}
                    try {
                        localStorage.setItem(lsKey, JSON.stringify(sceneGraph));
                    } catch {}

                    setIllustrationId(existingId);
                    if (sceneGraph?.name) setIllustrationName(sceneGraph.name);
                    setSyncStatus('idle');
                } catch (err) {
                    console.error('[IllustrationPage] fetch failed:', err);
                    setCloudError(err.message);
                    setSyncStatus('error');
                } finally {
                    setLoading(false);
                }
            })();
        } else {
            // NEW ILLUSTRATION: create a cloud record, update URL
            (async () => {
                try {
                    setSyncStatus('syncing');
                    const dto = await createIllustration("Untitled Illustration");
                    setIllustrationId(dto.id);

                    // Push the id into the URL without reloading the page
                    const nextUrl = `${window.location.pathname}?id=${dto.id}`;
                    window.history.replaceState({}, '', nextUrl);

                    setSyncStatus('idle');
                } catch (err) {
                    console.error('[IllustrationPage] create failed:', err);
                    // Non-fatal — fall back to local-only mode
                    setSyncStatus('error');
                } finally {
                    setLoading(false);
                }
            })();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // run once on mount

    // ── Render ─────────────────────────────────────────────────────────────

    if (loading) {
        return (
            <div style={{
                position: 'fixed', inset: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: '#F4F5F0', fontFamily: 'Inter, sans-serif',
                fontSize: '14px', color: '#5C7264',
            }}>
                Loading illustration…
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
                    Could not load illustration: {cloudError}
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
                onUndo={handleUndo}
                onRedo={handleRedo}
                fileName={illustrationName}
                onFileNameChange={handleFileNameChange}
                syncStatus={syncStatus}
                onSyncClick={() => syncHandlerRef.current?.()}
            />

            <CanvaSlide
                showRuler={showRuler}
                setShowRuler={setShowRuler}
                onUndoRedoStateChange={setHistoryState}
                onRegisterUndoRedoHandlers={registerUndoRedoHandlers}
                onFileNameStateChange={setIllustrationName}
                onRegisterFileNameHandler={registerFileNameHandler}
                illustrationId={illustrationId}
                onSyncStatusChange={setSyncStatus}
                onRegisterSyncHandler={(handler) => syncHandlerRef.current = handler}
            />

            <ShortcutsHelp showRuler={showRuler} />
        </div>
    );
}

export default IllustrationPage;
