import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { brand } from '@/theme/colors';
import { useI18n } from '@/features/i18n';
import { useAuth } from '@/features/auth';
import { CustomDropdown } from '@/components/ui';
import CheckRow from '@/components/ui/CheckRow';
import AppLogo from './AppLogo';
import { getAuthorizeInfo, submitAuthorizeDecision } from '@/services';

const OAUTH_PARAMS = [
    'client_id', 'redirect_uri', 'scope', 'response_type',
    'code_challenge', 'code_challenge_method', 'state', 'resource',
];

const KNOWN_ERRORS = new Set([
    'invalid_request', 'invalid_scope', 'invalid_target', 'unsupported_response_type',
    'access_denied', 'slow_down',
]);

/** The server builds `redirectTo` from an address the app registered; still, only ever follow http(s). */
function followRedirect(url) {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
        window.location.assign(url);
        return true;
    }
    return false;
}

const bodyText = { fontFamily: 'Inter, sans-serif', fontSize: '13px', color: '#4b5a52', lineHeight: 1.5 };
const smallLabel = {
    fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12px', color: '#4b5a52', marginBottom: '6px',
};

/**
 * The OAuth "authorization endpoint": where an app (the browser extension, claude.ai, ChatGPT,
 * Claude Code...) sends a user to ask permission. Reached through ProtectedAppLayout, so a signed-out
 * user logs in first and lands back here with the same query string. Reads the app's request,
 * shows who is asking and for what, then returns the user to the app with a one-time code.
 */
