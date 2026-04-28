import { useState, useRef, useCallback, useEffect } from 'react';
import './App.css';
import { TopBar as TopNav, CanvaSlide } from '@/components';
import { ShortcutsHelp } from '@/ui';
import { createSketch, fetchSceneGraph } from '@/sketch';

/**
 * SketchPage
 *
 * URL contract:
 *   /illustration         → new illustration (type 1)
 *   /poster               → new poster (type 3)
 *   /sketch?id=xxx        → open existing sketch (any type) from cloud
 */
function SketchPage({ mode = 'illustration' }) {
    const [showRuler, setShowRuler] = useState(false);
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const [sketchName, setSketchName] = useState(mode === 'poster' ? "Untitled Poster" : "Untitled Illustration");
    const [syncStatus, setSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'error'

    const [sketchId, setSketchId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [cloudError, setCloudError] = useState(null);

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

    useEffect(() => {
        if (initRef.current) return;
        initRef.current = true;

        const params = new URLSearchParams(window.location.search);
        const existingId = params.get('id');

        if (existingId) {
            (async () => {
                try {
                    setSyncStatus('syncing');
                    const sceneGraph = await fetchSceneGraph(existingId);
                    const lsKey = `slidesState_${existingId}`;
                    try { localStorage.removeItem(lsKey); } catch {}
                    try {
                        localStorage.setItem(lsKey, JSON.stringify(sceneGraph));
                    } catch {}

                    setSketchId(existingId);
                    if (sceneGraph?.name) setSketchName(sceneGraph.name);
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
                    setSyncStatus('syncing');
                    const type = mode === 'poster' ? 3 : 1;
                    const defaultName = mode === 'poster' ? "Untitled Poster" : "Untitled Illustration";
                    const dto = await createSketch(defaultName, type);
                    setSketchId(dto.id);

                    const nextUrl = `${window.location.pathname}?id=${dto.id}`;
                    window.history.replaceState({}, '', nextUrl);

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
                onUndo={handleUndo}
                onRedo={handleRedo}
                fileName={sketchName}
                onFileNameChange={handleFileNameChange}
                syncStatus={syncStatus}
                onSyncClick={() => syncHandlerRef.current?.()}
            />

            <CanvaSlide
                mode={mode}
                showRuler={showRuler}
                setShowRuler={setShowRuler}
                onUndoRedoStateChange={setHistoryState}
                onRegisterUndoRedoHandlers={registerUndoRedoHandlers}
                onFileNameStateChange={setSketchName}
                onRegisterFileNameHandler={registerFileNameHandler}
                illustrationId={sketchId}
                onSyncStatusChange={setSyncStatus}
                onRegisterSyncHandler={(handler) => syncHandlerRef.current = handler}
            />

            <ShortcutsHelp showRuler={showRuler} />
        </div>
    );
}

export default SketchPage;
