import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/features/auth';
import { listMyWorkspaces, switchWorkspace } from '@/services';

/**
 * The single place the client learns which org is active and what the current user
 * may do in it — mirrors EntitlementContext's shape deliberately, same reasoning:
 * no component should invent its own "am I an org admin" check.
 *
 * `activeOrgId` here is a read-only mirror of the session's real active org for
 * instant UI rendering (which nav items to show, etc) — the actual source of
 * truth is server-side: the `jwt_token` cookie's `activeOrgId` claim, resolved
 * once per request into `CurrentOrgContext` by SecurityFilter and used to scope
 * every workspace-owned resource (sketches, folders, datasets, storage...).
 * `switchTo` calls the server to change that claim (reissuing the cookie) and
 * then hard-reloads — never just updates local state — because every
 * already-mounted component's fetched data (the sidebar's folder list chief
 * among them) was fetched under the OLD claim and has no way to know it's
 * stale otherwise. Every actual authorization decision still comes from the
 * server regardless: OrganizationSettingsPage treats a 403 from a detail
 * endpoint as authoritative even if this context's cached `role` disagrees
 * (e.g. stale after being demoted in another tab).
 */

const OrganizationContext = createContext(null);
const ACTIVE_ORG_STORAGE_KEY = 'scisketch.activeOrgId';

function readStoredActiveOrgId() {
    try {
        return localStorage.getItem(ACTIVE_ORG_STORAGE_KEY);
    } catch {
        return null;
    }
}

function writeStoredActiveOrgId(orgId) {
    try {
        if (orgId) localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
        else localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
    } catch {
        // Private browsing / storage disabled — the picker will just re-ask each session.
    }
}

export function OrganizationProvider({ children }) {
    const { isAuthenticated, status } = useAuth();
    const [workspaces, setWorkspaces] = useState([]);
    const [activeOrgId, setActiveOrgIdState] = useState(readStoredActiveOrgId);
    const [loading, setLoading] = useState(false);

    const refresh = async () => {
        setLoading(true);
        try {
            const data = await listMyWorkspaces();
            const list = Array.isArray(data) ? data : [];
            setWorkspaces(list);
            // If the stored choice is no longer a real membership (left the org, or this is
            // the first load), fall back to the home org rather than an invalid selection.
            setActiveOrgIdState((current) => {
                if (list.some((w) => w.id === current)) return current;
                const fallback = list.find((w) => w.isHome)?.id ?? list[0]?.id ?? null;
                writeStoredActiveOrgId(fallback);
                return fallback;
            });
        } catch {
            setWorkspaces([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // AuthContext's status starts 'loading' (isAuthenticated=false) for the one render
        // before getMe() resolves one way or the other -- treating that the same as a real
        // "not authenticated" here would wipe activeOrgId (freshly seeded from localStorage
        // by useState(readStoredActiveOrgId) above) to null before refresh() ever runs, and
        // it can never be recovered afterward (nothing re-derives it from storage a second
        // time) -- every full reload, switchTo's included, would permanently fall back to
        // the home org regardless of what was actually stored. Wait for a real answer.
        if (status === 'loading') return;
        if (isAuthenticated) {
            refresh();
        } else {
            setWorkspaces([]);
            setActiveOrgIdState(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAuthenticated, status]);

    // Async, and deliberately never resolves back to a caller that then renders
    // something -- a full reload is coming. `writeStoredActiveOrgId` still runs
    // first so the *next* load's very first render (before the server round-trip
    // that repopulates `workspaces`) already has the right `activeOrgId` to work
    // with, same as the existing cold-start read in useState(readStoredActiveOrgId).
    const switchTo = async (orgId) => {
        await switchWorkspace(orgId);
        writeStoredActiveOrgId(orgId);
        window.location.href = '/dashboard';
    };

    const activeOrg = workspaces.find((w) => w.id === activeOrgId) ?? null;
    const role = activeOrg?.role ?? null;

    const value = useMemo(() => ({
        workspaces,
        activeOrg,
        activeOrgId,
        role,
        // "Can manage" = sees the Organization settings surface at all (OWNER or ADMIN).
        // Only OWNER can change another member's role — check `role === 'OWNER'` directly
        // for that, don't reuse this.
        canManageOrg: role === 'OWNER' || role === 'ADMIN',
        loading,
        switchTo,
        refresh,
    }), [workspaces, activeOrg, activeOrgId, role, loading]);

    return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
}

export function useOrganization() {
    const context = useContext(OrganizationContext);
    if (!context) {
        throw new Error('useOrganization must be used within OrganizationProvider');
    }
    return context;
}
