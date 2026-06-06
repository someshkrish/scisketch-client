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
        throw new Error(`Failed to update dataset (${res.status})`);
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
