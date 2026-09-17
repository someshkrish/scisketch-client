import { useMemo, useRef, useState } from 'react';
import { Camera, Check, Lock, Mail, KeyRound } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useAuth } from '@/features/auth';
import { OAUTH_PROVIDERS, providerLabel } from '@/features/auth/providerIcons';
import { evaluatePassword, strengthLabelKey, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '@/features/auth/passwordPolicy';
import { setPassword as setPasswordApi, uploadAvatar as uploadAvatarApi } from '@/services';
import { useI18n, LanguageSwitcher } from '@/features/i18n';
import { PasswordStrengthMeter } from '@/components/ui';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function initialsOf(name) {
    const words = (name || '?').trim().split(/\s+/);
    return words.length > 1
        ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
        : words[0].slice(0, 2).toUpperCase();
}

/** Header avatar with an upload overlay -- shows the current photo (or the initials
 * fallback, same branch TopNavBar/ProfileMenu already use) with a camera-icon button
 * that opens a hidden file input. `cacheBust` is appended to the image URL after a
 * successful upload since a *replace* keeps the same file id/URL (see uploadAvatar). */
function AvatarUpload({ profile, uploading, cacheBust, onSelectFile }) {
    const { t } = useI18n();
    const inputRef = useRef(null);
    const imgSrc = profile.avatarUrl
        ? `${profile.avatarUrl}${cacheBust ? `${profile.avatarUrl.includes('?') ? '&' : '?'}v=${cacheBust}` : ''}`
        : null;

    return (
        <div style={{ position: 'relative', width: '44px', height: '44px', flexShrink: 0 }}>
            {imgSrc ? (
                <img
                    src={imgSrc}
                    alt="Profile"
                    style={{ width: '44px', height: '44px', borderRadius: '12px', objectFit: 'cover', display: 'block' }}
                />
            ) : (
                <div style={{
                    width: '44px', height: '44px', borderRadius: '12px',
                    background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '15px',
                }}>
                    {initialsOf(profile.displayName)}
                </div>
            )}
            <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
                title={t('account.changePhoto')}
                style={{
                    position: 'absolute', bottom: '-4px', right: '-4px',
                    width: '22px', height: '22px', borderRadius: '50%',
                    background: brand.primary, border: '2px solid #fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: uploading ? 'not-allowed' : 'pointer', opacity: uploading ? 0.7 : 1,
                }}
            >
                <Camera size={11} color="#fff" />
            </button>
            <input
                ref={inputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) onSelectFile(file);
                }}
            />
        </div>
    );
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
    const { t } = useI18n();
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
                    <Check size={12} strokeWidth={2.5} /> {t('common.connected')}
                </span>
            ) : (
                <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle }}>
                    {t('common.notConnected')}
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
    const { t } = useI18n();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [avatarCacheBust, setAvatarCacheBust] = useState(null);
    const passwordCheck = useMemo(
        () => evaluatePassword(newPassword, { email: profile?.email, displayName: profile?.displayName }),
        [newPassword, profile?.email, profile?.displayName]
    );

    if (!profile) {
        return (
            <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: dashboard.sectionSubtitle, fontFamily: 'Inter, sans-serif', fontSize: '13px' }}>
                {t('common.loadingEllipsis')}
            </div>
        );
    }

    const hasPassword = !!profile.hasPassword;
    const providerNames = profile.providers || [];
    const linkedOAuthName = providerNames.find(p => p !== 'MANUAL');
    const passwordDescription = hasPassword
        ? t('account.updatePasswordDescription')
        : linkedOAuthName
            ? t('account.oauthPasswordDescription', { provider: providerLabel(linkedOAuthName.toLowerCase()) })
            : t('account.setPasswordDescription');

    const handleAvatarSelect = async (file) => {
        setError('');
        setSuccess('');

        if (!file.type.startsWith('image/')) {
            setError(t('account.avatarInvalidType'));
            return;
        }
        if (file.size > MAX_AVATAR_BYTES) {
            setError(t('account.avatarTooLarge'));
            return;
        }

        setAvatarUploading(true);
        try {
            await uploadAvatarApi(file);
            await refreshSession();
            setAvatarCacheBust(Date.now());
        } catch (err) {
            setError(err.message);
        } finally {
            setAvatarUploading(false);
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError('');
        setSuccess('');

        if (!passwordCheck.valid) {
            setError(t(`auth.password.error.${passwordCheck.errorCodes[0]}`, { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH }));
            return;
        }
        if (newPassword !== confirmPassword) {
            setError(t('account.passwordMismatch'));
            return;
        }

        setSubmitting(true);
        try {
            await setPasswordApi({
                currentPassword: hasPassword ? currentPassword : undefined,
                newPassword,
            });
            await refreshSession();
            setSuccess(hasPassword ? t('account.passwordUpdated') : t('account.passwordSet'));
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
                    <AvatarUpload
                        profile={profile}
                        uploading={avatarUploading}
                        cacheBust={avatarCacheBust}
                        onSelectFile={handleAvatarSelect}
                    />
                    <div>
                        <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '19px', color: dashboard.sectionTitle, margin: 0, letterSpacing: '-0.01em' }}>
                            {t('account.title')}
                        </h1>
                        <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, margin: '2px 0 0' }}>
                            {profile.displayName} · {profile.email}
                        </p>
                    </div>
                </div>

                {error && (
                    <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', padding: '10px 14px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', marginBottom: '16px' }}>
                        {error}
                    </div>
                )}
                {success && (
                    <div style={{ background: 'rgba(47,143,106,0.1)', border: '1px solid rgba(47,143,106,0.3)', borderRadius: '10px', padding: '10px 14px', color: brand.accent, fontFamily: 'Inter, sans-serif', fontSize: '12.5px', marginBottom: '16px' }}>
                        {success}
                    </div>
                )}

                <SectionCard title={t('account.linkedAccounts.title')} description={t('account.linkedAccounts.description')}>
                    {OAUTH_PROVIDERS.map(({ id, label, icon: Icon }) => (
                        <LinkedAccountRow
                            key={id}
                            icon={Icon}
                            label={label}
                            connected={providerNames.includes(id.toUpperCase())}
                            isLast={false}
                        />
                    ))}
                    <LinkedAccountRow icon={Mail} label={t('account.emailPassword')} connected={hasPassword} isLast />
                </SectionCard>

                <SectionCard
                    title={hasPassword ? t('account.changePassword') : t('account.setPassword')}
                    description={passwordDescription}
                >
                    <form onSubmit={handleSubmit} style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {hasPassword && (
                            <PasswordField value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder={t('account.currentPassword')} />
                        )}
                        <PasswordField value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder={t('auth.password')} />
                        {newPassword && (
                            <PasswordStrengthMeter
                                score={passwordCheck.score}
                                label={t(strengthLabelKey(passwordCheck.score))}
                            />
                        )}
                        <PasswordField value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder={t('account.confirmNewPassword')} />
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
                            {submitting ? t('common.savingEllipsis') : hasPassword ? t('account.updatePasswordButton') : t('account.setPasswordButton')}
                        </button>
                    </form>
                </SectionCard>

                <SectionCard title={t('account.language.title')} description={t('account.language.description')}>
                    <div style={{ padding: '16px 24px' }}>
                        <LanguageSwitcher menuAlign="start" />
                    </div>
                </SectionCard>
            </div>
        </div>
    );
}
