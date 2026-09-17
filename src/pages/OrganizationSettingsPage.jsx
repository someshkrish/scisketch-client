import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Globe, Lock, Download, UserPlus, UserMinus, Check, ShieldAlert } from 'lucide-react';
import { dashboard, brand } from '@/theme/colors';
import { useOrganization, InviteModal } from '@/features/organization';
import { useI18n } from '@/features/i18n';
import { ConfirmDialog } from '@/components/ui';
import {
    getOrganizationMembers,
    updateMemberRole,
    removeMember,
    getSecuritySettings,
    updateSecuritySettings,
    getOrganizationPlan,
    listPlanTiers,
} from '@/services';

const STORAGE_GRADIENT = 'linear-gradient(90deg, rgba(45,74,62,0.95) 0%, rgba(47,143,106,0.88) 55%, rgba(111,207,151,0.8) 100%)';

// The org backend doesn't exist yet (see DOCUMENTATION.md §11) — every call in this file hits
// the real, agreed endpoint shape, so these fallbacks only fire on today's expected 404 and
// disappear the moment the backend ships. Kept in one place so it's obvious this is temporary.
// Role/status enum values match the ER-diagram design exactly (org_memberships.role:
// OWNER | ADMIN | MEMBER) — the backend should never need to send a display-cased string;
// roleLabel() below does that once, client-side.
const FALLBACK_ORG = { id: 'sample-fluor', name: 'Fluorescence Lab', ownerName: 'Alex Chen', memberCount: 24, planId: 'team', planName: 'Team' };
const FALLBACK_MEMBERS = [
    { id: 'm1', name: 'Alex Chen', email: 'alex@fluorescencelab.org', role: 'OWNER' },
    { id: 'm2', name: 'Priya Anand', email: 'priya@fluorescencelab.org', role: 'ADMIN' },
    { id: 'm3', name: 'Marcus Webb', email: 'marcus@fluorescencelab.org', role: 'MEMBER' },
    { id: 'm4', name: 'Sara Kim', email: 'sara@fluorescencelab.org', role: 'MEMBER' },
];
const FALLBACK_SECURITY = { allowExternalSharing: false, requireSso: false, restrictExportsToMembers: false };
const FALLBACK_PLAN = { planId: 'team', planName: 'Team', priceMonthly: 18, priceAnnual: 15, renewsOn: 'Dec 1, 2026', seatsUsed: 18, seatsReserved: 3, seatsTotal: 30, storageUsedGb: 32, storageTotalGb: 50 };
const FALLBACK_TIERS = [
    { id: 'free', name: 'Free', priceMonthly: 0, priceAnnual: 0, features: ['1 seat', '150 DPI exports', 'Watermarked exports', '2 GB storage'] },
    { id: 'team', name: 'Team', priceMonthly: 18, priceAnnual: 15, features: ['Up to 30 seats', '300 DPI exports', 'No watermark', '50 GB storage', 'Org sharing controls'] },
    { id: 'enterprise', name: 'Enterprise', priceMonthly: null, priceAnnual: null, features: ['Unlimited seats', '600 DPI exports', 'SSO & compliance policies', 'Unlimited storage', 'Priority support'] },
];

function initialsOf(name) {
    const words = (name || '?').trim().split(/\s+/);
    return words.length > 1
        ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
        : words[0].slice(0, 2).toUpperCase();
}

// ADMIN reuses the same green treatment as OWNER (both are "can manage the org"); MEMBER gets
// the neutral sidebar tone. Matches the org role enum, not the platform-wide UserRole.ADMIN.
function roleLabel(role, t) {
    if (role === 'OWNER') return t('workspace.role.owner');
    if (role === 'ADMIN') return t('workspace.role.admin');
    return t('workspace.role.member');
}

function AccessDenied() {
    const { t } = useI18n();
    return (
        <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
            background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '16px',
            padding: '48px 32px',
        }}>
            <div style={{
                width: '44px', height: '44px', borderRadius: '12px', marginBottom: '16px',
                background: '#FEF2F2', display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
                <ShieldAlert size={20} color="#B91C1C" strokeWidth={1.9} />
            </div>
            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '15px', color: dashboard.sectionTitle, marginBottom: '6px' }}>
                {t('storage.accessDenied.title')}
            </div>
            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, maxWidth: '360px', lineHeight: 1.5 }}>
                {t('org.accessDenied.message')}
            </div>
        </div>
    );
}

