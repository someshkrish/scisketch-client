import { uploadImage } from '@/services';
import { svgStringToPathDescriptors } from '@/utils/PathGeometry';
import { buildSvgImportShape } from '@/features/sketch/components/IconsTemplatesPanel';

// Phase 10a/10b -- the one place a raster or SVG image file becomes a
// scene-graph shape, shared by the Uploads panel (click-to-upload and
// reuse), canvas file-drop, and clipboard paste, so there is exactly one
// ingest implementation per the spec.
const MAX_PLACED_DIM = 480;

function fitToBox(width, height, maxDim) {
    if (!width || !height) return { width: maxDim, height: maxDim };
    if (width <= maxDim && height <= maxDim) return { width, height };
    const scale = maxDim / Math.max(width, height);
    return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function loadImageNaturalSize(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => reject(new Error('Could not read the image'));
        img.src = url;
    });
}

function isSvg(nameOrType) {
    return (nameOrType || '').toLowerCase().includes('svg');
}

function baseShapeFields() {
    return {
        id: `upload-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        x: 0,
        y: 0,
        rotation: 0,
    };
}

async function buildShapeFromSvgText(svgText) {
    const svgImport = svgStringToPathDescriptors(svgText);
    const shape = svgImport && buildSvgImportShape(baseShapeFields(), svgImport);
    if (!shape) throw new Error('Could not parse this SVG');
    return shape;
}

async function buildShapeFromRasterUrl(url) {
    const { width, height } = await loadImageNaturalSize(url);
    const fitted = fitToBox(width, height, MAX_PLACED_DIM);
    return { ...baseShapeFields(), type: 'image', ...fitted, url };
}

/** Uploads a new File and returns {shape, fileId} — x/y are left at 0 for the caller to position. */
export async function uploadAndBuildImageShape(file) {
    const { fileId } = await uploadImage(file);
    if (isSvg(file.type) || isSvg(file.name)) {
        const svgText = await file.text();
        return { shape: await buildShapeFromSvgText(svgText), fileId };
    }
    const url = `/api/s3/download/${fileId}`;
    return { shape: await buildShapeFromRasterUrl(url), fileId };
}

/** Builds a shape from an already-uploaded file (no re-upload) — used by the Uploads panel's reuse grid. */
export async function buildImageShapeFromExistingUpload(fileId, contentType, name) {
    const url = `/api/s3/download/${fileId}`;
    if (isSvg(contentType) || isSvg(name)) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Could not load image (${res.status})`);
        return buildShapeFromSvgText(await res.text());
    }
    return buildShapeFromRasterUrl(url);
}

export function isImageFile(file) {
    if (!file) return false;
    if (/^image\//.test(file.type)) return true;
    return /\.(png|jpe?g|webp|svg)$/i.test(file.name || '');
}
