import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, BarChart3, Loader2, Plus, Search, Upload, X } from 'lucide-react';
import { useI18n } from '@/features/i18n';
import { Pagination } from '@/components/ui';
import { listImportGraphs, importGraph, importErrorKey } from '@/services';
import { useEntitlement } from '@/features/entitlements';
import { createGraphProject } from '@/features/dashboard/createGraphProject';
import { uploadAndBuildImageShape, buildImageShapeFromExistingUpload } from '@/utils/imageIngest';
import usePagedList from '../hooks/usePagedList';
import useDebouncedValue from '../hooks/useDebouncedValue';
import ThumbCard, { Badge } from './ThumbCard';
import ResolutionDialog from './ResolutionDialog';
import { permissionLabel } from './IllustrationPickerModal';
import { copyImageToUploads, loadGraphChartRequest } from '../graphSource';

const PAGE_SIZE = 6;   // two columns x three rows
const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml';

// Placement from the panel (not drop/paste, which position at the cursor): a small random offset so
// repeated placements do not stack exactly. Same convention as UploadsPanel.
const placementOffset = () => ({ x: 100 + Math.random() * 50, y: 100 + Math.random() * 50 });

/**
 * The illustration's "Graphs" panel (left rail). Create a graph, import a graph PNG from the device, or
 * pick one of the user's graphs (Mine) or graphs shared with them (Shared), six to a page.
 *
 * Picking a graph asks for a resolution and renders a NEW image from it (see ImageImportService), then
 * places that image on the slide; the slide keeps no link to the graph. A graph that cannot be re-drawn
 * is copied at the resolution it was saved at.
 *
 * Props: isOpen, isClosing, onClose, onAddShape(shape), sketchId (the illustration being edited).
 */
