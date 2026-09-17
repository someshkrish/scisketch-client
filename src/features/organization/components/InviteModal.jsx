import { useEffect, useState } from 'react';
import { X, Copy, Check } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import {
    getInviteCodeStatus,
    getOrganizationPlan,
    generateInviteCode,
    revokeInviteCode,
} from '@/services';
import { useI18n } from '@/features/i18n';

/**
 * Invite-people modal, opened from MembersList's "Invite" button in OrganizationSettingsPage.
 *
 * getInviteCodeStatus() (called on open, and again after a revoke) returns a live code's actual
 * digits (decoded from the server's base64 `codeBase64`, see organizationsApi.js), so reopening
 * this modal after a close or a page reload still shows the real code, not a placeholder --
 * `status.code` covers that case, `generatedCode` covers the "just generated it this click"
 * case; either one renders the code panel. The `•••••• (already shared...)` fallback below only
 * shows if somehow neither is available (e.g. a request in flight).
 */
export default function InviteModal({ orgId, orgName, onClose }) {
    const { t } = useI18n();
    const [status, setStatus] = useState(null); // { active, allocation, redeemed, expiresAt }
    const [plan, setPlan] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);

    const [allocationInput, setAllocationInput] = useState(1);
    const [generatedCode, setGeneratedCode] = useState(null); // raw digits, this session only
    const [generating, setGenerating] = useState(false);
    const [genError, setGenError] = useState(null);
    const [revoking, setRevoking] = useState(false);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setLoadError(null);
        Promise.all([getInviteCodeStatus(orgId), getOrganizationPlan(orgId)])
            .then(([statusData, planData]) => {
                if (cancelled) return;
                setStatus(statusData);
                setPlan(planData);
                // Default the allocation field to something sane and in-range.
                const available = Math.max(0, (planData?.seatsTotal ?? 0) - (planData?.seatsUsed ?? 0));
                setAllocationInput(Math.max(available, 1));
            })
            .catch((err) => {
                if (!cancelled) setLoadError(err.message);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, [orgId]);

    // Seats free to offer in the allocation form -- regenerating a code frees its own old
    // reservation first, so seatsUsed alone (not seatsUsed + seatsReserved) is the right cap
    // per the backend contract. The server is still the real source of truth for validation.
    const availableForAllocation = plan ? Math.max(0, plan.seatsTotal - plan.seatsUsed) : null;

    const handleGenerate = async () => {
        setGenError(null);
        setGenerating(true);
        try {
            const result = await generateInviteCode(orgId, Number(allocationInput));
            setGeneratedCode(result.code);
            setStatus({
                active: true,
                allocation: result.allocation,
                redeemed: 0,
                expiresAt: result.expiresAt,
            });
            setCopied(false);
        } catch (err) {
            setGenError(err.message);
        } finally {
            setGenerating(false);
        }
    };

    const handleRevoke = async () => {
        if (!window.confirm(t('invite.confirmRevoke'))) return;
        setRevoking(true);
        try {
            await revokeInviteCode(orgId);
            setStatus({ active: false, allocation: null, redeemed: null, expiresAt: null });
            setGeneratedCode(null);
        } catch (err) {
            setGenError(err.message);
        } finally {
            setRevoking(false);
        }
    };

    const handleCopy = async () => {
        const code = generatedCode || status?.code;
        if (!code) return;
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch {
            // Clipboard API unavailable/denied — the code is still selectable/visible on screen.
        }
    };

    const expiresLabel = (iso) => {
        if (!iso) return null;
        const ms = new Date(iso).getTime() - Date.now();
        if (Number.isNaN(ms) || ms <= 0) return t('invite.expired');
        const hours = Math.floor(ms / 3_600_000);
        const mins = Math.floor((ms % 3_600_000) / 60_000);
        return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    };

    const hasActiveCode = status?.active === true;

    return (
        <div
            onClick={onClose}
            style={{
                position: 'fixed', inset: 0, background: 'rgba(20,26,22,0.45)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: '480px', maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 64px)', overflowY: 'auto',
                    background: '#FFFFFF', borderRadius: '20px',
                    boxShadow: '0 24px 48px -8px rgba(24,29,26,0.28)', padding: '32px', position: 'relative',
                }}
            >
                <button
                    onClick={onClose}
                    aria-label={t('invite.close')}
                    style={{
                        position: 'absolute', top: '24px', right: '24px', background: 'none', border: 'none',
                        cursor: 'pointer', padding: 0, display: 'flex',
                    }}
                >
                    <X size={18} color={dashboard.sectionSubtitle} />
                </button>

                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '18px', color: brand.primary, marginBottom: '8px', paddingRight: '24px' }}>
                    {t('invite.inviteToOrg', { org: orgName })}
                </div>
                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle, lineHeight: 1.55, marginBottom: '20px' }}>
                    {t('invite.shareDescription')}
                </div>

                {loading ? (
                    <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle, padding: '12px 0' }}>{t('common.loadingEllipsis')}</div>
                ) : loadError ? (
                    <div style={{ padding: '10px 14px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', marginBottom: '8px' }}>
                        {loadError}
                    </div>
                ) : (
                    <>
                        {hasActiveCode && (
                            <div style={{ background: brand.secondary, borderRadius: '12px', padding: '16px', marginBottom: '24px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        {(generatedCode || status.code) ? (
                                            <>
                                                <span style={{ fontFamily: "'Courier New', monospace", fontWeight: 700, fontSize: '26px', letterSpacing: '4px', color: brand.primary }}>
                                                    {generatedCode || status.code}
                                                </span>
                                                <button
                                                    onClick={handleCopy}
                                                    title={t('invite.copyCode')}
                                                    style={{
                                                        width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '8px', cursor: 'pointer',
                                                    }}
                                                >
                                                    {copied ? <Check size={14} color={brand.accent} /> : <Copy size={14} color={brand.primary} />}
                                                </button>
                                            </>
                                        ) : (
                                            <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '14px', color: dashboard.sectionSubtitle, fontStyle: 'italic' }}>
                                                {t('invite.alreadyShared')}
                                            </span>
                                        )}
                                    </div>
                                    <span
                                        onClick={revoking ? undefined : handleRevoke}
                                        style={{
                                            fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12px',
                                            color: '#BA1A1A', cursor: revoking ? 'wait' : 'pointer', opacity: revoking ? 0.6 : 1,
                                        }}
                                    >
                                        {revoking ? t('invite.revoking') : t('invite.revokeCode')}
                                    </span>
                                </div>
                                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle, marginTop: '8px' }}>
                                    {status.expiresAt && t('invite.expiresIn', { time: expiresLabel(status.expiresAt) })}
                                    {t('invite.seatsClaimed', { redeemed: status.redeemed ?? 0, allocation: status.allocation ?? '?' })}
                                </div>
                            </div>
                        )}

                        {genError && (
                            <div style={{ padding: '10px 14px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', marginBottom: '16px' }}>
                                {genError}
                            </div>
                        )}

                        {hasActiveCode && (
                            <div style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12px', color: brand.primary, marginBottom: '12px' }}>
                                {t('invite.generateNewCode')}
                            </div>
                        )}

                        <div style={{ marginBottom: '24px' }}>
                            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '6px' }}>
                                <span style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', letterSpacing: '0.04em', textTransform: 'uppercase', color: dashboard.placeholderText }}>
                                    {t('invite.allocation')}
                                </span>
                                <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: dashboard.placeholderText }}>
                                    {availableForAllocation != null ? t('invite.seatsAvailable', { count: availableForAllocation }) : ''}
                                </span>
                            </div>
                            <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                background: dashboard.searchBg, border: `1px solid ${brand.border}`, borderRadius: '10px', padding: '4px 14px',
                            }}>
                                <input
                                    type="number"
                                    min={1}
                                    max={Math.max(availableForAllocation ?? 1, 1)}
                                    value={allocationInput}
                                    onChange={(e) => setAllocationInput(e.target.value)}
                                    style={{
                                        border: 'none', background: 'none', outline: 'none', width: '100%',
                                        fontFamily: 'Inter, sans-serif', fontSize: '14px', color: brand.primary, padding: '7px 0',
                                    }}
                                />
                            </div>
                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: dashboard.placeholderText, marginTop: '6px' }}>
                                {hasActiveCode
                                    ? t('invite.replaceCodeNote')
                                    : t('invite.allocationNote')}
                            </div>
                        </div>

                        <button
                            onClick={handleGenerate}
                            disabled={generating || (availableForAllocation != null && availableForAllocation < 1)}
                            style={{
                                width: '100%',
                                background: hasActiveCode ? '#fff' : brand.primary,
                                color: hasActiveCode ? brand.primary : '#fff',
                                border: hasActiveCode ? `1.5px solid ${brand.border}` : 'none',
                                borderRadius: '10px', padding: hasActiveCode ? '12px 0' : '13px 0',
                                fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '14px',
                                cursor: generating ? 'wait' : 'pointer',
                                opacity: generating ? 0.7 : 1,
                            }}
                        >
                            {generating ? t('invite.generating') : hasActiveCode ? t('invite.generateNewCode') : t('invite.generateCode')}
                        </button>

                        {availableForAllocation != null && availableForAllocation < 1 && (
                            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: '#B91C1C', marginTop: '10px', textAlign: 'center' }}>
                                {t('invite.noSeatsAvailable')}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
