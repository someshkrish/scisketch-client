/**
 * notificationsApi.js
 * Client-side wrapper for the notification inbox (bell + panel in TopNavBar), backed by
 * the real Spring endpoints under /notifications/v1 -- a separate top-level resource from
 * /organizations/v1 since a notification isn't scoped to a single org (a user can be
 * notified about activity in any org they belong to).
 *
 * Mirrors organizationsApi.js's requireJson() conventions exactly: "200 OK but not real
 * JSON" is treated as a failure (guards against a dev server's SPA fallback answering an
 * unmatched /api/... path with index.html and a 200), and every thrown error carries
 * `.status` so callers can distinguish an authoritative HTTP status from a network-level
 * failure. See organizationsApi.js's own docstring for the full reasoning.
 */

const BASE = '/api/notifications/v1';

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

/** Spring Data Page shape: { content, totalElements, number, last, ... }, newest first. */
export async function getNotifications({ page = 0, size = 10 } = {}) {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    const res = await fetch(`${BASE}/me?${params}`, { credentials: 'include' });
    return requireJson(res, 'Failed to load notifications');
}

export async function getUnreadCount() {
    const res = await fetch(`${BASE}/me/unread-count`, { credentials: 'include' });
    return requireJson(res, 'Failed to load unread count');
}

/** Marks everything currently unread as read in one shot. Call this the moment the
 * notification panel opens -- not per-item, and not tied to clicking "Review" on any one
 * row (see NotificationBell.jsx). */
export async function markAllRead() {
    const res = await fetch(`${BASE}/me/mark-read`, {
        method: 'POST',
        credentials: 'include',
    });
    return requireJson(res, 'Failed to mark notifications read');
}
