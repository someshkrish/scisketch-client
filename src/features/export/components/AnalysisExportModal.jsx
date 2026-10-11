/**
 * AnalysisExportModal.jsx
 *
 * Dedicated modal for exporting datasets (as CSV) and graphs (as high-DPI PNG/JPEG)
 * from the Analysis Workspace, with processing handled on the Python backend.
 */

import React, { useState, useEffect, useRef, useMemo } from "react";
import MessageBox from "@/components/ui/MessageBox";
import { triggerExport, pollExportStatus } from "@/services";
import {
  X, Download, Shield, ChevronDown, Check,
  FileSpreadsheet, FileImage, Layers
} from "lucide-react";
import { useI18n } from "@/features/i18n";

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const DPI_MARKERS  = [72, 150, 300, 600];
const COLOR_SPACES = ["RGB (Screen)", "Grayscale"];

// ─────────────────────────────────────────────────────────────────────────────
// Generic helpers
// ─────────────────────────────────────────────────────────────────────────────

const safeName = (s) => (s || "file").replace(/[^a-z0-9_\-]/gi, "_");

const triggerDownload = async (url, filename) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Fetch failed");
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename || "download";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
  } catch (err) {
    console.error("Download fetch failed, falling back to anchor:", err);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "download";
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// UI sub-components
// ─────────────────────────────────────────────────────────────────────────────

const CustomSelect = ({ value, onChange, options }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 h-10 px-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-800 font-medium hover:border-gray-300 transition-all">
        <span className="truncate">{value}</span>
        <ChevronDown size={14} className={`text-gray-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute z-50 top-[calc(100%+4px)] left-0 right-0 bg-white border border-gray-200 rounded-xl shadow-xl py-1 overflow-hidden">
          {options.map((opt) => (
            <button type="button" key={opt}
              onClick={() => { onChange(opt); setOpen(false); }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-50 transition-colors ${
                value === opt ? "text-[#2D4A3E] font-semibold bg-[#EFF1E9]" : "text-gray-700"
              }`}>
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const DpiSlider = ({ dpi, onChange }) => {
  const min = 72, max = 600;
  const pct = ((dpi - min) / (max - min)) * 100;
  return (
    <div className="space-y-3">
      <div className="relative h-1.5 rounded-full bg-gray-200">
        <div className="absolute top-0 left-0 h-full rounded-full bg-[#2F8F6A]" style={{ width: `${pct}%` }} />
        <input type="range" min={min} max={max} value={dpi}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        <div className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-[3px] border-[#2F8F6A] shadow-md pointer-events-none"
          style={{ left: `calc(${pct}% - 8px)` }} />
      </div>
      <div className="relative h-4">
        {DPI_MARKERS.map((m) => {
          const mp = ((m - min) / (max - min)) * 100;
          return (
            <button type="button" key={m} onClick={() => onChange(m)}
              className={`absolute text-[10px] font-medium -translate-x-1/2 hover:text-[#2F8F6A] transition-colors ${
                dpi === m ? "text-[#2F8F6A] font-bold" : "text-gray-400"
              }`}
              style={{ left: `${mp}%` }}>
              {m}{m === 300 ? " ★" : ""}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// AnalysisExportModal
// ─────────────────────────────────────────────────────────────────────────────

const AnalysisExportModal = ({
  isOpen,
  onClose,
  datasets = [],
  sketchId,
}) => {
  const { t } = useI18n();
  const [selectedItem, setSelectedItem] = useState(null);
  const [imgFormat,    setImgFormat]    = useState("PNG");
  const [colorSpace,   setColorSpace]   = useState("RGB (Screen)");
  const [dpi,          setDpi]          = useState(150);
  const [isExporting,  setIsExporting]  = useState(false);
  const [progressLabel, setProgressLabel] = useState("");
  const [toast, setToast] = useState(null);
  const showError = (message) => setToast({ type: "error", title: t('export.modal.exportFailedTitle'), message });
  const showWarning = (message) => setToast({ type: "warning", title: t('export.modal.cannotExportTitle'), message });

  const backdropRef = useRef(null);

  // ── Compute Datasets and Graphs List ────────────────────────────────────────
  const { datasetsList, graphsList } = useMemo(() => {
    const dsList = [];
    const gList = [];

    datasets.forEach((ds, dsIndex) => {
      const normalisedCols = (() => {
        const c = ds.columns;
        if (c && c.length > 0) {
          if (typeof c[0] === "string") return c;
          if (c[0]?.name)             return c.map((x) => x.name);
        }
        return Object.keys(ds.data?.[0] || {});
      })();

      dsList.push({
        type: "dataset",
        dsIndex,
        name: ds.name,
        data: ds.data || [],
        columns: normalisedCols,
      });

      if (ds.items) {
        ds.items.forEach((item, itemIndex) => {
          const isInternal =
            item.isInternal === true ||
            (item.subdatasetname || item.name || "")
              .toLowerCase()
              .includes("subdata");

          if (!isInternal) {
            const itemCols =
              item.subdatasetcolumnname ||
              Object.keys(item.subdatasetdata?.[0] || {});
            dsList.push({
              type: "item",
              dsIndex,
              itemIndex,
              name: item.subdatasetname || item.name || "Sheet",
              data: item.subdatasetdata || [],
              columns: itemCols,
            });
          }

          // Collect graphs
          if (item.graphs) {
            item.graphs.forEach((g) => {
              gList.push({
                ...g,
                dsIndex,
                itemIndex,
                datasetName: ds.name,
                parentItemName: item.name || item.subdatasetname,
              });
            });
          }
        });
      }
    });

    return { datasetsList: dsList, graphsList: gList };
  }, [datasets]);

  // ── Open / close resets ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) {
      setSelectedItem(null);
      setIsExporting(false);
      setProgressLabel("");
      return;
    }
    if (datasetsList.length > 0) {
      setSelectedItem(datasetsList[0]);
    } else if (graphsList.length > 0) {
      setSelectedItem(graphsList[0]);
    } else {
      setSelectedItem(null);
    }
  }, [isOpen]); // eslint-disable-line

  // ── Keyboard close ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    const h = (e) => { if (e.key === "Escape" && !isExporting) onClose?.(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [isOpen, isExporting, onClose]);

  // ── Export handlers ────────────────────────────────────────────────────────
  const handleExport = async () => {
    if (!selectedItem) return;

    if (selectedItem.type === "dataset" || selectedItem.type === "item") {
      await handleExportDataset(selectedItem);
    } else {
      await handleExportGraph(selectedItem);
    }
  };

  const pollJobStatus = async (jobId, downloadFilename) => {
    let status = "PENDING";
    let downloadUrl = null;
    const startTime = Date.now();
    const MAX_TIMEOUT_MS = 5 * 60 * 1000;

    try {
      while (status === "PENDING" || status === "RUNNING") {
        if (Date.now() - startTime > MAX_TIMEOUT_MS) {
          throw Object.assign(new Error(t('export.modal.exportTimedOut')), { userFacing: true });
        }

        await new Promise((r) => setTimeout(r, 2000));
        const pollData = await pollExportStatus(jobId);
        status = pollData.status;

        setProgressLabel(t('export.modal.statusLabel', { status }));

        if (status === "COMPLETED") {
          downloadUrl = pollData.downloadUrl;
          break;
        } else if (status === "FAILED") {
          console.error("Export job failed:", pollData.errorMessage);
          throw Object.assign(new Error(t('export.modal.downloadInitiationFailed')), { userFacing: true });
        }
      }

      if (downloadUrl) {
        setProgressLabel(t('export.modal.downloadingFile'));
        await triggerDownload(downloadUrl, downloadFilename);
        setToast({ type: "success", title: t('export.modal.exportedTitle'), message: t('export.modal.exportedMessage', { format: downloadFilename.split(".").pop().toUpperCase() }) });
      }
    } catch (err) {
      throw err;
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportDataset = async (item) => {
    if (!sketchId) {
      showWarning(t('export.modal.saveBeforeExporting'));
      return;
    }
    setIsExporting(true);
    setProgressLabel(t('export.analysisModal.initiatingDatasetExport'));
    try {
      const data = await triggerExport(sketchId, {
        format: "csv",
        options: {
          name: item.name,
          columns: item.columns,
          data: item.data,
        },
      });

      const jobId = data.jobId;
      await pollJobStatus(jobId, `${safeName(item.name)}.csv`);
    } catch (err) {
      console.error(err);
      showError(err.userFacing && err.message ? err.message : t('export.analysisModal.datasetExportError'));
      setIsExporting(false);
    }
  };

  const handleExportGraph = async (item) => {
    if (!sketchId) {
      showWarning(t('export.modal.saveBeforeExporting'));
      return;
    }
    setIsExporting(true);
    setProgressLabel(t('export.analysisModal.initiatingGraphExport'));
    try {
      const data = await triggerExport(sketchId, {
        format: imgFormat.toLowerCase(),
        options: {
          key: item.image,
          format: imgFormat,
          colorSpace,
          dpi,
          filename: item.name,
        },
      });

      const jobId = data.jobId;
      const ext = imgFormat.toLowerCase() === "png" ? "png" : "jpg";
      await pollJobStatus(jobId, `${safeName(item.name)}.${ext}`);
    } catch (err) {
      console.error(err);
      showError(err.userFacing && err.message ? err.message : t('export.analysisModal.graphExportError'));
      setIsExporting(false);
    }
  };

  // ── Render Helpers ─────────────────────────────────────────────────────────
  const renderTablePreview = (item) => {
    const previewCols = (item.columns || []).slice(0, 5);
    const previewRows = (item.data || []).slice(0, 5);

    if (previewRows.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center p-8 border border-dashed border-gray-200 rounded-2xl bg-gray-50/70 text-gray-400 text-xs font-semibold">
          {t('export.analysisModal.noPreviewData')}
        </div>
      );
    }

    return (
      <div className="border border-gray-100 rounded-2xl overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.02)] bg-white max-w-full">
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] text-left border-collapse text-gray-500 font-sans">
            <thead>
              <tr className="bg-gray-50/70 border-b border-gray-100 text-gray-600 font-bold uppercase tracking-wider">
                {previewCols.map((col) => (
                  <th key={col} className="px-4 py-2.5 border-r border-gray-100/50 truncate max-w-[140px]">{col}</th>
                ))}
                {(item.columns || []).length > 5 && (
                  <th className="px-4 py-2.5 text-gray-400 font-medium">{t('export.analysisModal.moreColumns', { count: item.columns.length - 5 })}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {previewRows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-gray-100 hover:bg-gray-50/30">
                  {previewCols.map((col) => (
                    <td key={col} className="px-4 py-2 border-r border-gray-100/50 truncate max-w-[140px]">{String(row[col] ?? "")}</td>
                  ))}
                  {(item.columns || []).length > 5 && (
                    <td className="px-4 py-2 text-gray-400 text-center font-bold">...</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(item.data || []).length > 5 && (
          <div className="px-4 py-2 bg-gray-50/40 text-[10px] text-gray-400 text-right font-medium border-t border-gray-100/50">
            {t('export.analysisModal.showingRows', { count: item.data.length })}
          </div>
        )}
      </div>
    );
  };

  const isSelected = (item) => {
    if (!selectedItem) return false;
    if (item.type !== selectedItem.type) return false;
    if (item.type === "dataset" && item.dsIndex === selectedItem.dsIndex) return true;
    if (item.type === "item" && item.dsIndex === selectedItem.dsIndex && item.itemIndex === selectedItem.itemIndex) return true;
    if (item.id && item.id === selectedItem.id) return true;
    return false;
  };

  if (!isOpen) return null;

  const isItemDataset = selectedItem?.type === "dataset" || selectedItem?.type === "item";
  const exportLabel = isItemDataset ? "CSV" : imgFormat;

  return (
    <div
      ref={backdropRef}
      onClick={(e) => { if (e.target === backdropRef.current && !isExporting) onClose?.(); }}
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)" }}
    >
      <div
        className="relative bg-white rounded-2xl shadow-2xl flex overflow-hidden font-sans"
        style={{ width: 840, maxWidth: "95vw", height: 600, maxHeight: "92vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── LEFT SIDEBAR: Items List ──────────────────────────────────────── */}
        <div className="w-[300px] shrink-0 bg-gray-50 border-r border-gray-100 flex flex-col p-5 overflow-y-auto no-scrollbar">
          {/* Datasets Section */}
          <div className="mb-6">
            <div className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-1.5 select-none">
              <Layers size={13} className="text-gray-400" />
              <span>{t('export.analysisModal.datasets')}</span>
            </div>
            {datasetsList.length === 0 ? (
              <div className="text-xs text-gray-400 italic p-2 bg-white rounded-xl border border-gray-100 text-center">
                {t('export.analysisModal.noDatasets')}
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                {datasetsList.map((item, idx) => {
                  const active = isSelected(item);
                  return (
                    <button
                      type="button"
                      key={`ds-${idx}`}
                      onClick={() => !isExporting && setSelectedItem(item)}
                      disabled={isExporting}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border-2 transition-all text-left ${
                        active
                          ? "border-[#2F8F6A] bg-[#F2FBF7]"
                          : "border-transparent bg-white hover:border-gray-200"
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? "bg-[#E8F2EC] text-[#2D4A3E]" : "bg-gray-100 text-gray-500"
                      }`}>
                        <FileSpreadsheet size={16} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className={`text-xs font-semibold truncate ${active ? "text-[#2D4A3E]" : "text-gray-700"}`}>
                          {item.name}
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {item.type === "dataset" ? t('export.analysisModal.primaryDataset') : t('export.analysisModal.subDataset')}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Graphs Section */}
          <div>
            <div className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-1.5 select-none">
              <FileImage size={13} className="text-gray-400" />
              <span>{t('export.analysisModal.graphs')}</span>
            </div>
            {graphsList.length === 0 ? (
              <div className="text-xs text-gray-400 italic p-3 bg-white rounded-xl border border-gray-100/50 text-center">
                {t('export.analysisModal.noGraphs')}
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                {graphsList.map((item, idx) => {
                  const active = isSelected(item);
                  return (
                    <button
                      type="button"
                      key={`g-${idx}`}
                      onClick={() => !isExporting && setSelectedItem(item)}
                      disabled={isExporting}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border-2 transition-all text-left ${
                        active
                          ? "border-[#2F8F6A] bg-[#F2FBF7]"
                          : "border-transparent bg-white hover:border-gray-200"
                      }`}
                    >
                      <div className="w-12 h-8 rounded bg-white border border-gray-200 shrink-0 flex items-center justify-center overflow-hidden">
                        {item.image ? (
                          <img src={item.image} alt="" className="w-full h-full object-contain mix-blend-multiply" />
                        ) : (
                          <FileImage size={14} className="text-gray-300" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className={`text-xs font-semibold truncate ${active ? "text-[#2D4A3E]" : "text-gray-700"}`}>
                          {item.name}
                        </div>
                        <div className="text-[10px] text-gray-400 uppercase truncate">
                          {item.type?.replace(/_/g, " ")}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── RIGHT PANEL: Details & Settings ─────────────────────────────── */}
        <div className="flex-1 flex flex-col px-8 py-7 overflow-y-auto min-w-0">
          {/* Header */}
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-gray-900 tracking-tight">{t('export.analysisModal.title')}</h2>
            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Body Content */}
          {selectedItem ? (
            <div className="flex-1 flex flex-col min-h-0 justify-between">
              <div>
                <div className="mb-4">
                  <div className="text-[10px] font-bold text-[#2F8F6A] bg-[#E8F2EC] px-2 py-0.5 rounded w-fit uppercase tracking-wider mb-1.5 select-none">
                    {selectedItem.type === "dataset" || selectedItem.type === "item" ? t('export.analysisModal.spreadsheetData') : t('export.analysisModal.graphPlot')}
                  </div>
                  <h3 className="text-base font-bold text-gray-800 leading-snug truncate">{selectedItem.name}</h3>
                  {selectedItem.datasetName && (
                    <p className="text-xs text-gray-400 mt-0.5">{t('export.analysisModal.parentDataset', { name: selectedItem.datasetName })}</p>
                  )}
                </div>

                {/* Configurations */}
                {isItemDataset ? (
                  /* DATASET CONFIG & PREVIEW */
                  <div className="space-y-4">
                    <div>
                      <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-1.5 select-none">{t('export.analysisModal.exportFormat')}</label>
                      <div className="flex items-center gap-2 p-3 bg-gray-50 border border-gray-100 rounded-xl w-fit">
                        <FileSpreadsheet size={16} className="text-[#2F8F6A]" />
                        <span className="text-xs font-bold text-gray-700">{t('export.analysisModal.csvFormatLabel')}</span>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2 select-none">{t('export.analysisModal.tablePreview')}</label>
                      {renderTablePreview(selectedItem)}
                    </div>
                  </div>
                ) : (
                  /* GRAPH CONFIG & PREVIEW */
                  <div className="space-y-4">
                    {/* Format + color space */}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-1.5 select-none">{t('export.modal.imageFormat')}</label>
                        <CustomSelect value={imgFormat} onChange={setImgFormat} options={["PNG", "JPEG"]} />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-1.5 select-none">{t('export.modal.colorSpace')}</label>
                        <CustomSelect value={colorSpace} onChange={setColorSpace} options={COLOR_SPACES} />
                      </div>
                    </div>

                    {/* Resolution (DPI) */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest select-none">{t('export.modal.resolution')}</label>
                        <span className="bg-[#2D4A3E] text-white text-[10px] font-bold px-2 py-0.5 rounded">{t('export.modal.dpiValue', { dpi })}</span>
                      </div>
                      <p className="text-[10px] text-gray-400 mb-2">
                        {t('export.analysisModal.dpiHint')}
                      </p>
                      <DpiSlider dpi={dpi} onChange={setDpi} />
                    </div>

                    {/* Image Preview Card */}
                    <div>
                      <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-1.5 select-none">{t('export.analysisModal.preview')}</label>
                      <div className="aspect-[16/9] w-full bg-gray-50 border border-gray-100 rounded-2xl flex items-center justify-center p-4 overflow-hidden relative">
                        {selectedItem.image ? (
                          <img
                            src={selectedItem.image}
                            alt=""
                            className={`max-w-full max-h-full object-contain mix-blend-multiply ${
                              colorSpace === "Grayscale" ? "grayscale" : ""
                            }`}
                          />
                        ) : (
                          <span className="text-xs text-gray-400">{t('export.analysisModal.previewNotAvailable')}</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Button */}
              <div className="mt-6 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={isExporting}
                  className="w-full flex items-center justify-center gap-2 bg-[#2D4A3E] hover:bg-[#1f352c] active:bg-[#12211b] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl transition-all shadow-md"
                  style={{ height: 48 }}
                >
                  {isExporting ? (
                    <>
                      <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.3" />
                        <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                      <span>{progressLabel || t('export.analysisModal.processingExport')}</span>
                    </>
                  ) : (
                    <>
                      <Download size={16} />
                      <span>{t('export.analysisModal.exportAs', { format: exportLabel })}</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 mt-2.5 text-[10px] text-gray-400">
                  <Shield size={10} />
                  <span className="uppercase tracking-widest font-semibold">{t('export.analysisModal.processedSecurely')}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <p className="text-sm text-gray-400">{t('export.analysisModal.noAssetsAvailable')}</p>
            </div>
          )}
        </div>
      </div>

      <MessageBox
        visible={!!toast}
        mode="toast"
        position="top-right"
        type={toast?.type || "info"}
        title={toast?.title}
        message={toast?.message}
        onClose={() => setToast(null)}
        duration={toast?.type === "success" ? 4000 : 6000}
      />
    </div>
  );
};

export default AnalysisExportModal;
