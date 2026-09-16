import { FcGoogle } from 'react-icons/fc';

/** Microsoft's actual four-square mark -- no react-icons set ships it pre-colored, and a
 * generic monochrome glyph reads as a placeholder next to Google's real multicolor "G". */
export function MicrosoftMark({ className }) {
    return (
        <svg viewBox="0 0 21 21" className={className} aria-hidden="true">
            <rect x="1" y="1" width="9" height="9" fill="#F25022" />
            <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
            <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
            <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
        </svg>
    );
}

/** Single source of truth for "which OAuth providers exist and what they look like" --
 * SocialLoginButtons (sign-in page) and AccountSettingsPage (linked-accounts list) both
 * read this instead of keeping their own copies of icon/label choices. Matches the
 * `providers` keys the server's GET /auth/v1/providers and AuthProfile.providers use
 * (lowercase id here vs. the profile's uppercase enum name -- callers normalize). */
export const OAUTH_PROVIDERS = [
    { id: 'google', label: 'Google', icon: FcGoogle },
    { id: 'microsoft', label: 'Microsoft', icon: MicrosoftMark },
];

export function providerLabel(id) {
    return OAUTH_PROVIDERS.find(p => p.id === id)?.label || id;
}