function SeatLegendItem({ color, bordered, count, label, mutedText }) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <span style={{
                width: '10px', height: '10px', borderRadius: '3px', background: color, flexShrink: 0,
                border: bordered ? `1px solid ${brand.border}` : 'none',
            }} />
            <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: mutedText ? dashboard.sectionSubtitle : brand.primary }}>
                <strong style={{ fontWeight: 700, color: brand.primary }}>{count}</strong> {label}
            </span>
        </div>
    );
}

function Toggle({ on, onChange, disabled }) {
    return (
        <button
            role="switch"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(!on)}
            style={{
                position: 'relative', width: '40px', height: '22px', borderRadius: '999px',
                border: 'none', padding: 0, flexShrink: 0, cursor: disabled ? 'wait' : 'pointer',
                background: on ? brand.accent : brand.border,
                transition: 'background 0.15s ease',
            }}
        >
            <span style={{
                position: 'absolute', top: '2px', left: on ? '20px' : '2px',
                width: '18px', height: '18px', borderRadius: '50%', background: '#fff',
                boxShadow: '0 1px 2px rgba(0,0,0,0.15)', transition: 'left 0.15s ease', display: 'block',
            }} />
        </button>
    );
}

function ToggleRow({ Icon, iconOn, title, description, on, onChange, busy }) {
    return (
        <div style={{
            display: 'flex', alignItems: 'flex-start', gap: '14px', padding: '20px 24px',
            background: iconOn ? 'rgba(47,143,106,0.055)' : 'transparent',
        }}>
            <div style={{
                width: '34px', height: '34px', borderRadius: '9px', flexShrink: 0,
                background: iconOn ? 'rgba(47,143,106,0.14)' : dashboard.searchBg,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
                <Icon size={16} color={iconOn ? brand.accent : dashboard.sidebarInactiveText} strokeWidth={1.9} />
            </div>
            <div style={{ flex: 1 }}>
                <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '13.5px', color: dashboard.sectionTitle }}>{title}</div>
                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, marginTop: '3px', lineHeight: 1.5, maxWidth: '440px' }}>
                    {description}
                </div>
            </div>
            <Toggle on={on} onChange={onChange} disabled={busy} />
        </div>
    );
}

/**
 * Members list for the org, paginated 10-at-a-time (see getOrganizationMembers /
 * OrganizationController.members). Fetches the next page itself via an
 * IntersectionObserver sentinel as the page scrolls — same pattern as
 * SketchGrid.jsx's infinite scroll (currentPage/hasMore/isFetchingRef + a
 * sentinel div observed at 10% visibility).
 *
 * The role-change action (Make admin / Make member) only renders for a viewer whose OWN
 * role in this org is OWNER — per the backend contract, ADMIN and MEMBER callers get a 403
 * from the endpoint anyway, but the control shouldn't even be offered to them (an ADMIN sees
 * a plain read-only list, same as a MEMBER). The OWNER's own row never gets the control either
 * — the endpoint rejects changing your own role, so there's nothing useful to offer there.
 */