export default function GraphsPanel({ isOpen, isClosing = false, onAddShape, onClose, sketchId }) {
    const { t } = useI18n();
    const { maxExportDpi } = useEntitlement();
    const [scope, setScope] = useState('mine');
    const [search, setSearch] = useState('');
    const q = useDebouncedValue(search.trim());
    const [creating, setCreating] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [picked, setPicked] = useState(null);     // {graph, request, original} -> resolution dialog
    const [importing, setImporting] = useState(false);
    const [error, setError] = useState(null);
    const fileInput = useRef(null);

    const canImport = typeof sketchId === 'string' && sketchId !== '' && !sketchId.startsWith('local-');

    const list = usePagedList(
        (page) => listImportGraphs({ scope, search: q, page, size: PAGE_SIZE }),
        [scope, q],
    );

    // Coming back from the graph editor tab: show the graph that was just made.
    const { reload } = list;
    useEffect(() => {
        window.addEventListener('focus', reload);
        return () => window.removeEventListener('focus', reload);
    }, [reload]);

    const placeAndClose = useCallback((shape) => {
        onAddShape({ ...shape, ...placementOffset() });
        onClose();
    }, [onAddShape, onClose]);

    const handleCreate = async () => {
        setError(null);
        setCreating(true);
        try {
            const project = await createGraphProject();
            window.open(`/analysis?projectId=${project.id}`, '_blank', 'noopener');
        } catch (e) {
            setError(e.message || t('imageImport.error.generic'));
        } finally {
            setCreating(false);
        }
    };

    const handleFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setError(null);
        setUploading(true);
        try {
            const { shape } = await uploadAndBuildImageShape(file);
            placeAndClose(shape);
        } catch (err) {
            setError(err.message || t('sketch.uploadsPanel.uploadFailed'));
        } finally {
            setUploading(false);
        }
    };

    const pickGraph = async (graph) => {
        setError(null);
        setBusyId(graph.id);
        try {
            const { request } = await loadGraphChartRequest(graph.id);
            setPicked({ graph, request, original: !request });
        } catch (e) {
            setError(t(importErrorKey(e)));
        } finally {
            setBusyId(null);
        }
    };

    const confirm = async ({ dpi, original }) => {
        setError(null);
        setImporting(true);
        try {
            let fileId;
            if (original) {
                fileId = await copyImageToUploads(picked.graph.imageUrl, picked.graph.name);
            } else {
                const result = await importGraph({
                    targetSketchId: sketchId,
                    graphId: picked.graph.id,
                    chartType: picked.request.chartType,
                    body: picked.request.body,
                    dpi,
                });
                fileId = result.fileId;
            }
            const shape = await buildImageShapeFromExistingUpload(fileId, 'image/png', picked.graph.name);
            setPicked(null);
            placeAndClose(shape);
        } catch (e) {
            setError(e.status ? t(importErrorKey(e)) : e.message || t('imageImport.error.generic'));
        } finally {
            setImporting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <>
            <div
                className={isClosing ? 'panel-pop-out pointer-events-none' : 'panel-pop-in'}
                style={{
                    position: 'absolute', left: 80, top: '50%', zIndex: 30, transform: 'translateY(-50%)',
                    width: 380, height: 'min(700px, 86vh)', display: 'flex', flexDirection: 'column',
                    background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 18,
                    boxShadow: '0 2px 8px rgba(15,23,42,.06), 0 16px 48px -16px rgba(15,23,42,.18)', overflow: 'hidden',
                    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif",
                }}
            >
                <div className="flex items-start justify-between px-5 pt-[18px]">
                    <div>
                        <div className="text-[15px] font-semibold tracking-tight text-slate-900">{t('imageImport.panel.title')}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{t('imageImport.panel.subtitle')}</div>
                    </div>
                    <button type="button" onClick={onClose} aria-label={t('common.close')} className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200">
                        <X size={14} />
                    </button>
                </div>

                <div className="grid grid-cols-2 gap-2 px-5 pt-4">
                    <button
                        type="button"
                        onClick={handleCreate}
                        disabled={creating}
                        className="flex flex-col items-center gap-1 rounded-xl border-[1.5px] border-dashed border-[#2F8F6A] bg-[#E8F5E9] px-2 py-3 text-xs font-semibold text-[#2D4A3E] transition-colors enabled:hover:bg-[#d7ecd9] disabled:opacity-60"
                    >
                        {creating ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
                        {t('imageImport.panel.create')}
                    </button>
                    <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        disabled={uploading}
                        className="flex flex-col items-center gap-1 rounded-xl border-[1.5px] border-dashed border-[#2F8F6A] bg-[#E8F5E9] px-2 py-3 text-xs font-semibold text-[#2D4A3E] transition-colors enabled:hover:bg-[#d7ecd9] disabled:opacity-60"
                    >
                        {uploading ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
                        {t('imageImport.panel.importPng')}
                    </button>
                    <input ref={fileInput} type="file" accept={ACCEPT} className="hidden" onChange={handleFile} />
                </div>

                <div className="px-5 pt-3">
                    <label className="flex items-center gap-2 rounded-lg border border-[#D1D5D0] bg-[#FAFAF8] px-2.5 py-1.5 text-sm focus-within:border-[#2F8F6A]">
                        <Search size={14} className="text-gray-400" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('imageImport.graphs.search')}
                            className="w-full bg-transparent outline-none placeholder:text-gray-400"
                        />
                    </label>
                </div>

                <div className="flex gap-1 px-5 pb-1.5 pt-2.5" role="tablist">
                    {[['mine', t('imageImport.tab.mine')], ['shared', t('imageImport.tab.shared')]].map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={scope === id}
                            onClick={() => setScope(id)}
                            className={`rounded-full px-3 py-1 text-[12.5px] font-medium ${scope === id ? 'bg-[#E8F5E9] text-[#2D4A3E]' : 'text-gray-500 hover:bg-[#EFF1E9]'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {!canImport && (
                    <div className="mx-5 mb-1 rounded-lg bg-[#EFF1E9] px-3 py-2 text-[11.5px] text-gray-600">{t('imageImport.menu.signInRequired')}</div>
                )}

                {error && (
                    <div role="alert" className="mx-5 mb-1 mt-1 flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50 px-2.5 py-2 text-[11.5px] text-red-700">
                        <AlertCircle size={14} className="mt-px shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                <div className="min-h-[140px] flex-1 overflow-y-auto px-5 pb-2 pt-1">
                    {list.error ? (
                        <div className="flex flex-col items-center gap-2 pt-8 text-center text-[12.5px] text-gray-500">
                            <span>{t(importErrorKey(list.error))}</span>
                            <button type="button" onClick={list.reload} className="rounded-lg border border-[#D1D5D0] px-3 py-1.5 text-xs font-semibold hover:bg-[#EFF1E9]">{t('imageImport.retry')}</button>
                        </div>
                    ) : list.loading && list.items.length === 0 ? (
                        <div className="grid grid-cols-2 gap-2.5" aria-hidden="true">
                            {Array.from({ length: PAGE_SIZE }).map((_, i) => <div key={i} className="h-[128px] animate-pulse rounded-[10px] bg-[#EFF1E9]" />)}
                        </div>
                    ) : list.items.length === 0 ? (
                        <div className="flex flex-col items-center gap-1 pt-8 text-center text-[12.5px] text-gray-500">
                            <BarChart3 size={28} className="text-gray-300" />
                            <strong className="text-gray-700">{scope === 'shared' ? t('imageImport.panel.emptySharedTitle') : t('imageImport.panel.emptyTitle')}</strong>
                            <span>{scope === 'shared' ? t('imageImport.graphs.emptyShared') : t('imageImport.panel.emptyBody')}</span>
                        </div>
                    ) : (
                        <div className={`grid grid-cols-2 gap-2.5 ${list.loading ? 'opacity-60' : ''}`}>
                            {list.items.map((graph) => (
                                <ThumbCard
                                    key={graph.id}
                                    imageUrl={graph.imageUrl}
                                    imageHeight={84}
                                    placeholder={<BarChart3 size={20} className="text-gray-300" />}
                                    title={graph.name}
                                    badge={scope === 'shared' ? <Badge>{permissionLabel(t, graph.permission)}</Badge> : null}
                                    subtitle={graph.type}
                                    loading={busyId === graph.id}
                                    disabled={!canImport || !!busyId}
                                    onClick={() => pickGraph(graph)}
                                />
                            ))}
                        </div>
                    )}
                </div>

                <div className="border-t border-slate-100 px-5 py-2">
                    <Pagination
                        compact
                        page={list.page}
                        totalPages={list.totalPages}
                        totalElements={list.totalElements}
                        pageSize={PAGE_SIZE}
                        onPageChange={list.setPage}
                        disabled={list.loading}
                    />
                </div>
            </div>

            {picked && (
                <ResolutionDialog
                    kind="graph"
                    title={picked.graph.name}
                    frame={null}
                    original={picked.original}
                    maxDpi={maxExportDpi}
                    busy={importing}
                    error={error}
                    onConfirm={confirm}
                    onBack={() => { setError(null); setPicked(null); }}
                    onClose={() => { setError(null); setPicked(null); }}
                />
            )}

            <style>{`
                .panel-pop-in { animation: panelPopIn 260ms cubic-bezier(0.22, 1, 0.36, 1); transform-origin: left center; }
                @keyframes panelPopIn {
                    0% { opacity: 0; transform: translateY(-50%) translateX(-12px) scale(0.985); }
                    100% { opacity: 1; transform: translateY(-50%) translateX(0) scale(1); }
                }
                .panel-pop-out { animation: panelPopOut 200ms cubic-bezier(0.4, 0, 1, 1) forwards; }
                @keyframes panelPopOut {
                    0% { opacity: 1; transform: translateY(-50%) translateX(0) scale(1); }
                    100% { opacity: 0; transform: translateY(-50%) translateX(-12px) scale(0.985); }
                }
            `}</style>
        </>
    );
}
