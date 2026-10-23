import { useRef, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

const formatSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const looksLikePdf = (file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');

/**
 * One PDF, chosen by picking a file or dropping it on the box.
 *
 * Props
 * - `file`      the chosen File, or null (controlled by the parent)
 * - `onChange`  (file | null) => void
 * - `maxMb`     largest accepted size (default 20); a bigger file or a non-PDF is refused here with a message
 * - `disabled`  while the parent is saving
 *
 * Only the name and extension are checked here; the server looks at the file's real contents. Nothing is uploaded here:
 * the parent sends the File.
 */
export default function PdfPicker({ file, onChange, maxMb = 20, disabled = false }) {
    const { t } = useI18n();
    const inputRef = useRef(null);
    const [dragging, setDragging] = useState(false);
    const [error, setError] = useState('');

    const accept = (candidate) => {
        if (!candidate) return;
        if (!looksLikePdf(candidate)) { setError(t('pdfPicker.error.type')); return; }
        if (candidate.size > maxMb * 1048576) { setError(t('pdfPicker.error.size', { mb: maxMb })); return; }
        setError('');
        onChange(candidate);
    };

    const errorLine = error && <div role="alert" style={{ marginTop: '8px', fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#B91C1C' }}>{error}</div>;

    if (file) {
        return (
            <div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center', border: `1px solid ${brand.border}`, borderRadius: '12px', padding: '10px', background: '#fff' }}>
                    <FileText size={26} color="#A3414B" aria-hidden="true" style={{ flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0, fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: brand.primary }}>
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>{file.name}</div>
                        <div style={{ color: '#5A6B63' }}>{formatSize(file.size)}</div>
                    </div>
                    <button type="button" disabled={disabled} onClick={() => { setError(''); onChange(null); }} aria-label={t('pdfPicker.remove')} title={t('pdfPicker.remove')}
                        style={{ background: 'none', border: `1px solid ${brand.border}`, borderRadius: '8px', padding: '6px', cursor: disabled ? 'default' : 'pointer', display: 'flex' }}>
                        <X size={14} color="#5A6B63" />
                    </button>
                </div>
                {errorLine}
            </div>
        );
    }

    return (
        <div>
            <div
                onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); if (!disabled) accept(e.dataTransfer?.files?.[0]); }}
                style={{
                    border: `2px dashed ${dragging ? brand.accent : brand.border}`, background: dragging ? '#E8F5E9' : '#F8FAF7', borderRadius: '12px',
                    padding: '18px 14px', textAlign: 'center', fontFamily: 'Inter, sans-serif', color: brand.primary,
                }}
            >
                <FileText size={22} color={brand.accent} aria-hidden="true" />
                <div style={{ fontSize: '13px', fontWeight: 600, margin: '6px 0 2px' }}>{t('pdfPicker.dropHere')}</div>
                <div style={{ fontSize: '11.5px', color: '#5A6B63', marginBottom: '10px' }}>{t('pdfPicker.formats', { mb: maxMb })}</div>
                <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: brand.primary, color: '#fff', border: 'none', borderRadius: '9px', padding: '7px 12px', cursor: 'pointer', fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px' }}>
                    <FileText size={14} />{t('pdfPicker.choose')}
                </button>
                <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }} />
            </div>
            {errorLine}
        </div>
    );
}
