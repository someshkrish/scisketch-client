/**
 * analyticsApi.js
 * Client-side wrappers for backend mathematics/statistics APIs.
 */

export async function calculateRegression({ points, type, order }) {
    const response = await fetch('/api/analytics/regression', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            points,
            type,
            order,
        }),
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Calculation failed on server.');
    }
    return data;
}
