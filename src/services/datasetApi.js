/**
 * datasetApi.js
 * Client-side wrappers for the dataset CRUD, analysis saving, and upload APIs.
 */

export async function fetchProjectDatasets(projectId) {
    const res = await fetch(`/api/datasets/project/${projectId}`);
    if (!res.ok) {
        throw new Error(`Failed to load datasets (${res.status})`);
    }
    return res.json();
}

export async function createDataset({ name, data, project_id, project_metadata }) {
    const res = await fetch('/api/datasets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, data, project_id, project_metadata }),
    });
    if (!res.ok) {
        throw new Error(`Failed to create dataset (${res.status})`);
    }
    return res.json();
}

export async function updateDataset(backendId, patch) {
    const res = await fetch(`/api/datasets/${backendId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
    });
    if (!res.ok) {
        // status lets the dataset page tell an expired session (401) from a server error (AS2).
        throw Object.assign(new Error(`Failed to update dataset (${res.status})`), { status: res.status });
    }
    return res.json();
}

export async function deleteDataset(backendId) {
    const res = await fetch(`/api/datasets/${backendId}`, {
        method: 'DELETE',
    });
    if (!res.ok) {
        throw new Error(`Failed to delete dataset (${res.status})`);
    }
    if (res.status === 204) {
        return { success: true };
    }
    return res.json();
}

export async function uploadDatasetFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/datasets/upload', {
        method: 'POST',
        body: formData,
    });
    if (!res.ok) {
        throw new Error(`Failed to upload file (${res.status})`);
    }
    return res.json();
}

export async function saveAnalysis(datasetId, analysisData) {
    const res = await fetch(`/api/datasets/${datasetId}/analyses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(analysisData),
    });
    if (!res.ok) {
        throw new Error(`Failed to save analysis (${res.status})`);
    }
    return res.json();
}

export async function fetchGraphs({ projectId, datasetId, search, page = 0, size = 10, sortBy = 'createdAt', sortDir = 'desc' }) {
    const params = new URLSearchParams({
        projectId,
        page,
        size,
        sortBy,
        sortDir
    });
    if (datasetId !== undefined && datasetId !== null && datasetId !== '' && datasetId !== 'all') {
        params.append('datasetId', datasetId);
    }
    if (search !== undefined && search !== null && search !== '') {
        params.append('search', search);
    }
    const res = await fetch(`/api/graphs?${params.toString()}`);
    if (!res.ok) {
        throw new Error(`Failed to fetch graphs (${res.status})`);
    }
    return res.json();
}

export async function fetchGraphEditContext(graphId) {
    const res = await fetch(`/api/graphs/${graphId}/edit-context`);
    if (!res.ok) {
        throw new Error(`Failed to fetch graph edit context (${res.status})`);
    }
    return res.json();
}

export async function deleteGraph(graphId) {
    const res = await fetch(`/api/graphs/${graphId}`, {
        method: 'DELETE',
    });
    if (!res.ok) {
        throw new Error(`Failed to delete graph (${res.status})`);
    }
    if (res.status === 204) {
        return { success: true };
    }
    return res.json();
}

export async function updateGraphConfig(graphId, payload) {
    const res = await fetch(`/api/graphs/${graphId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    if (!res.ok) {
        throw new Error(`Failed to update graph config (${res.status})`);
    }
    return res.json();
}


