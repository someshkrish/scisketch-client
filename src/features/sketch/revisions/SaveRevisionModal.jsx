import { useEffect, useState } from 'react';
import { BookmarkPlus } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import { revisionErrorKey } from '@/services';

const MAX_NAME = 80;

/**
 * "Save revision": asks for a name and snapshots every slide as they are now. The page saves pending edits
 * first (inside onSave), so the revision is exactly what the user sees. `onSave(name)` resolves on success
 * (the page closes this and shows the toast) and throws a RevisionApiError otherwise.
 */
export default function SaveRevisionModal({ visible, slideCount, used, cap, baseName, onClose, onSave }) {
    const { t } = useI18n();
    const [name, setName] = useState('');
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (visible) { setName(''); setError(null); setSaving(false); }
    }, [visible]);

    const submit = async () => {
        const trimmed = name.trim();
        if (!trimmed) { setError(t('revision.error.NAME_REQUIRED')); return; }
        setSaving(true);
        setError(null);
        try {
            await onSave(trimmed);
        } catch (e) {
            setError(t(revisionErrorKey(e), { limit: cap, max: MAX_NAME }));
            setSaving(false);
        }
    };

    const hint = { fontSize: 12, color: '#6B7280', margin: '6px 0 0' };

    return (
        <ConfirmDialog
            visible={visible}
            title={t('revision.save.title')}
            icon={<BookmarkPlus size={20} />}
            width={400}
            saving={saving}
            onBackdropClick={saving ? undefined : onClose}
            message={(
                <div>
                    <p style={{ margin: '0 0 12px' }}>{t('revision.save.description', { count: slideCount })}</p>
                    <label htmlFor="revision-name" style={{ display: 'block', fontSize: 12, color: '#6B7280', marginBottom: 4 }}>
                        {t('revision.save.nameLabel')}
                    </label>
                    <input
                        id="revision-name"
                        type="text"
                        autoFocus
                        value={name}
                        maxLength={MAX_NAME}
                        placeholder={t('revision.save.namePlaceholder')}
                        onChange={(e) => { setName(e.target.value); setError(null); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') onClose(); }}
                        style={{
                            width: '100%', boxSizing: 'border-box', padding: '9px 12px', fontSize: 14,
                            border: `1px solid ${error ? '#DC2626' : '#D1D5DB'}`, borderRadius: 10, outline: 'none',
                        }}
                    />
                    {error && <p role="alert" style={{ ...hint, color: '#DC2626' }}>{error}</p>}
                    {baseName && <p style={hint}>{t('revision.save.basedOn', { name: baseName })}</p>}
                    <p style={hint}>{t('revision.save.usage', { used, limit: cap })}</p>
                </div>
            )}
            actions={[
                { label: t('common.cancel'), variant: 'secondary', onClick: onClose },
                { label: t('revision.save.submit'), variant: 'primary', onClick: submit },
            ]}
        />
    );
}
