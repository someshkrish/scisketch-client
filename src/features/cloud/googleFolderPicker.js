/**
 * Google Picker (folders only). The Picker is a Google-hosted widget that can only
 * authenticate in the browser, which is why the server hands out a short-lived drive.file
 * access token for it (see CloudConnectionController#pickerConfig).
 */

const GAPI_SRC = 'https://apis.google.com/js/api.js';
let pickerReady = null;

function loadScript(src) {
    return new Promise((resolve, reject) => {
        if (document.querySelector(`script[src="${src}"]`) && window.gapi) {
            resolve();
            return;
        }
        const el = document.createElement('script');
        el.src = src;
        el.async = true;
        el.onload = () => resolve();
        el.onerror = () => reject(new Error('Google Picker failed to load'));
        document.head.appendChild(el);
    });
}

function loadPicker() {
    if (!pickerReady) {
        pickerReady = loadScript(GAPI_SRC)
            .then(() => new Promise((resolve) => window.gapi.load('picker', { callback: resolve })))
            .catch((err) => {
                pickerReady = null;
                throw err;
            });
    }
    return pickerReady;
}

/** Resolves { id, name } for the chosen folder, or null if the user cancelled. */
export async function openGoogleFolderPicker({ accessToken, apiKey, projectNumber, locale }) {
    await loadPicker();
    const { picker } = window.google;
    return new Promise((resolve) => {
        const view = new picker.DocsView(picker.ViewId.FOLDERS)
            .setSelectFolderEnabled(true)
            .setMimeTypes('application/vnd.google-apps.folder');
        const built = new picker.PickerBuilder()
            .addView(view)
            .setOAuthToken(accessToken)
            .setDeveloperKey(apiKey)
            .setAppId(projectNumber)
            .setOrigin(window.location.protocol + '//' + window.location.host)
            .setCallback((data) => {
                if (data.action === picker.Action.PICKED) {
                    const doc = data.docs && data.docs[0];
                    resolve(doc ? { id: doc.id, name: doc.name } : null);
                } else if (data.action === picker.Action.CANCEL) {
                    resolve(null);
                }
            });
        if (locale) built.setLocale(locale);
        built.build().setVisible(true);
    });
}
