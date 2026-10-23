import { useEffect, useState } from 'react';
import { brand, dashboard } from '@/theme/colors';
import { useI18n } from '@/features/i18n';
import { ConfirmDialog, CustomDropdown, ImagePicker, PdfPicker } from '@/components/ui';
import { captureImageNote, captureNote, capturePdfNote } from '@/services';
import { NOTE_KINDS } from './kinds';
import { MAX_MOMENTS, momentsToMarkdown, parseMoments, watchUrl, youtubeVideoId } from './youtube';

const label = { fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12px', color: dashboard.sectionTitle, marginBottom: '6px' };
const input = {
    width: '100%', boxSizing: 'border-box', border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '9px 12px', background: dashboard.searchBg,
    outline: 'none', fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary,
};
const KNOWN_ERRORS = new Set([
    'invalid', 'invalid_url', 'too_large', 'limit_notes', 'notebook_not_found', 'file_not_found',
    'unsupported_image', 'image_too_large', 'storage_full',
    'unsupported_pdf', 'pdf_too_large', 'unreadable_pdf', 'pdf_unavailable',
]);

/**
 * "Add a note" form for a note typed or pasted by hand (text, a link, a paper, an AI answer) or a picture (a chosen file
 * or a screenshot pasted from the clipboard). Notes saved from web pages come through the browser extension instead.
 * Saving the same thing twice returns the existing note, which is reported rather than treated as an error.
 * A PDF (kind FILE) is uploaded the same way; the server reads its text so assistants can use it.
 * `initialImage` opens the form on the Image type with that picture already chosen (a screenshot pasted on the page).
 */
export default function AddNoteDialog({ visible, notebooks, defaultNotebookId, initialImage, onClose, onSaved }) {
    const { t } = useI18n();
    const [kind, setKind] = useState('TEXT');
    const [title, setTitle] = useState('');
    const [text, setText] = useState('');
    const [url, setUrl] = useState('');
    const [timestamps, setTimestamps] = useState('');
    const [why, setWhy] = useState('');
    const [tags, setTags] = useState('');
    const [notebookId, setNotebookId] = useState('');
    const [image, setImage] = useState(null);
    const [pdf, setPdf] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!visible) return;
        setKind(initialImage ? 'IMAGE' : 'TEXT'); setTitle(''); setText(''); setUrl(''); setTimestamps(''); setWhy(''); setTags('');
        setImage(initialImage || null); setPdf(null);
        setNotebookId(defaultNotebookId || ''); setError(''); setSaving(false);
    }, [visible, defaultNotebookId, initialImage]);

    // A pasted YouTube link can carry timestamps: they are written into the note as deep links an assistant can open.
    const videoId = kind === 'IMAGE' || kind === 'FILE' ? null : youtubeVideoId(url);
    const kindOptions = NOTE_KINDS.map((k) => ({ value: k, label: t(`notes.kind.${k}`) }));
    const notebookOptions = [{ value: '', label: t('notes.add.inboxOption') }, ...notebooks.map((n) => ({ value: n.id, label: n.name }))];

    const submit = async () => {
        setError('');
        if (kind === 'IMAGE' && !image) {
            setError(t('notes.add.imageRequired'));
            return;
        }
        if (kind === 'FILE' && !pdf) {
            setError(t('notes.add.pdfRequired'));
            return;
        }
        setSaving(true);
        try {
            const tagList = tags.split(',').map((x) => x.trim()).filter(Boolean);
            if (kind === 'IMAGE') {
                onSaved(await captureImageNote({
                    file: image,
                    title: title.trim() || undefined,
                    whySaved: why.trim() || undefined,
                    tags: tagList,
                    notebookIds: notebookId ? [notebookId] : [],
                }));
                return;
            }
            if (kind === 'FILE') {
                onSaved(await capturePdfNote({
                    file: pdf,
                    title: title.trim() || undefined,
                    whySaved: why.trim() || undefined,
                    tags: tagList,
                    notebookIds: notebookId ? [notebookId] : [],
                }));
                return;
            }
            let bodyMd = kind === 'LINK' ? '' : text.trim();
            let sourceUrl = url.trim();
            if (videoId && timestamps.trim()) {
                const { moments, badLine } = parseMoments(timestamps);
                if (badLine) {
                    setError(t('notes.add.timestampsInvalid', { line: badLine }));
                    setSaving(false);
                    return;
                }
                bodyMd = [bodyMd, `${t('notes.add.timestampsHeading')}\n${momentsToMarkdown(videoId, moments)}`].filter(Boolean).join('\n\n');
                sourceUrl = watchUrl(videoId);
            }
            const result = await captureNote({
                kind,
                title: title.trim() || (videoId && timestamps.trim() ? t('notes.add.youtubeTitle') : undefined),
                bodyMd: bodyMd || undefined,
                sourceUrl: sourceUrl || undefined,
                whySaved: why.trim() || undefined,
                tags: tags.split(',').map((x) => x.trim()).filter(Boolean),
                notebookIds: notebookId ? [notebookId] : [],
                clientCaptureId: undefined,
            });
            onSaved(result);
        } catch (err) {
            setError(t(`notes.error.${KNOWN_ERRORS.has(err.code) ? err.code : 'generic'}`));
            setSaving(false);
        }
    };

    const form = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', textAlign: 'left' }}>
            <div>
                <div style={label}>{t('notes.add.kind')}</div>
                <CustomDropdown value={kind} onChange={setKind} options={kindOptions} />
            </div>
            <div>
                <div style={label}>{t('notes.add.noteTitle')}</div>
                <input style={input} value={title} maxLength={300} placeholder={t(kind === 'IMAGE' ? 'notes.add.titlePlaceholderImage' : kind === 'FILE' ? 'notes.add.titlePlaceholderPdf' : 'notes.add.titlePlaceholder')} onChange={(e) => setTitle(e.target.value)} />
            </div>
            {kind === 'IMAGE' ? (
                <div>
                    <div style={label}>{t('notes.add.image')}</div>
                    <ImagePicker file={image} onChange={setImage} disabled={saving} />
                </div>
            ) : kind === 'FILE' ? (
                <div>
                    <div style={label}>{t('notes.add.pdf')}</div>
                    <PdfPicker file={pdf} onChange={setPdf} disabled={saving} />
                </div>
            ) : (
                <>
                    {kind !== 'LINK' && (
                        <div>
                            <div style={label}>{t('notes.add.text')}</div>
                            <textarea style={{ ...input, minHeight: '110px', resize: 'vertical' }} value={text} placeholder={t('notes.add.textPlaceholder')} onChange={(e) => setText(e.target.value)} />
                        </div>
                    )}
                    <div>
                        <div style={label}>{t('notes.add.link')}</div>
                        <input style={input} value={url} maxLength={2000} placeholder={t('notes.add.linkPlaceholder')} onChange={(e) => setUrl(e.target.value)} />
                    </div>
                    {videoId && (
                        <div>
                            <div style={label}>{t('notes.add.timestamps')}</div>
                            <textarea
                                style={{ ...input, minHeight: '80px', resize: 'vertical' }}
                                value={timestamps}
                                placeholder={t('notes.add.timestampsPlaceholder')}
                                onChange={(e) => setTimestamps(e.target.value)}
                            />
                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: dashboard.sectionTitle, marginTop: '4px' }}>
                                {t('notes.add.timestampsHint', { max: MAX_MOMENTS })}
                            </div>
                        </div>
                    )}
                </>
            )}
            <div>
                <div style={label}>{t('notes.add.why')}</div>
                <input style={input} value={why} maxLength={300} placeholder={t('notes.add.whyPlaceholder')} onChange={(e) => setWhy(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={label}>{t('notes.add.tags')}</div>
                    <input style={input} value={tags} placeholder={t('notes.add.tagsPlaceholder')} onChange={(e) => setTags(e.target.value)} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={label}>{t('notes.add.notebook')}</div>
                    <CustomDropdown value={notebookId} onChange={setNotebookId} options={notebookOptions} />
                </div>
            </div>
            {error && (
                <div role="alert" style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', padding: '8px 12px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12px' }}>
                    {error}
                </div>
            )}
        </div>
    );

    return (
        <ConfirmDialog
            visible={visible}
            variant="default"
            width={520}
            title={t('notes.add.title')}
            message={form}
            saving={saving}
            onBackdropClick={() => !saving && onClose()}
            actions={[
                { label: t('common.cancel'), variant: 'secondary', onClick: onClose },
                { label: t('notes.add.submit'), variant: 'primary', onClick: submit },
            ]}
        />
    );
}
