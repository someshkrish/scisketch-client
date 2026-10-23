import { useEffect, useState } from 'react';
import { ExternalLink, FileText, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useI18n } from '@/features/i18n';
import { apiUrl } from '@/utils/apiBase';
import { ConfirmDialog, CustomDropdown } from '@/components/ui';
import { addNoteToNotebook, deleteNote, removeNoteFromNotebook, updateNote } from '@/services';
import { badgeStyle, formatWhen, metaFor } from './kinds';

const label = { fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '11px', letterSpacing: '0.05em', textTransform: 'uppercase', color: dashboard.sectionSubtitle, margin: '14px 0 4px' };
const value = { fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary, overflowWrap: 'anywhere', lineHeight: 1.5 };
const input = {
    width: '100%', boxSizing: 'border-box', border: `1px solid ${brand.border}`, borderRadius: '9px', padding: '8px 10px', background: dashboard.searchBg,
    outline: 'none', fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary,
};
const button = (primary) => ({
    display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', borderRadius: '9px', padding: '7px 12px',
    fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px',
    background: primary ? brand.primary : '#fff', color: primary ? '#fff' : brand.primary, border: `1px solid ${primary ? brand.primary : brand.border}`,
});

/**
 * Right panel of the Notes page: one note with its source, text and notebooks, plus pin, edit, add to / remove from a
 * notebook, and delete. It performs its own calls and reports back with `onMutated` (refresh + toast) or `onError`.
 */
