/**
 * Shared copy for every "sign up to continue" trigger in the anonymous funnel --
 * SketchPage's hard gates, the guest banner/toast/nudge, and TemplateDetailModal's
 * use/like gates all key off the same small set of reasons so AuthPage (which reads
 * `location.state.reason`) and the triggering UI never drift out of sync on wording.
 */
export const reasonCopy = {
    export: 'Sign up to export your creation.',
    publish: 'Sign up to publish your creation.',
    download: 'Sign up to download your creation.',
    share: 'Sign up to share your creation.',
    'slide-limit': 'Sign up to add more slides.',
    'poster-limit': 'Sign up to start another poster.',
    'use-template': 'Sign up to use this template.',
    'like-template': 'Sign up to like this template.',
    banner: 'Sign up to save your work permanently.',
    'first-edit': 'Nice start! Sign up to keep it.',
    nudge: "Still working? Sign up so you don't lose this.",
};

export function copyFor(reason) {
    return reasonCopy[reason] || 'Sign up to continue.';
}
