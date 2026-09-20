import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog, useMessageBox } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import { getCloudConnections, setSlidesProvider, startCloudConnect } from '@/services/cloudApi';
import { runCloudExport, CloudExportError } from './cloudExport';
import { useCloudFolderPicker } from './useCloudFolderPicker';
import { openPendingTab, preloadPendingTabAssets } from './pendingTab';

// Same key SketchPage uses for the sign-up funnel's "resume this after redirect" flag.
const RESUME_ACTION_KEY = 'scisketch:resumeAction';
const PROVIDER_LABEL_KEYS = { GOOGLE_DRIVE: 'cloud.provider.googleDrive', ONEDRIVE: 'cloud.provider.oneDrive' };
const PLAY_OPTIONS = { dpi: 192, colorSpace: 'RGB (Screen)', imgFormat: 'PNG' };

const safeSession = {
    get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* storage unavailable */ } },
    remove: (k) => { try { sessionStorage.removeItem(k); } catch { /* storage unavailable */ } },
};

function currentReturnPath() {
    const params = new URLSearchParams(window.location.search);
    params.delete('cloud');
    params.delete('provider');
    const qs = params.toString();
    return `${window.location.pathname}${qs ? `?${qs}` : ''}`;
}

/**
 * The slides panel's Play button: export the whole deck as PPTX into the user's cloud drive
 * (Google Slides / PowerPoint on the web) and open it. First run asks for a folder; later runs
 * reuse it and update the same file. Returns { handlePlay, portal } -- render `portal` once.
 */