function MembersList({ org, viewerRole }) {
    const { t } = useI18n();
    const [members, setMembers] = useState([]);
    const [currentPage, setCurrentPage] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [initialLoading, setInitialLoading] = useState(true);
    const [roleBusyId, setRoleBusyId] = useState(null);
    const [roleError, setRoleError] = useState(null);
    const [inviteOpen, setInviteOpen] = useState(false);
    const [removeTarget, setRemoveTarget] = useState(null);
    const [removing, setRemoving] = useState(false);
    const [removeError, setRemoveError] = useState(null);
    const isFetchingRef = useRef(false);
    const sentinelRef = useRef(null);

    const fetchPage = useCallback(async (pageToFetch, isReset) => {
        if (isFetchingRef.current) return;
        isFetchingRef.current = true;
        try {
            const data = await getOrganizationMembers(org.id, { page: pageToFetch, size: 10 });
            const content = Array.isArray(data?.content) ? data.content : [];
            setMembers((prev) => (isReset ? content : [...prev, ...content]));
            setCurrentPage(typeof data?.number === 'number' ? data.number : pageToFetch);
            setHasMore(data ? !data.last : false);
        } catch {
            // Backend call failed (e.g. local dev without a seeded org) — fall back once, don't keep scrolling.
            if (isReset) {
                setMembers(FALLBACK_MEMBERS);
            }
            setHasMore(false);
        } finally {
            isFetchingRef.current = false;
            setInitialLoading(false);
        }
    }, [org.id]);

    useEffect(() => {
        setMembers([]);
        setCurrentPage(0);
        setHasMore(true);
        setInitialLoading(true);
        isFetchingRef.current = false;
        fetchPage(0, true);
    }, [org.id, fetchPage]);

    useEffect(() => {
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && hasMore && !isFetchingRef.current) {
                fetchPage(currentPage + 1, false);
            }
        }, { threshold: 0.1 });

        const currentSentinel = sentinelRef.current;
        if (currentSentinel) observer.observe(currentSentinel);
        return () => {
            if (currentSentinel) observer.unobserve(currentSentinel);
        };
    }, [hasMore, currentPage, fetchPage]);

    const handleRoleChange = async (member, nextRole) => {
        setRoleError(null);
        setRoleBusyId(member.id);
        try {
            const updated = await updateMemberRole(org.id, member.id, nextRole);
            setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, role: updated?.role ?? nextRole } : m)));
        } catch (err) {
            setRoleError(err.message);
        } finally {
            setRoleBusyId(null);
        }
    };

    // Confirmed via the app's own ConfirmDialog, not window.confirm -- same pattern as
    // ShareModal.jsx's folder/share removal. Soft-deletes server-side (status -> REMOVED);
    // here we just drop the row from the local list rather than re-fetching the page.
    const handleRemove = async () => {
        if (!removeTarget) return;
        setRemoving(true);
        try {
            await removeMember(org.id, removeTarget.id);
            setMembers((prev) => prev.filter((m) => m.id !== removeTarget.id));
            setRemoveTarget(null);
        } catch (err) {
            setRemoveTarget(null);
            setRemoveError(err.message);
        } finally {
            setRemoving(false);
        }
    };

    return (
        <div style={{ background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '16px', padding: '22px 24px', marginBottom: '30px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '14.5px', color: dashboard.sectionTitle }}>{t('org.members')}</span>
                <button
                    onClick={() => setInviteOpen(true)}
                    style={{
                        display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 12px',
                        border: `1px solid ${brand.border}`, borderRadius: '8px', background: '#fff',
                        fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px', color: brand.primary, cursor: 'pointer',
                    }}
                >
                    <UserPlus size={14} /> {t('org.invite')}
                </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
                {initialLoading ? (
                    <div style={{ padding: '14px 2px', fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle }}>{t('org.loadingMembers')}</div>
                ) : (
                    members.map((m, i) => (
                        <div key={m.id} style={{
                            display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 2px',
                            borderBottom: i === members.length - 1 ? 'none' : `1px solid ${dashboard.placeholderBorder}`,
                        }}>
                            <div style={{
                                width: '30px', height: '30px', borderRadius: '50%', flexShrink: 0,
                                background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                color: '#fff', fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '11px',
                            }}>
                                {initialsOf(m.name)}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontFamily: 'Inter, sans-serif', fontWeight: 500, fontSize: '13px', color: dashboard.sectionTitle }}>{m.name}</div>
                                <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '11.5px', color: dashboard.sectionSubtitle }}>{m.email}</div>
                            </div>
                            <span style={{
                                fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px', padding: '3px 9px',
                                borderRadius: '999px', flexShrink: 0,
                                background: m.role === 'MEMBER' ? dashboard.sidebarBg : '#ECFDF5',
                                color: m.role === 'MEMBER' ? dashboard.sectionSubtitle : '#059669',
                            }}>
                                {roleLabel(m.role, t)}
                            </span>
                            {viewerRole === 'OWNER' && m.role !== 'OWNER' ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                    <button
                                        onClick={() => handleRoleChange(m, m.role === 'ADMIN' ? 'MEMBER' : 'ADMIN')}
                                        disabled={roleBusyId === m.id}
                                        style={{
                                            flexShrink: 0, padding: '5px 10px', borderRadius: '7px',
                                            border: `1px solid ${brand.border}`, background: '#fff',
                                            fontFamily: 'Inter, sans-serif', fontWeight: 500, fontSize: '11.5px',
                                            color: brand.primary, cursor: roleBusyId === m.id ? 'wait' : 'pointer',
                                            opacity: roleBusyId === m.id ? 0.6 : 1,
                                        }}
                                    >
                                        {m.role === 'ADMIN' ? t('org.makeMember') : t('org.makeAdmin')}
                                    </button>
                                    <button
                                        onClick={() => setRemoveTarget(m)}
                                        title={t('org.remove')}
                                        style={{
                                            flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            width: '26px', height: '26px', padding: 0, borderRadius: '7px',
                                            border: `1px solid ${brand.border}`, background: '#fff', cursor: 'pointer', color: '#B91C1C',
                                        }}
                                        onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF2F2'; e.currentTarget.style.borderColor = '#FECACA'; }}
                                        onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = brand.border; }}
                                    >
                                        <UserMinus size={13} />
                                    </button>
                                </div>
                            ) : (
                                // No action for a non-OWNER viewer, and none on the OWNER's own row either
                                // (the endpoint rejects both) — a spacer keeps row heights identical rather
                                // than the list jumping around depending on which rows happen to get a button.
                                <div style={{ width: '16px', flexShrink: 0 }} />
                            )}
                        </div>
                    ))
                )}
                {hasMore && !initialLoading && <div ref={sentinelRef} style={{ height: '1px' }} />}
            </div>
            {roleError && (
                <div style={{ marginTop: '12px', padding: '9px 12px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12px' }}>
                    {roleError}
                </div>
            )}
            {removeError && (
                <div style={{ marginTop: '12px', padding: '9px 12px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12px' }}>
                    {t('org.removeFailed', { error: removeError })}
                </div>
            )}

            {inviteOpen && (
                <InviteModal
                    orgId={org.id}
                    orgName={org.name}
                    onClose={() => setInviteOpen(false)}
                />
            )}

            <ConfirmDialog
                visible={!!removeTarget}
                variant="warning"
                title={t('org.removeConfirmTitle', { name: removeTarget?.name })}
                message={t('org.removeConfirmMessage', { name: removeTarget?.name })}
                saving={removing}
                onBackdropClick={() => !removing && setRemoveTarget(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setRemoveTarget(null) },
                    { label: t('org.remove'), variant: 'danger', onClick: handleRemove },
                ]}
            />
        </div>
    );
}

