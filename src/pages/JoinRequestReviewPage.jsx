import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, X as XIcon, Clock } from 'lucide-react';
import { brand, dashboard } from '@/theme/colors';
import { getJoinRequest, decideJoinRequest } from '@/services';
import { useI18n } from '@/features/i18n';

// Same initials helper as OrganizationSettingsPage.jsx / WorkspacePickerPage.jsx — kept local
// rather than shared since it's a two-line pure function, not shared state or logic.
function initialsOf(name) {
    const words = (name || '?').trim().split(/\s+/);
    return words.length > 1
        ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
        : words[0].slice(0, 2).toUpperCase();
}

function formatSubmittedAt(iso, t) {
    if (!iso) return '';
    const ms = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(ms)) return '';
    const mins = Math.floor(ms / 60_000);
    if (mins < 1) return t('notification.justNow');
    if (mins < 60) return t('joinRequest.minutesAgo', { count: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('joinRequest.hoursAgo', { count: hours });
    const days = Math.floor(hours / 24);
    return t('joinRequest.daysAgo', { count: days });
}

function ResolvedState({ icon, iconBg, title, subtitle, onBack }) {
    const { t } = useI18n();
    return (
        <div style={{
            background: '#fff', borderRadius: '20px', boxShadow: '0 8px 24px rgba(24,29,26,0.10)',
            padding: '56px 40px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
        }}>
            <div style={{ width: '72px', height: '72px', borderRadius: '50%', background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {icon}
            </div>
            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '20px', color: brand.primary, marginTop: '22px' }}>
                {title}
            </div>
            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle, marginTop: '6px', maxWidth: '360px', lineHeight: 1.5 }}>
                {subtitle}
            </div>
            <button
                onClick={onBack}
                style={{
                    marginTop: '28px', background: brand.primary, color: '#fff', border: 'none', borderRadius: '10px',
                    padding: '12px 28px', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '14px', cursor: 'pointer',
                }}
            >
                {t('joinRequest.backToMembers')}
            </button>
        </div>
    );
}

