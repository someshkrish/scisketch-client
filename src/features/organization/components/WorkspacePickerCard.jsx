import { useEffect, useMemo, useState } from 'react';
import { Check, Home, LogOut } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { useOrganization } from '@/features/organization';
import { useI18n } from '@/features/i18n';
import { ConfirmDialog } from '@/components/ui';
import { leaveOrganization } from '@/services';
import { brand, profile as profileColors } from '@/theme/colors';
import JoinWorkspaceForm from './JoinWorkspaceForm';

// The org-membership backend doesn't exist yet (see DOCUMENTATION.md §11) — listMyWorkspaces()
// already calls the real, agreed endpoint shape, so this fallback only fires on today's
// expected 404/network failure and disappears the moment that endpoint ships. The user's own
// personal workspace is derived from their real profile rather than invented; the two
// additional entries are clearly-sample data so the multi-workspace picker itself stays
// reviewable in the meantime.
//
// Contract: the API returns raw fields only (id, name, isHome, memberCount, planName) — never
// pre-formatted display strings or client-derivable data. `initials`/`meta` are computed here,
// once, so the backend never needs to duplicate display logic or worry about i18n/formatting.
function initialsOf(name) {
    const words = (name || '?').trim().split(/\s+/);
    return words.length > 1
        ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
        : words[0].slice(0, 2).toUpperCase();
}

function metaOf(ws, t) {
    if (ws.isHome) return t('workspace.personalWorkspace');
    const parts = [];
    if (ws.memberCount != null) parts.push(t('workspace.members', { count: ws.memberCount }));
    if (ws.planName) parts.push(t('workspace.plan', { plan: ws.planName }));
    return parts.join(' · ');
}

function normalizeWorkspace(ws, t) {
    return { ...ws, initials: initialsOf(ws.name), meta: metaOf(ws, t) };
}

function fallbackWorkspaces(profile, t) {
    const displayName = profile?.displayName || profile?.email || t('workspace.myWorkspace');
    return [
        { id: 'home', name: displayName, isHome: true },
        { id: 'sample-fluor', name: 'Fluorescence Lab', isHome: false, memberCount: 24, planName: 'Team', isSample: true },
        { id: 'sample-chen', name: 'Chen Lab @ Stanford', isHome: false, memberCount: 8, planName: 'Lab Pro', isSample: true },
    ].map((ws) => normalizeWorkspace(ws, t));
}

/**
 * The workspace list + "join a workspace" form, shared by the full-page forced picker
 * (WorkspacePickerPage, shown when a user has multiple orgs and no active one yet) and the
 * popup opened from TopNavBar's "Switch workspace" menu item (WorkspacePickerPopup) — same
 * content either way, just a different shell around it. `onContinue(selectedWorkspace)` fires
 * after `switchTo` has already run; the caller decides what happens next (navigate, close a
 * popup, both).
 */
