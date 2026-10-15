import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getBundle, getLanguagePreference, setLanguagePreference } from '@/services';
import { runGuarded } from '@/utils/unsavedChangesGuard';

const I18nContext = createContext(null);

const STORAGE_KEY = 'scisketch:locale';
// Last successfully fetched bundle per locale (best effort). Only ever a head start: the network fetch
// always revalidates and replaces it, so the server stays the single source of the strings.
const BUNDLE_CACHE_PREFIX = 'scisketch:i18n:bundle:';

function readCachedBundle(code) {
    try {
        const raw = window.localStorage.getItem(BUNDLE_CACHE_PREFIX + code);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function writeCachedBundle(code, data) {
    try {
        window.localStorage.setItem(BUNDLE_CACHE_PREFIX + code, JSON.stringify(data));
    } catch {
        // Quota or storage unavailable: the cache is only an optimisation.
    }
}

/** Fixed, rarely-changing list -- mirrors TranslationCatalog.LOCALES on the server.
 * Kept here too (rather than only fetched via getLocales()) so the very first render,
 * before any network round trip resolves, already knows what's supported.
 * `englishName` isn't shown in the switcher's list (native name only, per a plain-text
 * list design) but backs each row's aria-label so a screen reader still gets both.
 * `languageCode` is the small integer the server's Language enum uses for the signed-in
 * user's persisted preference (1=English, 2=Tamil, 3=Hindi) -- keep this in exact sync
 * with that enum's ordering when adding a language. */
export const SUPPORTED_LOCALES = [
    { code: 'en', nativeName: 'English', englishName: 'English', languageCode: 1 },
    { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', languageCode: 2 },
    { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', languageCode: 3 },
];
const SUPPORTED_CODES = SUPPORTED_LOCALES.map(l => l.code);
const LOCALE_BY_LANGUAGE_CODE = Object.fromEntries(SUPPORTED_LOCALES.map(l => [l.languageCode, l.code]));
const LANGUAGE_CODE_BY_LOCALE = Object.fromEntries(SUPPORTED_LOCALES.map(l => [l.code, l.languageCode]));

function detectInitialLocale() {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored && SUPPORTED_CODES.includes(stored)) return stored;
    } catch {
        // localStorage unavailable (private mode, etc.) — fall through to browser detection.
    }
    const browser = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return SUPPORTED_CODES.includes(browser) ? browser : 'en';
}

/** Interpolates `{{placeholder}}` tokens in `value` from `params`. Deliberately no plural
 * rules (ICU MessageFormat etc.) -- Tamil/Hindi plural grammar differs from English, but a
 * full plural-rules engine is out of scope for now; see the i18n plan doc. */
function interpolate(value, params) {
    if (!params) return value;
    return value.replace(/\{\{(\w+)\}\}/g, (match, token) =>
        Object.prototype.hasOwnProperty.call(params, token) ? String(params[token]) : match
    );
}

export function I18nProvider({ children }) {
    // A setter exists (unlike a plain lazy useState) only for the one-time server-preference
    // reconciliation below -- everywhere else, locale changes via a full reload (setLocale),
    // which re-runs detectInitialLocale() on the next mount.
    // Seeded from the cached bundle of the detected locale, so a returning visitor has text on the first
    // frame instead of waiting for the network (which still revalidates below).
    const [initial] = useState(() => {
        const code = detectInitialLocale();
        return { code, bundle: readCachedBundle(code) };
    });
    const [locale, setLocaleState] = useState(initial.code);
    const [bundle, setBundle] = useState(initial.bundle);
    const [loading, setLoading] = useState(true);
    const initialLoadRef = useRef(false);
    // The locale whose bundle we want right now. A response for any other locale (the preference moved us
    // while a fetch was in flight) is still cached but never applied.
    const wantedLocaleRef = useRef(initial.code);

    const loadBundle = async (code) => {
        try {
            const data = await getBundle(code);
            if (data) writeCachedBundle(code, data);
            if (code === wantedLocaleRef.current) setBundle(data || {});
        } catch {
            // Leave the current bundle in place rather than blanking the UI on a
            // transient network failure -- t() already falls back to the key itself.
        } finally {
            if (code === wantedLocaleRef.current) setLoading(false);
        }
    };

    useEffect(() => {
        // initialLoadRef (not a cleanup/cancellation flag) is what makes this safe under
        // React 18 StrictMode's dev-only mount->cleanup->mount: the ref is set synchronously
        // on the first invocation, so the async work below is only ever started once, and
        // the second (real) mount's effect body returns immediately without repeating it --
        // same fire-and-forget shape the original loadBundle-only version used. A cleanup-set
        // "cancelled" flag would instead race the awaited fetch below and skip loadBundle()
        // entirely once StrictMode's throwaway cleanup fires before it resolves.
        if (initialLoadRef.current) return;
        initialLoadRef.current = true;

        (async () => {
            // The detected locale's bundle starts downloading now, in parallel with the preference request,
            // instead of after it (two sequential round trips were what left raw keys on screen).
            document.documentElement.lang = locale;
            loadBundle(locale);

            // Reconcile against the signed-in user's server-persisted choice, so a returning user on a
            // *different* browser/device lands in their real language. A 401 (anonymous visitor) or any
            // network hiccup just means "no server preference" -- silently keep the locally-detected locale.
            let finalLocale = locale;
            try {
                const pref = await getLanguagePreference();
                const serverLocale = LOCALE_BY_LANGUAGE_CODE[pref?.language];
                if (serverLocale) finalLocale = serverLocale;
            } catch {
                // Anonymous or offline -- fall through with the locally-detected locale.
            }

            document.documentElement.lang = finalLocale;
            if (finalLocale !== locale) {
                wantedLocaleRef.current = finalLocale;
                setLocaleState(finalLocale);
                try {
                    window.localStorage.setItem(STORAGE_KEY, finalLocale);
                } catch {
                    // Best-effort persistence only.
                }
                // Never leave the wrong locale's text up: that locale's cache if there is one, else nothing
                // (t() is blank until the bundle arrives). The earlier detected-locale response is ignored.
                setBundle(readCachedBundle(finalLocale));
                setLoading(true);
                loadBundle(finalLocale);
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Persists the choice (locally always, server-side when signed in), then hard-reloads --
    // every component on the page picks up the new bundle from a clean mount rather than
    // relying on every consumer to re-render correctly off a live context update.
    // detectInitialLocale() picks the localStorage choice straight back up on the reload,
    // and the mount effect above re-confirms it against the server on top of that.
    // The reload itself goes through runGuarded() so a page with unsaved changes (e.g.
    // SketchPage) gets a chance to save first / confirm discarding, instead of the browser's
    // native "leave site?" prompt firing on an unguarded reload.
    const setLocale = async (code) => {
        if (!SUPPORTED_CODES.includes(code) || code === locale) return;
        try {
            window.localStorage.setItem(STORAGE_KEY, code);
        } catch {
            // Best-effort persistence only.
        }
        try {
            await setLanguagePreference(LANGUAGE_CODE_BY_LOCALE[code]);
        } catch {
            // Anonymous visitor (401) or a network hiccup -- localStorage still has the
            // choice, and it'll sync to the account next time they're signed in and reload.
        }
        await runGuarded(() => window.location.reload());
    };

    const t = (key, params) => {
        const value = bundle[key];
        if (value == null) {
            // Nothing to show yet (first-ever load, no cached bundle): blank, never the raw key. Once the
            // load has finished a missing key still returns the key so it stays visible to developers.
            if (loading && Object.keys(bundle).length === 0) return '';
            return key;
        }
        return interpolate(value, params);
    };

    const value = useMemo(() => ({
        locale,
        locales: SUPPORTED_LOCALES,
        loading,
        setLocale,
        t,
    }), [locale, loading, bundle]);

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
    const context = useContext(I18nContext);
    if (!context) {
        throw new Error('useI18n must be used within I18nProvider');
    }
    return context;
}
