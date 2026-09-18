/**
 * A page that holds unsaved, dirty state (currently only SketchPage) registers its own
 * leave-guard here. Cross-cutting triggers that live outside that page's component tree --
 * e.g. the language switcher's full-page reload in I18nContext -- call `runGuarded` instead
 * of acting directly, so they go through the same silent-save-then-proceed /
 * confirm-on-failure flow as the page's own F5 and back-button guards, rather than falling
 * back to the browser's native "leave site?" prompt.
 */
let activeGuard = null;

/** `guard` has the same shape as SketchPage's `requestLeave`: `(action) => Promise<void>`. */
export function registerUnsavedChangesGuard(guard) {
    activeGuard = guard;
    return () => {
        if (activeGuard === guard) activeGuard = null;
    };
}

export async function runGuarded(action) {
    if (activeGuard) {
        await activeGuard(action);
        return;
    }
    action();
}