export default function JoinRequestReviewPage() {
    const { orgId, requestId } = useParams();
    const navigate = useNavigate();
    const { t } = useI18n();

    const [request, setRequest] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [deciding, setDeciding] = useState(false);
    const [decideError, setDecideError] = useState(null);
    // Set only when a PATCH call itself comes back 409 — distinct from `request.status`
    // already being APPROVED/REJECTED on the initial load, which is just "resolved state".
    const [raceLost, setRaceLost] = useState(false);

    const load = () => {
        setLoading(true);
        setLoadError(null);
        getJoinRequest(orgId, requestId)
            .then(setRequest)
            .catch((err) => setLoadError(err))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orgId, requestId]);

    const handleDecision = async (decision) => {
        setDecideError(null);
        setDeciding(true);
        try {
            const updated = await decideJoinRequest(orgId, requestId, decision);
            setRequest(updated);
        } catch (err) {
            if (err.status === 409) {
                // Another admin already decided this one — refresh to show its real, current
                // state rather than a generic error toast.
                setRaceLost(true);
                load();
            } else {
                // 400 (seats ran out) or anything else — a plain inline error is enough here.
                setDecideError(err.message);
            }
        } finally {
            setDeciding(false);
        }
    };

    const backToNotifications = () => navigate(-1);
    const backToMembers = () => navigate('/dashboard/organization');

    let body;
    if (loading) {
        body = (
            <div style={{ textAlign: 'center', color: dashboard.sectionSubtitle, padding: '48px 0', fontFamily: 'Inter, sans-serif', fontSize: '13px' }}>
                {t('common.loadingEllipsis')}
            </div>
        );
    } else if (loadError) {
        body = (
            <ResolvedState
                icon={<Clock size={30} color="#B91C1C" strokeWidth={2.2} />}
                iconBg="#FEF2F2"
                title={t('joinRequest.couldNotLoad')}
                subtitle={loadError.status === 403
                    ? t('joinRequest.noPermission')
                    : loadError.message}
                onBack={backToMembers}
            />
        );
    } else if (request.status === 'PENDING') {
        body = (
            <div style={{
                background: '#fff', borderRadius: '20px', boxShadow: '0 8px 24px rgba(24,29,26,0.10)',
                padding: '48px 40px', display: 'flex', flexDirection: 'column', alignItems: 'center',
            }}>
                <div style={{
                    width: '96px', height: '96px', borderRadius: '50%',
                    background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                    <span style={{ fontFamily: 'Manrope, sans-serif', fontSize: '32px', fontWeight: 700, color: '#fff' }}>
                        {initialsOf(request.requestingUserName)}
                    </span>
                </div>

                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '20px', color: brand.primary, marginTop: '20px' }}>
                    {request.requestingUserName}
                </div>
                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle, marginTop: '4px' }}>
                    {request.requestingUserEmail}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle, marginTop: '14px' }}>
                    <Clock size={14} color={dashboard.sectionSubtitle} />
                    {t('joinRequest.requestedToJoin', { org: request.orgName, time: formatSubmittedAt(request.createdAt, t) })}
                </div>

                <div style={{ width: '100%', height: '1px', background: '#E3E9E3', margin: '28px 0' }} />

                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0' }}>
                        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: dashboard.placeholderText }}>{t('joinRequest.organization')}</span>
                        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '14px', fontWeight: 600, color: brand.primary }}>{request.orgName}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0' }}>
                        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: dashboard.placeholderText }}>{t('joinRequest.invitedVia')}</span>
                        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '14px', fontWeight: 600, color: brand.primary }}>{t('joinRequest.inviteCode')}</span>
                    </div>
                </div>

                {decideError && (
                    <div style={{ width: '100%', marginTop: '20px', padding: '10px 14px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12.5px' }}>
                        {decideError}
                    </div>
                )}

                <div style={{ width: '100%', height: '1px', background: '#E3E9E3', margin: '28px 0' }} />

                <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
                    <button
                        onClick={() => handleDecision('APPROVE')}
                        disabled={deciding}
                        style={{
                            flex: 1, background: brand.primary, color: '#fff', border: 'none', borderRadius: '10px',
                            padding: '13px 0', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '14px',
                            cursor: deciding ? 'wait' : 'pointer', opacity: deciding ? 0.7 : 1,
                        }}
                    >
                        {t('joinRequest.accept')}
                    </button>
                    <button
                        onClick={() => handleDecision('REJECT')}
                        disabled={deciding}
                        style={{
                            flex: 1, background: 'transparent', border: `1.5px solid ${brand.border}`, color: '#BA1A1A',
                            borderRadius: '10px', padding: '13px 0', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '14px',
                            cursor: deciding ? 'wait' : 'pointer', opacity: deciding ? 0.7 : 1,
                        }}
                    >
                        {t('joinRequest.reject')}
                    </button>
                </div>
            </div>
        );
    } else if (request.status === 'APPROVED') {
        body = (
            <ResolvedState
                icon={<Check size={34} color={brand.accent} strokeWidth={2.3} />}
                iconBg="#E8F5E9"
                title={raceLost
                    ? t('joinRequest.alreadyApproved', { name: request.requestingUserName })
                    : t('joinRequest.youApproved', { name: request.requestingUserName })}
                subtitle={t('joinRequest.nowMember', { name: request.requestingUserName, org: request.orgName })}
                onBack={backToMembers}
            />
        );
    } else {
        // REJECTED
        body = (
            <ResolvedState
                icon={<XIcon size={34} color="#BA1A1A" strokeWidth={2.3} />}
                iconBg="#FEF2F2"
                title={raceLost
                    ? t('joinRequest.alreadyRejected', { name: request.requestingUserName })
                    : t('joinRequest.youRejected', { name: request.requestingUserName })}
                subtitle={t('joinRequest.notAdded', { name: request.requestingUserName, org: request.orgName })}
                onBack={backToMembers}
            />
        );
    }

    return (
        <div style={{
            flex: 1,
            minHeight: 0,
            paddingBottom: '56px',
            boxSizing: 'border-box',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
        }}>
                <div style={{ width: '100%', maxWidth: '640px' }}>
                    <div
                        onClick={backToNotifications}
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontFamily: 'Inter, sans-serif', fontWeight: 500, fontSize: '13px', color: brand.accent, marginBottom: '24px', cursor: 'pointer', width: 'fit-content' }}
                    >
                        <ArrowLeft size={15} />
                        {t('joinRequest.backToNotifications')}
                    </div>
                    {body}
                </div>
        </div>
    );
}
