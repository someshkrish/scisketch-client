/**
 * organizationsApi.js
 * Client-side wrapper for organization membership, security/sharing settings, and
 * plan management, now backed by the real Spring endpoints (see DOCUMENTATION.md §11).
 *
 * requireJson() deliberately treats "200 OK but not real JSON" as a failure, not just
 * a non-2xx status: a dev server's SPA history fallback can answer an unmatched
 * /api/... path with `index.html` and a 200 — res.ok would be true, masking "this
 * route doesn't exist" as an apparent success with a garbage body.
 *
 * Every thrown error carries `.status` (the HTTP status code, or undefined for a
 * network-level failure) so callers can distinguish "doesn't exist / offline" from a
 * real, authoritative `403` — those need different UI treatment (a dev fallback vs.
 * an honest access-denied state). Error messages prefer the server's own `{"error":
 * "..."}` body when present, since that's the actual reason, not a generic guess.
 */

const BASE = '/api/organizations/v1';

async function requireJson(response, label) {
    const text = await response.text();
    let parsed = null;
    if (text) {
        try {
            parsed = JSON.parse(text);
        } catch {
            // Not JSON — handled below, either as a masked-success case or ignored on error.
        }
    }

    if (!response.ok) {
        const err = new Error(parsed?.error || `${label} (${response.status})`);
        err.status = response.status;
        throw err;
    }
    if (text && parsed === null) {
        const err = new Error(`${label}: response was not JSON`);
        err.status = response.status;
        throw err;
    }
    return parsed;
}

/** Every org the current user belongs to (their home org plus any others they've joined). */
export async function listMyWorkspaces() {
    const res = await fetch(`${BASE}/me/memberships`, { credentials: 'include' });
    return requireJson(res, 'Failed to load workspaces');
}

export async function getOrganization(orgId) {
    const res = await fetch(`${BASE}/${orgId}`, { credentials: 'include' });
    return requireJson(res, 'Failed to load organization');
}

/** Paginated -- 10 members per page by default. Response shape matches every other
 * paged list in this app: { content, totalElements, number, last, ... } (Spring Data
 * Page). Pass `page`/`size` to fetch a specific page (e.g. for infinite scroll). */
export async function getOrganizationMembers(orgId, { page = 0, size = 10 } = {}) {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    const res = await fetch(`${BASE}/${orgId}/members?${params}`, { credentials: 'include' });
    return requireJson(res, 'Failed to load members');
}

/** MEMBER-level (unlike getOrganizationMembers above, which is OWNER/ADMIN-only) --
 * backs the file/folder share dialog's "add people from {org}" picker, where any
 * member needs to look up teammates. `q` is optional; omit/blank returns every
 * active member (minus the caller) alphabetically. Sanitization (length cap,
 * LIKE-metacharacter escaping, page-size clamping) all happens server-side. */
export async function searchOrganizationMembers(orgId, { q = '', page = 0, size = 10 } = {}) {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (q) params.set('q', q);
    const res = await fetch(`${BASE}/${orgId}/members/search?${params}`, { credentials: 'include' });
    return requireJson(res, 'Failed to search members');
}

/** OWNER-only. `role` is `'ADMIN' | 'MEMBER'` — the endpoint itself rejects granting
 * OWNER or changing the OWNER's own role (400), and rejects any non-OWNER caller (403). */
export async function updateMemberRole(orgId, userId, role) {
    const res = await fetch(`${BASE}/${orgId}/members/${userId}/role`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
    });
    return requireJson(res, 'Failed to update member role');
}

/** OWNER-only, and refuses removing yourself or the owner (use leaveOrganization
 * for the former) -- see OrganizationController.removeMember for the exact rules. */
