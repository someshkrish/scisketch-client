import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, EyeOff, TriangleAlert, Terminal, KeyRound } from 'lucide-react';
import { brand, dashboard, feedback } from '@/theme/colors';
import { useI18n } from '@/features/i18n';

/** Copies text, falling back to a hidden textarea where the async clipboard API is unavailable (plain http, older browsers). */
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch {
            return false;
        }
    }
}

/** `sk_sci_••••••••••••••••••••••••k9X2` -- enough to recognise the token without showing it to a shoulder-surfer. */
function mask(secret) {
    return `${secret.slice(0, 7)}${'•'.repeat(14)}${secret.slice(-4)}`;
}

function CopyButton({ copied, failed, onClick, label, copiedLabel, failedLabel, variant = 'primary' }) {
    const primary = variant === 'primary';
    return (
        <button
            type="button"
            onClick={onClick}
            style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flexShrink: 0,
                fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px', whiteSpace: 'nowrap',
                color: primary || failed || copied ? '#fff' : brand.primary,
                background: failed ? feedback.error.border : copied ? feedback.success.accent : primary ? brand.primary : 'rgba(255,255,255,0.92)',
                border: 'none', borderRadius: primary ? 0 : '8px',
                padding: primary ? '0 18px' : '6px 10px',
                cursor: 'pointer', transition: 'background 150ms',
            }}
        >
            {failed ? <TriangleAlert size={14} /> : copied ? <Check size={14} /> : <Copy size={14} />}
            {failed ? failedLabel : copied ? copiedLabel : label}
        </button>
    );
}

function Chip({ children }) {
    return (
        <span style={{
            fontFamily: 'Inter, sans-serif', fontSize: '11.5px', fontWeight: 500, color: dashboard.sidebarInactiveText,
            background: dashboard.searchBg, borderRadius: '999px', padding: '3px 10px', whiteSpace: 'nowrap',
        }}>
            {children}
        </span>
    );
}

/**
 * Body of the "your token is ready" dialog. Shown once, right after creation: the token (masked until revealed,
 * one-click copy), a warning that it can't be shown again, and the ready-to-paste command that connects Claude Code
 * to this server -- the next thing everyone needs. The secret only ever lives in this component's props.
 */
export default function TokenReveal({ token, secret }) {
    const { t } = useI18n();
    const [revealed, setRevealed] = useState(false);
    const [copied, setCopied] = useState(null); // 'token' | 'command' | null
    const [failed, setFailed] = useState(null); // which copy the browser refused
    const timer = useRef(null);

    useEffect(() => () => clearTimeout(timer.current), []);

    const mcpUrl = `${window.location.origin}/api/mcp`;
    const command = (tokenText) => `claude mcp add --transport http scisketch ${mcpUrl} --header "Authorization: Bearer ${tokenText}"`;

    const doCopy = async (which, text) => {
        const ok = await copyText(text);
        // Clipboard blocked: reveal the text (selectable in one click) so the user can copy it by hand instead.
        if (!ok) setRevealed(true);
        setCopied(ok ? which : null);
        setFailed(ok ? null : which);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => { setCopied(null); setFailed(null); }, ok ? 2200 : 4500);
    };

    const expires = token?.expiresAt ? new Date(token.expiresAt).toLocaleDateString() : '';
    const sectionLabel = {
        fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '12px', letterSpacing: '0.02em',
        color: dashboard.sectionTitle, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px',
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', textAlign: 'left' }}>
            {/* What was created */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '14px', color: dashboard.sectionTitle, marginRight: '4px' }}>
                    {token?.name}
                </span>
                {token?.orgName && <Chip>{token.orgName}</Chip>}
                {expires && <Chip>{t('apiAccess.expires', { date: expires })}</Chip>}
                {token?.scopes && <Chip>{t('apiAccess.reveal.permissions', { count: token.scopes.length })}</Chip>}
            </div>

            {/* The token */}
            <div>
                <div style={sectionLabel}><KeyRound size={13} />{t('apiAccess.reveal.yourToken')}</div>
                <div style={{
                    display: 'flex', alignItems: 'stretch', border: `1px solid ${brand.border}`, borderRadius: '12px',
                    overflow: 'hidden', background: dashboard.searchBg,
                }}>
                    <code style={{
                        flex: 1, minWidth: 0, padding: '13px 14px', fontSize: '13px', color: brand.primary,
                        whiteSpace: 'nowrap', overflowX: 'auto', userSelect: revealed ? 'all' : 'none',
                    }}>
                        {revealed ? secret : mask(secret)}
                    </code>
                    <button
                        type="button"
                        onClick={() => setRevealed((v) => !v)}
                        title={revealed ? t('apiAccess.reveal.hide') : t('apiAccess.reveal.show')}
                        aria-label={revealed ? t('apiAccess.reveal.hide') : t('apiAccess.reveal.show')}
                        style={{
                            background: 'transparent', border: 'none', borderLeft: `1px solid ${brand.border}`,
                            padding: '0 13px', cursor: 'pointer', display: 'flex', alignItems: 'center', color: dashboard.sidebarInactiveText,
                        }}
                    >
                        {revealed ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <CopyButton
                        copied={copied === 'token'}
                        failed={failed === 'token'}
                        onClick={() => doCopy('token', secret)}
                        label={t('apiAccess.copy')}
                        copiedLabel={t('apiAccess.copied')}
                        failedLabel={t('apiAccess.reveal.copyFailed')}
                    />
                </div>
            </div>

            {/* One-time warning */}
            <div style={{
                display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '12px 14px', borderRadius: '12px',
                background: feedback.warning.bg, border: `1px solid ${feedback.warning.border}33`,
                fontFamily: 'Inter, sans-serif', fontSize: '12.5px', lineHeight: 1.55, color: feedback.warning.text,
            }}>
                <TriangleAlert size={16} style={{ flexShrink: 0, marginTop: '1px', color: feedback.warning.accent }} />
                <span>{t('apiAccess.reveal.warning')}</span>
            </div>

            {/* Next step */}
            <div>
                <div style={sectionLabel}><Terminal size={13} />{t('apiAccess.reveal.connectTitle')}</div>
                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, lineHeight: 1.5, marginBottom: '8px' }}>
                    {t('apiAccess.reveal.connectHint')}
                </div>
                <div style={{ background: brand.primary, borderRadius: '12px', overflow: 'hidden' }}>
                    <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '7px 8px 7px 16px', borderBottom: '1px solid rgba(255,255,255,0.12)',
                    }}>
                        <Terminal size={14} color="rgba(232,245,233,0.7)" />
                        <CopyButton
                            variant="ghost"
                            copied={copied === 'command'}
                            failed={failed === 'command'}
                            onClick={() => doCopy('command', command(secret))}
                            label={t('apiAccess.reveal.copyCommand')}
                            copiedLabel={t('apiAccess.copied')}
                            failedLabel={t('apiAccess.reveal.copyFailed')}
                        />
                    </div>
                    <pre style={{
                        margin: 0, padding: '12px 16px 14px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '12px',
                        lineHeight: 1.65, color: '#E8F5E9', whiteSpace: 'pre-wrap', wordBreak: 'break-all',
                    }}>
                        {command(revealed ? secret : mask(secret))}
                    </pre>
                </div>
            </div>
        </div>
    );
}
