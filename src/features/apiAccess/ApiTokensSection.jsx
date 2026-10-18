import { useEffect, useMemo, useState } from 'react';
import { KeyRound, Plus, Trash2, TriangleAlert } from 'lucide-react';
import AppLogo from '@/features/oauth/AppLogo';
import { brand, dashboard } from '@/theme/colors';
import { useI18n } from '@/features/i18n';
import { useOrganization } from '@/features/organization';
import { listApiAccess, listApiTokenScopes, createApiToken, revokeApiToken } from '@/services';
import { ConfirmDialog, CustomDropdown, MultiSelectDropdown, MessageBox } from '@/components/ui';
import TokenReveal from './TokenReveal';
import { PRESET_ORDER, EXPIRY_CHOICES, DEFAULT_EXPIRY_DAYS, scopesForPreset } from './tokenPresets';

const fieldLabelStyle = {
    fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12px',
    color: dashboard.sectionTitle, marginBottom: '6px',
};

const inputStyle = {
    width: '100%', boxSizing: 'border-box', border: `1px solid ${brand.border}`, borderRadius: '10px',
    padding: '10px 14px', background: dashboard.searchBg, outline: 'none',
    fontFamily: 'Inter, sans-serif', fontSize: '13px', color: brand.primary,
};

function formatDate(value) {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString();
}

/**
 * Account Settings -> "API access" card body: lists the signed-in user's personal access tokens
 * (the credential an MCP client such as Claude uses), creates scoped ones, and revokes them.
 * The secret is shown exactly once, right after creation. Rendered inside the page's SectionCard.
 */
