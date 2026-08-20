import React, { useEffect, useRef, useState } from 'react';
import { X, ImagePlus, Loader2, AlertCircle } from 'lucide-react';
import { uploadImage, listUploads } from '@/services';
import { svgStringToPathDescriptors } from '@/utils/PathGeometry';
import { buildSvgImportShape } from './IconsTemplatesPanel';

const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml';
// Phase 10a -- a placed image is scaled to fit this box (preserving aspect
// ratio) rather than a hardcoded 100x100, which would squash a real
// micrograph into a square. Natural sizes smaller than this are left alone.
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

const baseShapeFields = () => ({
    id: `upload-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    x: 100 + Math.random() * 50,
    y: 100 + Math.random() * 50,
    rotation: 0,
});

export const UploadsPanel = ({ isOpen, isClosing = false, onAddShape, onClose }) => {
    const [uploads, setUploads] = useState([]);
    const [loadingList, setLoadingList] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [placingFileId, setPlacingFileId] = useState(null);
    const [error, setError] = useState(null);
    const fileInputRef = useRef(null);

    useEffect(() => {
        let cancelled = false;
        listUploads()
            .then((rows) => { if (!cancelled) setUploads(rows); })
            .catch((e) => { if (!cancelled) setError(e.message); })
            .finally(() => { if (!cancelled) setLoadingList(false); });
        return () => { cancelled = true; };
    }, []);

    const placeAndClose = (shape) => {
        onAddShape(shape);
        onClose();
    };

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        setError(null);
        setUploading(true);
        try {
            const { fileId } = await uploadImage(file);

            if (isSvg(file.type) || isSvg(file.name)) {
                const svgText = await file.text();
                const svgImport = svgStringToPathDescriptors(svgText);
                const shape = svgImport && buildSvgImportShape(baseShapeFields(), svgImport);
                if (!shape) throw new Error('Could not parse this SVG');
                placeAndClose(shape);
            } else {
                const url = `/api/s3/download/${fileId}`;
                const { width, height } = await loadImageNaturalSize(url);
                const fitted = fitToBox(width, height, MAX_PLACED_DIM);
                placeAndClose({ ...baseShapeFields(), type: 'image', ...fitted, url });
            }

            setUploads((prev) => [
                { fileId, name: file.name, contentType: file.type, sizeMb: file.size / (1024 * 1024) },
                ...prev,
            ]);
        } catch (err) {
            console.error('Upload failed', err);
            setError(err.message || 'Upload failed');
        } finally {
            setUploading(false);
        }
    };

    const handleReuse = async (item) => {
        setError(null);
        setPlacingFileId(item.fileId);
        try {
            const url = `/api/s3/download/${item.fileId}`;
            if (isSvg(item.contentType) || isSvg(item.name)) {
                const res = await fetch(url);
                if (!res.ok) throw new Error(`Could not load image (${res.status})`);
                const svgText = await res.text();
                const svgImport = svgStringToPathDescriptors(svgText);
                const shape = svgImport && buildSvgImportShape(baseShapeFields(), svgImport);
                if (!shape) throw new Error('Could not parse this SVG');
                placeAndClose(shape);
            } else {
                const { width, height } = await loadImageNaturalSize(url);
                const fitted = fitToBox(width, height, MAX_PLACED_DIM);
                placeAndClose({ ...baseShapeFields(), type: 'image', ...fitted, url });
            }
        } catch (err) {
            console.error('Failed to place upload', err);
            setError(err.message || 'Failed to place image');
        } finally {
            setPlacingFileId(null);
        }
    };

    if (!isOpen) return null;

    return (
        <>
            <div
                className={isClosing ? 'panel-pop-out pointer-events-none' : 'panel-pop-in'}
                style={{
                    position: 'absolute',
                    left: 80,
                    top: '50%',
                    zIndex: 30,
                    transform: 'translateY(-50%)',
                    width: 380,
                    maxHeight: '82vh',
                    display: 'flex',
                    flexDirection: 'column',
                    background: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: 18,
                    boxShadow: '0 2px 8px rgba(15,23,42,.06), 0 16px 48px -16px rgba(15,23,42,.18)',
                    overflow: 'hidden',
                    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif",
                }}
            >
                <div style={{ padding: '18px 20px 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <div>
                        <div style={{ fontSize: 15, fontWeight: 620, letterSpacing: '-0.01em', color: '#0F172A' }}>
                            Uploads
                        </div>
                        <div style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}>
                            Bring your own image onto the canvas
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        style={{
                            width: 28, height: 28, border: 'none',
                            background: '#F1F5F9', borderRadius: 9,
                            color: '#475569', display: 'flex',
                            alignItems: 'center', justifyContent: 'center',
                            cursor: 'pointer', flexShrink: 0,
                            transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#E2E8F0'; e.currentTarget.style.color = '#0F172A'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#F1F5F9'; e.currentTarget.style.color = '#475569'; }}
                    >
                        <X size={14} />
                    </button>
                </div>

                <div style={{ padding: '16px 20px 0' }}>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept={ACCEPT}
                        onChange={handleFileChange}
                        style={{ display: 'none' }}
                    />
                    <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        style={{
                            width: '100%', height: 84,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
                            border: '1.5px dashed #CBD5E1', borderRadius: 12,
                            background: '#F8FAFC', color: '#475569',
                            cursor: uploading ? 'default' : 'pointer',
                            transition: 'border-color 0.15s ease, background 0.15s ease',
                        }}
                        onMouseEnter={e => { if (!uploading) { e.currentTarget.style.borderColor = '#2563EB'; e.currentTarget.style.background = '#EFF6FF'; } }}
                        onMouseLeave={e => { e.currentTarget.style.borderColor = '#CBD5E1'; e.currentTarget.style.background = '#F8FAFC'; }}
                    >
                        {uploading ? (
                            <>
                                <Loader2 size={20} className="animate-spin" />
                                <span style={{ fontSize: 12, fontWeight: 560 }}>Uploading…</span>
                            </>
                        ) : (
                            <>
                                <ImagePlus size={20} strokeWidth={1.5} />
                                <span style={{ fontSize: 12, fontWeight: 560 }}>Click to upload an image</span>
                                <span style={{ fontSize: 10.5, color: '#94A3B8' }}>PNG, JPEG, WebP or SVG</span>
                            </>
                        )}
                    </button>
                </div>

                {error && (
                    <div style={{
                        margin: '12px 20px 0', padding: '9px 11px',
                        display: 'flex', alignItems: 'flex-start', gap: 7,
                        background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10,
                        color: '#B91C1C', fontSize: 11.5,
                    }}>
                        <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                        <span>{error}</span>
                    </div>
                )}

                <div style={{ padding: '14px 20px 0', fontSize: 11, fontWeight: 620, letterSpacing: '.05em', textTransform: 'uppercase', color: '#64748B' }}>
                    Your uploads
                </div>

                <div style={{ flex: 1, overflowY: 'auto', padding: '10px 20px 20px' }}>
                    {loadingList ? (
                        <div style={{ textAlign: 'center', color: '#94A3B8', fontSize: 12.5, paddingTop: 24 }}>
                            Loading…
                        </div>
                    ) : uploads.length === 0 ? (
                        <div style={{ textAlign: 'center', color: '#94A3B8', fontSize: 12.5, paddingTop: 24 }}>
                            No uploads yet
                        </div>
                    ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                            {uploads.map((item) => (
                                <div
                                    key={item.fileId}
                                    onClick={() => handleReuse(item)}
                                    title={item.name}
                                    style={{
                                        border: '1px solid #E2E8F0',
                                        borderRadius: 10,
                                        overflow: 'hidden',
                                        cursor: placingFileId ? 'default' : 'pointer',
                                        opacity: placingFileId && placingFileId !== item.fileId ? 0.5 : 1,
                                        transition: 'border-color 0.15s ease, transform 0.15s ease',
                                    }}
                                    onMouseEnter={e => { e.currentTarget.style.borderColor = '#CBD5E1'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
                                    onMouseLeave={e => { e.currentTarget.style.borderColor = '#E2E8F0'; e.currentTarget.style.transform = 'translateY(0)'; }}
                                >
                                    <div style={{
                                        height: 62, background: '#F8FAFC',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    }}>
                                        {placingFileId === item.fileId ? (
                                            <Loader2 size={16} className="animate-spin" color="#94A3B8" />
                                        ) : (
                                            <img
                                                src={`/api/s3/download/${item.fileId}`}
                                                alt={item.name}
                                                style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                                            />
                                        )}
                                    </div>
                                    <div style={{
                                        padding: '5px 7px', borderTop: '1px solid #F1F5F9',
                                        fontSize: 10.5, color: '#475569',
                                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                    }}>
                                        {item.name}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <style>{`
                .panel-pop-in {
                    animation: panelPopIn 260ms cubic-bezier(0.22, 1, 0.36, 1);
                    transform-origin: left center;
                }
                @keyframes panelPopIn {
                    0% { opacity: 0; transform: translateY(-50%) translateX(-12px) scale(0.985); }
                    100% { opacity: 1; transform: translateY(-50%) translateX(0) scale(1); }
                }
                .panel-pop-out {
                    animation: panelPopOut 200ms cubic-bezier(0.4, 0, 1, 1) forwards;
                }
                @keyframes panelPopOut {
                    0% { opacity: 1; transform: translateY(-50%) translateX(0) scale(1); }
                    100% { opacity: 0; transform: translateY(-50%) translateX(-12px) scale(0.985); }
                }
            `}</style>
        </>
    );
};

export default UploadsPanel;
