import { useEffect, useState } from 'react';
import { ChevronLeft, Folder, Search } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import { createCloudFolder, listOneDriveFolders } from '@/services/cloudApi';

/**
 * Folder chooser for OneDrive: browses through the server, so no Microsoft token reaches the browser.
 * Three states, one dialog each: browse (search + list), create (name a new folder inside the folder
 * being browsed), and error (with Try Again).
 */
export default function OneDriveFolderBrowser({ visible, onSelect, onCancel }) {
    const { t } = useI18n();
    const [trail, setTrail] = useState([]);
    const [listing, setListing] = useState(null);
    const [status, setStatus] = useState('loading');
    const [loadError, setLoadError] = useState('');
    const [reloadTick, setReloadTick] = useState(0);
    const [query, setQuery] = useState('');
    const [mode, setMode] = useState('browse');
    const [newName, setNewName] = useState('');
    const [creating, setCreating] = useState(false);
    const [createError, setCreateError] = useState(false);

    const parentId = trail.length ? trail[trail.length - 1].id : null;
    const rootName = t('cloud.provider.oneDrive');

    useEffect(() => {
        setQuery('');
        if (!visible) {
            setTrail([]);
            setListing(null);
            setStatus('loading');
            setMode('browse');
            setNewName('');
            setCreateError(false);
            return undefined;
        }
        let cancelled = false;
        setStatus('loading');
        listOneDriveFolders(parentId)
            .then((l) => { if (!cancelled) { setListing(l); setStatus('ready'); } })
            .catch((err) => {
                if (cancelled) return;
                setLoadError(err?.code || '');
                setStatus('error');
            });
        return () => { cancelled = true; };
    }, [visible, parentId, reloadTick]);

    const needle = query.trim().toLowerCase();
    const shownFolders = listing ? listing.folders.filter((f) => f.name.toLowerCase().includes(needle)) : [];
    const currentName = trail.length ? trail[trail.length - 1].name : rootName;
    const path = [rootName, ...trail.map((f) => f.name)].join(' / ');
    const hasError = status === 'error';
    const driveUnavailable = loadError === 'CLOUD_DRIVE_UNAVAILABLE';
    const ready = status === 'ready' && !!listing;

    const choose = () => {
        if (listing?.current) onSelect({ id: listing.current.id, name: currentName });
    };

    const startCreate = () => {
        setNewName('');
        setCreateError(false);
        setMode('create');
    };

    const createHere = async () => {
        if (!listing?.current || !newName.trim() || creating) return;
        setCreating(true);
        setCreateError(false);
        try {
            const folder = await createCloudFolder('ONEDRIVE', { name: newName.trim(), parentId: listing.current.id });
            onSelect({ id: folder.id, name: folder.name });
        } catch {
            setCreateError(true);
        } finally {
            setCreating(false);
        }
    };

    return (
        <>
            <ConfirmDialog
                visible={visible && hasError}
                variant="warning"
                title={t(driveUnavailable ? 'cloud.onedrive.unavailableTitle' : 'cloud.onedrive.loadFailedTitle')}
                message={driveUnavailable ? t('cloud.onedrive.unavailableMessage') : t('cloud.onedrive.loadFailed')}
                onBackdropClick={onCancel}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: onCancel },
                    { label: t('common.tryAgain'), variant: 'primary', onClick: () => setReloadTick((n) => n + 1) },
                ]}
            />

            <ConfirmDialog
                visible={visible && !hasError && mode === 'create'}
                variant="default"
                title={t('cloud.onedrive.createTitle')}
                message={(
                    <div>
                        <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">
                            {t('cloud.folder.newNameLabel')}
                        </label>
                        <input
                            type="text"
                            autoFocus
                            value={newName}
                            maxLength={100}
                            onChange={(e) => setNewName(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') createHere(); }}
                            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#2F8F6A]"
                        />
                        <p className="mt-1.5 text-[11px] text-gray-400">{t('cloud.onedrive.newFolderHint', { path })}</p>
                        {createError && <p className="mt-2 text-xs text-red-600">{t('cloud.folder.createFailed')}</p>}
                    </div>
                )}
                onBackdropClick={() => !creating && setMode('browse')}
                actions={[
                    { label: t('cloud.onedrive.back'), variant: 'secondary', disabled: creating, onClick: () => setMode('browse') },
                    { label: t('cloud.onedrive.createAndUse'), variant: 'primary', disabled: creating || !newName.trim(), onClick: createHere },
                ]}
            />

            <ConfirmDialog
                visible={visible && !hasError && mode === 'browse'}
                variant="default"
                title={t('cloud.onedrive.browseTitle')}
                message={(
                    <div>
                        <div className="flex items-center gap-2 mb-2 text-xs text-gray-500">
                            {trail.length > 0 && (
                                <button type="button" onClick={() => setTrail((tr) => tr.slice(0, -1))}
                                    className="inline-flex items-center gap-0.5 font-semibold text-[#2F8F6A] hover:underline">
                                    <ChevronLeft size={14} />{t('cloud.onedrive.back')}
                                </button>
                            )}
                            <span className="truncate">{path}</span>
                        </div>
                        {ready && listing.folders.length > 0 && (
                            <div className="relative mb-2">
                                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    value={query}
                                    placeholder={t('cloud.onedrive.searchPlaceholder')}
                                    aria-label={t('cloud.onedrive.searchPlaceholder')}
                                    onChange={(e) => setQuery(e.target.value)}
                                    className="w-full rounded-lg border border-gray-200 py-1.5 pl-8 pr-3 text-sm text-gray-800 outline-none focus:border-[#2F8F6A]"
                                />
                            </div>
                        )}
                        <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-200">
                            {status === 'loading' && <div className="p-3 text-xs text-gray-400">{t('common.loadingEllipsis')}</div>}
                            {ready && listing.folders.length === 0 && (
                                <div className="p-3 text-xs text-gray-400">{t('cloud.onedrive.empty')}</div>
                            )}
                            {ready && listing.folders.length > 0 && shownFolders.length === 0 && (
                                <div className="p-3 text-xs text-gray-400">{t('cloud.onedrive.noMatches', { query: query.trim() })}</div>
                            )}
                            {ready && shownFolders.map((f) => (
                                <button type="button" key={f.id}
                                    onClick={() => setTrail((tr) => [...tr, { id: f.id, name: f.name }])}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-100 last:border-b-0">
                                    <Folder size={15} className="text-gray-400 shrink-0" />
                                    <span className="truncate">{f.name}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                onBackdropClick={onCancel}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: onCancel },
                    {
                        label: t('cloud.onedrive.chooseThis'), variant: 'primary', disabled: !ready, onClick: choose,
                        menu: [{
                            label: t('cloud.onedrive.newFolderHere'),
                            description: t('cloud.onedrive.newFolderHereHint', { name: currentName }),
                            onClick: startCreate,
                        }],
                    },
                ]}
            />
        </>
    );
}
