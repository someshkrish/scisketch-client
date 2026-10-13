import { useEffect, useRef } from 'react';
import { useMessageBox } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import { API_ERROR_EVENT } from '@/utils/installApiErrorReporter';

// A failing page often fires several requests at once (and polls); show one toast per window.
const THROTTLE_MS = 5000;

/**
 * Mount once, inside I18nProvider. Listens for API failures reported by
 * `installApiErrorReporter` and shows a single neutral toast -- never server-provided text.
 */
export default function GlobalApiErrorToast() {
    const { t } = useI18n();
    const { showMessage, MessageBoxPortal } = useMessageBox();
    const lastShownRef = useRef(0);
    // The listener is registered once; keep the latest t/showMessage reachable without re-subscribing.
    const latest = useRef({ t, showMessage });
    latest.current = { t, showMessage };

    useEffect(() => {
        const onApiError = (e) => {
            // DG2b -- edits dropped because the session expired while leaving a page. Raised once per leave by
            // the page itself, so it skips the throttle below (and does not start its window).
            if (e.detail?.unsavedEdits && e.detail?.sessionExpired) {
                const { t: tr, showMessage: show } = latest.current;
                show({
                    type: 'error',
                    title: tr('common.unsavedExpired.title'),
                    message: tr('common.unsavedExpired.message'),
                    duration: 8000,
                });
                return;
            }
            const now = Date.now();
            if (now - lastShownRef.current < THROTTLE_MS) return;
            lastShownRef.current = now;

            const { t: tr, showMessage: show } = latest.current;
            const offline = e.detail?.networkError;
            show({
                type: 'error',
                title: tr(offline ? 'common.networkError.title' : 'common.serverError.title'),
                message: tr(offline ? 'common.networkError.message' : 'common.serverError.message'),
                duration: 6000,
            });
        };
        window.addEventListener(API_ERROR_EVENT, onApiError);
        return () => window.removeEventListener(API_ERROR_EVENT, onApiError);
    }, []);

    return <MessageBoxPortal />;
}
