import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/features/auth';
import { fetchMyEntitlement } from '@/services';

/**
 * Phase 4e -- the single place the client learns what it may do.
 *
 * Per Salt's 2026-08-18 instruction, no component invents its own licence
 * check: they all read `can(...)` / the limits from here, so "what is gated?"
 * is answerable by grepping one hook rather than auditing every call site.
 *
 * ⚠ THIS IS A COURTESY TO THE UI, NOT THE ENFORCEMENT. Every limit here is
 * independently re-resolved server-side at the point of use (ExportService
 * clamps DPI and decides the watermark from its own resolve()). Disabling a
 * button is a nicety so the user isn't surprised; it is never what stops
 * them. Do not "optimise" the server-side checks away because the UI
 * already hides the control.
 */

const EntitlementContext = createContext(null);

// Used before the fetch resolves, and if it fails. Deliberately the most
// restrictive shape: an entitlement that fails open would silently hand out
// paid features on a flaky network, and that is the failure nobody notices.
const RESTRICTIVE_DEFAULT = {
    planCode: null,
    planName: null,
    maxExportDpi: 150,
    watermarkExports: true,
    features: [],
};

export function EntitlementProvider({ children }) {
    const { isAuthenticated } = useAuth();
    const [entitlement, setEntitlement] = useState(RESTRICTIVE_DEFAULT);
    const [loading, setLoading] = useState(false);

    const refresh = async () => {
        setLoading(true);
        try {
            setEntitlement(await fetchMyEntitlement());
        } catch (err) {
            console.error('Failed to load entitlement; falling back to restricted', err);
            setEntitlement(RESTRICTIVE_DEFAULT);
        } finally {
            setLoading(false);
        }
    };

    // Re-fetched on sign-in rather than once at mount: the endpoint is
    // authenticated, and a different account can have a different plan.
    useEffect(() => {
        if (isAuthenticated) {
            refresh();
        } else {
            setEntitlement(RESTRICTIVE_DEFAULT);
        }
    }, [isAuthenticated]);

    const value = useMemo(() => ({
        entitlement,
        loading,
        refresh,
        maxExportDpi: entitlement?.maxExportDpi ?? RESTRICTIVE_DEFAULT.maxExportDpi,
        planName: entitlement?.planName ?? null,
        // Mirrors the server's own wildcard handling so an ADMIN, who resolves
        // to ["*"], is granted everything without the client enumerating keys.
        can: (featureKey) => {
            const f = entitlement?.features || [];
            return f.includes('*') || f.includes(featureKey);
        },
    }), [entitlement, loading]);

    return <EntitlementContext.Provider value={value}>{children}</EntitlementContext.Provider>;
}

export function useEntitlement() {
    const context = useContext(EntitlementContext);
    if (!context) {
        throw new Error('useEntitlement must be used within EntitlementProvider');
    }
    return context;
}
