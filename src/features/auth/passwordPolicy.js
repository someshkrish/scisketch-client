/**
 * Client-side mirror of the server's password policy
 * (scisketch-server AuthService's PasswordPolicy, used by both
 * registerManualAccount and setOrChangePassword). This copy only drives
 * instant UI feedback (inline errors + the strength meter) -- the server
 * re-validates independently and is the actual gate, so keep both lists in
 * sync by hand rather than trusting this one.
 *
 * Rules follow NIST SP 800-63B / OWASP ASVS V2.1: a length floor plus a
 * commonly-used-password blocklist and a character-variety check, instead of
 * forced periodic rotation or composition theatre.
 */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

// Keep in lockstep with PasswordPolicy.COMMON_PASSWORDS on the server.
const COMMON_PASSWORDS = new Set([
    'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
    'qwerty123', 'qwertyuiop', 'letmein123', 'welcome123', 'admin1234', 'iloveyou1',
    'sunshine1', 'princess1', 'football1', 'baseball1', 'dragon123', 'monkey123',
    'master123', 'abc123456', 'trustno1', 'superman1', '1qaz2wsx3edc', 'passw0rd',
    'p@ssw0rd', 'changeme1', 'letmein1234', 'qwerty12345', '000000000', '111111111',
    'asdfghjkl', 'zxcvbnm123', '1q2w3e4r5t', 'michael123', 'shadow1234',
]);

function characterVarietyCount(password) {
    let hasLower = false, hasUpper = false, hasDigit = false, hasSymbol = false;
    for (const ch of password) {
        if (/[a-z]/.test(ch)) hasLower = true;
        else if (/[A-Z]/.test(ch)) hasUpper = true;
        else if (/[0-9]/.test(ch)) hasDigit = true;
        else hasSymbol = true;
    }
    return [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
}

/**
 * Evaluates a candidate password against the shared policy.
 * `email`/`displayName` are optional context used for the "must not contain
 * your email/name" checks -- same fields the server checks against.
 *
 * Returns `{ valid, score, errorCodes }`:
 *   - `score` is 0-4 (points earned below), for a 4-segment strength meter --
 *     the meter fills `score` of its 4 segments.
 *   - `errorCodes` are stable keys (not translated strings) the caller maps
 *     to `t('auth.password.error.<code>')`, ordered most-important first.
 */
export function evaluatePassword(password, { email = '', displayName = '' } = {}) {
    const value = password || '';
    const lower = value.toLowerCase();
    const errorCodes = [];

    if (value.length < PASSWORD_MIN_LENGTH) errorCodes.push('tooShort');
    if (value.length > PASSWORD_MAX_LENGTH) errorCodes.push('tooLong');
    if (value && COMMON_PASSWORDS.has(lower)) errorCodes.push('tooCommon');

    const atIndex = email.indexOf('@');
    const localPart = (atIndex > 0 ? email.slice(0, atIndex) : email).trim();
    if (localPart.length >= 3 && lower.includes(localPart.toLowerCase())) {
        errorCodes.push('containsEmail');
    }

    const trimmedName = (displayName || '').trim();
    if (trimmedName.length >= 3 && lower.includes(trimmedName.toLowerCase())) {
        errorCodes.push('containsName');
    }

    const variety = characterVarietyCount(value);
    if (value && variety < 3) errorCodes.push('lowVariety');

    let score = 0;
    if (value.length >= PASSWORD_MIN_LENGTH) score++;
    if (value.length >= 14) score++;
    if (variety >= 3) score++;
    if (value.length > 0
        && !errorCodes.includes('tooCommon')
        && !errorCodes.includes('containsEmail')
        && !errorCodes.includes('containsName')) {
        score++;
    }

    return {
        valid: value.length > 0 && errorCodes.length === 0,
        score,
        errorCodes,
    };
}

const STRENGTH_LABEL_KEYS = [
    'auth.password.strength.veryWeak',
    'auth.password.strength.weak',
    'auth.password.strength.fair',
    'auth.password.strength.good',
    'auth.password.strength.strong',
];

export function strengthLabelKey(score) {
    return STRENGTH_LABEL_KEYS[Math.max(0, Math.min(4, score))];
}