function SecuritySharingTab({ org, viewerRole }) {
    const { t } = useI18n();
    const [settings, setSettings] = useState(null);
    const [busyKey, setBusyKey] = useState(null);
    const [error, setError] = useState(null);
    const [forbidden, setForbidden] = useState(false);

    useEffect(() => {
        if (!org) return;
        getSecuritySettings(org.id)
            .then(setSettings)
            .catch((err) => {
                // A real 403 is authoritative — the backend's role check is the source of truth,
                // and showing sample data here would misrepresent "you're forbidden" as success.
                // Anything else (offline backend, network error) still falls back for local dev.
                if (err.status === 403) {
                    setForbidden(true);
                } else {
                    setSettings(FALLBACK_SECURITY);
                }
            });
    }, [org]);

    const toggle = async (key, value) => {
        setError(null);
        setBusyKey(key);
        const prev = settings;
        setSettings((s) => ({ ...s, [key]: value })); // optimistic
        try {
            await updateSecuritySettings(org.id, { [key]: value });
        } catch (err) {
            setSettings(prev); // revert — the write genuinely failed, so the toggle must not lie
            setError(err.message);
        } finally {
            setBusyKey(null);
        }
    };

    if (forbidden) {
        return <AccessDenied />;
    }

    if (!settings) return null;

    return (
        <>
            <MembersList org={org} viewerRole={viewerRole} />

            {error && (
                <div style={{ padding: '10px 14px', marginBottom: '16px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12.5px' }}>
                    {t('org.changeNotSaved', { error })}
                </div>
            )}

            <div style={{ fontFamily: 'Inter, sans-serif', fontWeight: 700, fontSize: '11px', letterSpacing: '0.06em', textTransform: 'uppercase', color: dashboard.placeholderText, marginBottom: '10px' }}>
                {t('org.securitySharing')}
            </div>
            <div style={{ background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '16px', overflow: 'hidden' }}>
                <div style={{ borderBottom: `1px solid ${dashboard.placeholderBorder}` }}>
                    <ToggleRow
                        Icon={Globe}
                        iconOn={settings.allowExternalSharing}
                        title={t('org.security.allowExternalSharing.title')}
                        description={t('org.security.allowExternalSharing.description', { org: org.name })}
                        on={settings.allowExternalSharing}
                        onChange={(v) => toggle('allowExternalSharing', v)}
                        busy={busyKey === 'allowExternalSharing'}
                    />
                </div>
                <div style={{ borderBottom: `1px solid ${dashboard.placeholderBorder}` }}>
                    <ToggleRow
                        Icon={Lock}
                        iconOn={settings.requireSso}
                        title={t('org.security.requireSso.title')}
                        description={t('org.security.requireSso.description', { org: org.name })}
                        on={settings.requireSso}
                        onChange={(v) => toggle('requireSso', v)}
                        busy={busyKey === 'requireSso'}
                    />
                </div>
                <ToggleRow
                    Icon={Download}
                    iconOn={settings.restrictExportsToMembers}
                    title={t('org.security.restrictExports.title')}
                    description={t('org.security.restrictExports.description', { org: org.name })}
                    on={settings.restrictExportsToMembers}
                    onChange={(v) => toggle('restrictExportsToMembers', v)}
                    busy={busyKey === 'restrictExportsToMembers'}
                />
            </div>
        </>
    );
}

