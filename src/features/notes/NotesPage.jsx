import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useI18n } from '@/features/i18n';
import { ConfirmDialog, MessageBox, Pagination } from '@/components/ui';
import {
    createNotebook, deleteNotebook, getNote, listNotebooks, listNotes, renameNotebook,
} from '@/services';
import AddNoteDialog from './AddNoteDialog';
import NoteCard from './NoteCard';
import NoteDetail from './NoteDetail';
import NotebookRail from './NotebookRail';
import { FILTER_KINDS } from './kinds';

const PAGE_SIZE = 24;
const KNOWN_ERRORS = new Set([
    'not_found', 'notebook_not_found', 'file_not_found', 'duplicate', 'duplicate_name', 'limit_notes', 'limit_notebooks',
    'too_large', 'invalid', 'invalid_url', 'unsupported_image', 'image_too_large', 'storage_full',
    'unsupported_pdf', 'pdf_too_large', 'unreadable_pdf', 'pdf_unavailable',
]);

const pane = { minHeight: 0, overflowY: 'auto' };
/** Below this window width the note details slide over the list instead of sitting beside it. */
const NARROW_BELOW = 1180;

function useNarrow() {
    const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < NARROW_BELOW);
    useEffect(() => {
        const onResize = () => setNarrow(window.innerWidth < NARROW_BELOW);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return narrow;
}

/**
 * Notes: what a researcher collects while reading (selections, links, papers, AI answers, their own text), grouped into
 * notebooks so an assistant can build a cited figure from one. Left: library and notebooks. Middle: notes (search, filter
 * by kind). Right: the selected note. Which notebook is open lives in the address (`?notebook=`), so a link goes back to it.
 * Each pane scrolls on its own because the dashboard shell does not scroll.
 */
export default function NotesPage() {
    const { t } = useI18n();
    const [searchParams, setSearchParams] = useSearchParams();
    const selection = searchParams.get('notebook') || 'all';

    const [kind, setKind] = useState('');
    const [query, setQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [page, setPage] = useState(0);
    const [library, setLibrary] = useState({ notebooks: [], inboxCount: 0, totalCount: 0 });
    const [list, setList] = useState({ notes: [], total: 0 });
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [detail, setDetail] = useState(null);
    const [toast, setToast] = useState(null);
    const [addOpen, setAddOpen] = useState(false);
    const [pastedImage, setPastedImage] = useState(null);
    const [renaming, setRenaming] = useState(false);
    const [renameDraft, setRenameDraft] = useState('');
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const listRequest = useRef(0);
    const narrow = useNarrow();

    const currentNotebook = library.notebooks.find((n) => n.id === selection) || null;
    const filter = useMemo(() => ({
        inbox: selection === 'inbox',
        notebookId: selection !== 'all' && selection !== 'inbox' ? selection : undefined,
        kind: kind || undefined,
        q: debouncedQuery || undefined,
    }), [selection, kind, debouncedQuery]);

    const showError = useCallback((err) => {
        const code = KNOWN_ERRORS.has(err?.code) ? err.code : 'generic';
        setToast({ type: 'error', text: t(`notes.error.${code}`) });
    }, [t]);

    const loadLibrary = useCallback(async () => {
        try {
            setLibrary(await listNotebooks());
        } catch {
            setLoadFailed(true);
        }
    }, []);

    const loadNotes = useCallback(async () => {
        const mine = ++listRequest.current;
        setLoading(true);
        try {
            const result = await listNotes({ ...filter, page, size: PAGE_SIZE });
            if (mine !== listRequest.current) return;   // a newer request superseded this one
            setList(result);
            setLoadFailed(false);
        } catch (err) {
            if (mine !== listRequest.current) return;
            if (err.status === 404 && filter.notebookId) {
                setSearchParams({}, { replace: true });   // the notebook is gone: fall back to all notes
            } else {
                setLoadFailed(true);
            }
        } finally {
            if (mine === listRequest.current) setLoading(false);
        }
    }, [filter, page, setSearchParams]);

    const loadDetail = useCallback(async (id) => {
        if (!id) { setDetail(null); return; }
        try {
            setDetail(await getNote(id));
        } catch {
            setDetail(null);
            setSelectedId(null);
        }
    }, []);

    // A screenshot pasted anywhere on the page (not into a text box) opens "Add a note" with that picture ready.
    useEffect(() => {
        if (addOpen) return undefined;   // the open form's own picker handles pastes
        const onPaste = (event) => {
            const target = event.target;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
            const item = [...(event.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
            const file = item?.getAsFile();
            if (file) {
                event.preventDefault();
                setPastedImage(file);
                setAddOpen(true);
            }
        };
        document.addEventListener('paste', onPaste);
        return () => document.removeEventListener('paste', onPaste);
    }, [addOpen]);

    useEffect(() => { loadLibrary(); }, [loadLibrary]);
    useEffect(() => { loadNotes(); }, [loadNotes]);
    useEffect(() => { loadDetail(selectedId); }, [selectedId, loadDetail]);
    useEffect(() => {
        const id = setTimeout(() => { setDebouncedQuery(query.trim()); setPage(0); }, 250);
        return () => clearTimeout(id);
    }, [query]);

    const refresh = useCallback(() => {
        loadLibrary();
        loadNotes();
        if (selectedId) loadDetail(selectedId);
    }, [loadLibrary, loadNotes, loadDetail, selectedId]);

    const selectNotebook = (id) => {
        setSearchParams(id === 'all' ? {} : { notebook: id });
        setKind(''); setPage(0); setSelectedId(null); setRenaming(false);
    };

    const onMutated = (key, params) => {
        setToast({ type: 'success', text: t(key, params) });
        refresh();
    };

    const createOne = async (name) => {
        try {
            const nb = await createNotebook({ name });
            setToast({ type: 'success', text: t('notes.notebookCreated') });
            await loadLibrary();
            selectNotebook(nb.id);
            return true;
        } catch (err) {
            showError(err);
            return false;
        }
    };

    const saveRename = async () => {
        const name = renameDraft.trim();
        if (!name || !currentNotebook) return;
        try {
            await renameNotebook(currentNotebook.id, name);
            setRenaming(false);
            loadLibrary();
        } catch (err) {
            showError(err);
        }
    };

    const confirmDeleteNotebook = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await deleteNotebook(deleteTarget.id);
            setToast({ type: 'success', text: t('notes.notebookDeleted') });
            setDeleteTarget(null);
            selectNotebook('all');
            loadLibrary();
        } catch (err) {
            showError(err);
        } finally {
            setDeleting(false);
        }
    };

    const onSaved = (result) => {
        setAddOpen(false);
        setPastedImage(null);
        setToast({ type: 'success', text: t(result.status === 'existing' ? 'notes.alreadySaved' : 'notes.added') });
        refresh();
        if (result.note?.id) setSelectedId(result.note.id);
    };

    const totalPages = Math.ceil((list.total || 0) / PAGE_SIZE);
    const heading = selection === 'all' ? t('notes.all') : selection === 'inbox' ? t('notes.inbox') : currentNotebook?.name || '';
    const searching = !!debouncedQuery || !!kind;

    return (
        // paddingBottom: the dashboard <main> is exactly one screen tall with no bottom padding, so without it the panel's bottom border sits on the window edge.
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: '14px', paddingBottom: '24px', boxSizing: 'border-box' }}>
            {toast && (
                <MessageBox visible mode="toast" type={toast.type} position="top-right" message={toast.text} onClose={() => setToast(null)} />
            )}

            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                    <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: '22px', color: dashboard.sectionTitle, margin: 0 }}>{t('notes.title')}</h1>
                    <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle, margin: '4px 0 0', maxWidth: '640px' }}>{t('notes.subtitle')}</p>
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <label style={{ position: 'relative', display: 'block' }}>
                        <Search size={14} aria-hidden="true" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: dashboard.sectionSubtitle }} />
                        <input
                            type="search"
                            value={query}
                            placeholder={t('notes.search')}
                            aria-label={t('notes.search')}
                            onChange={(e) => setQuery(e.target.value)}
                            style={{
                                width: '240px', boxSizing: 'border-box', padding: '9px 12px 9px 32px', borderRadius: '10px', border: `1px solid ${brand.border}`,
                                background: dashboard.searchBg, outline: 'none', fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary,
                            }}
                        />
                    </label>
                    <button
                        type="button"
                        onClick={() => setAddOpen(true)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: brand.primary, color: '#fff', border: 'none', borderRadius: '10px', padding: '9px 14px', cursor: 'pointer', fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '13px' }}
                    >
                        <Plus size={15} />{t('notes.add')}
                    </button>
                </div>
            </div>

            <div style={{
                flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)', gridTemplateColumns: narrow ? '190px minmax(0, 1fr)' : '210px minmax(0, 1fr) 340px', background: '#fff',
                border: `1px solid ${brand.border}`, borderRadius: '14px', overflow: 'hidden',
            }}>
                <aside className="custom-scrollbar" style={{ ...pane, background: brand.secondary, borderRight: `1px solid ${brand.border}` }}>
                    <NotebookRail
                        notebooks={library.notebooks}
                        inboxCount={library.inboxCount}
                        totalCount={library.totalCount}
                        selection={selection}
                        onSelect={selectNotebook}
                        onCreate={createOne}
                    />
                </aside>

                <section className="custom-scrollbar" style={{ ...pane, padding: '14px 16px', minWidth: 0 }} aria-label={heading}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '10px' }}>
                        {renaming ? (
                            <div style={{ display: 'flex', gap: '6px' }}>
                                <input
                                    autoFocus
                                    value={renameDraft}
                                    maxLength={100}
                                    aria-label={t('notes.notebookName')}
                                    onChange={(e) => setRenameDraft(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') saveRename(); if (e.key === 'Escape') setRenaming(false); }}
                                    style={{ border: `1px solid ${brand.border}`, borderRadius: '8px', padding: '6px 10px', fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '15px', color: brand.primary }}
                                />
                                <button type="button" onClick={saveRename} style={{ background: brand.primary, color: '#fff', border: 'none', borderRadius: '8px', padding: '0 12px', cursor: 'pointer', fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px' }}>{t('notes.detail.save')}</button>
                                <button type="button" onClick={() => setRenaming(false)} style={{ background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '8px', padding: '0 12px', cursor: 'pointer', fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px', color: brand.primary }}>{t('common.cancel')}</button>
                            </div>
                        ) : (
                            <h2 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: '16px', color: dashboard.sectionTitle, margin: 0 }}>
                                {heading} <span style={{ fontWeight: 500, fontSize: '13px', color: dashboard.sectionSubtitle }}>· {t('notes.count', { count: list.total || 0 })}</span>
                            </h2>
                        )}
                        {currentNotebook && !renaming && (
                            <div style={{ display: 'flex', gap: '6px' }}>
                                <button type="button" onClick={() => { setRenameDraft(currentNotebook.name); setRenaming(true); }} title={t('notes.renameNotebook')} aria-label={t('notes.renameNotebook')}
                                    style={{ background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '8px', padding: '6px', cursor: 'pointer', display: 'flex' }}><Pencil size={14} color={brand.primary} /></button>
                                <button type="button" onClick={() => setDeleteTarget(currentNotebook)} title={t('notes.deleteNotebook')} aria-label={t('notes.deleteNotebook')}
                                    style={{ background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '8px', padding: '6px', cursor: 'pointer', display: 'flex' }}><Trash2 size={14} color="#B91C1C" /></button>
                            </div>
                        )}
                    </div>

                    {currentNotebook && (
                        <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle, margin: '0 0 10px', background: dashboard.searchBg, borderRadius: '8px', padding: '7px 10px' }}>
                            {t('notes.buildHint', { name: currentNotebook.name })}
                        </p>
                    )}

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }} role="group" aria-label={t('notes.filterByType')}>
                        {['', ...FILTER_KINDS].map((k) => (
                            <button
                                key={k || 'all'}
                                type="button"
                                aria-pressed={kind === k}
                                onClick={() => { setKind(k); setPage(0); }}
                                style={{
                                    cursor: 'pointer', borderRadius: '999px', padding: '3px 11px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px',
                                    border: `1px solid ${kind === k ? brand.primary : brand.border}`, background: kind === k ? brand.primary : '#fff', color: kind === k ? '#fff' : brand.primary,
                                }}
                            >
                                {k ? t(`notes.kind.${k}`) : t('notes.kind.all')}
                            </button>
                        ))}
                    </div>

                    {loadFailed && <div role="alert" style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: '#B91C1C' }}>{t('notes.loadFailed')}</div>}

                    {!loadFailed && !loading && list.notes.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '48px 16px' }}>
                            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '15px', color: dashboard.sectionTitle }}>
                                {searching ? t('notes.noResults') : t('notes.empty.title')}
                            </div>
                            {!searching && (
                                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle, marginTop: '6px' }}>
                                    {selection === 'inbox' ? t('notes.empty.inbox') : currentNotebook ? t('notes.empty.notebook') : t('notes.empty.body')}
                                </div>
                            )}
                        </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px', opacity: loading ? 0.6 : 1 }}>
                        {list.notes.map((n) => <NoteCard key={n.id} note={n} selected={n.id === selectedId} onSelect={setSelectedId} />)}
                    </div>

                    <div style={{ marginTop: '14px' }}>
                        <Pagination page={page} totalPages={totalPages} totalElements={list.total || 0} pageSize={PAGE_SIZE} onPageChange={setPage} compact disabled={loading} />
                    </div>
                </section>

                <aside
                    className="custom-scrollbar"
                    aria-label={t('notes.detail.panel')}
                    style={narrow ? {
                        ...pane, position: 'fixed', top: '64px', right: 0, bottom: 0, width: 'min(380px, 100vw)', zIndex: 900, background: '#fff', padding: '16px',
                        borderLeft: `1px solid ${brand.border}`, boxShadow: '-12px 0 32px rgba(7, 20, 14, 0.12)', display: selectedId ? 'block' : 'none',
                    } : { ...pane, borderLeft: `1px solid ${brand.border}`, padding: '16px' }}
                >
                    {narrow && (
                        <button type="button" onClick={() => setSelectedId(null)} aria-label={t('common.close')} title={t('common.close')}
                            style={{ float: 'right', background: 'none', border: 'none', cursor: 'pointer', padding: '2px', display: 'flex' }}>
                            <X size={18} color={dashboard.sectionSubtitle} />
                        </button>
                    )}
                    <NoteDetail
                        note={detail}
                        notebooks={library.notebooks}
                        currentNotebookId={currentNotebook?.id || null}
                        onMutated={onMutated}
                        onDeleted={() => { setToast({ type: 'success', text: t('notes.noteDeleted') }); setSelectedId(null); refresh(); }}
                        onError={showError}
                    />
                </aside>
            </div>

            <AddNoteDialog
                visible={addOpen}
                notebooks={library.notebooks}
                defaultNotebookId={currentNotebook?.id || ''}
                initialImage={pastedImage}
                onClose={() => { setAddOpen(false); setPastedImage(null); }}
                onSaved={onSaved}
            />

            <ConfirmDialog
                visible={!!deleteTarget}
                variant="warning"
                title={t('notes.deleteNotebookTitle', { name: deleteTarget?.name })}
                message={t('notes.deleteNotebookMessage')}
                saving={deleting}
                onBackdropClick={() => !deleting && setDeleteTarget(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setDeleteTarget(null) },
                    { label: t('notes.deleteNotebook'), variant: 'danger', onClick: confirmDeleteNotebook },
                ]}
            />
        </div>
    );
}
