import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ui';
import { useI18n } from '@/features/i18n';

/**
 * Google's Picker can only choose folders that already exist, so before it opens we let the user
 * create a new one instead (created in My Drive, which the drive.file scope allows for app-made folders).
 */
export default function GoogleFolderChoice({ visible, onExisting, onCreate, onCancel }) {
    const { t } = useI18n();
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (visible) {
            setName(t('cloud.folder.newDefaultName'));
            setError('');
            setBusy(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const create = async () => {
        setBusy(true);
        setError('');
        try {
            await onCreate(name.trim());
        } catch {
            setError(t('cloud.folder.createFailed'));
            setBusy(false);
        }
    };

    return (
        <ConfirmDialog
            visible={visible}
            variant="default"
            title={t('cloud.folder.choiceTitle')}
            message={(
                <div>
                    <p className="mb-4">{t('cloud.folder.choiceMessage')}</p>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">
                        {t('cloud.folder.newNameLabel')}
                    </label>
                    <input
                        type="text"
                        value={name}
                        maxLength={100}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && name.trim() && !busy) create(); }}
                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#2F8F6A]"
                    />
                    <p className="mt-1.5 text-[11px] text-gray-400">{t('cloud.folder.createdInMyDrive')}</p>
                    {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
                </div>
            )}
            onBackdropClick={() => !busy && onCancel()}
            actions={[
                { label: t('common.cancel'), variant: 'secondary', disabled: busy, onClick: onCancel },
                {
                    label: t('cloud.folder.selectFolder'), variant: 'primary', disabled: busy,
                    menu: [
                        {
                            label: t('cloud.folder.createNew'),
                            description: t('cloud.folder.createNewHint', { name: name.trim() }),
                            disabled: !name.trim(), onClick: create,
                        },
                        {
                            label: t('cloud.folder.chooseExisting'),
                            description: t('cloud.folder.chooseExistingHint'), onClick: onExisting,
                        },
                    ],
                },
            ]}
        />
    );
}