export default function WorkspacePickerCard({ onContinue, title, onModalStateChange }) {
    const { profile } = useAuth();
    const { workspaces: realWorkspaces, loading, switchTo, activeOrgId, refresh } = useOrganization();
    const { t } = useI18n();
    const [selectedId, setSelectedId] = useState(activeOrgId);
    const resolvedTitle = title ?? t('workspace.chooseTitle');

    const usingFallback = !loading && realWorkspaces.length === 0;
    const workspaces = useMemo(() => (
        realWorkspaces.length > 0
            ? realWorkspaces.map((ws) => normalizeWorkspace(ws, t))
            : (loading ? [] : fallbackWorkspaces(profile, t))
    ), [realWorkspaces, loading, profile, t]);

    // Default the selection to the active org once we know what it is (real data) or to the
    // home entry (fallback) — but only until the user makes their own choice.
    useEffect(() => {
        if (selectedId != null || workspaces.length === 0) return;
        setSelectedId(activeOrgId ?? workspaces.find((w) => w.isHome)?.id ?? workspaces[0]?.id ?? null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [workspaces]);

    const selected = workspaces.find((w) => w.id === selectedId);

    // Awaits switchTo (server round-trip) before firing onContinue -- switchTo ends in a
    // hard reload regardless, but without the await the popup/page would close or
    // soft-navigate first, briefly showing the old workspace's still-mounted data.
    const [switching, setSwitching] = useState(false);
    const handleContinue = async () => {
        if (usingFallback) {
            onContinue?.(selected);
            return;
        }
        setSwitching(true);
        try {
            await switchTo(selectedId);
            onContinue?.(selected);
        } catch (err) {
            setSwitching(false);
            alert(err.message || t('workspace.switchFailed'));
        }
    };

    // Confirmed via the app's own ConfirmDialog, not window.confirm -- same pattern as
    // ShareModal.jsx / OrganizationSettingsPage.jsx's remove-member flow. Any active member
    // (ADMIN or MEMBER) can leave a non-home org they don't own; the server re-checks all of
    // this too (see OrganizationController.leaveOrganization), this is just so the affordance
    // isn't even offered where it would just 400.
    const [leaveTarget, setLeaveTarget] = useState(null);
    const [leaving, setLeaving] = useState(false);
    const [leaveError, setLeaveError] = useState(null);

    // ConfirmDialog portals to document.body -- outside this card's own DOM subtree --
    // so when this card is shown inside WorkspacePickerPopup, that popup's "click
    // outside this card closes it" listener sees a click on the confirm dialog as
    // "outside" and would close (unmount) everything on mousedown, before the dialog's
    // own button click ever fires. Reporting open/closed here lets the popup suspend
    // that listener while this dialog is up.
    useEffect(() => {
        onModalStateChange?.(!!leaveTarget);
    }, [leaveTarget, onModalStateChange]);

    const handleLeave = async () => {
        if (!leaveTarget) return;
        setLeaving(true);
        setLeaveError(null);
        try {
            await leaveOrganization(leaveTarget.id);
            setLeaveTarget(null);
            if (leaveTarget.id === activeOrgId) {
                // The org we just left was active -- switchTo reissues the server-side
                // active-org claim (not just local state) and hard-reloads, so nothing on
                // screen keeps pointing at a workspace we no longer belong to.
                const home = realWorkspaces.find((w) => w.isHome);
                await switchTo(home?.id);
            } else {
                await refresh();
            }
        } catch (err) {
            setLeaving(false);
            setLeaveTarget(null);
            setLeaveError(err.message);
        }
    };

    return (
        <>
            <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '22px', color: '#181d1a', margin: '0 0 6px' }}>
                {resolvedTitle}
            </h1>
            <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '13.5px', color: '#5A6B63', margin: '0 0 24px', lineHeight: 1.55 }}>
                {t('workspace.chooseDescription')}
            </p>

            {loading ? (
                <div style={{ textAlign: 'center', color: '#5A6B63', padding: '32px 0', fontSize: '13px', fontFamily: 'Inter, sans-serif' }}>
                    {t('common.loadingEllipsis')}
                </div>
            ) : (
                <div className="flex flex-col gap-2.5 mb-5">
                    {workspaces.map((ws) => {
                        const isSelected = ws.id === selectedId;
                        // Leave is offered only where the server would actually accept it (see
                        // handleLeave's docstring) -- ws.role is absent on sample/fallback rows,
                        // so this never renders over local-dev placeholder data either.
                        const canLeave = !ws.isHome && ws.role && ws.role !== 'OWNER';
                        return (
                            <div key={ws.id} style={{ position: 'relative' }}>
                            <button
                                onClick={() => setSelectedId(ws.id)}
                                className="flex items-center gap-3 w-full text-left rounded-2xl transition-colors"
                                style={{
                                    padding: '12px 14px',
                                    paddingRight: canLeave ? '40px' : '14px',
                                    border: `1.5px solid ${isSelected ? brand.accent : profileColors.chipBorder}`,
                                    background: isSelected ? 'rgba(47,143,106,0.06)' : profileColors.chipBg,
                                    boxShadow: isSelected ? '0 0 0 3px rgba(47,143,106,0.12)' : `0 1px 2px ${profileColors.chipShadow}`,
                                }}
                            >
                                <div
                                    className="w-[38px] h-[38px] rounded-[10px] flex items-center justify-center flex-shrink-0"
                                    style={{ background: `linear-gradient(135deg, ${brand.accent}, ${brand.primary})` }}
                                >
                                    <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '13px', color: '#fff' }}>
                                        {ws.initials}
                                    </span>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <span
                                            className="truncate"
                                            style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 600, fontSize: '14px', color: '#181d1a' }}
                                        >
                                            {ws.name}
                                        </span>
                                        {ws.isHome && (
                                            <span
                                                className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0"
                                                style={{ background: 'rgba(47,143,106,0.12)' }}
                                                title={t('workspace.personalWorkspace')}
                                            >
                                                <Home size={9} color={brand.accent} strokeWidth={2.75} />
                                            </span>
                                        )}
                                    </div>
                                    <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12px', color: '#5A6B63' }}>
                                        {ws.meta}
                                    </span>
                                </div>
                                {isSelected && <Check size={18} color={brand.accent} strokeWidth={2.75} className="flex-shrink-0" />}
                            </button>
                            {canLeave && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); setLeaveTarget(ws); }}
                                    title={t('org.leave')}
                                    style={{
                                        position: 'absolute', top: '10px', right: '10px',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        width: '24px', height: '24px', padding: 0, borderRadius: '7px',
                                        border: 'none', background: 'transparent', color: '#5A6B63', cursor: 'pointer',
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#FEF2F2'; e.currentTarget.style.color = '#B91C1C'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#5A6B63'; }}
                                >
                                    <LogOut size={13} />
                                </button>
                            )}
                            </div>
                        );
                    })}
                </div>
            )}

            {leaveError && (
                <div style={{ marginBottom: '14px', padding: '9px 12px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', color: '#B91C1C', fontFamily: 'Inter, sans-serif', fontSize: '12px' }}>
                    {t('org.leaveFailed', { error: leaveError })}
                </div>
            )}

            <button
                onClick={handleContinue}
                disabled={!selectedId || switching}
                className="w-full rounded-2xl transition-colors"
                style={{
                    padding: '13px 18px',
                    border: 'none',
                    fontFamily: 'Manrope, sans-serif',
                    fontWeight: 700,
                    fontSize: '14px',
                    color: '#fff',
                    background: selectedId && !switching ? brand.primary : '#A9B6AF',
                    cursor: selectedId && !switching ? 'pointer' : 'not-allowed',
                    opacity: switching ? 0.8 : 1,
                }}
            >
                {switching
                    ? t('workspace.switching')
                    : (selected ? t('workspace.continueTo', { name: selected.name }) : t('workspace.continue'))}
            </button>

            {usingFallback && (
                <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: '#A5B0AA', textAlign: 'center', margin: '14px 0 0' }}>
                    {t('workspace.sampleNotice')}
                </p>
            )}

            <JoinWorkspaceForm />

            <ConfirmDialog
                visible={!!leaveTarget}
                variant="warning"
                title={t('org.leaveConfirmTitle', { org: leaveTarget?.name })}
                message={t('org.leaveConfirmMessage', { org: leaveTarget?.name })}
                saving={leaving}
                onBackdropClick={() => !leaving && setLeaveTarget(null)}
                actions={[
                    { label: t('common.cancel'), variant: 'secondary', onClick: () => setLeaveTarget(null) },
                    { label: t('org.leave'), variant: 'danger', onClick: handleLeave },
                ]}
            />
        </>
    );
}
