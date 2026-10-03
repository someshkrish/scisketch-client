import { fetchGraphEditContext, uploadImage } from '@/services';
import { buildChartRequestForGraph } from '@/features/graph/utils/graphChartRequest';

/**
 * Reads a graph's saved record (config, style, filters) and the rows of its sub-dataset file, and
 * builds the chart request that re-draws it. `request` is null when the graph cannot be re-drawn at
 * another resolution (its chart type needs settings that are not saved, or it has no rows); the
 * caller then offers only the resolution the graph was saved at.
 *
 * Both reads use the viewer's own access: edit-context needs VIEW on the graph's sketch, and the
 * sub-dataset file is readable by anyone who can view that sketch (FileAccessService).
 */
export async function loadGraphChartRequest(graphId) {
    const editContext = await fetchGraphEditContext(graphId);
    const filePath = editContext?.sub_dataset?.file_path;
    let rows = [];
    if (filePath) {
        const res = await fetch(`/api/s3/download/${filePath}`);
        if (res.ok) {
            const json = await res.json();
            rows = json.rows || json.data || [];
        }
    }
    return { editContext, request: buildChartRequestForGraph(editContext, rows) };
}

/**
 * Copies a graph's stored image into the user's own uploads (used when the graph cannot be re-drawn):
 * download the image, upload it as a new file. Returns the new file id.
 */
export async function copyImageToUploads(imageUrl, baseName = 'graph') {
    const res = await fetch(imageUrl, { credentials: 'include' });
    if (!res.ok) throw new Error(`Could not read the image (${res.status})`);
    const blob = await res.blob();
    const safe = String(baseName).replace(/[^A-Za-z0-9._() -]+/g, '_').slice(0, 100) || 'graph';
    const file = new File([blob], `${safe}.png`, { type: blob.type || 'image/png' });
    const { fileId } = await uploadImage(file);
    return fileId;
}

/** Natural pixel size of an image URL, or null if it cannot be read. */
export function loadImageSize(url) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => resolve(null);
        img.src = url;
    });
}