function PlanBillingTab({ org }) {
    const { t } = useI18n();
    const [plan, setPlan] = useState(null);
    const [tiers, setTiers] = useState(FALLBACK_TIERS);
    const [annual, setAnnual] = useState(false);
    const [forbidden, setForbidden] = useState(false);

    useEffect(() => {
        if (!org) return;
        getOrganizationPlan(org.id)
            .then(setPlan)
            .catch((err) => {
                if (err.status === 403) setForbidden(true);
                else setPlan(FALLBACK_PLAN);
            });
        listPlanTiers().then(setTiers).catch(() => setTiers(FALLBACK_TIERS));
    }, [org]);

    if (forbidden) {
        return <AccessDenied />;
    }

    if (!plan) return null;

    const segBtnStyle = (active) => ({
        padding: '7px 18px', border: 'none', borderRadius: '999px', cursor: 'pointer',
        fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px',
        transition: 'background 0.15s ease, color 0.15s ease',
        background: active ? '#fff' : 'transparent',
        color: active ? brand.primary : dashboard.sectionSubtitle,
        boxShadow: active ? '0 1px 2px rgba(24,39,32,0.10)' : 'none',
    });

    const formatPrice = (tier) => {
        const price = annual ? tier.priceAnnual : tier.priceMonthly;
        if (price === null || price === undefined) return { amount: t('org.plan.custom'), unit: '' };
        if (price === 0) return { amount: '$0', unit: t('org.plan.perSeatPerMonth') };
        return { amount: `$${price}`, unit: t('org.plan.perSeatPerMonth') };
    };

    return (
        <>
            <div style={{ background: '#fff', border: `1px solid ${brand.border}`, borderRadius: '16px', padding: '26px 28px', marginBottom: '28px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '5px' }}>
                            <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '20px', color: dashboard.sectionTitle }}>{t('workspace.plan', { plan: plan.planName })}</span>
                            <span style={{ padding: '3px 9px', borderRadius: '999px', background: '#ECFDF5', color: '#059669', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px' }}>{t('org.plan.currentPlan')}</span>
                        </div>
                        <div style={{ fontFamily: 'Inter, sans-serif', fontSize: '13px', color: dashboard.sectionSubtitle }}>
                            {annual
                                ? t('org.plan.priceLineAnnual', { price: plan.priceAnnual, date: plan.renewsOn })
                                : t('org.plan.priceLineMonthly', { price: plan.priceMonthly, date: plan.renewsOn })}
                        </div>
                    </div>
                    <button style={{
                        padding: '9px 16px', border: `1px solid ${brand.border}`, borderRadius: '8px', background: '#fff',
                        fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '12.5px', color: brand.primary, cursor: 'pointer', flexShrink: 0,
                    }}>
                        {t('org.plan.manageBilling')}
                    </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '22px', marginTop: '24px' }}>
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                            <span style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12.5px', color: dashboard.sectionTitle }}>{t('org.plan.seats')}</span>
                            <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '13px', color: brand.primary, fontVariantNumeric: 'tabular-nums' }}>{plan.seatsUsed} / {plan.seatsTotal}</span>
                        </div>
                        {(() => {
                            const total = plan.seatsTotal || 1;
                            const used = plan.seatsUsed ?? 0;
                            const reserved = plan.seatsReserved ?? 0;
                            const available = Math.max(0, total - used - reserved);
                            const usedPct = Math.min(100, (used / total) * 100);
                            const reservedPct = Math.min(100 - usedPct, (reserved / total) * 100);
                            return (
                                <>
                                    <div style={{ display: 'flex', width: '100%', height: '10px', borderRadius: '999px', overflow: 'hidden', background: '#EBF0E8' }}>
                                        <div style={{ width: `${usedPct}%`, background: brand.primary }} />
                                        <div style={{ width: `${reservedPct}%`, background: brand.accentLight }} />
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '10px' }}>
                                        <SeatLegendItem color={brand.primary} count={used} label={t('org.plan.used')} />
                                        <SeatLegendItem color={brand.accentLight} count={reserved} label={t('org.plan.reserved')} />
                                        <SeatLegendItem color="#EBF0E8" bordered count={available} label={t('org.plan.available')} mutedText />
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                            <span style={{ fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '12.5px', color: dashboard.sectionTitle }}>{t('nav.storage')}</span>
                            <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '13px', color: brand.primary, fontVariantNumeric: 'tabular-nums' }}>{plan.storageUsedGb} GB / {plan.storageTotalGb} GB</span>
                        </div>
                        <div style={{ height: '10px', borderRadius: '999px', background: '#EBF0E8', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${Math.min(100, (plan.storageUsedGb / plan.storageTotalGb) * 100)}%`, borderRadius: '999px', background: STORAGE_GRADIENT }} />
                        </div>
                    </div>
                </div>
            </div>

            <div style={{ fontFamily: 'Inter, sans-serif', fontWeight: 700, fontSize: '11px', letterSpacing: '0.06em', textTransform: 'uppercase', color: dashboard.placeholderText, marginBottom: '14px' }}>
                {t('org.plan.comparePlans')}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', marginBottom: '24px' }}>
                <div style={{ display: 'inline-flex', background: dashboard.sidebarBg, borderRadius: '999px', padding: '3px' }}>
                    <button onClick={() => setAnnual(false)} style={segBtnStyle(!annual)}>{t('org.plan.monthly')}</button>
                    <button onClick={() => setAnnual(true)} style={segBtnStyle(annual)}>{t('org.plan.annual')}</button>
                </div>
                {annual && (
                    <span style={{ padding: '3px 9px', borderRadius: '999px', background: '#E8F5E9', color: brand.accent, fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '11px' }}>
                        {t('org.plan.saveDiscount')}
                    </span>
                )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '16px' }}>
                {tiers.map((tier) => {
                    const isCurrent = tier.id === plan.planId;
                    const { amount, unit } = formatPrice(tier);
                    return (
                        <div key={tier.id} style={{
                            position: 'relative', background: '#fff', borderRadius: '16px', padding: '24px 22px',
                            border: isCurrent ? `2px solid ${brand.accent}` : `1px solid ${brand.border}`,
                            boxShadow: isCurrent ? dashboard.cardShadow : 'none',
                        }}>
                            {isCurrent && (
                                <span style={{
                                    position: 'absolute', top: '-11px', left: '20px', padding: '3px 10px', borderRadius: '999px',
                                    background: brand.primary, color: '#fff', fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: '10.5px',
                                }}>
                                    {t('org.plan.currentPlan')}
                                </span>
                            )}
                            <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '15px', color: dashboard.sectionTitle, marginBottom: '6px' }}>{tier.name}</div>
                            <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                                <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: '26px', color: dashboard.sectionTitle }}>{amount}</span>
                                <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: dashboard.sectionSubtitle }}>{unit}</span>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px' }}>
                                {tier.features.map((f) => (
                                    <div key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                                        <Check size={14} color={brand.accent} strokeWidth={3} style={{ flexShrink: 0, marginTop: '2px' }} />
                                        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: '#3D4A44', lineHeight: 1.4 }}>{f}</span>
                                    </div>
                                ))}
                            </div>
                            <button disabled={isCurrent} style={{
                                width: '100%', padding: '10px 14px', borderRadius: '8px', fontFamily: 'Manrope, sans-serif',
                                fontWeight: 600, fontSize: '12.5px', border: `1px solid ${brand.border}`, cursor: isCurrent ? 'default' : 'pointer',
                                background: isCurrent ? '#F4F7F2' : '#fff', color: isCurrent ? '#8A9A90' : brand.primary,
                            }}>
                                {isCurrent ? t('org.plan.currentPlan') : tier.id === 'enterprise' ? t('org.plan.contactSales') : t('org.plan.downgrade')}
                            </button>
                        </div>
                    );
                })}
            </div>
        </>
    );
}

export default function OrganizationSettingsPage() {
    const { t } = useI18n();
    const [searchParams, setSearchParams] = useSearchParams();
    const tab = searchParams.get('tab') === 'plan' ? 'plan' : 'security';

    const { activeOrg, role, loading } = useOrganization();
    const org = activeOrg ?? (loading ? null : FALLBACK_ORG);
    // No real org yet (fallback/local-dev sample data) has no meaningful role — treat it as
    // OWNER so the sample UI renders in full, same spirit as the other FALLBACK_* constants.
    const viewerRole = activeOrg ? role : 'OWNER';
    // MEMBER can't manage the org at all — this page's nav link is already hidden for
    // them (SideNavBar's canManageOrg check), but a MEMBER could still land here directly
    // via URL, so this is a second, independent guard rather than relying on the nav-hide alone.
    const isMember = activeOrg != null && role === 'MEMBER';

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
                <div style={{ width: '100%', maxWidth: '780px' }}>
                    {loading || !org ? (
                        <div style={{ textAlign: 'center', color: dashboard.sectionSubtitle, padding: '48px 0', fontSize: '13px' }}>{t('common.loadingEllipsis')}</div>
                    ) : isMember ? (
                        <AccessDenied />
                    ) : (
                        <>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '4px' }}>
                                <div style={{
                                    width: '44px', height: '44px', borderRadius: '12px', flexShrink: 0,
                                    background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    color: '#fff', fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '15px',
                                }}>
                                    {org.name.slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                    <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '19px', color: dashboard.sectionTitle, margin: 0, letterSpacing: '-0.01em' }}>
                                        {org.name}
                                    </h1>
                                    <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', color: dashboard.sectionSubtitle, margin: '2px 0 0' }}>
                                        {[
                                            org.memberCount != null && t('workspace.members', { count: org.memberCount }),
                                            org.planName && t('workspace.plan', { plan: org.planName }),
                                            org.ownerName && t('org.ownedBy', { name: org.ownerName }),
                                        ].filter(Boolean).join(' · ')}
                                    </p>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '26px', borderBottom: `1px solid ${brand.border}`, margin: '26px 0 28px' }}>
                                {[
                                    { id: 'security', label: t('org.securitySharing'), Icon: Globe },
                                    { id: 'plan', label: t('nav.planBilling'), Icon: Building2 },
                                ].map(({ id, label }) => {
                                    const active = tab === id;
                                    return (
                                        <button
                                            key={id}
                                            onClick={() => setSearchParams(id === 'security' ? {} : { tab: id })}
                                            style={{
                                                padding: '10px 2px', background: 'none', border: 'none', cursor: 'pointer',
                                                fontFamily: 'Manrope, sans-serif', fontWeight: active ? 600 : 500, fontSize: '13.5px',
                                                color: active ? brand.primary : dashboard.sectionSubtitle,
                                                borderBottom: `2px solid ${active ? brand.accent : 'transparent'}`,
                                            }}
                                        >
                                            {label}
                                        </button>
                                    );
                                })}
                            </div>

                            {tab === 'security'
                                ? <SecuritySharingTab org={org} viewerRole={viewerRole} />
                                : <PlanBillingTab org={org} />}
                        </>
                    )}
                </div>
        </div>
    );
}
