import { useEffect, useMemo, useState } from 'react';
import { Check, Home } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { useOrganization } from '@/features/organization';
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

function metaOf(ws) {
    if (ws.isHome) return 'Personal workspace';
    const parts = [];
    if (ws.memberCount != null) parts.push(`${ws.memberCount} members`);
    if (ws.planName) parts.push(`${ws.planName} plan`);
    return parts.join(' · ');
}

function normalizeWorkspace(ws) {
    return { ...ws, initials: initialsOf(ws.name), meta: metaOf(ws) };
}

function fallbackWorkspaces(profile) {
    const displayName = profile?.displayName || profile?.email || 'My workspace';
    return [
        { id: 'home', name: displayName, isHome: true },
        { id: 'sample-fluor', name: 'Fluorescence Lab', isHome: false, memberCount: 24, planName: 'Team', isSample: true },
        { id: 'sample-chen', name: 'Chen Lab @ Stanford', isHome: false, memberCount: 8, planName: 'Lab Pro', isSample: true },
    ].map(normalizeWorkspace);
}

/**
 * The workspace list + "join a workspace" form, shared by the full-page forced picker
 * (WorkspacePickerPage, shown when a user has multiple orgs and no active one yet) and the
 * popup opened from TopNavBar's "Switch workspace" menu item (WorkspacePickerPopup) — same
 * content either way, just a different shell around it. `onContinue(selectedWorkspace)` fires
 * after `switchTo` has already run; the caller decides what happens next (navigate, close a
 * popup, both).
 */
export default function WorkspacePickerCard({ onContinue, title = 'Choose a workspace' }) {
    const { profile } = useAuth();
    const { workspaces: realWorkspaces, loading, switchTo, activeOrgId } = useOrganization();
    const [selectedId, setSelectedId] = useState(activeOrgId);

    const usingFallback = !loading && realWorkspaces.length === 0;
    const workspaces = useMemo(() => (
        realWorkspaces.length > 0
            ? realWorkspaces.map(normalizeWorkspace)
            : (loading ? [] : fallbackWorkspaces(profile))
    ), [realWorkspaces, loading, profile]);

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
            alert(err.message || 'Failed to switch workspace');
        }
    };

    return (
        <>
            <h1 style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: '22px', color: '#181d1a', margin: '0 0 6px' }}>
                {title}
            </h1>
            <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '13.5px', color: '#5A6B63', margin: '0 0 24px', lineHeight: 1.55 }}>
                You're a member of more than one organization. Pick one to continue — you can switch anytime from your profile menu.
            </p>

            {loading ? (
                <div style={{ textAlign: 'center', color: '#5A6B63', padding: '32px 0', fontSize: '13px', fontFamily: 'Inter, sans-serif' }}>
                    Loading…
                </div>
            ) : (
                <div className="flex flex-col gap-2.5 mb-5">
                    {workspaces.map((ws) => {
                        const isSelected = ws.id === selectedId;
                        return (
                            <button
                                key={ws.id}
                                onClick={() => setSelectedId(ws.id)}
                                className="flex items-center gap-3 w-full text-left rounded-2xl transition-colors"
                                style={{
                                    padding: '12px 14px',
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
                                                title="Personal workspace"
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
                        );
                    })}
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
                {switching ? 'Switching…' : `Continue${selected ? ` to ${selected.name}` : ''}`}
            </button>

            {usingFallback && (
                <p style={{ fontFamily: 'Inter, sans-serif', fontSize: '11px', color: '#A5B0AA', textAlign: 'center', margin: '14px 0 0' }}>
                    Showing sample workspaces — organization membership isn't wired up on the server yet.
                </p>
            )}

            <JoinWorkspaceForm />
        </>
    );
}
