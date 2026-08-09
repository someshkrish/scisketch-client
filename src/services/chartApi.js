/**
 * chartApi.js
 * Client-side wrappers for Matplotlib and scientific graphing rendering APIs.
 */

export async function generateChart(endpoint, body) {
    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        throw new Error(`Failed to generate chart (${res.status})`);
    }
    return res.json();
}
