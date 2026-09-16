import { useState } from 'react';
import { Check, Lock, Mail, KeyRound } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useAuth } from '@/features/auth';
import { OAUTH_PROVIDERS, providerLabel } from '@/features/auth/providerIcons';
import { setPassword as setPasswordApi } from '@/services';

function initialsOf(name) {
    const words = (name || '?').trim().split(/\s+/);
    return words.length > 1
        ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
        : words[0].slice(0, 2).toUpperCase();
}

function SectionCard({ title, description, children }) {
    return (
        <div style={{ background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '16px', marginBottom: '20px', overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', borderBottom: `1px solid ${brand.border}` }}>
                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '14.5px', color: dashboard.sectionTitle }}>{title}</div>
                {description && (
                    <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, marginTop: '4px', lineHeight: 1.5 }}>
                        {description}
                    </div>
                )}
            </div>
            {children}
        </div>
    );
}

function LinkedAccountRow({ icon: Icon, label, connected, isLast }) {
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: '14px', padding: '16px 24px',
            borderBottom: isLast ? 'none' : `1px solid ${brand.border}`,
        }}>
            <div style={{
                width: '34px', height: '34px', borderRadius: '9px', flexShrink: 0,
                background: dashboard.searchBg, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
                <Icon className="h-4 w-4" />
            </div>
            <div style={{ flex: 1, fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13.5px', color: dashboard.sectionTitle }}>
                {label}
            </div>
            {connected ? (
                <span style={{
                    display: 'flex', alignItems: 'center', gap: '5px',
                    fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 600, color: brand.accent,
                    background: 'rgba(47,143,106,0.12)', borderRadius: '999px', padding: '4px 10px',
                }}>
                    <Check size={12} strokeWidth={2.5} /> Connected
                </span>
            ) : (
                <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle }}>
                    Not connected
                </span>
            )}
        </div>
    );
}

function PasswordField({ value, onChange, placeholder }) {
    return (
        <label style={{
            display: 'flex', alignItems: 'center', gap: '10px', border: `1px solid ${brand.border}`,
            borderRadius: '10px', padding: '10px 14px', background: dashboard.searchBg,
        }}>
            <Lock size={14} color={dashboard.sidebarInactiveText} />
            <input
                type="password"
                required
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary }}
            />
        </label>
    );
}

/**
 * Account Settings -- linked OAuth accounts (read-only, from AuthProfile.providers) plus
 * a set-or-change-password form (see AuthService.setOrChangePassword). One form serves
 * both cases: an OAuth-only account (`profile.hasPassword === false`) sets a fresh
 * password with no current-password field; an account that already has one changes it,
 * current password required. Visual pattern (card sections, gradient header chip,
 * Manrope/Inter type, brand/dashboard color tokens) matches OrganizationSettingsPage.
 */
export default function AccountSettingsPage() {
    const { profile, refreshSession } = useAuth();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [submitting, setSubmitting] = useState(false);

    if (!profile) {
        return (
            <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: dashboard.sectionSubtitle, fontFamily: 'Inter, sans-serif', fontSize: '13px' }}>
                Loading…
            </div>
        );
    }

    const hasPassword = !!profile.hasPassword;
    const providerNames = profile.providers || [];
    const linkedOAuthName = providerNames.find(p => p !== 'MANUAL');
    const passwordDescription = hasPassword
        ? 'Update the password you use to sign in with your email.'
        : linkedOAuthName
            ? `You signed up with ${providerLabel(linkedOAuthName.toLowerCase())} — set a password to also sign in with your email.`
            : 'Set a password to sign in with your email.';

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError('');
        setSuccess('');

        if (newPassword.length < 6) {
            setError('New password must be at least 6 characters.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setError("New passwords don't match.");
            return;
        }

        setSubmitting(true);
        try {
            await setPasswordApi({
                currentPassword: hasPassword ? currentPassword : undefined,
                newPassword,
            });
            await refreshSession();
            setSuccess(hasPassword ? 'Password updated.' : 'Password set — you can now also sign in with your email.');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div style={{
            flex: 1, minHeight: 0, paddingBottom: '56px', boxSizing: 'border-box',
            overflowY: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center',
        }}>
            <div style={{ width: '100%', maxWidth: '640px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '28px' }}>
                    <div style={{
                        width: '44px', height: '44px', borderRadius: '12px', flexShrink: 0,
                        background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: '#fff', fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '15px',
                    }}>
                        {initialsOf(profile.displayName)}
                    </div>
                    <div>
                        <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '19px', color: dashboard.sectionTitle, margin: 0, letterSpacing: '-0.01em' }}>
                            Account Settings
                        </h1>
                        <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, margin: '2px 0 0' }}>
                            {profile.displayName} · {profile.email}
                        </p>
                    </div>
                </div>

                <SectionCard title="Linked accounts" description="How you can sign in to this account.">
                    {OAUTH_PROVIDERS.map(({ id, label, icon: Icon }) => (
                        <LinkedAccountRow
                            key={id}
                            icon={Icon}
                            label={label}
                            connected={providerNames.includes(id.toUpperCase())}
                            isLast={false}
                        />
                    ))}
                    <LinkedAccountRow icon={Mail} label="Email & password" connected={hasPassword} isLast />
                </SectionCard>

                <SectionCard
                    title={hasPassword ? 'Change password' : 'Set a password'}
                    description={passwordDescription}
                >
                    <form onSubmit={handleSubmit} style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {error && (
                            <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', padding: '10px 14px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12.5px' }}>
                                {error}
                            </div>
                        )}
                        {success && (
                            <div style={{ background: 'rgba(47,143,106,0.1)', border: '1px solid rgba(47,143,106,0.3)', borderRadius: '10px', padding: '10px 14px', color: brand.accent, fontFamily: 'Inter, sans-serif', fontSize: '12.5px' }}>
                                {success}
                            </div>
                        )}
                        {hasPassword && (
                            <PasswordField value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Current password" />
                        )}
                        <PasswordField value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New password" />
                        <PasswordField value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Confirm new password" />
                        <button
                            type="submit"
                            disabled={submitting}
                            style={{
                                alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '8px',
                                background: brand.primary, color: '#fff', border: 'none', borderRadius: '10px',
                                padding: '10px 18px', fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13px',
                                cursor: submitting ? 'not-allowed' : 'pointer', opacity: submitting ? 0.7 : 1,
                            }}
                        >
                            <KeyRound size={14} />
                            {submitting ? 'Saving…' : hasPassword ? 'Update password' : 'Set password'}
                        </button>
                    </form>
                </SectionCard>
            </div>
        </div>
    );
}