export default function ApiTokensSection() {
    const { t } = useI18n();
    const { workspaces, activeOrgId } = useOrganization();

    const [tokens, setTokens] = useState([]);
    const [apps, setApps] = useState([]);
    const [catalogue, setCatalogue] = useState([]);
    const [loadFailed, setLoadFailed] = useState(false);
    const [notice, setNotice] = useState(null);

    const [createOpen, setCreateOpen] = useState(false);
    const [name, setName] = useState('');
    const [preset, setPreset] = useState('readOnly');
    const [scopes, setScopes] = useState([]);
    const [days, setDays] = useState(DEFAULT_EXPIRY_DAYS);
    const [orgId, setOrgId] = useState('');
    const [creating, setCreating] = useState(false);
    const [formError, setFormError] = useState('');

    const [created, setCreated] = useState(null); // { token, secret } -- the one-time reveal
    const [revokeTarget, setRevokeTarget] = useState(null);
    const [revoking, setRevoking] = useState(false);
    const [disconnectTarget, setDisconnectTarget] = useState(null);
    const [disconnecting, setDisconnecting] = useState(false);

    const refresh = async () => {
        try {
            const [access, scopeList] = await Promise.all([listApiAccess(), listApiTokenScopes()]);
            setTokens(access.tokens);
            setApps(access.apps);
            setCatalogue(scopeList);
            setLoadFailed(false);
        } catch {
            setLoadFailed(true);
        }
    };

    useEffect(() => {
        refresh();
    }, []);

    const scopeLabel = (scope) => t(`apiAccess.scope.${scope}`);
    const scopeOptions = useMemo(
        () => catalogue.map((s) => ({
            value: s.scope,
            label: s.destructive ? t('apiAccess.destructiveLabel', { scope: scopeLabel(s.scope) }) : scopeLabel(s.scope),
        })),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [catalogue, t]
    );
    const hasDestructive = scopes.some((s) => catalogue.find((c) => c.scope === s)?.destructive);

    const openCreate = () => {
        setName('');
        setPreset('readOnly');
        setScopes(scopesForPreset('readOnly', catalogue));
        setDays(DEFAULT_EXPIRY_DAYS);
        setOrgId(activeOrgId || workspaces[0]?.id || '');
        setFormError('');
        setCreateOpen(true);
    };

    const choosePreset = (value) => {
        setPreset(value);
        if (value !== 'custom') setScopes(scopesForPreset(value, catalogue));
    };

    const submitCreate = async () => {
        if (!name.trim()) {
            setFormError(t('apiAccess.error.nameRequired'));
            return;
        }
        if (scopes.length === 0) {
            setFormError(t('apiAccess.error.scopesRequired'));
            return;
        }
        setCreating(true);
        setFormError('');
        try {
            const result = await createApiToken({ name: name.trim(), scopes, expiresInDays: days, orgId });
            setCreateOpen(false);
            setCreated({ token: result, secret: result.secret });
            await refresh();
        } catch (err) {
            const key = err.status === 409 ? 'apiAccess.error.limit'
                : err.status === 403 ? 'apiAccess.error.workspace'
                : err.status === 400 ? 'apiAccess.error.invalid'
                : 'apiAccess.error.createFailed';
            setFormError(t(key));
        } finally {
            setCreating(false);
        }
    };

    const confirmRevoke = async () => {
        if (!revokeTarget) return;
        setRevoking(true);
        try {
            await revokeApiToken(revokeTarget.id);
            setNotice({ type: 'success', key: 'apiAccess.revoked' });
            await refresh();
        } catch {
            setNotice({ type: 'error', key: 'apiAccess.revokeFailed' });
        } finally {
            setRevoking(false);
            setRevokeTarget(null);
        }
    };

    const confirmDisconnect = async () => {
        if (!disconnectTarget) return;
        setDisconnecting(true);
        try {
            await revokeApiToken(disconnectTarget.id);
            setNotice({ type: 'success', key: 'apiAccess.disconnected' });
            await refresh();
        } catch {
            setNotice({ type: 'error', key: 'apiAccess.revokeFailed' });
        } finally {
            setDisconnecting(false);
            setDisconnectTarget(null);
        }
    };

    const presetOptions = PRESET_ORDER.map((p) => ({ value: p, label: t(`apiAccess.preset.${p}`) }));
    const expiryOptions = EXPIRY_CHOICES.map((d) => ({ value: d, label: t('apiAccess.expiryDays', { count: d }) }));
    const workspaceOptions = workspaces.map((w) => ({ value: w.id, label: w.name }));

    const createForm = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', textAlign: 'left' }}>
            <div>
                <div style={fieldLabelStyle}>{t('apiAccess.name')}</div>
                <input
                    style={inputStyle}
                    value={name}
                    maxLength={60}
                    placeholder={t('apiAccess.namePlaceholder')}
                    onChange={(e) => setName(e.target.value)}
                />
            </div>
            <div>
                <div style={fieldLabelStyle}>{t('apiAccess.access')}</div>
                <CustomDropdown value={preset} onChange={choosePreset} options={presetOptions} />
            </div>
            <div>
                <div style={fieldLabelStyle}>{t('apiAccess.scopes')}</div>
                <MultiSelectDropdown
                    options={scopeOptions}
                    value={scopes}
                    placeholder={t('apiAccess.scopesPlaceholder')}
                    onChange={(next) => { setScopes(next); setPreset('custom'); }}
                />
                {hasDestructive && (
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', marginTop: '8px', fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: '#B45309' }}>
                        <TriangleAlert size={13} style={{ flexShrink: 0, marginTop: '1px' }} />
                        {t('apiAccess.destructiveWarning')}
                    </div>
                )}
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{ flex: 1 }}>
                    <div style={fieldLabelStyle}>{t('apiAccess.workspace')}</div>
                    <CustomDropdown value={orgId} onChange={setOrgId} options={workspaceOptions} />
                </div>
                <div style={{ flex: 1 }}>
                    <div style={fieldLabelStyle}>{t('apiAccess.expiry')}</div>
                    <CustomDropdown value={days} onChange={setDays} options={expiryOptions} />
                </div>
            </div>
            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, lineHeight: 1.5 }}>
                {t('apiAccess.workspaceNote')}
            </div>
            {formError && (
                <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', padding: '8px 12px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12px' }}>
                    {formError}
                </div>
            )}
        </div>
    );

    const secretView = created && <TokenReveal token={created.token} secret={created.secret} />;

    return (
        <div>
            {notice && (
                <MessageBox
                    visible
                    mode="toast"
                    type={notice.type}
                    position="top-right"
                    message={t(notice.key)}
                    onClose={() => setNotice(null)}
                />
            )}

            {loadFailed && (
                <div style={{ padding: '16px 24px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: '#B91C1C' }}>
                    {t('apiAccess.loadFailed')}
                </div>
            )}

            {!loadFailed && tokens.length === 0 && (
                <div style={{ padding: '16px 24px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle }}>
                    {t('apiAccess.empty')}
                </div>
            )}

            {tokens.map((token) => (
                <div
                    key={token.id}
                    style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 24px', borderBottom: `1px solid ${brand.border}` }}
                >
                    <div style={{
                        width: '34px', height: '34px', borderRadius: '9px', flexShrink: 0,
                        background: dashboard.searchBg, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                        <KeyRound className="h-4 w-4" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13.5px', color: dashboard.sectionTitle }}>
                                {token.name}
                            </span>
                            {token.expired && (
                                <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', fontWeight: 600, color: '#B91C1C', background: '#FEF2F2', borderRadius: '999px', padding: '2px 8px' }}>
                                    {t('apiAccess.expired')}
                                </span>
                            )}
                        </div>
                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                            {token.prefix}… · {token.orgName} · {token.scopes.map(scopeLabel).join(', ')}
                        </div>
                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                            {token.lastUsedAt
                                ? t('apiAccess.lastUsed', { date: formatDate(token.lastUsedAt) })
                                : t('apiAccess.neverUsed')}
                            {' · '}
                            {t('apiAccess.expires', { date: formatDate(token.expiresAt) })}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setRevokeTarget(token)}
                        title={t('apiAccess.revoke')}
                        aria-label={t('apiAccess.revoke')}
                        style={{ background: 'transparent', border: `1px solid ${brand.border}`, borderRadius: '9px', padding: '7px', cursor: 'pointer', display: 'flex' }}
                    >
                        <Trash2 size={14} color="#B91C1C" />
                    </button>
                </div>
            ))}

            <div style={{ padding: '16px 24px' }}>
                <button
                    type="button"
                    onClick={openCreate}
                    disabled={catalogue.length === 0}
                    style={{
                        display: 'flex', alignItems: 'center', gap: '6px',
                        fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px',
                        color: '#fff', background: brand.primary, border: 'none', borderRadius: '9px',
                        padding: '8px 14px', cursor: catalogue.length === 0 ? 'not-allowed' : 'pointer',
                        opacity: catalogue.length === 0 ? 0.6 : 1,
                    }}
                >
                    <Plus size={14} />
                    {t('apiAccess.create')}
                </button>
            </div>

            <div style={{ borderTop: `1px solid ${brand.border}`, padding: '16px 24px 4px' }}>
                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '13.5px', color: dashboard.sectionTitle }}>
                    {t('apiAccess.connectedApps')}
                </div>
                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                    {t('apiAccess.connectedAppsHint')}
                </div>
            </div>
            {!loadFailed && apps.length === 0 && (
                <div style={{ padding: '10px 24px 16px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle }}>
                    {t('apiAccess.connectedEmpty')}
                </div>
            )}
            {apps.map((app) => (
                <div
                    key={app.id}
                    style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 24px', borderBottom: `1px solid ${brand.border}` }}
                >
                    <AppLogo clientId={app.clientId} hosts={app.redirectHosts} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13.5px', color: dashboard.sectionTitle }}>
                            {app.name}
                        </span>
                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                            {app.orgName} · {app.scopes.map(scopeLabel).join(', ')}
                        </div>
                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle, marginTop: '2px' }}>
                            {t('apiAccess.connectedSince', { date: formatDate(app.createdAt) })}
                            {' · '}
                            {app.lastUsedAt
                                ? t('apiAccess.lastUsed', { date: formatDate(app.lastUsedAt) })
                                : t('apiAccess.neverUsed')}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setDisconnectTarget(app)}
                        title={t('apiAccess.disconnect')}
                        aria-label={t('apiAccess.disconnect')}
                        style={{ background: 'transparent', border: `1px solid ${brand.border}`, borderRadius: '9px', padding: '7px', cursor: 'pointer', display: 'flex' }}
                    >
                        <Trash2 size={14} color="#B91C1C" />
                    </button>
                </div>
            ))}

            <ConfirmDialog
                visible={!!disconnectTarget}
                variant="warning"
                title={t('apiAccess.disconnectConfirmTitle', { name: disconnectTarget?.name })}
                message={t('apiAccess.disconnectConfirmMessage')}
                saving={disconnecting}
                onBackdropClick={() => !disconnecting && setDisconnectTarget(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setDisconnectTarget(null) },
                    { label: t('apiAccess.disconnect'), variant: 'danger', onClick: confirmDisconnect },
                ]}
            />

            <ConfirmDialog
                visible={createOpen}
                variant="default"
                title={t('apiAccess.createTitle')}
                message={createForm}
                saving={creating}
                onBackdropClick={() => !creating && setCreateOpen(false)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setCreateOpen(false) },
                    { label: t('apiAccess.createButton'), variant: 'primary', onClick: submitCreate },
                ]}
            />

            <ConfirmDialog
                visible={!!created}
                variant="success"
                width={560}
                title={t('apiAccess.createdTitle')}
                message={secretView}
                actions={[
                    { label: t('apiAccess.done'), variant: 'primary', onClick: () => setCreated(null) },
                ]}
            />

            <ConfirmDialog
                visible={!!revokeTarget}
                variant="warning"
                title={t('apiAccess.revokeConfirmTitle', { name: revokeTarget?.name })}
                message={t('apiAccess.revokeConfirmMessage')}
                saving={revoking}
                onBackdropClick={() => !revoking && setRevokeTarget(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setRevokeTarget(null) },
                    { label: t('apiAccess.revoke'), variant: 'danger', onClick: confirmRevoke },
                ]}
            />
        </div>
    );
}
