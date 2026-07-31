/**
 * storageApi.js
 * Client-side wrapper for the object-storage usage breakdown API.
 */

const BASE = '/api/storage/v1';

/**
 * Fetch the current user's storage usage broken down by category.
 * @returns {Promise<{totalMb: number, categories: Array<{category: string, sizeMb: number}>}>}
 */
export async function getStorageUsage() {
    const res = await fetch(`${BASE}/usage`, { credentials: 'include' });
    if (!res.ok) {
        throw new Error(`Failed to load storage usage (${res.status})`);
    }
    return res.json();
}
