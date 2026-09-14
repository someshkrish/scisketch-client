/**
 * storageApi.js
 * Client-side wrapper for the object-storage usage breakdown API.
 */

const BASE = '/api/storage/v1';

/**
 * Fetch the active workspace's combined storage usage (every file actually
 * created in it, not just its members' personal totals) broken down by
 * category. OWNER/ADMIN only -- the server 403s anyone else. Which workspace
 * is "active" is resolved server-side from the session cookie (see
 * CurrentOrgContext), not sent by the client.
 * @returns {Promise<{totalMb: number, categories: Array<{category: string, sizeMb: number}>}>}
 */
export async function getStorageUsage() {
    const res = await fetch(`${BASE}/usage`, { credentials: 'include' });
    if (!res.ok) {
        throw new Error(`Failed to load storage usage (${res.status})`);
    }
    return res.json();
}
