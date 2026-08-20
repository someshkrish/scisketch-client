/**
 * adminUsersApi.js
 * Phase 5b -- role management for already-signed-up accounts.
 */

const BASE = '/api/admin/v1/users';

export async function listUsers() {
    const res = await fetch(BASE);
    if (!res.ok) {
        throw new Error(`Failed to load users (${res.status})`);
    }
    return res.json();
}

export async function updateUserRole(userId, role) {
    const res = await fetch(`${BASE}/${userId}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
    });
    if (!res.ok) {
        let message = `Failed to update role (${res.status})`;
        try {
            const body = await res.json();
            if (body?.error) message = body.error;
        } catch (e) {
            // Non-JSON error body -- fall back to the status.
        }
        throw new Error(message);
    }
    return res.json();
}
