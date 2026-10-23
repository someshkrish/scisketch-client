import { useState, useRef, useCallback, useEffect, useReducer, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import '../App.css';
import { TopBar as TopNav, CanvaSlide, useSlideLint, useRevisions, SaveRevisionModal, RevisionHistoryPanel, PublishModal, SketchActions, slidesReducer, createDefaultIllustrationState, makeLocalId, isLocalId, readAnonDraft, writeAnonDraft, clearAnonDraft, readRecoveryCopy, writeRecoveryCopy, clearRecoveryCopy } from '@/features/sketch';
import MountOnFirstOpen from '@/utils/MountOnFirstOpen';

const ExportModal = lazy(() => import('@/features/export/components/ExportModal'));
const MethodsModal = lazy(() => import('@/features/export/components/MethodsModal'));
import { usePlaySlides } from '@/features/cloud';
import { ShortcutsHelp, MessageBox, ConfirmDialog } from '@/components/ui';
import { createSketch, fetchSceneGraph, syncSceneGraph, uploadThumbnail, syncSceneGraphKeepalive, getSketch } from '@/services';
import { posterReducer, createDefaultPosterState } from '@/features/poster';
import { useAuth } from '@/features/auth';
import { keyFor } from '@/features/auth/signupReasons';
import { useI18n } from '@/features/i18n';
import { registerUnsavedChangesGuard } from '@/utils/unsavedChangesGuard';

const MAX_ANON_SLIDES = 2;
const DEBOUNCED_SAVE_MS = 3000; // SC12 -- quiet time after the last committed change before it is saved
const RESUME_ACTION_KEY = 'scisketch:resumeAction';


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
function SketchPage({ mode = 'illustration', adminMode = false }) {
    // Phase 3g -- ?edit=<fileId> loads a previously published icon into the
    // admin editor for editing. Captured via a lazy initializer (runs once,
    // on mount) rather than read on every render -- the mount effect below
    // rewrites the URL to `?id=<newSketchId>` once the scratch sketch is
    // created, which would silently drop `edit` from window.location.search
    // on the next re-render if read live.
    const [editIconFileId] = useState(() => (
        adminMode ? new URLSearchParams(window.location.search).get('edit') : null
    ));

    const DEFAULT_NAME = mode === 'poster' ? 'Untitled Poster' : 'Untitled Illustration';

    // ── Anonymous ("try before you sign up") mode ─────────────────────────────
    // `status` is 'loading' | 'authenticated' | 'anonymous' -- the mount effect below
    // waits for 'loading' to resolve before deciding which path to take, so a visitor
    // is never briefly treated as authenticated (or vice versa) while AuthContext's
    // initial getMe() is still in flight.
    const navigate = useNavigate();
    const { status, markSessionExpired } = useAuth();
    const { t } = useI18n();
    const authResolved = status !== 'loading';
    const isAnonymous = status === 'anonymous';
    const goToSignup = useCallback((reason, resumeAction) => {
        if (resumeAction) sessionStorage.setItem(RESUME_ACTION_KEY, resumeAction);
        navigate('/login', {
            state: {
                mode: 'register',
                reason,
                from: `${window.location.pathname}${window.location.search}`,
            },
        });
    }, [navigate]);
    const [limitDialog, setLimitDialog] = useState({ visible: false, reason: null });
    const [guestToast, setGuestToast] = useState(null);
    const hasEditedRef = useRef(false);
    const firstEditToastShownRef = useRef(false);
    const nudgeShownRef = useRef(false);

    // ── Cloud / loading state ─────────────────────────────────────────────────
    const [sketchId, setSketchId]     = useState(null);
    const [loading, setLoading]       = useState(true);
    const [cloudError, setCloudError] = useState(null);

    // ── UI state managed here ─────────────────────────────────────────────────
    const [showRuler, setShowRuler]       = useState(false);
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const [sketchName, setSketchName]     = useState(DEFAULT_NAME);
    const [syncStatus, setSyncStatus]     = useState('idle');
    const [showExportModal, setShowExportModal] = useState(false);
    const [showPublishModal, setShowPublishModal] = useState(false);
    const [showMethodsModal, setShowMethodsModal] = useState(false);

    // ── Refs ──────────────────────────────────────────────────────────────────
    const initRef      = useRef(false);
    const sketchIdRef  = useRef(null);
    const captureRef   = useRef(null);
    const stageRef     = useRef(null);

    // ── Reducer ───────────────────────────────────────────────────────────────
    // Default state comes from the reducer module; cloud data is pushed in
    // later via dispatch(SketchActions.hydrate(payload)).

    const reducer      = mode === 'poster' ? posterReducer : slidesReducer;
    const defaultState = mode === 'poster'
        ? createDefaultPosterState(DEFAULT_NAME)
        : createDefaultIllustrationState(DEFAULT_NAME);
    const [state, dispatch] = useReducer(reducer, defaultState);

    // ── Shared-access permission (VIEW-only shared users can't edit) ──────────
    // Owner or no `?id=` yet (a brand-new sketch) both default to 'EDIT' -- only
    // an existing sketch's fetched permission can ever set this to 'VIEW'.
    const [permission, setPermission] = useState('EDIT');
    const readOnly = permission === 'VIEW';
    const [readOnlyNotice, setReadOnlyNotice] = useState(null);
    // SC10 -- an Edit-master session has no undo steps of its own (its edits are pushed untracked and collapse into one step on exit), so undo/redo are blocked while one is open. CanvasArea reports the flag; a ref keeps guardedDispatch's identity stable.
    const [editingMaster, setEditingMaster] = useState(false);
    const editingMasterRef = useRef(false);
    const handleEditMasterChange = useCallback((active) => { editingMasterRef.current = active; setEditingMaster(active); }, []);
    const [undoBlockedNotice, setUndoBlockedNotice] = useState(null);
    const lastReadOnlyAlertRef = useRef(0);
    const showReadOnlyNotice = useCallback(() => {
        const now = Date.now();
        if (now - lastReadOnlyAlertRef.current < 2000) return; // don't spam on rapid repeated attempts
        lastReadOnlyAlertRef.current = now;
        setReadOnlyNotice(t('common.viewOnlyNotice'));
    }, [t]);
    // Every dispatch in this editor funnels through here (passed down to CanvaSlide,
    // and used for the handful of actions dispatched directly in this file) -- a
    // single choke point instead of gating each of the ~20 action creators individually.
    // SELECT_SLIDE is pure navigation (which slide is active), not a content edit --
    // a view-only visitor still needs to be able to look at every slide.
    const guardedDispatch = useCallback((action) => {
        if (readOnly && action?.type !== 'SELECT_SLIDE') { showReadOnlyNotice(); return; }
        if (editingMasterRef.current && (action?.type === 'UNDO' || action?.type === 'REDO')) { setUndoBlockedNotice(t('sketch.symbol.undoInEditMaster')); return; }
        // Anonymous illustration cap: 2 slides free, a 3rd prompts signup instead of
        // silently adding it. stateRef (not `state`) so this callback's identity stays
        // stable across every keystroke, same reasoning as runSync below.
        if (isAnonymous && action?.type === 'ADD_SLIDE') {
            const slideCount = stateRef.current?.slides?.length ?? 0;
            if (slideCount >= MAX_ANON_SLIDES) {
                setLimitDialog({ visible: true, reason: 'slide-limit' });
                return;
            }
        }
        dispatch(action);
    }, [readOnly, showReadOnlyNotice, isAnonymous, t]);

    // ── Layout check of the active slide (top-bar lint button; illustrations only) ──
    // Its fixes are ordinary undoable scene-graph edits, committed through the same guarded dispatch as every other edit.
    const activeSlideForLint = mode === 'poster' ? null : (state.slides?.find((sl) => sl.active) || state.slides?.[0] || null);
    const handleLintSceneGraph = useCallback((slideId, sceneGraph, historyLabel) => {
        guardedDispatch(SketchActions.updateSceneGraph(slideId, sceneGraph, { historyLabel }));
    }, [guardedDispatch]);
    const lint = useSlideLint({ enabled: mode !== 'poster', stageRef, slide: activeSlideForLint, onSceneGraphChange: handleLintSceneGraph, canEdit: !readOnly });

    // Keep a ref so sync interval always reads latest state
    const stateRef = useRef(state);
    useEffect(() => { stateRef.current = state; }, [state]);

    // ── Step 1: Resolve sketch id, create or fetch from cloud ─────────────────
    // Anonymous visitors never call the server here at all -- a local- id and its
    // content live only in localStorage (see @/features/sketch/anonDraft) until the
    // moment they sign up, at which point the `!isAnonymous && isLocalId(existingId)`
    // branch below "promotes" that draft into a real, owned sketch.
    useEffect(() => {
        if (!authResolved) return; // wait for AuthContext's getMe() before deciding a path
        if (initRef.current) return;
        initRef.current = true;

        const params     = new URLSearchParams(window.location.search);
        const existingId = params.get('id');

        const hydrateLocal = (draft, { showPosterLimitDialog = false } = {}) => {
            skipNextDirtyRef.current = true;
            dispatch(SketchActions.hydrate(draft.state));
            setSketchId(draft.id);
            sketchIdRef.current = draft.id;
            if (draft.state?.name) setSketchName(draft.state.name);
            window.history.replaceState({}, '', `${window.location.pathname}?id=${draft.id}`);
            setLoading(false);
            if (showPosterLimitDialog) setLimitDialog({ visible: true, reason: 'poster-limit' });
        };

        const startFreshLocalDraft = () => {
            // Posters are single-document, not multi-slide -- the "1 poster" cap means
            // resuming the existing local draft instead of silently starting a second
            // one, with the limit surfaced so it's not just a confusing no-op.
            if (mode === 'poster') {
                const existingDraft = readAnonDraft('poster');
                if (existingDraft) {
                    hydrateLocal(existingDraft, { showPosterLimitDialog: true });
                    return;
                }
            }
            const localId = makeLocalId();
            writeAnonDraft(mode, localId, buildSyncPayload(defaultState));
            setSketchId(localId);
            sketchIdRef.current = localId;
            window.history.replaceState({}, '', `${window.location.pathname}?id=${localId}`);
            // A freshly-created draft is not an "edit" -- without this, the dirty-tracking
            // effect's first post-load run (loading flips false, state hasn't changed)
            // would wrongly mark it dirty and fire the first-edit toast on an empty canvas.
            skipNextDirtyRef.current = true;
            setLoading(false);
        };

        const promoteLocalDraft = async () => {
            let draft = null;
            try {
                setLoading(true);
                setSyncStatus('syncing');
                draft = readAnonDraft(mode);
                const type = mode === 'poster' ? 3 : 1;
                const dto = await createSketch(DEFAULT_NAME, type);
                if (draft?.state) {
                    skipNextDirtyRef.current = true;
                    dispatch(SketchActions.hydrate(draft.state));
                    if (draft.state.name) setSketchName(draft.state.name);
                }
                setSketchId(dto.id);
                sketchIdRef.current = dto.id;
                window.history.replaceState({}, '', `${window.location.pathname}?id=${dto.id}`);
                clearAnonDraft(mode);
                if (draft?.state) {
                    await syncSceneGraph(dto.id, draft.state, draft.state.name);
                }
                setSyncStatus('idle');
                const resumeAction = sessionStorage.getItem(RESUME_ACTION_KEY);
                // 'play' is consumed by usePlaySlides once the new sketch id is in place.
                if (resumeAction !== 'play') sessionStorage.removeItem(RESUME_ACTION_KEY);
                if (resumeAction === 'export') setShowExportModal(true);
                else if (resumeAction === 'publish') setShowPublishModal(true);
            } catch (err) {
                console.error('[SketchPage] promote failed:', err);
                setCloudError(err.message);
                setSyncStatus('error');
            } finally {
                if (!draft?.state) skipNextDirtyRef.current = true;
                setLoading(false);
            }
        };

        if (existingId && !isAnonymous && isLocalId(existingId)) {
            promoteLocalDraft();
        } else if (existingId && isAnonymous && isLocalId(existingId)) {
            const draft = readAnonDraft(mode);
            if (draft && draft.id === existingId) {
                hydrateLocal(draft);
            } else {
                // Stale URL (draft cleared/expired) -- start over rather than error out.
                startFreshLocalDraft();
            }
        } else if (existingId) {
            // Either an authenticated user opening a real sketch, or an anonymous
            // visitor hitting a real sketch's URL directly (e.g. a share link) --
            // the latter simply 401s through the existing error path below, same
            // as any other unauthorized fetch; not part of the anonymous funnel.
            (async () => {
                try {
                    setLoading(true);
                    setSyncStatus('syncing');
                    const [cloudData, sketchMeta] = await Promise.all([
                        fetchSceneGraph(existingId),
                        getSketch(existingId).catch(() => null), // permission is a nice-to-have; don't block opening on it
                    ]);
                    // SC12 -- the copy written at unload is identical to the server's when that last save did land;
                    // compared before hydrate so the fetched object is still untouched.
                    const recovery = readRecoveryCopy(mode, existingId);
                    const recoveryAlreadySaved = !!recovery && JSON.stringify(recovery.state) === JSON.stringify(cloudData);
                    // Push cloud data into the reducer — don't mark this as a dirty change
                    skipNextDirtyRef.current = true;
                    dispatch(SketchActions.hydrate(cloudData));
                    setSketchId(existingId);
                    sketchIdRef.current = existingId;
                    if (cloudData?.name) setSketchName(cloudData.name);
                    if (sketchMeta?.permission) setPermission(sketchMeta.permission);
                    // AS1 -- an earlier session left a local copy of changes that never reached the server
                    // (the session expired, or the unload save did not land). Offer it back; never restore
                    // silently. A copy older than the server's own save, or identical to it, is stale, so drop it.
                    if (recovery) {
                        const savedAt = Date.parse(sketchMeta?.updatedAt);
                        if (recoveryAlreadySaved || (Number.isFinite(savedAt) && savedAt >= recovery.updatedAt)) clearRecoveryCopy(mode, existingId);
                        else setRestoreOffer(recovery);
                    }
                    setSyncStatus('idle');
                } catch (err) {
                    console.error('[SketchPage] fetch failed:', err);
                    setCloudError(err.message);
                    setSyncStatus('error');
                } finally {
                    setLoading(false);
                }
            })();
        } else if (isAnonymous) {
            startFreshLocalDraft();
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
    }, [mode, authResolved, isAnonymous]);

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

    const isSyncingRef      = useRef(false);
    // AS1 -- the last save was refused with a 401: the session expired. Persistent (not the 5 s 'error'
    // flash) until a save succeeds; the ref is for callbacks and timers, the state drives the banner.
    const [authExpired, setAuthExpired] = useState(false);
    const authExpiredRef    = useRef(false);
    const [restoreOffer, setRestoreOffer] = useState(null); // a recovery copy found when the sketch opened
    const [isOffline, setIsOffline] = useState(!navigator.onLine);
    const isOfflineRef      = useRef(!navigator.onLine); // ref so callbacks always read current value
    const [isDirty, setIsDirty]     = useState(false);
    const isDirtyRef        = useRef(false);
    const skipNextDirtyRef  = useRef(false);
    // Survives React 18 StrictMode's dev-only mount->cleanup->mount so the back-nav
    // guard below only ever pushes its one starting sentinel, not two.
    const backNavGuardPushedRef = useRef(false);

    // Keep the ref in sync with the state
    useEffect(() => { isOfflineRef.current = isOffline; }, [isOffline]);

    // ── Leave-confirmation dialog ─────────────────────────────────────────────
    const [leaveDialog, setLeaveDialog] = useState({ visible: false, saving: false, saveError: false, authExpired: false });
    const pendingLeaveRef = useRef(null); // stores the action to run after confirmation

    // Intercept a potential leave.
    // Online + dirty → silently save then run the action.
    // Offline + dirty → show dialog (Discard or Stay).
    const requestLeave = useCallback(async (action) => {
        if (!isDirtyRef.current) { action(); return; }
        if (!isOfflineRef.current) {
            // Network available — try to save silently first
            const ok = await runSync();
            if (ok) { action(); return; }
            // Save failed despite network being available — show error dialog
            pendingLeaveRef.current = action;
            setLeaveDialog({ visible: true, saving: false, saveError: true, authExpired: authExpiredRef.current });
            return;
        }
        // Offline — can't save, show warning dialog
        pendingLeaveRef.current = action;
        setLeaveDialog({ visible: true, saving: false, saveError: false, authExpired: false });
    }, [runSync]);

    // Cross-cutting reload triggers outside this component (e.g. the language switcher)
    // go through the same guard rather than falling back to the native "leave site?" prompt.
    useEffect(() => registerUnsavedChangesGuard(requestLeave), [requestLeave]);

    const handleLeaveDialogDiscard = useCallback(() => {
        // An explicit discard also drops the AS1 recovery copy, otherwise the next open would offer it back.
        if (sketchIdRef.current) clearRecoveryCopy(mode, sketchIdRef.current);
        isDirtyRef.current = false;
        setIsDirty(false);
        const action = pendingLeaveRef.current;
        pendingLeaveRef.current = null;
        // NV3 -- leaving on a known-expired session: tell the app so the destination redirects to /login at once.
        if (authExpiredRef.current) markSessionExpired();
        setLeaveDialog({ visible: false, saving: false, saveError: false, authExpired: false });
        action?.();
    }, [mode, markSessionExpired]);

    const handleRestoreRecovery = useCallback(() => {
        const offer = restoreOffer;
        setRestoreOffer(null);
        if (!offer?.state) return;
        // Not skipNextDirtyRef: the restored content is unsaved, so it must mark the page dirty and autosave.
        guardedDispatch(SketchActions.hydrate(offer.state));
        if (offer.state.name) setSketchName(offer.state.name);
    }, [restoreOffer, guardedDispatch]);

    const handleDiscardRecovery = useCallback(() => {
        if (sketchIdRef.current) clearRecoveryCopy(mode, sketchIdRef.current);
        setRestoreOffer(null);
    }, [mode]);

    const handleLeaveDialogStay = useCallback(() => {
        pendingLeaveRef.current = null;
        setLeaveDialog({ visible: false, saving: false, saveError: false, authExpired: false });
    }, []);

    const runSync = useCallback(async () => {
        if (isSyncingRef.current) return false;

        const id = sketchIdRef.current;
        if (!id) return false;

        const currentState = stateRef.current;
        if (!currentState) return false;

        // Anonymous: "sync" writes to the local draft slot only -- never a network
        // call. This is the single choke point behind autosave/visibility-change/leave,
        // so branching here is what makes "zero network calls while anonymous" real.
        if (isAnonymous) {
            writeAnonDraft(mode, id, buildSyncPayload(currentState));
            isDirtyRef.current = false;
            setIsDirty(false);
            return true;
        }

        isSyncingRef.current = true;
        setSyncStatus('syncing');
        try {
            const payload = buildSyncPayload(currentState);
            const uploadPromises = [syncSceneGraph(id, payload, currentState.name)];

            await Promise.all([
                Promise.all(uploadPromises),
                new Promise(r => setTimeout(r, 1000)),
            ]);
            // Only clear dirty if nothing changed while the save was in flight; an undo/edit
            // during the await leaves the saved copy stale and must keep the page dirty.
            if (stateRef.current === currentState) {
                isDirtyRef.current = false;
                setIsDirty(false);
            }
            if (authExpiredRef.current) {
                authExpiredRef.current = false;
                setAuthExpired(false);
            }
            clearRecoveryCopy(mode, id);
            setSyncStatus('idle');
            return true;
        } catch (err) {
            console.error('[SketchPage] sync failed:', err);
            if (err?.status === 401) {
                // AS1 -- the session expired. Do not fall back to 'idle' ("Synced"): stay in a persistent
                // state until a save works, keep the page dirty, and park a local copy so a tab close
                // cannot lose the work.
                authExpiredRef.current = true;
                setAuthExpired(true);
                setSyncStatus('auth-expired');
                writeRecoveryCopy(mode, id, buildSyncPayload(stateRef.current ?? currentState), 'expired');
                return false;
            }
            if (authExpiredRef.current && typeof err?.status === 'number') {
                // The server answered with something other than 401, so the session is valid again.
                authExpiredRef.current = false;
                setAuthExpired(false);
            }
            setSyncStatus('error');
            setTimeout(() => setSyncStatus(authExpiredRef.current ? 'auth-expired' : 'idle'), 5000);
            return false;
        } finally {
            isSyncingRef.current = false;
        }
    }, [buildSyncPayload, isAnonymous, mode]);

    // BF7 -- the export job reads its sceneGraph from the last-saved S3
    // copy (server-side), not from what the client just sent as slideIds.
    // If the document has unsaved changes when export fires, those two can
    // disagree -- e.g. a slide added since the last save exists in
    // `slideIds` but not in the exported sceneGraph, producing
    // "Slide slide-<id> not found" from the renderer. Mirrors
    // requestLeave's own "online + dirty -> silently save first" branch,
    // but reports a real ok/reason instead of showing the leave dialog
    // (which talks about navigating away, not exporting).
    const ensureSavedForExport = useCallback(async () => {
        if (isAnonymous) {
            setShowExportModal(false);
            goToSignup('export', 'export');
            return { ok: false, reason: 'signup-required' };
        }
        if (!isDirtyRef.current) return { ok: true };
        if (isOfflineRef.current) return { ok: false, reason: 'offline' };
        const ok = await runSync();
        return { ok, reason: ok ? null : 'save-failed' };
    }, [runSync, isAnonymous, goToSignup]);

    const { handlePlay, portal: playPortal } = usePlaySlides({
        sketchId,
        slides: state.slides || [],
        isAnonymous,
        goToSignup,
        ensureSaved: ensureSavedForExport,
        ready: authResolved && !loading,
    });

    // Anonymous "Sync" click: still writes the local draft (harmless, genuinely
    // useful), but softly nudges toward signup rather than doing nothing -- editing
    // stays uninterrupted, this is never a hard gate.
    const handleGuestSyncClick = useCallback(() => {
        runSync();
        setGuestToast({ key: 'guest-sync', message: t(keyFor('banner')) });
    }, [runSync]);

    // ── Revisions: named snapshots of this illustration (signed-in editors of a saved illustration) ──
    const revisionsEnabled = mode !== 'poster' && !isAnonymous && !adminMode && !readOnly && !!sketchId && !isLocalId(sketchId);
    const revisionsApi = useRevisions({ sketchId, enabled: revisionsEnabled });
    const [showSaveRevision, setShowSaveRevision] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    // Where the History panel opens: directly beneath the History button, whatever the width of the title bar before it.
    const [historyAnchor, setHistoryAnchor] = useState(null);
    const toggleHistory = useCallback((buttonRect) => {
        const panelWidth = 400;
        if (buttonRect) {
            setHistoryAnchor({
                top: buttonRect.bottom + 10,
                left: Math.max(8, Math.min(buttonRect.right - panelWidth, window.innerWidth - panelWidth - 8)),
            });
        }
        setShowHistory((v) => !v);
    }, []);
    const [revisionToast, setRevisionToast] = useState(null);
    // The top bar's dot and the Publish banner need to know about a final revision before the panel is ever opened.
    useEffect(() => {
        if (revisionsEnabled) revisionsApi.refresh().catch(() => {});
    }, [revisionsEnabled, sketchId]); // eslint-disable-line react-hooks/exhaustive-deps
    const notifyRevision = useCallback((message, type = 'info') => setRevisionToast({ message, type }), []);

    // A revision is a copy of what the server holds, so pending edits are saved first. Waits out a save already running.
    const ensureSavedForRevision = useCallback(async () => {
        if (isOfflineRef.current) return false;
        for (let attempt = 0; attempt < 3; attempt += 1) {
            if (!isDirtyRef.current && !isSyncingRef.current) return true;
            if (!isSyncingRef.current && await runSync()) return true;
            await new Promise((resolve) => setTimeout(resolve, 600));
        }
        return !isDirtyRef.current;
    }, [runSync]);

    const openSaveRevision = useCallback(() => {
        setShowHistory(false);
        setShowSaveRevision(true);
        revisionsApi.refresh().catch(() => {});
    }, [revisionsApi.refresh]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleSaveRevision = useCallback(async (name) => {
        if (!(await ensureSavedForRevision())) throw Object.assign(new Error('not saved'), { status: 0 });
        await revisionsApi.create(name);
        setShowSaveRevision(false);
        notifyRevision(t('revision.save.done', { name }), 'success');
    }, [ensureSavedForRevision, revisionsApi.create, notifyRevision, t]); // eslint-disable-line react-hooks/exhaustive-deps

    // Restoring replaces the whole document with the revision's: load it into the editor, keep today's sketch name
    // (the editor names the sketch from the document), and save it right away so the server agrees with the open tab.
    const handleRestoreDocument = useCallback(async (doc) => {
        const restored = { ...doc, name: stateRef.current?.name || doc.name };
        skipNextDirtyRef.current = true;
        dispatch(SketchActions.hydrate(restored));
        try {
            await syncSceneGraph(sketchIdRef.current, restored, restored.name);
            isDirtyRef.current = false;
            setIsDirty(false);
        } catch (err) {
            console.error('[SketchPage] saving restored revision failed:', err);
            isDirtyRef.current = true;   // the periodic save retries
            setIsDirty(true);
        }
    }, []);

    // Periodic auto-sync every 60 s -- only when there is something to save. An editor that has not been
    // edited must not write: a second tab (or an old one left open) holding an older copy of the same
    // sketch used to overwrite the newer saved version every minute, silently dropping whatever the other
    // tab had just added (seen with an imported graph image). Leave/visibility/offline-recovery saves are unchanged.
    useEffect(() => {
        // Skipped while the session is expired (AS1): it would only fire another 401 every minute. The
        // focus / visibility / click retries below take over until a save succeeds.
        const id = setInterval(() => { if (isDirtyRef.current && !authExpiredRef.current) runSync(); }, 60_000);
        return () => clearInterval(id);
    }, [runSync]);

    // ── Expired session (AS1) ─────────────────────────────────────────────────
    // Keep the local recovery copy current while edits continue, so closing the tab loses nothing.
    useEffect(() => {
        if (!authExpired || loading) return;
        const timer = setTimeout(() => {
            const id = sketchIdRef.current;
            const s = stateRef.current;
            if (id && s) writeRecoveryCopy(mode, id, buildSyncPayload(s), 'expired');
        }, 500);
        return () => clearTimeout(timer);
    }, [authExpired, loading, state, mode, buildSyncPayload]);

    // One retry whenever the user comes back to this tab (they usually signed in again in another one).
    useEffect(() => {
        if (!authExpired) return;
        const onFocus = () => { runSync(); };
        const onVisible = () => { if (document.visibilityState === 'visible') runSync(); };
        window.addEventListener('focus', onFocus);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.removeEventListener('focus', onFocus);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [authExpired, runSync]);

    // Sign in again in a NEW tab so this tab keeps its canvas; the session cookie is shared.
    const handleSignInAgain = useCallback(() => {
        window.open('/login', '_blank', 'noopener');
    }, []);

    // ── Dirty-state tracking ──────────────────────────────────────────────────
    // Any state change after initial load is treated as unsaved.
    // skipNextDirtyRef prevents the hydrate dispatch from being counted.
    useEffect(() => {
        // NV1 -- a failed load leaves nothing to save; marking it dirty would raise the native "Leave site?" prompt.
        if (loading || cloudError) return;
        if (skipNextDirtyRef.current) {
            skipNextDirtyRef.current = false;
            return;
        }
        isDirtyRef.current = true;
        setIsDirty(true);
        hasEditedRef.current = true;
    }, [state, loading, cloudError]);

    // SC12 -- save shortly after the last committed change instead of waiting for the 60 s interval, which
    // stays as the backstop. Keyed on `state`, which does not change while a drag is in progress (a drag
    // paints through Konva and the live side channel, and commits on drop), so each commit restarts the
    // wait. Same skips as the interval, plus offline; an in-flight save re-arms the timer instead of
    // dropping it. An editor that has not been edited never arms it (isDirtyRef stays false).
    useEffect(() => {
        if (loading || cloudError || !isDirtyRef.current) return undefined;
        let timer;
        const fire = () => {
            if (!isDirtyRef.current || authExpiredRef.current || isOfflineRef.current) return;
            if (isSyncingRef.current) { timer = setTimeout(fire, DEBOUNCED_SAVE_MS); return; }
            runSync();
        };
        timer = setTimeout(fire, DEBOUNCED_SAVE_MS);
        return () => clearTimeout(timer);
    }, [state, loading, cloudError, runSync]);

    // ── Guest conversion prompts (anonymous only) ─────────────────────────────
    // One-time toast right after the first real edit -- hasEditedRef (not isDirty,
    // which autosave resets every 60s) is what "first edit ever this session" means.
    useEffect(() => {
        if (!isAnonymous || loading) return;
        if (firstEditToastShownRef.current || !hasEditedRef.current) return;
        firstEditToastShownRef.current = true;
        setGuestToast({ key: 'first-edit', message: t(keyFor('first-edit')) });
    }, [isAnonymous, loading, state]);

    // One nudge after 5 minutes of an anonymous session that actually did something --
    // never fires for a visitor who just looked around, never fires twice.
    useEffect(() => {
        if (!isAnonymous) return;
        const timer = setTimeout(() => {
            if (nudgeShownRef.current || !hasEditedRef.current) return;
            nudgeShownRef.current = true;
            setGuestToast({ key: 'nudge', message: t(keyFor('nudge')) });
        }, 5 * 60 * 1000);
        return () => clearTimeout(timer);
    }, [isAnonymous]);

    // ── Network status ────────────────────────────────────────────────────────
    useEffect(() => {
        const handleOnline  = () => { isOfflineRef.current = false; setIsOffline(false); runSync(); };
        const handleOffline = () => { isOfflineRef.current = true;  setIsOffline(true); };
        window.addEventListener('online',  handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online',  handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, [runSync]);

    // ── Save on tab-hide ──────────────────────────────────────────────────────
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden' && isDirtyRef.current && navigator.onLine) {
                if (authExpiredRef.current) {
                    // Another 401 would change nothing: refresh the local recovery copy instead (AS1).
                    const id = sketchIdRef.current;
                    const s = stateRef.current;
                    if (id && s) writeRecoveryCopy(mode, id, buildSyncPayload(s), 'expired');
                    return;
                }
                runSync();
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, [runSync, mode, buildSyncPayload]);

    // ── Intercept reload keyboard shortcuts (⌘R / F5 / Ctrl+R) ───────────────
    // These are interceptable — we can show our custom dialog instead.
    useEffect(() => {
        const handleKeyDown = (e) => {
            const isReload =
                e.key === 'F5' ||
                (e.key === 'r' && (e.metaKey || e.ctrlKey));
            if (!isReload || !isDirtyRef.current) return;
            e.preventDefault();
            e.stopPropagation();
            requestLeave(() => window.location.reload());
        };
        window.addEventListener('keydown', handleKeyDown, { capture: true });
        return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
    }, [requestLeave]);

    // ── Intercept browser back navigation while dirty ─────────────────────────
    // A same-URL sentinel absorbs a Back press without changing the route (so
    // SketchPage stays mounted) while we try to save silently in the
    // background. Only a failed save asks the user before discarding.
    useEffect(() => {
        const pushGuard = () => window.history.pushState(null, '', window.location.href);
        // Set right before WE drive a `history.go()` ourselves, so the popstate that
        // move produces isn't mistaken for a fresh Back press and re-guarded.
        let completingLeave = false;
        // True while an earlier pop's silent-save is still in flight, so a second,
        // impatient Back press just re-parks instead of racing its own save/decision.
        let resolving = false;

        const handlePopState = async () => {
            if (completingLeave) { completingLeave = false; return; }

            if (!isDirtyRef.current) {
                // Nothing to protect — finish the Back press our sentinel absorbed.
                completingLeave = true;
                window.history.go(-1);
                return;
            }

            // Re-park on a fresh guard immediately (before awaiting anything) so a
            // second Back press while we're deciding can't slip past us.
            pushGuard();
            if (resolving) return;
            resolving = true;

            const leave = () => {
                completingLeave = true;
                // -2: past the guard we just re-pushed, and the real entry below it.
                window.history.go(-2);
            };

            const ok = await runSync();
            resolving = false;
            if (ok) { leave(); return; }
            pendingLeaveRef.current = leave;
            setLeaveDialog({ visible: true, saving: false, saveError: true, authExpired: authExpiredRef.current });
        };

        if (!backNavGuardPushedRef.current) {
            backNavGuardPushedRef.current = true;
            pushGuard();
        }
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, [runSync]);

    // ── beforeunload: last-resort backstop (close, address-bar nav) ───────────
    // Browser security prevents custom dialogs here — native prompt is unavoidable.
    // Fire a keepalive save attempt alongside it when online.
    useEffect(() => {
        const handleBeforeUnload = (e) => {
            if (!isDirtyRef.current) return;
            // Always block — shows native browser "Leave site?" dialog.
            e.preventDefault();
            e.returnValue = navigator.onLine
                ? t('sketch.offline.beforeUnloadWillSave')
                : t('sketch.offline.beforeUnloadNoNetwork');
            // Attempt a keepalive save even as the page unloads (online only). Anonymous:
            // a synchronous localStorage write instead -- no network keepalive needed,
            // and localStorage is safe to touch during unload unlike an async fetch.
            const id = sketchIdRef.current;
            const s  = stateRef.current;
            if (id && s) {
                if (isAnonymous) {
                    writeAnonDraft(mode, id, buildSyncPayload(s));
                } else {
                    // SC12 -- always park a local copy first: a request cancelled by the unload (bodies over the
                    // keepalive limit go out as a plain PUT) would otherwise lose the last edits with no trace. The
                    // next open offers it back, and drops it when it matches what the server holds. Known-expired
                    // session (AS1) or offline: no request is worth sending, the copy is all there is.
                    const payload = buildSyncPayload(s);
                    writeRecoveryCopy(mode, id, payload, authExpiredRef.current ? 'expired' : 'unload');
                    if (!authExpiredRef.current && navigator.onLine) syncSceneGraphKeepalive(id, payload, s.name);
                }
            }
            return e.returnValue;
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [buildSyncPayload, isAnonymous, mode, t]);

    // ── Loading / error screens ───────────────────────────────────────────────
    if (loading) {
        return (
            <div style={{
                position: 'fixed', inset: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: '#F4F5F0', fontFamily: 'Inter, sans-serif',
                fontSize: '14px', color: '#5C7264',
            }}>
                {t(mode === 'poster' ? 'sketch.loading.poster' : 'sketch.loading.illustration')}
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
                    {t(mode === 'poster' ? 'sketch.loadError.poster' : 'sketch.loadError.illustration', { message: cloudError })}
                </p>
                <button
                    onClick={() => navigate('/dashboard')}
                    style={{
                        padding: '8px 20px', borderRadius: '8px', border: 'none',
                        background: '#1E3D2F', color: '#fff', cursor: 'pointer', fontSize: '13px',
                    }}
                >
                    {t('sketch.loadError.backToDashboard')}
                </button>
            </div>
        );
    }

    return (
        <div className="relative w-screen h-screen bg-gray-100 overflow-hidden">
            <TopNav
                showRuler={showRuler}
                canUndo={historyState.canUndo && !editingMaster}
                canRedo={historyState.canRedo && !editingMaster}
                undoRedoBlockedLabel={editingMaster ? t('sketch.symbol.undoInEditMaster') : undefined}
                onUndo={()  => guardedDispatch(SketchActions.undo())}
                onRedo={()  => guardedDispatch(SketchActions.redo())}
                fileName={sketchName}
                onFileNameChange={(name) => guardedDispatch(
                    mode === 'poster'
                        ? SketchActions.updatePosterName(name)
                        : SketchActions.updateIllustrationName(name)
                )}
                syncStatus={syncStatus}
                onSyncClick={readOnly ? showReadOnlyNotice : (isAnonymous ? handleGuestSyncClick : runSync)}
                onExportClick={() => setShowExportModal(true)}
                onPublishClick={(adminMode || readOnly) ? undefined : (isAnonymous ? () => goToSignup('publish', 'publish') : () => setShowPublishModal(true))}
                onMethodsClick={mode === 'poster' ? undefined : () => setShowMethodsModal(true)}
                lint={mode === 'poster' ? undefined : lint}
                revisions={revisionsEnabled ? { onSave: openSaveRevision, onHistory: toggleHistory, historyOpen: showHistory, hasFinal: !!revisionsApi.finalRevision } : undefined}
            />

            {revisionsEnabled && (
                <>
                    <RevisionHistoryPanel
                        open={showHistory}
                        sketchId={sketchId}
                        onClose={() => setShowHistory(false)}
                        api={revisionsApi}
                        ensureSaved={ensureSavedForRevision}
                        onRestoreDocument={handleRestoreDocument}
                        onSaveRevision={openSaveRevision}
                        notify={notifyRevision}
                        style={historyAnchor ?? { top: showRuler ? 74 : 62, left: showRuler ? 76 : 64 }}
                    />
                    <SaveRevisionModal
                        visible={showSaveRevision}
                        slideCount={state.slides?.length ?? 0}
                        used={revisionsApi.revisions.length}
                        cap={revisionsApi.cap}
                        baseName={revisionsApi.revisions.find((r) => r.id === revisionsApi.baseRevisionId)?.name}
                        onClose={() => setShowSaveRevision(false)}
                        onSave={handleSaveRevision}
                    />
                </>
            )}

            <CanvaSlide
                mode={mode}
                showRuler={showRuler}
                setShowRuler={setShowRuler}
                state={state}
                dispatch={guardedDispatch}
                onRegisterCapture={(fn) => { captureRef.current = fn; }}
                illustrationId={sketchId}
                stageRef={stageRef}
                adminMode={adminMode}
                editIconFileId={editIconFileId}
                onPlay={handlePlay}
                onEditMasterChange={handleEditMasterChange}
            />

            {playPortal}

            <ShortcutsHelp showRuler={showRuler} />

            {/* ── View-only badge -- persistent, so the restriction is discoverable
                 without needing to attempt an edit first ── */}
            {readOnly && (
                <div style={{
                    position: 'fixed', top: '12px', left: '50%', transform: 'translateX(-50%)',
                    zIndex: 9998, display: 'flex', alignItems: 'center', gap: '6px',
                    background: '#334155', color: '#fff',
                    borderRadius: '100px', padding: '6px 14px',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.16)',
                    fontFamily: 'Inter, sans-serif', fontSize: '12.5px', fontWeight: 600,
                    pointerEvents: 'none',
                }}>
                    View only — changes won't be saved
                </div>
            )}

            {/* ── Persistent guest-mode indicator (anonymous only, never auto-dismisses) --
                 a small floating pill, same footprint/spirit as the read-only badge below,
                 so it never displaces the editor chrome the way a full-width bar did. ── */}
            {isAnonymous && (
                <div style={{
                    position: 'fixed', top: '12px', left: '50%', transform: 'translateX(-50%)',
                    zIndex: 9997, display: 'flex', alignItems: 'center', gap: '8px',
                    background: '#2D4A3E', color: '#EFF1E9',
                    borderRadius: '100px', padding: '6px 8px 6px 14px',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.16)',
                    fontFamily: 'Inter, sans-serif', fontSize: '12.5px', fontWeight: 600,
                }}>
                    <span>{t('auth.guestMode')}</span>
                    <button
                        type="button"
                        onClick={() => goToSignup('banner')}
                        style={{
                            background: '#4CAF8E', color: '#0F241B', border: 'none',
                            borderRadius: '999px', padding: '4px 12px', fontWeight: 600,
                            fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
                        }}
                    >
                        {t('auth.signUpToSave')}
                    </button>
                </div>
            )}

            {/* ── Guest limit reached (2 slides / 1 poster) ── */}
            <ConfirmDialog
                visible={limitDialog.visible}
                variant="default"
                title={t('auth.freeLimitReached')}
                message={t(keyFor(limitDialog.reason))}
                onBackdropClick={() => setLimitDialog({ visible: false, reason: null })}
                actions={[
                    { label: t('common.maybeLater'), variant: 'secondary', onClick: () => setLimitDialog({ visible: false, reason: null }) },
                    { label: t('common.signUp'), variant: 'primary', onClick: () => goToSignup(limitDialog.reason) },
                ]}
            />

            {/* ── Guest conversion toast (first edit / 5-minute nudge / manual sync) ── */}
            <MessageBox
                visible={!!guestToast}
                type="info"
                mode="toast"
                position="top-center"
                message={guestToast?.message}
                duration={8000}
                actions={[{ label: t('common.signUp'), variant: 'primary', onClick: () => goToSignup(guestToast?.key === 'guest-sync' ? 'banner' : guestToast?.key) }]}
                onClose={() => setGuestToast(null)}
            />

            {/* ── Undo/redo attempted inside an Edit-master session ── */}
            <MessageBox
                visible={!!undoBlockedNotice}
                type="info"
                mode="toast"
                position="bottom-center"
                message={undoBlockedNotice}
                duration={3000}
                onClose={() => setUndoBlockedNotice(null)}
            />

            {/* ── Revision toast (saved / restored / deleted / failed) ── */}
            <MessageBox
                visible={!!revisionToast}
                type={revisionToast?.type || 'info'}
                mode="toast"
                position="bottom-center"
                message={revisionToast?.message}
                duration={3500}
                onClose={() => setRevisionToast(null)}
            />

            {/* ── Read-only edit-attempt toast ── */}
            <MessageBox
                visible={!!readOnlyNotice}
                type="warning"
                mode="toast"
                position="top-center"
                message={readOnlyNotice}
                duration={3000}
                onClose={() => setReadOnlyNotice(null)}
            />

            {/* ── Offline dirty banner ── */}
            {isOffline && isDirty && (
                <div style={{
                    position: 'fixed', top: isAnonymous ? '64px' : '12px', left: '50%', transform: 'translateX(-50%)',
                    zIndex: 9999, display: 'flex', alignItems: 'flex-start', gap: '10px',
                    background: '#2D4A3E', color: '#EFF1E9',
                    border: '1px solid #1f352c',
                    borderRadius: '12px', padding: '12px 16px',
                    boxShadow: '0 4px 20px rgba(0,0,0,0.18)',
                    fontFamily: 'Inter, sans-serif', fontSize: '13px',
                    maxWidth: '420px', pointerEvents: 'auto',
                }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4CAF8E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: '1px', flexShrink: 0 }}>
                        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                        <line x1="12" y1="9" x2="12" y2="13"/>
                        <line x1="12" y1="17" x2="12.01" y2="17"/>
                    </svg>
                    <div>
                        <div style={{ fontWeight: 600, marginBottom: '2px', color: '#fff' }}>{t('sketch.offline.noNetworkConnection')}</div>
                        <div style={{ color: '#b8c9bf', lineHeight: '1.5' }}>{t('sketch.offline.unsavedChangesWarning')}</div>
                    </div>
                </div>
            )}

            {/* ── Expired-session banner (AS1) -- persistent until a save succeeds ── */}
            <MessageBox
                visible={authExpired}
                type="warning"
                mode="toast"
                position="top-center"
                duration={0}
                closable={false}
                message={t('sketch.sync.authExpiredMessage')}
                actions={[
                    { label: t('sketch.sync.retrySave'), variant: 'secondary', onClick: () => { runSync(); }, closeOnClick: false },
                    { label: t('sketch.sync.signIn'), variant: 'primary', onClick: handleSignInAgain, closeOnClick: false },
                ]}
            />

            {/* ── Unsaved changes found from an earlier expired session (AS1) ── */}
            <ConfirmDialog
                visible={!!restoreOffer}
                variant="warning"
                title={t('sketch.sync.restoreTitle')}
                message={t(restoreOffer?.cause === 'expired' ? 'sketch.sync.restoreMessage' : 'sketch.sync.restoreMessageUnload')}
                actions={[
                    { label: t('sketch.sync.discard'), variant: 'secondary', onClick: handleDiscardRecovery },
                    { label: t('sketch.sync.restore'), variant: 'primary', onClick: handleRestoreRecovery },
                ]}
            />

            {/* ── Leave-confirmation dialog ── */}
            <ConfirmDialog
                visible={leaveDialog.visible}
                variant={leaveDialog.saveError ? 'error' : 'warning'}
                saving={leaveDialog.saving}
                title={leaveDialog.saveError ? t('sketch.offline.saveFailedTitle') : t('sketch.offline.noNetworkConnection')}
                message={
                    leaveDialog.saveError
                        ? t(leaveDialog.authExpired ? 'sketch.sync.authExpiredLeave' : 'sketch.offline.serverUnreachable')
                        : t('sketch.offline.leaveWithoutNetwork')
                }
                actions={[
                    { label: t('sketch.offline.stayOnPage'),  variant: 'secondary', onClick: handleLeaveDialogStay },
                    { label: t('sketch.offline.discardAndLeave'), variant: 'danger',  onClick: handleLeaveDialogDiscard },
                ]}
            />

            {/* ── Methods Modal (Phase 10e) ── */}
            {showMethodsModal && (
                <MountOnFirstOpen isOpen>
                    <MethodsModal
                        slides={state.slides}
                        onClose={() => setShowMethodsModal(false)}
                    />
                </MountOnFirstOpen>
            )}

            {/* ── Export Modal ── */}
            <MountOnFirstOpen isOpen={showExportModal}>
            <ExportModal
                isOpen={showExportModal}
                onClose={() => setShowExportModal(false)}
                stageRef={stageRef}
                slides={mode === 'poster' ? [{ id: 'poster-root', title: sketchName }] : state.slides}
                activeSlideId={mode === 'poster' ? 'poster-root' : state.slides?.find(s => s.active)?.id}
                illustrationName={sketchName}
                sketchId={sketchId}
                sketchMode={mode}
                onSwitchSlide={mode === 'poster' ? undefined : (id) => guardedDispatch(SketchActions.selectSlide(id))}
                onEnsureSaved={ensureSavedForExport}
            />
            </MountOnFirstOpen>

            {/* ── Publish Modal ── */}
            <PublishModal
                isOpen={showPublishModal}
                onClose={() => setShowPublishModal(false)}
                sketchId={sketchId}
                mode={mode}
                sketchName={sketchName}
                finalRevisionName={revisionsEnabled ? revisionsApi.finalRevision?.name : undefined}
                activeSlideIndex={
                    mode === 'poster' 
                        ? 0 
                        : (state.slides?.findIndex(s => s.active) ?? 0)
                }
            />
        </div>
    );
}

export default SketchPage;