export default function NoteDetail({ note, notebooks, currentNotebookId, onMutated, onDeleted, onError }) {
    const { t } = useI18n();
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState({ title: '', bodyMd: '', whySaved: '', tags: '' });
    const [saving, setSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => { setEditing(false); setConfirmDelete(false); }, [note?.id]);

    if (!note) {
        return <div style={{ ...value, color: dashboard.sectionSubtitle, padding: '32px 16px', textAlign: 'center' }}>{t('notes.detail.selectPrompt')}</div>;
    }

    const meta = metaFor(note.kind);
    const Icon = meta.icon;
    const inNotebooks = notebooks.filter((nb) => note.notebookIds.includes(nb.id));
    const addable = notebooks.filter((nb) => !note.notebookIds.includes(nb.id)).map((nb) => ({ value: nb.id, label: nb.name }));

    const startEdit = () => {
        setDraft({ title: note.title || '', bodyMd: note.bodyMd || '', whySaved: note.whySaved || '', tags: (note.tags || []).join(', ') });
        setEditing(true);
    };

    const save = async () => {
        setSaving(true);
        try {
            await updateNote(note.id, {
                title: draft.title, bodyMd: draft.bodyMd, whySaved: draft.whySaved,
                tags: draft.tags.split(',').map((x) => x.trim()).filter(Boolean),
            });
            setEditing(false);
            onMutated('notes.noteSaved');
        } catch (err) {
            onError(err);
        } finally {
            setSaving(false);
        }
    };

    const run = async (fn, messageKey, params) => {
        try {
            await fn();
            onMutated(messageKey, params);
        } catch (err) {
            onError(err);
        }
    };

    const remove = async () => {
        setDeleting(true);
        try {
            await deleteNote(note.id);
            setConfirmDelete(false);
            onDeleted();
        } catch (err) {
            onError(err);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={badgeStyle(meta.color)}><Icon size={12} aria-hidden="true" />{t(meta.labelKey)}</span>
                {!note.verbatim && (
                    <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: '#92400E', background: '#FFF7E6', borderRadius: '6px', padding: '1px 7px' }}>
                        {t('notes.notVerbatim')}
                    </span>
                )}
            </div>

            {editing ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                    <input style={input} value={draft.title} maxLength={300} aria-label={t('notes.add.noteTitle')} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                    <textarea style={{ ...input, minHeight: '160px', resize: 'vertical' }} value={draft.bodyMd} aria-label={t('notes.add.text')} onChange={(e) => setDraft({ ...draft, bodyMd: e.target.value })} />
                    <input style={input} value={draft.whySaved} maxLength={300} placeholder={t('notes.add.whyPlaceholder')} aria-label={t('notes.add.why')} onChange={(e) => setDraft({ ...draft, whySaved: e.target.value })} />
                    <input style={input} value={draft.tags} placeholder={t('notes.add.tagsPlaceholder')} aria-label={t('notes.add.tags')} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="button" style={button(true)} onClick={save} disabled={saving}>{t('notes.detail.save')}</button>
                        <button type="button" style={button(false)} onClick={() => setEditing(false)} disabled={saving}>{t('common.cancel')}</button>
                    </div>
                </div>
            ) : (
                <>
                    <h2 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: '16px', color: dashboard.sectionTitle, margin: '10px 0 8px', overflowWrap: 'anywhere', lineHeight: 1.35 }}>
                        {note.title}
                    </h2>
                    {note.kind === 'IMAGE' && note.fileId && (
                        <img src={`/api/s3/download/${encodeURIComponent(note.fileId)}`} alt="" style={{ width: '100%', borderRadius: '10px', border: `1px solid ${brand.border}`, marginBottom: '8px' }} />
                    )}
                    {note.kind === 'FILE' && note.fileId && (
                        <a href={apiUrl(`/api/s3/download/${encodeURIComponent(note.fileId)}`)} target="_blank" rel="noopener noreferrer"
                            style={{ ...button(false), textDecoration: 'none', marginBottom: '8px', display: 'inline-flex' }}>
                            <FileText size={13} />{t('notes.detail.openPdf')}
                            {note.sourceMeta?.pages ? <span style={{ color: dashboard.sectionSubtitle, fontWeight: 500 }}> · {t('notes.detail.pages', { count: note.sourceMeta.pages })}</span> : null}
                        </a>
                    )}
                    {note.kind === 'FILE' && note.sourceMeta?.textTruncated && (
                        <div style={{ ...value, color: dashboard.sectionSubtitle, marginBottom: '6px' }}>{t('notes.detail.pdfTruncated')}</div>
                    )}
                    {(note.bodyMd || note.kind !== 'IMAGE') && (
                        <div className="custom-scrollbar" style={{
                            ...value, background: dashboard.searchBg, border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '10px 12px',
                            maxHeight: '220px', overflowY: 'auto', whiteSpace: 'pre-wrap', color: note.bodyMd ? brand.primary : dashboard.sectionSubtitle,
                        }}>
                            {note.bodyMd || t(note.kind === 'FILE' ? 'notes.detail.pdfNoText' : 'notes.detail.noText')}
                        </div>
                    )}
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                        <button type="button" style={button(false)} onClick={startEdit}><Pencil size={13} />{t('notes.detail.edit')}</button>
                        <button type="button" style={button(false)} onClick={() => run(() => updateNote(note.id, { pinned: !note.pinned }), note.pinned ? 'notes.unpinned' : 'notes.pinnedMsg')}>
                            {note.pinned ? <PinOff size={13} /> : <Pin size={13} />}{note.pinned ? t('notes.detail.unpin') : t('notes.detail.pin')}
                        </button>
                        <button type="button" style={{ ...button(false), color: '#B91C1C' }} onClick={() => setConfirmDelete(true)}><Trash2 size={13} />{t('notes.detail.delete')}</button>
                    </div>
                </>
            )}

            {note.whySaved && !editing && (<><div style={label}>{t('notes.detail.whySaved')}</div><div style={value}>{note.whySaved}</div></>)}
            {note.summary && (<><div style={label}>{t('notes.detail.summary')}</div><div style={value}>{note.summary}</div></>)}

            <div style={label}>{t('notes.detail.source')}</div>
            <div style={value}>
                {note.sourceUrl ? (
                    <a href={note.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: brand.accent, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        {note.sourceDomain || note.sourceUrl}<ExternalLink size={12} aria-label={t('notes.detail.openSource')} />
                    </a>
                ) : '—'}
            </div>
            <div style={label}>{t('notes.detail.savedVia')}</div>
            <div style={value}>{t(`notes.savedVia.${note.capturedVia}`)} · {formatWhen(note.createdAt)}</div>
            {(note.tags || []).length > 0 && (<><div style={label}>{t('notes.detail.tags')}</div><div style={value}>{note.tags.join(', ')}</div></>)}

            <div style={label}>{t('notes.detail.notebooks')}</div>
            <div style={value}>{inNotebooks.length ? inNotebooks.map((nb) => nb.name).join(', ') : t('notes.detail.inboxOnly')}</div>
            <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {addable.length > 0 && (
                    <CustomDropdown
                        value=""
                        placeholder={t('notes.detail.addToNotebook')}
                        options={addable}
                        onChange={(id) => run(() => addNoteToNotebook(id, note.id), 'notes.addedToNotebook', { name: notebooks.find((n) => n.id === id)?.name || '' })}
                    />
                )}
                {currentNotebookId && note.notebookIds.includes(currentNotebookId) && (
                    <button type="button" style={button(false)} onClick={() => run(() => removeNoteFromNotebook(currentNotebookId, note.id), 'notes.removedFromNotebook')}>
                        {t('notes.detail.removeFromNotebook')}
                    </button>
                )}
            </div>

            <ConfirmDialog
                visible={confirmDelete}
                variant="warning"
                title={t('notes.detail.deleteTitle')}
                message={t('notes.detail.deleteMessage')}
                saving={deleting}
                onBackdropClick={() => !deleting && setConfirmDelete(false)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setConfirmDelete(false) },
                    { label: t('notes.detail.delete'), variant: 'danger', onClick: remove },
                ]}
            />
        </div>
    );
}
