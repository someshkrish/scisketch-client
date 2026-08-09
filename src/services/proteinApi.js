/**
 * proteinApi.js
 * Client-side wrappers for the PDB protein builder APIs.
 */

export async function listProteins({ page, size, sourceType }) {
    let url = `/api/protein/v1/list?page=${page}&size=${size}`;
    if (sourceType) url += `&sourceType=${sourceType}`;
    
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to fetch protein list (${response.status})`);
    }
    return response.json();
}

export async function saveRecentProtein(formData) {
    const response = await fetch('/api/protein/v1/recent', {
        method: 'POST',
        body: formData,
    });
    if (!response.ok) {
        throw new Error('Failed to process structure snapshot');
    }
    return response.json();
}

export async function deleteRecentProtein(id) {
    const response = await fetch(`/api/protein/v1/recent/${id}`, {
        method: 'DELETE',
    });
    if (!response.ok) {
        throw new Error(`Failed to delete structure (${response.status})`);
    }
    return response.json();
}
