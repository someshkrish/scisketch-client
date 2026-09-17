import { strength } from '@/theme/colors';

/**
 * Purely presentational strength meter for password fields (signup +
 * Account Settings' password form). Callers compute `score` themselves via
 * `features/auth/passwordPolicy.evaluatePassword` and pass an already
 * translated `label` -- this component owns no domain/i18n logic, matching
 * this folder's callback-first convention.
 */
export default function PasswordStrengthMeter({ score = 0, label }) {
    const clamped = Math.max(0, Math.min(4, score));
    const color = strength.levels[clamped];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
                {[0, 1, 2, 3].map(segment => (
                    <div
                        key={segment}
                        style={{
                            flex: 1,
                            height: '4px',
                            borderRadius: '2px',
                            background: segment < clamped ? color : strength.track,
                            transition: 'background 150ms ease',
                        }}
                    />
                ))}
            </div>
            {label && (
                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', fontWeight: 600, color }}>
                    {label}
                </div>
            )}
        </div>
    );
}
