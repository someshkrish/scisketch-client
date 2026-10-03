import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/features/i18n';
import { useEntitlement } from '@/features/entitlements';
import { DPI as POSTER_DPI } from '@/features/poster/posterConstants';
import { importGraph, importSlide, importErrorKey, uploadImage } from '@/services';
import AddImageMenu from './AddImageMenu';
import IllustrationPickerModal from './IllustrationPickerModal';
import SlidePickerPopup from './SlidePickerPopup';
import GraphPickerModal from './GraphPickerModal';
import ResolutionDialog from './ResolutionDialog';
import { copyImageToUploads, loadGraphChartRequest, loadImageSize } from '../graphSource';

/**
 * Everything that happens after the user clicks "Add image" on an empty poster image frame:
 * the three-way menu, the illustration / slide / graph pickers, the resolution step, and finally
 * placing the chosen image on the frame.
 *
 * Props
 *   request   {nodeId, anchor:{x,y}, widthPx, heightPx} for the clicked frame, or null (nothing open)
 *   sketchId  the poster being edited (import target); a missing/local id disables the two server-backed sources
 *   onApply   (nodeId, properties) -> void   properties: {url, fileId, importDpi?, imagePxW?, imagePxH?}
 *   onClose   () -> void
 *
 * Flow:  menu -> illustration list -> slide popup -> resolution -> import -> onApply
 *                 menu -> graph picker -> (resolution -> import) | (upload placed directly) -> onApply
 *                 menu -> device file chooser -> upload -> onApply
 *
 * Imports always create a NEW upload owned by the user (see ImageImportService): the poster keeps no
 * link to the slide or graph it came from.
 */
