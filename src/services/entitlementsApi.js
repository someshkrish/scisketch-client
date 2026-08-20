/**
 * entitlementsApi.js
 * Phase 4e -- the client's read of what it may do. Resolved server-side on
 * every call, so a plan change applies without a re-login.
 *
 * Everything this returns is a COURTESY TO THE UI, never the enforcement:
 * the DPI ceiling is re-applied in ExportService and the watermark decision
 * is made there too. A client that lies about its own entitlement gains
 * nothing.
 */

export async function fetchMyEntitlement() {
    const res = await fetch('/api/entitlements/v1/me');
    if (!res.ok) {
        throw new Error(`Failed to load entitlement (${res.status})`);
    }
    return res.json();
}