export function usePlaySlides({ sketchId, slides, isAnonymous, goToSignup, ensureSaved, ready }) {
    const { t, locale } = useI18n();
    const { pickFolder, portal: folderPickerPortal } = useCloudFolderPicker();
    const { showMessage, dismiss, MessageBoxPortal } = useMessageBox();
    const [dialog, setDialog] = useState(null);
    const busyRef = useRef(false);

    const providerLabel = (provider) => t(PROVIDER_LABEL_KEYS[provider] || PROVIDER_LABEL_KEYS.GOOGLE_DRIVE);

    // With several drives connected and no account-wide choice yet, ask once (Account settings can change it).
    const chooseProvider = (connected) => new Promise((resolve) => setDialog({ kind: 'choose', connected, resolve }));

    const answerChoice = (provider) => {
        const pending = dialog;
        setDialog(null);
        if (provider) setSlidesProvider(provider).catch(() => { /* the choice still applies to this run */ });
        pending?.resolve?.(provider);
    };

    const beginConnect = (provider) => {
        safeSession.set(RESUME_ACTION_KEY, 'play');
        startCloudConnect(provider, currentReturnPath());
    };

    const handlePlay = useCallback(async () => {
        if (busyRef.current) return;
        if (isAnonymous) {
            goToSignup('export', 'play');
            return;
        }
        if (!sketchId || sketchId === 'new') {
            showMessage({ type: 'warning', message: t('export.modal.saveBeforeExporting') });
            return;
        }

        busyRef.current = true;
        // Opened synchronously in the click handler -- the only moment browsers allow it.
        const pending = openPendingTab({
            title: t('slides.play.tab.title'),
            heading: t('slides.play.tab.heading'),
            message: t('slides.play.tab.message'),
            steps: [t('slides.play.tab.stepSave'), t('slides.play.tab.stepBuild'), t('slides.play.tab.stepSend'), t('slides.play.tab.stepOpen')],
            hint: t('slides.play.tab.hint'),
        }, locale);
        pending?.setStage(0);
        const progressId = showMessage({ type: 'info', duration: 0, closable: false, message: t('slides.play.preparing') });
        let provider = 'GOOGLE_DRIVE';
        let pickedFolder = false;
        try {
            const { ok, reason } = await ensureSaved();
            if (!ok) {
                if (reason === 'signup-required') {
                    pending?.close();
                    return;
                }
                throw new CloudExportError(reason === 'offline' ? 'OFFLINE' : 'SAVE_FAILED');
            }

            pending?.setStage(1);
            const connections = await getCloudConnections();
            const connectedRows = connections.filter((c) => c.connected);
            const connected = connectedRows.map((c) => c.provider);
            const preferred = connectedRows.find((c) => c.preferredForSlides)?.provider;
            provider = preferred || (connected.length > 1 ? await chooseProvider(connected) : connected[0]);
            if (connected.length > 1 && !provider) {
                pending?.close();
                return;
            }
            if (!provider) {
                provider = 'GOOGLE_DRIVE';
                pending?.close();
                setDialog({ kind: 'connect', provider });
                return;
            }

            pending?.setMessage(t('slides.play.tab.messageProvider', { provider: providerLabel(provider) }));
            const { externalFileUrl } = await runCloudExport({
                sketchId,
                format: 'pptx',
                slideIds: slides.map((s) => s.id),
                options: PLAY_OPTIONS,
                provider,
                // The picker opens in THIS tab; a blank foreground tab would hide it, so close it. The new
                // tab can't be reopened later (no user activation left), hence the "Open slides" button.
                pickFolder: () => {
                    pickedFolder = true;
                    pending?.close();
                    return pickFolder(provider);
                },
                onStatus: (status) => pending?.setStage(status === 'DELIVERING' ? 2 : 1),
            });

            if (!pickedFolder && pending?.isOpen()) {
                pending.setStage(4);
                pending.navigate(externalFileUrl);
            } else {
                showMessage({
                    type: 'success', duration: 0, message: t(pickedFolder ? 'slides.play.ready' : 'slides.play.popupBlocked'),
                    actions: [{ label: t('slides.play.openLink'), onClick: () => window.open(externalFileUrl, '_blank', 'noopener') }],
                });
            }
        } catch (err) {
            pending?.close();
            const code = err instanceof CloudExportError ? err.code : 'CLOUD_DELIVERY_FAILED';
            if (code === 'CLOUD_CANCELLED') return;
            if (code === 'CLOUD_NOT_CONNECTED' || code === 'CLOUD_AUTH_EXPIRED') {
                setDialog({ kind: code === 'CLOUD_AUTH_EXPIRED' ? 'reconnect' : 'connect', provider });
                return;
            }
            const key = `cloud.error.${code}`;
            const text = t(key, { provider: providerLabel(provider) });
            showMessage({ type: 'error', message: text === key ? t('cloud.error.generic') : text });
        } finally {
            dismiss(progressId);
            busyRef.current = false;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAnonymous, sketchId, slides, ensureSaved, goToSignup, pickFolder, t]);

    useEffect(() => { preloadPendingTabAssets(); }, []);

    // Returning from Google's consent screen (or from signup) resumes the Play the user started.
    useEffect(() => {
        if (!ready || isAnonymous || !sketchId || sketchId === 'new') return;
        if (safeSession.get(RESUME_ACTION_KEY) !== 'play') return;
        safeSession.remove(RESUME_ACTION_KEY);
        window.history.replaceState({}, '', currentReturnPath());
        handlePlay();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, isAnonymous, sketchId]);

    const portal = (
        <>
            <MessageBoxPortal />
            {folderPickerPortal}
            <ConfirmDialog
                visible={dialog?.kind === 'choose'}
                variant="default"
                title={t('slides.play.chooseTitle')}
                message={t('slides.play.chooseMessage')}
                onBackdropClick={() => answerChoice(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => answerChoice(null) },
                    {
                        label: t('cloud.slidesProvider.choose'), variant: 'primary',
                        menu: (dialog?.connected || []).map((p) => ({
                            label: t(p === 'ONEDRIVE' ? 'cloud.slidesProvider.microsoft' : 'cloud.slidesProvider.google'),
                            onClick: () => answerChoice(p),
                        })),
                    },
                ]}
            />
            <ConfirmDialog
                visible={dialog?.kind === 'connect' || dialog?.kind === 'reconnect'}
                variant="default"
                title={t(dialog?.kind === 'reconnect' ? 'slides.play.reconnectTitle' : 'slides.play.connectTitle')}
                message={t(dialog?.kind === 'reconnect' ? 'slides.play.reconnectMessage' : 'slides.play.connectMessage',
                    { provider: providerLabel(dialog?.provider) })}
                onBackdropClick={() => setDialog(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setDialog(null) },
                    {
                        label: t('slides.play.connectAction', { provider: providerLabel(dialog?.provider) }),
                        variant: 'primary',
                        onClick: () => { const p = dialog.provider; setDialog(null); beginConnect(p); },
                    },
                ]}
            />
        </>
    );

    return { handlePlay, portal };
}
