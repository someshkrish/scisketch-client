import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Copy, Ellipsis, Eye, EyeOff, Flag, History, Pencil, RotateCcw, Sparkles, Trash2, User, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import { revisionErrorKey, revisionPreviewUrl } from '@/services';
import { formatSize, lineageOf, totalSizeMb } from './revisionUtils';

const GREEN = '#23493E';
const MAX_NAME = 80;

function Badge({ icon, children, tone = 'neutral' }) {
    const tones = {
        neutral: { background: '#F3F4F6', color: '#4B5563' },
        agent: { background: '#F3E8FF', color: '#6B21A8' },
        base: { background: '#E1F5EE', color: '#085041' },
        final: { background: '#DCFCE7', color: '#166534' },
    };
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '2px 8px', borderRadius: 8, ...tones[tone] }}>
            {icon}{children}
        </span>
    );
}

/**
 * The revision history panel, anchored under the top-left pill: the user's saved revisions of this sketch,
 * newest first, each with who saved it, what it was based on, and (selected) its lineage and actions.
 * Restore replaces the working copy (the page does the loading, `onRestoreDocument`); delete works on one or
 * several (Select mode). `api` is the useRevisions result; `ensureSaved()` saves pending edits first.
 */
export default function RevisionHistoryPanel({ open, onClose, sketchId, api, ensureSaved, onRestoreDocument, onSaveRevision, notify, style }) {
    const { t, locale } = useI18n();
    const rootRef = useRef(null);
    const [selectedId, setSelectedId] = useState(null);
    const [menuId, setMenuId] = useState(null);
    const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });   // fixed position of the open row menu (it is drawn in a portal, so the list can't clip it)
    const [preview, setPreview] = useState(null);         // { id, slide } - which revision is being previewed
    const [selectMode, setSelectMode] = useState(false);
    const [checked, setChecked] = useState(() => new Set());
    const [restoreDlg, setRestoreDlg] = useState(null);   // { revision, unsaved, busy }  (unsaved: the current content is in no revision)
    const [renameDlg, setRenameDlg] = useState(null);     // { revision, value, error, busy }
    const [deleteDlg, setDeleteDlg] = useState(null);     // { ids, busy }
    const [finalDlg, setFinalDlg] = useState(null);       // { revision, busy }  (revision null = clear the final)

    const { revisions, baseRevisionId, currentRevisionId, totalMb, status, refresh, finalRevision, canSetFinal, liveMatchesFinal } = api;
    const dialogOpen = !!(restoreDlg || renameDlg || deleteDlg || finalDlg);
    const byId = useMemo(() => new Map(revisions.map((r) => [r.id, r])), [revisions]);

    useEffect(() => {
        if (!open) return;
        setSelectedId(null); setMenuId(null); setPreview(null); setSelectMode(false); setChecked(new Set());
        // Pending edits are saved first, so "Current" and "Working copy" describe what is really on the server.
        (async () => {
            try { await ensureSaved(); } catch { /* offline: show what the server has */ }
            refresh().catch(() => {});
        })();
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
            if (dialogOpen) return;
            if (e.target.closest?.('[data-revision-menu]')) return;   // a click inside the row menu (portalled out of the panel)
            if (!e.target.closest?.('[data-revision-menu-toggle]')) setMenuId(null);   // anywhere else (panel or page) closes the open row menu; its own ⋯ button toggles it
            if (rootRef.current && !rootRef.current.contains(e.target)) onClose();
        };
        const onKey = (e) => {
            if (e.key !== 'Escape' || dialogOpen) return;
            if (menuId) setMenuId(null); else onClose();
        };
        document.addEventListener('mousedown', onDown, true);   // capture: the canvas may stop the event before it bubbles to document
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('mousedown', onDown, true); document.removeEventListener('keydown', onKey); };
    }, [open, dialogOpen, menuId, onClose]);

    useEffect(() => {
        if (!menuId) return undefined;
        const close = () => setMenuId(null);
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
    }, [menuId]);

    if (!open) return null;

    const when = (iso) => new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
    const failure = (e) => notify(t(revisionErrorKey(e), { limit: api.cap, max: MAX_NAME }), 'error');

    // ── actions ────────────────────────────────────────────────────────────────
    /** Saves pending edits and re-reads the list first, so the warning about unsaved content reflects what is really on the server. */
    const startRestore = async (revision) => {
        try {
            if (!(await ensureSaved())) throw Object.assign(new Error('save failed'), { status: 0 });
            const fresh = await refresh();
            setRestoreDlg({ revision, unsaved: !fresh?.currentRevisionId, busy: false });
        } catch (e) {
            failure(e);
        }
    };

    const confirmRestore = async () => {
        const { revision } = restoreDlg;
        setRestoreDlg((d) => ({ ...d, busy: true }));
        try {
            const doc = await api.restore(revision.id);
            await onRestoreDocument(doc);
            await refresh().catch(() => {});   // the editor has now saved the restored content, so "Current" can be worked out
            notify(t('revision.restore.done', { name: revision.name }), 'success');
            setRestoreDlg(null);
        } catch (e) {
            failure(e);
            setRestoreDlg((d) => (d ? { ...d, busy: false } : d));
        }
    };

    const confirmRename = async () => {
        const { revision, value } = renameDlg;
        if (!value.trim()) { setRenameDlg((d) => ({ ...d, error: t('revision.error.NAME_REQUIRED') })); return; }
        setRenameDlg((d) => ({ ...d, busy: true, error: null }));
        try {
            await api.rename(revision.id, value.trim());
            setRenameDlg(null);
        } catch (e) {
            setRenameDlg((d) => ({ ...d, busy: false, error: t(revisionErrorKey(e), { limit: api.cap, max: MAX_NAME }) }));
        }
    };

    const confirmDelete = async () => {
        const { ids } = deleteDlg;
        setDeleteDlg((d) => ({ ...d, busy: true }));
        try {
            const result = await api.remove(ids);
            notify(ids.length === 1 ? t('revision.delete.done') : t('revision.delete.doneMany', { count: result.deleted.length }), 'success');
            if (result.skipped.length) notify(t('revision.delete.skipped', { count: result.skipped.length }), 'warning');
            setDeleteDlg(null);
            setChecked(new Set());
            setSelectMode(false);
            if (ids.includes(selectedId)) setSelectedId(null);
        } catch (e) {
            failure(e);
            setDeleteDlg((d) => (d ? { ...d, busy: false } : d));
        }
    };

    const confirmFinal = async () => {
        const { revision } = finalDlg;
        setFinalDlg((d) => ({ ...d, busy: true }));
        try {
            await api.setFinal(revision ? revision.id : null);
            notify(revision ? t('revision.final.done', { name: revision.name }) : t('revision.final.cleared'), 'success');
            setFinalDlg(null);
        } catch (e) {
            failure(e);
            setFinalDlg((d) => (d ? { ...d, busy: false } : d));
        }
    };

    /** Opens a row's menu next to its button, below it, or above it when the screen has no room below. */
    const openMenu = (e, id) => {
        if (menuId === id) { setMenuId(null); return; }
        const rect = e.currentTarget.getBoundingClientRect();
        const width = 190;
        const height = 124;   // three items plus padding
        const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
        const top = window.innerHeight - rect.bottom >= height + 8 ? rect.bottom + 4 : Math.max(8, rect.top - height - 4);
        setMenuPos({ top, left });
        setMenuId(id);
    };

    const toggleChecked = (id) => setChecked((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const copyId = async (id) => {
        try { await navigator.clipboard.writeText(id); notify(t('revision.copied'), 'success'); } catch { /* clipboard blocked: nothing to do */ }
    };

    // ── rows ───────────────────────────────────────────────────────────────────
    const renderRow = (r) => {
        const selected = r.id === selectedId;
        const parent = r.parentId ? byId.get(r.parentId) : null;
        const chain = selected ? lineageOf(revisions, r.id) : [];
        const fromAgent = r.source === 'MCP';
        return (
            <div
                key={r.id}
                data-testid="revision-row"
                style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB', background: selected ? '#F0F7F4' : 'transparent', cursor: 'pointer' }}
                onClick={() => (selectMode ? toggleChecked(r.id) : setSelectedId(selected ? null : r.id))}
            >
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    {selectMode && (
                        <input type="checkbox" checked={checked.has(r.id)} onChange={() => toggleChecked(r.id)} onClick={(e) => e.stopPropagation()}
                            aria-label={r.name} style={{ marginTop: 3 }} />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#111827', overflowWrap: 'anywhere' }}>
                            {r.name}{' '}
                            {r.id === currentRevisionId
                                ? <Badge tone="base">{t('revision.history.current')}</Badge>
                                : r.id === baseRevisionId && <Badge tone="neutral">{t('revision.history.base')}</Badge>}{' '}
                            {r.isFinal && <Badge tone="final" icon={<Flag size={11} />}>{t('revision.final.badge')}</Badge>}
                        </p>
                        <p style={{ margin: '3px 0 0', fontSize: 12, color: '#6B7280', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            {fromAgent
                                ? <Badge tone="agent" icon={<Sparkles size={11} />}>{t('revision.history.key', { name: r.sourceLabel || 'MCP' })}</Badge>
                                : <Badge icon={<User size={11} />}>{t('revision.history.you')}</Badge>}
                            <span>{when(r.createdAt)} · {t('revision.history.slides', { count: r.slideCount })}</span>
                        </p>
                        {parent && <p style={{ margin: '3px 0 0', fontSize: 12, color: '#9CA3AF' }}>{t('revision.history.from', { name: parent.name })}</p>}
                    </div>
                    {!selectMode && (
                        <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                            <button type="button" data-revision-menu-toggle aria-label={t('revision.action.more')} onClick={(e) => openMenu(e, r.id)}
                                style={{ border: 'none', background: 'transparent', padding: 4, borderRadius: 6, cursor: 'pointer', color: '#6B7280' }}>
                                <Ellipsis size={16} />
                            </button>
                            {menuId === r.id && createPortal(
                                <div role="menu" data-revision-menu style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, zIndex: 10001, width: 190, background: '#fff', border: '1px solid #E5E7EB', borderRadius: 10, padding: 4, boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>
                                    <MenuItem icon={<Pencil size={14} />} onClick={() => { setMenuId(null); setRenameDlg({ revision: r, value: r.name, error: null, busy: false }); }}>{t('revision.action.rename')}</MenuItem>
                                    <MenuItem icon={<Copy size={14} />} onClick={() => { setMenuId(null); copyId(r.id); }}>{t('revision.action.copyId')}</MenuItem>
                                    <MenuItem danger icon={<Trash2 size={14} />} disabled={r.isFinal} title={r.isFinal ? t('revision.final.deleteBlocked') : undefined} onClick={() => { setMenuId(null); setDeleteDlg({ ids: [r.id], busy: false }); }}>{t('revision.action.delete')}</MenuItem>
                                </div>,
                                document.body,
                            )}
                        </div>
                    )}
                </div>
                {selected && !selectMode && (
                    <div onClick={(e) => e.stopPropagation()}>
                        <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button type="button" onClick={() => setPreview(preview?.id === r.id ? null : { id: r.id, slide: 0 })}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, height: 28, padding: '0 10px', borderRadius: 8, border: '1px solid #D1D5DB', background: '#fff', color: '#111827', cursor: 'pointer' }}>
                                {preview?.id === r.id ? <EyeOff size={13} /> : <Eye size={13} />}
                                {preview?.id === r.id ? t('revision.action.hidePreview') : t('revision.action.preview')}
                            </button>
                            <button type="button" onClick={() => startRestore(r)}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, height: 28, padding: '0 12px', borderRadius: 8, border: 'none', background: GREEN, color: '#fff', cursor: 'pointer' }}>
                                <RotateCcw size={13} />{t('revision.action.restore')}
                            </button>
                            {canSetFinal && (
                                <button type="button" onClick={() => setFinalDlg({ revision: r.isFinal ? null : r, busy: false })}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, height: 28, padding: '0 10px', borderRadius: 8, border: '1px solid #D1D5DB', background: '#fff', color: '#111827', cursor: 'pointer' }}>
                                    <Flag size={13} />{r.isFinal ? t('revision.action.clearFinal') : t('revision.action.markFinal')}
                                </button>
                            )}
                        </div>
                        {preview?.id === r.id && (
                            <RevisionPreview sketchId={sketchId} revision={r} slide={preview.slide}
                                onSlide={(slide) => setPreview({ id: r.id, slide })} />
                        )}
                        {chain.length > 1 && (
                            <div style={{ marginTop: 10 }}>
                                <p style={{ margin: '0 0 4px', fontSize: 11, color: '#9CA3AF', textTransform: 'none' }}>{t('revision.history.lineage')}</p>
                                {chain.map((c, i) => (
                                    <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, padding: '2px 0', color: i === 0 ? '#111827' : '#4B5563' }}>
                                        <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', border: `1.5px solid ${GREEN}`, background: i === 0 ? GREEN : 'transparent', flex: 'none' }} />
                                        <span style={{ overflowWrap: 'anywhere' }}>{c.name}</span>
                                        <span style={{ color: '#9CA3AF' }}>· {when(c.createdAt)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    const checkedIds = [...checked];
    const deleteTarget = deleteDlg ? deleteDlg.ids.map((id) => byId.get(id)).filter(Boolean) : [];

    return (
        <>
            <div ref={rootRef} role="dialog" aria-label={t('revision.history.title')} style={style}
                className="absolute z-50 w-[400px] max-w-[92vw] max-h-[70vh] flex flex-col overflow-hidden rounded-xl bg-white shadow-[0_0_12px_0_rgba(0,0,0,0.15)]">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: '1px solid #E5E7EB' }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: '#111827' }}>
                        {status === 'ready' ? t('revision.history.titleCount', { count: revisions.length }) : t('revision.history.title')}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {selectMode && (
                            <>
                                <span style={{ fontSize: 12, color: '#6B7280' }}>{t('revision.history.selectedCount', { count: checked.size })}</span>
                                <button type="button" disabled={checked.size === 0} onClick={() => setDeleteDlg({ ids: checkedIds, busy: false })}
                                    style={{ fontSize: 12, fontWeight: 600, height: 26, padding: '0 10px', borderRadius: 8, border: 'none', background: '#DC2626', color: '#fff', cursor: checked.size ? 'pointer' : 'not-allowed', opacity: checked.size ? 1 : 0.5 }}>
                                    {t('revision.action.delete')}
                                </button>
                            </>
                        )}
                        {revisions.length > 0 && (
                            <button type="button" onClick={() => { setSelectMode((v) => !v); setChecked(new Set()); setMenuId(null); }}
                                style={{ border: 'none', background: 'transparent', fontSize: 12, color: GREEN, cursor: 'pointer' }}>
                                {selectMode ? t('revision.history.selectDone') : t('revision.history.select')}
                            </button>
                        )}
                        <button type="button" aria-label={t('common.close')} onClick={onClose} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#9CA3AF', display: 'flex' }}>
                            <X size={16} />
                        </button>
                    </span>
                </div>

                <div style={{ overflowY: 'auto', flex: 1 }}>
                    {status === 'loading' && revisions.length === 0 && <p style={{ padding: 16, fontSize: 13, color: '#6B7280' }}>{t('common.loadingEllipsis')}</p>}
                    {status === 'error' && revisions.length === 0 && <p role="alert" style={{ padding: 16, fontSize: 13, color: '#DC2626' }}>{t('revision.history.loadError')}</p>}
                    {status === 'ready' && revisions.length === 0 && (
                        <div style={{ padding: '28px 20px', textAlign: 'center', color: '#6B7280' }}>
                            <History size={28} style={{ margin: '0 auto 8px', color: '#9CA3AF' }} />
                            <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#111827' }}>{t('revision.history.empty.title')}</p>
                            <p style={{ margin: '4px 0 0', fontSize: 13 }}>{t('revision.history.empty.message')}</p>
                        </div>
                    )}
                    {status === 'ready' && revisions.length > 0 && !currentRevisionId && (
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid #E5E7EB', background: '#FFFBEB' }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#92400E' }}>{t('revision.history.workingCopy')}</p>
                                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#78350F', overflowWrap: 'anywhere' }}>
                                    {byId.get(baseRevisionId)
                                        ? t('revision.history.workingCopyOver', { name: byId.get(baseRevisionId).name })
                                        : t('revision.history.workingCopyNoBase')}
                                </p>
                            </div>
                            <button type="button" onClick={onSaveRevision}
                                style={{ flex: 'none', fontSize: 12, fontWeight: 600, height: 28, padding: '0 10px', borderRadius: 8, border: '1px solid #D1D5DB', background: '#fff', color: '#111827', cursor: 'pointer' }}>
                                {t('revision.history.saveAsRevision')}
                            </button>
                        </div>
                    )}
                    {revisions.map(renderRow)}
                </div>

                {status === 'ready' && (
                    <div style={{ padding: '9px 14px', borderTop: '1px solid #E5E7EB', background: '#F9FAFB', fontSize: 12, color: '#6B7280', lineHeight: 1.5 }}>
                        {finalRevision && (
                            <p style={{ margin: '0 0 4px', color: '#166534' }}>
                                {t('revision.final.footer', { name: finalRevision.name })}
                                {liveMatchesFinal === false && ` ${t('revision.final.footerNewer')}`}
                                {canSetFinal && (
                                    <>{' '}<button type="button" onClick={() => setFinalDlg({ revision: null, busy: false })}
                                        style={{ border: 'none', background: 'transparent', padding: 0, fontSize: 12, color: GREEN, textDecoration: 'underline', cursor: 'pointer' }}>
                                        {t('revision.action.clearFinal')}
                                    </button></>
                                )}
                            </p>
                        )}
                        {t('revision.history.usage', { size: formatSize(totalMb) })}
                    </div>
                )}
            </div>

            {restoreDlg && (
                <ConfirmDialog
                    visible
                    variant="warning"
                    title={t('revision.restore.title', { name: restoreDlg.revision.name })}
                    saving={restoreDlg.busy}
                    onBackdropClick={restoreDlg.busy ? undefined : () => setRestoreDlg(null)}
                    message={(
                        <div>
                            <p style={{ margin: 0 }}>{t('revision.restore.message')}</p>
                            {restoreDlg.unsaved && (
                                <p role="alert" style={{ margin: '10px 0 0', color: '#B45309' }}>{t('revision.restore.unsavedWarning')}</p>
                            )}
                        </div>
                    )}
                    actions={[
                        { label: t('common.cancel'), variant: 'secondary', onClick: () => setRestoreDlg(null) },
                        ...(restoreDlg.unsaved ? [{ label: t('revision.restore.saveFirstAction'), variant: 'secondary', onClick: () => { setRestoreDlg(null); onSaveRevision?.(); } }] : []),
                        { label: t('revision.restore.submit'), variant: restoreDlg.unsaved ? 'danger' : 'primary', onClick: confirmRestore },
                    ]}
                />
            )}

            {renameDlg && (
                <ConfirmDialog
                    visible
                    icon={<Pencil size={20} />}
                    title={t('revision.rename.title')}
                    saving={renameDlg.busy}
                    width={380}
                    onBackdropClick={renameDlg.busy ? undefined : () => setRenameDlg(null)}
                    message={(
                        <div>
                            <input type="text" autoFocus value={renameDlg.value} maxLength={MAX_NAME} aria-label={t('revision.save.nameLabel')}
                                onChange={(e) => setRenameDlg((d) => ({ ...d, value: e.target.value, error: null }))}
                                onKeyDown={(e) => { if (e.key === 'Enter') confirmRename(); }}
                                style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', fontSize: 14, border: `1px solid ${renameDlg.error ? '#DC2626' : '#D1D5DB'}`, borderRadius: 10, outline: 'none' }} />
                            {renameDlg.error && <p role="alert" style={{ margin: '6px 0 0', fontSize: 12, color: '#DC2626' }}>{renameDlg.error}</p>}
                        </div>
                    )}
                    actions={[
                        { label: t('common.cancel'), variant: 'secondary', onClick: () => setRenameDlg(null) },
                        { label: t('revision.rename.submit'), variant: 'primary', onClick: confirmRename },
                    ]}
                />
            )}

            {finalDlg && (
                <ConfirmDialog
                    visible
                    variant={finalDlg.revision ? 'default' : 'warning'}
                    icon={<Flag size={20} />}
                    title={finalDlg.revision ? t('revision.final.title', { name: finalDlg.revision.name }) : t('revision.final.clearTitle')}
                    message={finalDlg.revision ? t('revision.final.message') : t('revision.final.clearMessage')}
                    saving={finalDlg.busy}
                    onBackdropClick={finalDlg.busy ? undefined : () => setFinalDlg(null)}
                    actions={[
                        { label: t('common.cancel'), variant: 'secondary', onClick: () => setFinalDlg(null) },
                        { label: finalDlg.revision ? t('revision.final.submit') : t('revision.final.clearSubmit'), variant: 'primary', onClick: confirmFinal },
                    ]}
                />
            )}

            {deleteDlg && (
                <ConfirmDialog
                    visible
                    variant="error"
                    title={deleteDlg.ids.length === 1
                        ? t('revision.delete.title', { name: deleteTarget[0]?.name ?? '' })
                        : t('revision.delete.titleMany', { count: deleteDlg.ids.length })}
                    message={t('revision.delete.message', { size: formatSize(totalSizeMb(revisions, deleteDlg.ids)) })}
                    saving={deleteDlg.busy}
                    onBackdropClick={deleteDlg.busy ? undefined : () => setDeleteDlg(null)}
                    actions={[
                        { label: t('common.cancel'), variant: 'secondary', onClick: () => setDeleteDlg(null) },
                        { label: t('revision.delete.submit'), variant: 'danger', onClick: confirmDelete },
                    ]}
                />
            )}
        </>
    );
}

function MenuItem({ icon, children, onClick, danger = false, disabled = false, title }) {
    return (
        <button type="button" role="menuitem" disabled={disabled} title={title} onClick={onClick}
            style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', border: 'none', background: 'transparent', padding: '7px 10px', borderRadius: 6, fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.45 : 1, color: danger ? '#DC2626' : '#111827' }}
            onMouseEnter={(e) => { if (!disabled) e.currentTarget.style.background = '#F3F4F6'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
            {icon}{children}
        </button>
    );
}

/** One slide of a revision, drawn by the server, with previous/next when the revision has several. */
function RevisionPreview({ sketchId, revision, slide, onSlide }) {
    const { t } = useI18n();
    const [state, setState] = useState('loading'); // loading | ready | error
    const src = revisionPreviewUrl(sketchId, revision.id, slide);
    useEffect(() => { setState('loading'); }, [src]);
    const count = Math.max(1, revision.slideCount);
    const nav = { border: 'none', background: 'transparent', padding: 2, display: 'flex', cursor: 'pointer', color: '#4B5563' };
    return (
        <div style={{ marginTop: 10 }}>
            <div style={{ position: 'relative', minHeight: 90, border: '1px solid #E5E7EB', borderRadius: 8, background: '#F9FAFB', overflow: 'hidden' }}>
                <img key={src} src={src} alt={revision.name} onLoad={() => setState('ready')} onError={() => setState('error')}
                    style={{ display: state === 'error' ? 'none' : 'block', width: '100%', height: 'auto' }} />
                {state === 'loading' && <p style={{ position: 'absolute', inset: 0, margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#6B7280' }}>{t('common.loadingEllipsis')}</p>}
                {state === 'error' && <p role="alert" style={{ margin: 0, padding: 16, fontSize: 12, color: '#DC2626' }}>{t('revision.preview.error')}</p>}
            </div>
            {count > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 6, fontSize: 12, color: '#4B5563' }}>
                    <button type="button" aria-label={t('revision.preview.previous')} disabled={slide <= 0} onClick={() => onSlide(slide - 1)} style={{ ...nav, opacity: slide <= 0 ? 0.35 : 1 }}><ChevronLeft size={16} /></button>
                    <span>{t('revision.preview.slide', { current: slide + 1, count })}</span>
                    <button type="button" aria-label={t('revision.preview.next')} disabled={slide >= count - 1} onClick={() => onSlide(slide + 1)} style={{ ...nav, opacity: slide >= count - 1 ? 0.35 : 1 }}><ChevronRight size={16} /></button>
                </div>
            )}
        </div>
    );
}