export async function removeMember(orgId, userId) {
    const res = await fetch(`${BASE}/${orgId}/members/${userId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return requireJson(res, 'Failed to remove member');
}

/** Any active member (ADMIN or MEMBER) can leave an org they're not the OWNER of and
 * that isn't their home workspace -- see OrganizationController.leaveOrganization. */
export async function leaveOrganization(orgId) {
    const res = await fetch(`${BASE}/${orgId}/leave`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return requireJson(res, 'Failed to leave organization');
}

export async function getSecuritySettings(orgId) {
    const res = await fetch(`${BASE}/${orgId}/security-settings`, { credentials: 'include' });
    return requireJson(res, 'Failed to load security settings');
}

/** `patch` is a partial update, e.g. { allowExternalSharing: true }. */
export async function updateSecuritySettings(orgId, patch) {
    const res = await fetch(`${BASE}/${orgId}/security-settings`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
    });
    return requireJson(res, 'Failed to update security settings');
}

export async function getOrganizationPlan(orgId) {
    const res = await fetch(`${BASE}/${orgId}/plan`, { credentials: 'include' });
    return requireJson(res, 'Failed to load plan');
}

/** The comparison tiers (Free/Team/Enterprise-style), independent of any one org. */
export async function listPlanTiers() {
    const res = await fetch(`${BASE}/plan-tiers`, { credentials: 'include' });
    return requireJson(res, 'Failed to load plan tiers');
}

// ── Invite codes ──────────────────────────────────────────────────────────
// A code is a single active reservation per org: generating a new one revokes whatever
// code existed before it. OWNER/ADMIN only for all three endpoints below.

/** Generates a brand-new 6-character invite code, revoking any code already active for this
 * org. `allocation` (required) is how many seats to reserve for it -- the server caps it at
 * the org's actual free-seat count regardless of what the client offered as a hint. */
/** The server sends the code as base64 under the deliberately unlabeled wire key `_c` (not
 * `code`/`codeBase64`) -- an encoding, not encryption (see InvitationService's docstring
 * server-side); the key name is obscurity, not protection. Decoded once here so every caller
 * just gets a plain `code` string and never has to know the wire key. */
function decodeCodeBase64(base64) {
    return base64 ? atob(base64) : null;
}

export async function generateInviteCode(orgId, allocation) {
    const res = await fetch(`${BASE}/${orgId}/invite-code`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allocation }),
    });
    const data = await requireJson(res, 'Failed to generate invite code');
    return { ...data, code: decodeCodeBase64(data._c) };
}

/** Whether this org currently has a live code, and its allocation/redeemed/expiresAt/code --
 * a live code CAN be re-viewed here (not just at generation), decoded from `_c` the same way
 * as generateInviteCode above. Call on modal open to decide whether to render the "active
 * code" panel or the plain generate form. */
export async function getInviteCodeStatus(orgId) {
    const res = await fetch(`${BASE}/${orgId}/invite-code`, { credentials: 'include' });
    const data = await requireJson(res, 'Failed to load invite code status');
    return { ...data, code: decodeCodeBase64(data._c) };
}

export async function revokeInviteCode(orgId) {
    const res = await fetch(`${BASE}/${orgId}/invite-code`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return requireJson(res, 'Failed to revoke invite code');
}

// ── Join requests ─────────────────────────────────────────────────────────

/** Not org-scoped in the URL -- the caller only has a code in hand, not an orgId yet (the
 * server resolves which org the code belongs to). */
export async function submitJoinCode(code) {
    const res = await fetch(`${BASE}/join-requests`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
    });
    return requireJson(res, 'Failed to submit invite code');
}

/** PENDING-only requests for the org (OWNER/ADMIN only). */
export async function getOrgJoinRequests(orgId) {
    const res = await fetch(`${BASE}/${orgId}/join-requests`, { credentials: 'include' });
    return requireJson(res, 'Failed to load join requests');
}

/** A single join request regardless of status (OWNER/ADMIN only) -- what the review page
 * loads, so it can render an already-decided request's resolved state too. */
export async function getJoinRequest(orgId, requestId) {
    const res = await fetch(`${BASE}/${orgId}/join-requests/${requestId}`, { credentials: 'include' });
    return requireJson(res, 'Failed to load join request');
}

/** `decision` is 'APPROVE' | 'REJECT'. A 409 means another admin already decided this
 * request -- callers should treat that as "refresh, someone else handled it," not a
 * generic error toast (see JoinRequestReviewPage). */
export async function decideJoinRequest(orgId, requestId, decision) {
    const res = await fetch(`${BASE}/${orgId}/join-requests/${requestId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
    });
    return requireJson(res, 'Failed to record decision');
}
