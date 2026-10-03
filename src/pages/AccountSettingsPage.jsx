import { useMemo, useRef, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Camera, Check, Lock, Mail, KeyRound, HardDrive } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { useAuth } from '@/features/auth';
import { OAUTH_PROVIDERS, providerLabel } from '@/features/auth/providerIcons';
import { evaluatePassword, strengthLabelKey, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '@/features/auth/passwordPolicy';
import {
    setPassword as setPasswordApi,
    uploadAvatar as uploadAvatarApi,
    getCloudConnections,
    disconnectCloud,
    startCloudConnect,
    setSlidesProvider,
} from '@/services';
import { useI18n, LanguageSwitcher } from '@/features/i18n';
import { ApiTokensSection } from '@/features/apiAccess';
import { ConfirmDialog, CustomDropdown, MessageBox, PasswordStrengthMeter } from '@/components/ui';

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

/** One provider row inside the "Connected storage" card. `configured=false` means the
 * backend has no credentials for it (feature off) — show it but disable the action.
 * `icon` is a rendered node (not a component) so lint sees it as used. */
function CloudStorageRow({ icon, label, connected, configured, accountEmail, isLast, onConnect, onDisconnect }) {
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
                {icon}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13.5px', color: dashboard.sectionTitle }}>
                    {label}
                </div>
                {connected && accountEmail && (
                    <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                        {accountEmail}
                    </div>
                )}
                {!configured && (
                    <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                        {t('cloud.notConfigured')}
                    </div>
                )}
            </div>
            {connected ? (
                <>
                    <span style={{
                        display: 'flex', alignItems: 'center', gap: '5px',
                        fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 600, color: brand.accent,
                        background: 'rgba(47,143,106,0.12)', borderRadius: '999px', padding: '4px 10px',
                    }}>
                        <Check size={12} strokeWidth={2.5} /> {t('cloud.connected')}
                    </span>
                    <button
                        type="button"
                        onClick={onDisconnect}
                        style={{
                            fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 600,
                            color: '#B91C1C', background: 'transparent', border: `1px solid ${brand.border}`,
                            borderRadius: '9px', padding: '6px 12px', cursor: 'pointer',
                        }}
                    >
                        {t('cloud.disconnect')}
                    </button>
                </>
            ) : (
                <button
                    type="button"
                    onClick={onConnect}
                    disabled={!configured}
                    style={{
                        fontFamily: 'Inter, sans-serif', fontSize: '12px', fontWeight: 600,
                        color: configured ? '#fff' : dashboard.sectionSubtitle,
                        background: configured ? brand.primary : 'transparent',
                        border: `1px solid ${configured ? brand.primary : brand.border}`,
                        borderRadius: '9px', padding: '6px 14px',
                        cursor: configured ? 'pointer' : 'not-allowed', opacity: configured ? 1 : 0.6,
                    }}
                >
                    {t('cloud.connect')}
                </button>
            )}
        </div>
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
    const location = useLocation();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    // Stores which message to show (not the translated text): after the OAuth redirect this page
    // mounts before the i18n bundle has loaded, so a string translated in an effect would stick as a raw key.
    const [cloudNotice, setCloudNotice] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [avatarCacheBust, setAvatarCacheBust] = useState(null);
    const [cloudConnections, setCloudConnections] = useState([]);
    const [askSlidesProvider, setAskSlidesProvider] = useState(false);
    const askDismissedRef = useRef(false);
    const [disconnectTarget, setDisconnectTarget] = useState(null);
    const [cloudBusy, setCloudBusy] = useState(false);
    const passwordCheck = useMemo(
        () => evaluatePassword(newPassword, { email: profile?.email, displayName: profile?.displayName }),
        [newPassword, profile?.email, profile?.displayName]
    );

    // OAuth round trip lands back on /dashboard/account?cloud=connected|error&provider=… —
    // surface it once, then strip the params so a refresh doesn't replay the banner.
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const cloudStatus = params.get('cloud');
        if (cloudStatus === 'connected') {
            setCloudNotice({ type: 'success', key: 'cloud.connectSuccess', provider: params.get('provider') });
        } else if (cloudStatus === 'error') {
            setCloudNotice({ type: 'error', key: 'cloud.connectError', provider: params.get('provider') });
        }
        if (cloudStatus) {
            window.history.replaceState({}, '', location.pathname);
            refreshCloudConnections();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.pathname]);

    const refreshCloudConnections = async () => {
        try {
            setCloudConnections(await getCloudConnections());
        } catch {
            // Feature unconfigured / network issue — rows just show their default state.
            setCloudConnections([]);
        }
    };

    useEffect(() => {
        if (profile) refreshCloudConnections();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [profile?.id]);

    const cloudProviderLabel = (provider) =>
        t(String(provider).toUpperCase().startsWith('ONE') ? 'cloud.provider.oneDrive' : 'cloud.provider.googleDrive');

    const connectedClouds = cloudConnections.filter((c) => c.connected);
    const slidesProvider = connectedClouds.find((c) => c.preferredForSlides)?.provider || '';
    const slidesProviderLabel = (p) => t(p === 'ONEDRIVE' ? 'cloud.slidesProvider.microsoft' : 'cloud.slidesProvider.google');

    // Both drives connected and nothing chosen yet: ask right away (once per visit) which one Play should use.
    useEffect(() => {
        if (connectedClouds.length > 1 && !slidesProvider && !askDismissedRef.current) setAskSlidesProvider(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cloudConnections]);

    const chooseSlidesProvider = async (provider) => {
        setAskSlidesProvider(false);
        askDismissedRef.current = true;
        setCloudNotice(null);
        try {
            await setSlidesProvider(provider);
            await refreshCloudConnections();
            setCloudNotice({ type: 'success', key: 'cloud.slidesProvider.saved', provider });
        } catch {
            setCloudNotice({ type: 'error', key: 'cloud.slidesProvider.saveFailed', provider });
        }
    };

    const cloudRow = (providerName) => cloudConnections.find((c) => c.provider === providerName) || {};

    const handleConnect = (provider) => {
        setCloudBusy(true);
        startCloudConnect(provider, '/dashboard/account');
    };

    const handleDisconnect = async () => {
        if (!disconnectTarget) return;
        setCloudBusy(true);
        setCloudNotice(null);
        const target = disconnectTarget;
        try {
            await disconnectCloud(target);
            setCloudNotice({ type: 'success', key: 'cloud.disconnectSuccess', provider: target });
            await refreshCloudConnections();
        } catch {
            setCloudNotice({ type: 'error', key: 'cloud.disconnectError', provider: target });
        } finally {
            setCloudBusy(false);
            setDisconnectTarget(null);
        }
    };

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

                {cloudNotice && (
                    <MessageBox
                        visible
                        mode="toast"
                        type={cloudNotice.type}
                        position="top-right"
                        message={t(cloudNotice.key, { provider: cloudProviderLabel(cloudNotice.provider) })}
                        onClose={() => setCloudNotice(null)}
                    />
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

                <SectionCard title={t('cloud.title')} description={t('cloud.description')}>
                    <CloudStorageRow
                        icon={<HardDrive className="h-4 w-4" />}
                        label={t('cloud.provider.googleDrive')}
                        connected={!!cloudRow('GOOGLE_DRIVE').connected}
                        configured={cloudRow('GOOGLE_DRIVE').configured !== false}
                        accountEmail={cloudRow('GOOGLE_DRIVE').accountEmail}
                        isLast={false}
                        onConnect={() => handleConnect('GOOGLE_DRIVE')}
                        onDisconnect={() => setDisconnectTarget('GOOGLE_DRIVE')}
                    />
                    <CloudStorageRow
                        icon={<HardDrive className="h-4 w-4" />}
                        label={t('cloud.provider.oneDrive')}
                        connected={!!cloudRow('ONEDRIVE').connected}
                        configured={cloudRow('ONEDRIVE').configured !== false}
                        accountEmail={cloudRow('ONEDRIVE').accountEmail}
                        isLast
                        onConnect={() => handleConnect('ONEDRIVE')}
                        onDisconnect={() => setDisconnectTarget('ONEDRIVE')}
                    />
                    {connectedClouds.length > 1 && (
                        <div style={{ padding: '16px 24px', borderTop: `1px solid ${brand.border}` }}>
                            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13.5px', color: dashboard.sectionTitle }}>
                                {t('cloud.slidesProvider.label')}
                            </div>
                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, margin: '2px 0 10px' }}>
                                {t('cloud.slidesProvider.description')}
                            </div>
                            <div style={{ maxWidth: '320px' }}>
                                <CustomDropdown
                                    value={slidesProvider}
                                    placeholder={t('cloud.slidesProvider.placeholder')}
                                    onChange={chooseSlidesProvider}
                                    options={connectedClouds.map((c) => ({ value: c.provider, label: slidesProviderLabel(c.provider) }))}
                                />
                            </div>
                        </div>
                    )}
                </SectionCard>

                <SectionCard title={t('apiAccess.title')} description={t('apiAccess.description')}>
                    <ApiTokensSection />
                </SectionCard>

                <SectionCard title={t('account.language.title')} description={t('account.language.description')}>
                    <div style={{ padding: '16px 24px' }}>
                        <LanguageSwitcher menuAlign="start" />
                    </div>
                </SectionCard>
            </div>

            <ConfirmDialog
                visible={askSlidesProvider}
                variant="default"
                title={t('cloud.slidesProvider.askTitle')}
                message={t('cloud.slidesProvider.askMessage')}
                onBackdropClick={() => { setAskSlidesProvider(false); askDismissedRef.current = true; }}
                actions={[
                    { label: t('cloud.slidesProvider.notNow'), variant: 'secondary', onClick: () => { setAskSlidesProvider(false); askDismissedRef.current = true; } },
                    {
                        label: t('cloud.slidesProvider.choose'), variant: 'primary',
                        menu: connectedClouds.map((c) => ({
                            label: slidesProviderLabel(c.provider),
                            description: c.accountEmail || undefined,
                            onClick: () => chooseSlidesProvider(c.provider),
                        })),
                    },
                ]}
            />

            <ConfirmDialog
                visible={!!disconnectTarget}
                variant="warning"
                title={t('cloud.disconnectConfirmTitle', { provider: cloudProviderLabel(disconnectTarget) })}
                message={t('cloud.disconnectConfirmMessage', { provider: cloudProviderLabel(disconnectTarget) })}
                saving={cloudBusy}
                onBackdropClick={() => !cloudBusy && setDisconnectTarget(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setDisconnectTarget(null) },
                    { label: t('cloud.disconnect'), variant: 'danger', onClick: handleDisconnect },
                ]}
            />
        </div>
    );
}
