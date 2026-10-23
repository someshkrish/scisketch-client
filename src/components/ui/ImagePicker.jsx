import { useCallback, useEffect, useRef, useState } from 'react';
import { ClipboardPaste, ImagePlus, X } from 'lucide-react';
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

const formatSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * One picture, chosen three ways: pick a file, drop a file on the box, or paste a screenshot from the clipboard
 * (Ctrl+V / Cmd+V anywhere in the window while this is shown, or the "Paste from clipboard" button).
 *
 * Props
 * - `file`      the chosen File, or null (controlled by the parent)
 * - `onChange`  (file | null) => void
 * - `maxMb`     largest accepted size (default 10); a bigger or unsupported picture is refused here with a message
 * - `disabled`  while the parent is saving
 *
 * The browser only lets a page read the clipboard from a click, and asks the user the first time, so the button can fail
 * ("not allowed"); Ctrl+V / Cmd+V always works and the hint says so. Nothing is uploaded here: the parent sends the File.
 */
export default function ImagePicker({ file, onChange, maxMb = 10, disabled = false }) {
    const { t } = useI18n();
    const inputRef = useRef(null);
    const [dragging, setDragging] = useState(false);
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(null);
    const canReadClipboard = typeof navigator !== 'undefined' && !!navigator.clipboard?.read;

    // A preview address for the chosen file, released when it changes or the picker goes away.
    useEffect(() => {
        if (!file) { setPreview(null); return undefined; }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    const accept = useCallback((candidate) => {
        if (!candidate) return;
        if (!IMAGE_TYPES.includes(candidate.type)) { setError(t('imagePicker.error.type')); return; }
        if (candidate.size > maxMb * 1048576) { setError(t('imagePicker.error.size', { mb: maxMb })); return; }
        setError('');
        onChange(candidate);
    }, [maxMb, onChange, t]);

    // Ctrl+V / Cmd+V anywhere in the window, unless the user is typing in a text box.
    useEffect(() => {
        if (disabled) return undefined;
        const onPaste = (event) => {
            const target = event.target;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
            const item = [...(event.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
            const pasted = item?.getAsFile();
            if (pasted) { event.preventDefault(); accept(pasted); }
        };
        document.addEventListener('paste', onPaste);
        return () => document.removeEventListener('paste', onPaste);
    }, [accept, disabled]);

    const pasteFromClipboard = async () => {
        setError('');
        try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
                const type = item.types.find((x) => x.startsWith('image/'));
                if (type) {
                    const blob = await item.getType(type);
                    accept(new File([blob], `pasted-image.${type.split('/')[1] || 'png'}`, { type }));
                    return;
                }
            }
            setError(t('imagePicker.error.clipboardEmpty'));
        } catch {
            setError(t('imagePicker.error.clipboardBlocked'));
        }
    };

    const onDrop = (event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) accept(event.dataTransfer?.files?.[0]);
    };

    if (file) {
        return (
            <div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center', border: `1px solid ${brand.border}`, borderRadius: '12px', padding: '10px', background: '#fff' }}>
                    {preview && <img src={preview} alt="" style={{ width: '88px', height: '66px', objectFit: 'cover', borderRadius: '8px', background: '#F1F5EF', flexShrink: 0 }} />}
                    <div style={{ flex: 1, minWidth: 0, fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: brand.primary }}>
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>{file.name}</div>
                        <div style={{ color: '#5A6B63' }}>{formatSize(file.size)}</div>
                    </div>
                    <button type="button" disabled={disabled} onClick={() => { setError(''); onChange(null); }} aria-label={t('imagePicker.remove')} title={t('imagePicker.remove')}
                        style={{ background: 'none', border: `1px solid ${brand.border}`, borderRadius: '8px', padding: '6px', cursor: disabled ? 'default' : 'pointer', display: 'flex' }}>
                        <X size={14} color="#5A6B63" />
                    </button>
                </div>
                {error && <div role="alert" style={{ marginTop: '8px', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#B91C1C' }}>{error}</div>}
            </div>
        );
    }

    return (
        <div>
            <div
                onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                style={{
                    border: `2px dashed ${dragging ? brand.accent : brand.border}`, background: dragging ? '#E8F5E9' : '#F8FAF7', borderRadius: '12px',
                    padding: '18px 14px', textAlign: 'center', fontFamily: 'Inter, sans-serif', color: brand.primary,
                }}
            >
                <ImagePlus size={22} color={brand.accent} aria-hidden="true" />
                <div style={{ fontSize: '13px', fontWeight: 600, margin: '6px 0 2px' }}>{t('imagePicker.dropHere')}</div>
                <div style={{ fontSize: '11.5px', color: '#5A6B63', marginBottom: '10px' }}>{t('imagePicker.formats', { mb: maxMb })}</div>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: brand.primary, color: '#fff', border: 'none', borderRadius: '9px', padding: '7px 12px', cursor: 'pointer', fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px' }}>
                        <ImagePlus size={14} />{t('imagePicker.choose')}
                    </button>
                    {canReadClipboard && (
                        <button type="button" disabled={disabled} onClick={pasteFromClipboard}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#fff', color: brand.primary, border: `1px solid ${brand.border}`, borderRadius: '9px', padding: '7px 12px', cursor: 'pointer', fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px' }}>
                            <ClipboardPaste size={14} />{t('imagePicker.paste')}
                        </button>
                    )}
                </div>
                <div style={{ fontSize: '11.5px', color: '#5A6B63', marginTop: '10px' }}>{t('imagePicker.pasteHint')}</div>
                <input ref={inputRef} type="file" accept={IMAGE_TYPES.join(',')} hidden onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
            {error && <div role="alert" style={{ marginTop: '8px', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#B91C1C' }}>{error}</div>}
        </div>
    );
}
