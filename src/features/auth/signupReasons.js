/**
 * Shared translation keys for every "sign up to continue" trigger in the anonymous funnel --
 * SketchPage's hard gates, the guest banner/toast/nudge, and TemplateDetailModal's
 * use/like gates all key off the same small set of reasons so AuthPage (which reads
 * `location.state.reason`) and the triggering UI never drift out of sync on wording.
 * Callers resolve the key to display text themselves via `t(keyFor(reason))` (useI18n).
 */
export const reasonKeys = {
    export: 'auth.reason.export',
    publish: 'auth.reason.publish',
    download: 'auth.reason.download',
    share: 'auth.reason.share',
    'slide-limit': 'auth.reason.slideLimit',
    'poster-limit': 'auth.reason.posterLimit',
    'use-template': 'auth.reason.useTemplate',
    'like-template': 'auth.reason.likeTemplate',
    banner: 'auth.reason.banner',
    'first-edit': 'auth.reason.firstEdit',
    nudge: 'auth.reason.nudge',
};

export function keyFor(reason) {
    return reasonKeys[reason] || 'auth.reason.default';
}