export default function OAuthConsentPage() {
    const { t } = useI18n();
    const { profile, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [search] = useSearchParams();

    const params = useMemo(() => {
        const out = {};
        OAUTH_PARAMS.forEach((k) => { if (search.get(k) != null) out[k] = search.get(k); });
        return out;
    }, [search]);

    const [phase, setPhase] = useState('loading'); // loading | ready | submitting | redirecting | error
    const [info, setInfo] = useState(null);
    const [error, setError] = useState(null);       // { code, redirectTo }
    const [chosen, setChosen] = useState([]);
    const [orgId, setOrgId] = useState('');
    const [formError, setFormError] = useState('');

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const data = await getAuthorizeInfo(params);
                if (cancelled) return;
                setInfo(data);
                setChosen(data.scopes.map((s) => s.scope));
                const active = data.workspaces.find((w) => w.active) || data.workspaces[0];
                setOrgId(active ? active.id : '');
                setPhase('ready');
            } catch (err) {
                if (cancelled) return;
                setError({ code: err.code || 'generic', redirectTo: err.redirectTo || null });
                setPhase('error');
            }
        })();
        return () => { cancelled = true; };
    }, [params]);

    const decide = async (decision) => {
        if (decision === 'allow' && chosen.length === 0) {
            setFormError(t('oauth.pickOne'));
            return;
        }
        setFormError('');
        setPhase('submitting');
        try {
            const { redirectTo } = await submitAuthorizeDecision({
                params, decision, scopes: decision === 'allow' ? chosen : [], orgId,
            });
            setPhase('redirecting');
            if (!followRedirect(redirectTo)) {
                setError({ code: 'generic', redirectTo: null });
                setPhase('error');
            }
        } catch (err) {
            setError({ code: err.code || 'generic', redirectTo: err.redirectTo || null });
            setPhase('error');
        }
    };

    const switchAccount = async () => {
        await logout();
        navigate('/login', { replace: true, state: { from: location } });
    };

    const toggleScope = (scope, on) => {
        setChosen((prev) => (on ? [...prev, scope] : prev.filter((s) => s !== scope)));
    };

    const appName = info?.client?.name || '';
    const host = info?.client?.redirectHost || '';
    const workspaceOptions = (info?.workspaces || []).map((w) => ({ value: w.id, label: w.name }));

    let content;
    if (phase === 'loading') {
        content = <Centered icon={<Loader2 className="w-5 h-5 animate-spin" style={{ color: brand.primary }} />} text={t('oauth.loading')} />;
    } else if (phase === 'redirecting') {
        content = <Centered icon={<Loader2 className="w-5 h-5 animate-spin" style={{ color: brand.primary }} />} text={t('oauth.redirecting', { host })} />;
    } else if (phase === 'error') {
        const key = KNOWN_ERRORS.has(error.code) ? error.code : 'generic';
        content = (
            <div>
                <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: '19px', color: brand.primary, margin: '0 0 8px' }}>
                    {t('oauth.error.title')}
                </h1>
                <p style={bodyText}>{t(`oauth.error.${key}`)}</p>
                {error.redirectTo && (
                    <button type="button" onClick={() => followRedirect(error.redirectTo)} style={primaryButton}>
                        {t('oauth.error.returnToApp')}
                    </button>
                )}
            </div>
        );
    } else {
        const busy = phase === 'submitting';
        content = (
            <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '0 0 8px' }}>
                    <AppLogo clientId={params.client_id} hosts={[host]} size={44} />
                    <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: '19px', color: brand.primary, margin: 0 }}>
                        {t('oauth.title', { app: appName })}
                    </h1>
                </div>
                <p style={{ ...bodyText, margin: '0 0 14px' }}>{t('oauth.subtitle', { app: appName })}</p>

                {info.client.verified ? (
                    <Notice tone="good" icon={<ShieldCheck size={15} />} text={t('oauth.verifiedBadge')} />
                ) : (
                    <Notice tone="warn" icon={<ShieldAlert size={15} />} title={t('oauth.unverifiedTitle')} text={t('oauth.unverifiedBody')} />
                )}

                <div style={{ ...smallLabel, marginTop: '16px' }}>{t('oauth.permissions')}</div>
                <div>
                    {info.scopes.map((s) => (
                        <CheckRow
                            key={s.scope}
                            checked={chosen.includes(s.scope)}
                            disabled={busy}
                            onChange={(on) => toggleScope(s.scope, on)}
                            label={t(`apiAccess.scope.${s.scope}`)}
                        />
                    ))}
                </div>
                <p style={{ ...bodyText, fontSize: '11.5px', margin: '6px 0 14px' }}>{t('oauth.noDelete')}</p>

                {workspaceOptions.length > 1 && (
                    <div style={{ marginBottom: '14px' }}>
                        <div style={smallLabel}>{t('oauth.workspace')}</div>
                        <CustomDropdown value={orgId} onChange={setOrgId} options={workspaceOptions} />
                    </div>
                )}
                {workspaceOptions.length >= 1 && (
                    <p style={{ ...bodyText, fontSize: '11.5px', margin: '0 0 14px' }}>
                        {workspaceOptions.length === 1 ? `${workspaceOptions[0].label} · ` : ''}{t('oauth.workspaceNote')}
                    </p>
                )}

                <p style={{ ...bodyText, fontSize: '11.5px', margin: '0 0 14px' }}>
                    {t('oauth.willSendTo', { host })} {t('oauth.revokeHint')}
                </p>

                {formError && (
                    <div role="alert" style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', padding: '8px 12px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12px', marginBottom: '12px' }}>
                        {formError}
                    </div>
                )}

                <div style={{ display: 'flex', gap: '10px' }}>
                    <button type="button" disabled={busy} onClick={() => decide('deny')} style={secondaryButton}>
                        {t('oauth.deny')}
                    </button>
                    <button type="button" disabled={busy || !orgId} onClick={() => decide('allow')} style={{ ...primaryButton, flex: 1, marginTop: 0, opacity: busy || !orgId ? 0.6 : 1 }}>
                        {busy ? t('oauth.working') : t('oauth.allow')}
                    </button>
                </div>

                <div style={{ ...bodyText, fontSize: '11.5px', marginTop: '16px', display: 'flex', flexWrap: 'wrap', gap: '4px 8px' }}>
                    <span>{t('oauth.signedInAs', { email: profile?.email || '' })}</span>
                    <button type="button" onClick={switchAccount} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: brand.accent, fontSize: '11.5px', textDecoration: 'underline' }}>
                        {t('oauth.switchAccount')}
                    </button>
                </div>
            </div>
        );
    }

    return (
        // The app's root is overflow:hidden (the editors fill the window), so this page scrolls itself:
        // the outer layer is the scroll container, the inner one centres a short card and lets a tall one grow.
        <div
            className="fixed inset-0 overflow-y-auto"
            style={{ background: 'linear-gradient(135deg, #F2F6F3 0%, #D9E7E0 42%, #EDF2E8 100%)' }}
        >
          <div className="flex min-h-full items-center justify-center px-6 py-8 md:px-10 lg:px-16">
            <section className="w-full max-w-md mx-auto">
                <div className="rounded-[28px] border border-black/5 bg-white p-9 shadow-[0_18px_60px_rgba(0,0,0,0.08)]">
                    <div className="flex items-center gap-2 mb-7">
                        <img src="/logo-mark.png" alt="" width="30" height="30" style={{ display: 'block', objectFit: 'contain' }} />
                        <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: '17px', color: '#181d1a' }}>
                            SciSketch
                        </span>
                    </div>
                    {content}
                </div>
            </section>
          </div>
        </div>
    );
}

function Centered({ icon, text }) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 0' }}>
            {icon}
            <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '13.5px', fontWeight: 500, color: brand.primary }}>{text}</span>
        </div>
    );
}

function Notice({ tone, icon, title, text }) {
    const good = tone === 'good';
    return (
        <div
            style={{
                display: 'flex', gap: '8px', alignItems: 'flex-start', borderRadius: '10px', padding: '9px 12px',
                background: good ? '#E8F5E9' : '#FFF7E6', border: `1px solid ${good ? '#BFDCCB' : '#F5D9A6'}`,
                color: good ? brand.primary : '#92400E', fontFamily: 'Inter, sans-serif', fontSize: '12px', lineHeight: 1.45,
            }}
        >
            <span style={{ marginTop: '1px', flexShrink: 0 }}>{icon}</span>
            <span>
                {title && <strong style={{ display: 'block', fontWeight: 600 }}>{title}</strong>}
                {text}
            </span>
        </div>
    );
}

const primaryButton = {
    fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '13.5px', color: '#fff', background: brand.primary,
    border: 'none', borderRadius: '10px', padding: '11px 18px', cursor: 'pointer', marginTop: '14px',
};

const secondaryButton = {
    fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13.5px', color: brand.primary, background: '#fff',
    border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '11px 18px', cursor: 'pointer',
};