export default function PosterImageImport({ request, sketchId, onApply, onClose }) {
    const { t } = useI18n();
    const { maxExportDpi } = useEntitlement();
    const [step, setStep] = useState('menu');
    const [illustration, setIllustration] = useState(null);
    const [source, setSource] = useState(null);          // {kind:'slide', illustration, slide} | {kind:'graph', graph, original, request}
    const [busyId, setBusyId] = useState(null);
    const [importing, setImporting] = useState(false);
    const [error, setError] = useState(null);
    const fileInput = useRef(null);

    const nodeId = request?.nodeId;
    useEffect(() => {          // a new frame was clicked: start over at the menu
        setStep('menu');
        setIllustration(null);
        setSource(null);
        setBusyId(null);
        setImporting(false);
        setError(null);
    }, [nodeId]);

    const canImport = typeof sketchId === 'string' && sketchId !== '' && !sketchId.startsWith('local-');

    const place = useCallback((props) => {
        onApply(nodeId, props);
        onClose();
    }, [nodeId, onApply, onClose]);

    // ---- upload from device (also the fallback for a graph that cannot be re-drawn) ----
    const placeUpload = useCallback(async (fileId, extra = {}) => {
        const url = `/api/s3/download/${fileId}`;
        const size = await loadImageSize(url);
        // importDpi is cleared so replacing an imported image with a plain upload leaves no stale resolution behind.
        place({ url, fileId, imagePxW: size?.width, imagePxH: size?.height, importDpi: null, ...extra });
    }, [place]);

    const uploadFromDevice = useCallback(async (file) => {
        setError(null);
        setImporting(true);
        try {
            const { fileId } = await uploadImage(file);
            await placeUpload(fileId);
        } catch (e) {
            setError(e.message || t('imageImport.error.generic'));
            setImporting(false);
        }
    }, [placeUpload, t]);

    const handleMenu = (id) => {
        if (id === 'device') {
            fileInput.current?.click();
        } else if (canImport) {
            setStep(id === 'illustration' ? 'illustrations' : 'graphs');
        }
    };

    // ---- graph chosen: read its saved record, then ask for a resolution (or, if it cannot be re-drawn, only the saved one) ----
    const pickGraph = async (graph) => {
        setError(null);
        setBusyId(graph.id);
        try {
            const { request: chartRequest } = await loadGraphChartRequest(graph.id);
            setSource({ kind: 'graph', graph, request: chartRequest, original: !chartRequest });
            setStep('resolution');
        } catch (e) {
            setError(t(importErrorKey(e)));
        } finally {
            setBusyId(null);
        }
    };

    const pickUpload = async (upload) => {
        setBusyId(upload.fileId);
        try {
            await placeUpload(upload.fileId);
        } finally {
            setBusyId(null);
        }
    };

    // ---- confirm the resolution: render + store, then place ----
    const confirm = async ({ dpi, original }) => {
        setError(null);
        setImporting(true);
        try {
            if (source.kind === 'slide') {
                const result = await importSlide({
                    targetSketchId: sketchId,
                    sketchId: source.illustration.id,
                    slideId: source.slide.slideId,
                    dpi,
                    frameWidthIn: request.widthPx / POSTER_DPI,
                    frameHeightIn: request.heightPx / POSTER_DPI,
                });
                place({ url: result.url, fileId: result.fileId, importDpi: result.dpi, imagePxW: result.width, imagePxH: result.height });
            } else if (original) {
                const fileId = await copyImageToUploads(source.graph.imageUrl, source.graph.name);
                await placeUpload(fileId);
            } else {
                const result = await importGraph({
                    targetSketchId: sketchId,
                    graphId: source.graph.id,
                    chartType: source.request.chartType,
                    body: source.request.body,
                    dpi,
                });
                place({ url: result.url, fileId: result.fileId, importDpi: result.dpi, imagePxW: result.width, imagePxH: result.height });
            }
        } catch (e) {
            setError(e.status ? t(importErrorKey(e)) : e.message || t('imageImport.error.generic'));
            setImporting(false);
        }
    };

    if (!request) return null;

    return (
        <>
            <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) uploadFromDevice(file);
                }}
            />

            {step === 'menu' && (
                <AddImageMenu
                    anchor={request.anchor}
                    disabledIds={canImport ? [] : ['illustration', 'graph']}
                    disabledHint={t('imageImport.menu.signInRequired')}
                    onSelect={handleMenu}
                    onClose={onClose}
                />
            )}

            {(step === 'illustrations' || step === 'slides') && (
                <IllustrationPickerModal
                    onClose={onClose}
                    onPick={(ill) => { setIllustration(ill); setStep('slides'); }}
                />
            )}

            {step === 'slides' && illustration && (
                <SlidePickerPopup
                    illustration={illustration}
                    onClose={onClose}
                    onBack={() => setStep('illustrations')}
                    onPick={(slide) => { setSource({ kind: 'slide', illustration, slide }); setError(null); setStep('resolution'); }}
                />
            )}

            {step === 'graphs' && (
                <GraphPickerModal
                    onClose={onClose}
                    onPickGraph={pickGraph}
                    onPickUpload={pickUpload}
                    onUploadFile={uploadFromDevice}
                    busyId={busyId}
                />
            )}

            {step === 'resolution' && source && (
                <ResolutionDialog
                    kind={source.kind}
                    title={source.kind === 'slide' ? `${source.illustration.name} · ${source.slide.name}` : source.graph.name}
                    frame={{ widthPx: request.widthPx, heightPx: request.heightPx }}
                    pixelsPerInch={POSTER_DPI}
                    original={source.kind === 'graph' && source.original}
                    maxDpi={maxExportDpi}
                    busy={importing}
                    error={error}
                    onConfirm={confirm}
                    onBack={() => { setError(null); setStep(source.kind === 'slide' ? 'slides' : 'graphs'); }}
                    onClose={onClose}
                />
            )}

            {error && step !== 'resolution' && (
                <div role="alert" className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 shadow-lg" style={{ zIndex: 10070 }}>
                    {error}
                </div>
            )}
        </>
    );
}
