/**
 * ExportModal.jsx
 *
 * Fully self-contained React export modal for Konva-based slide editors.
 * Delegation to backend API for PDF, PPTX and Image ZIP exports.
 *
 * Dependencies:  react · lucide-react
 */

import React, { useState, useEffect, useRef } from "react";
import MessageBox from "@/components/ui/MessageBox";
import CustomDropdown from "@/components/ui/CustomDropdown";
import { triggerExport, pollExportStatus } from "@/services";
import { useEntitlement } from "@/features/entitlements";
import { useI18n } from "@/features/i18n";
import { useCloudConnections, useCloudFolderPicker, runCloudExport } from "@/features/cloud";

import {
  X, Download, Shield, ChevronDown,
  FileImage, FileText, Presentation, Check, FolderOpen,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const SCREEN_DPI   = 96;
const DPI_MARKERS  = [72, 150, 300, 600];
const PPTX_QUALITY_MARKERS = [96, 192, 300, 600];
const PPTX_QUALITY_LABEL_KEYS = {
  96:  "export.modal.pptxQuality.standard",
  192: "export.modal.pptxQuality.high",
  300: "export.modal.pptxQuality.presentationPrint",
  600: "export.modal.pptxQuality.maximum",
};
const COLOR_SPACES = ["RGB (Screen)", "Grayscale"];

const EXPORT_MODES = [
  { id: "images", labelKey: "export.modal.mode.images.label",      icon: FileImage,    descKey: "export.modal.mode.images.desc"      },
  { id: "pdf",    labelKey: "export.modal.mode.pdf.label",         icon: FileText,     descKey: "export.modal.mode.pdf.desc"       },
  { id: "pptx",   labelKey: "export.modal.mode.pptx.label", icon: Presentation, descKey: "export.modal.mode.pptx.desc"  },
];

const EMU_PER_INCH = 914400;

// Choose DPI base (96 is standard screen DPI)
const DPI = 96;

const computeSlideEmuSize = (widthPx, heightPx) => {
  const widthInches = widthPx / DPI;
  const heightInches = heightPx / DPI;

  return {
    EMU_W: Math.round(widthInches * EMU_PER_INCH),
    EMU_H: Math.round(heightInches * EMU_PER_INCH)
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// Generic helpers
// ─────────────────────────────────────────────────────────────────────────────

const exportLabelFor = (mode, imgFormat) => (mode === "images" ? imgFormat : mode === "pdf" ? "PDF" : "PPTX");

const safeName = (s) => (s || "file").replace(/[^a-z0-9_\-]/gi, "_");

const xmlEsc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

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
// Canvas / Konva helpers
// ─────────────────────────────────────────────────────────────────────────────

const captureStage = (stage, pixelRatio = 1) => {
  if (!stage) return null;

  const bg = stage.findOne("Rect");
  const W  = bg ? bg.width()  : stage.width();
  const H  = bg ? bg.height() : stage.height();
  const X  = bg ? bg.x()      : 0;
  const Y  = bg ? bg.y()      : 0;

  const px = stage.x(), py = stage.y();
  const sx = stage.scaleX(), sy = stage.scaleY();
  stage.x(0); stage.y(0); stage.scaleX(1); stage.scaleY(1);
  stage.batchDraw();

  let dataUrl = null;
  try {
    dataUrl = stage.toDataURL({ mimeType: "image/png", quality: 1, x: X, y: Y, width: W, height: H, pixelRatio });
  } catch (e) { console.error("captureStage:", e); }

  stage.x(px); stage.y(py); stage.scaleX(sx); stage.scaleY(sy);
  stage.batchDraw();

  return dataUrl
    ? { dataUrl, W: Math.round(W * pixelRatio), H: Math.round(H * pixelRatio) }
    : null;
};

// ─────────────────────────────────────────────────────────────────────────────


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

// Phase 4e -- `maxDpi` comes from the caller's entitlement. Markers above it
// are shown but disabled rather than hidden, so a free user can SEE that
// higher resolutions exist. This is presentation only: ExportService clamps
// server-side regardless of what this slider allows.
const nearestMarker = (value, markers) =>
  markers.reduce((best, m) => (Math.abs(m - value) < Math.abs(best - value) ? m : best), markers[0]);

const DpiSlider = ({ dpi, onChange, maxDpi = 600, markers = DPI_MARKERS, labelForMarker = null, discrete = false }) => {
  const { t } = useI18n();
  const min = 72, max = 600;
  const unlocked = markers.filter((m) => m <= maxDpi);
  // Discrete tiers are laid out as evenly spaced stops (index scale) rather than on the
  // 72-600 numeric scale, where 96/192/300 crowd together and their labels collide.
  const lastIdx = markers.length - 1;
  const stopPct = (i) => (lastIdx > 0 ? (i / lastIdx) * 100 : 0);
  const activeIdx = discrete ? markers.indexOf(nearestMarker(dpi, markers)) : 0;
  const pct = discrete ? stopPct(activeIdx) : ((dpi - min) / (max - min)) * 100;
  const allowedPct = discrete
    ? stopPct(Math.max(unlocked.length - 1, 0))
    : ((maxDpi - min) / (max - min)) * 100;
  return (
    <div className="space-y-3">
      <div className="relative h-1.5 rounded-full bg-gray-200">
        {/* Shaded band showing the part of the range this plan cannot reach. */}
        {maxDpi < max && (
          <div className="absolute top-0 h-full rounded-r-full bg-gray-300/70"
            style={{ left: `${allowedPct}%`, right: 0 }} />
        )}
        <div className="absolute top-0 left-0 h-full rounded-full bg-[#2F8F6A]" style={{ width: `${pct}%` }} />
        {discrete ? (
          <input type="range" min={0} max={lastIdx} step={1} value={activeIdx}
            onChange={(e) => {
              const i = Math.min(Number(e.target.value), Math.max(unlocked.length - 1, 0));
              onChange(markers[i]);
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        ) : (
          <input type="range" min={min} max={maxDpi} value={dpi}
            onChange={(e) => onChange(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        )}
        <div className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-[3px] border-[#2F8F6A] shadow-md pointer-events-none"
          style={{ left: `calc(${pct}% - 8px)` }} />
      </div>
      <div className={`relative ${discrete ? "h-8" : "h-4"}`}>
        {markers.map((m, i) => {
          const mp = discrete ? stopPct(i) : ((m - min) / (max - min)) * 100;
          const locked = m > maxDpi;
          const anchor = !discrete ? "-translate-x-1/2"
            : i === 0 ? "text-left" : i === lastIdx ? "-translate-x-full text-right" : "-translate-x-1/2 text-center";
          const label = labelForMarker ? labelForMarker(m) : `${m}${m === 300 ? " ★" : ""}`;
          return (
            <button type="button" key={m} disabled={locked}
              onClick={() => !locked && onChange(m)}
              title={locked ? (labelForMarker ? t('export.modal.pptxQualityLocked', { tier: label }) : t('export.modal.dpiNeedsHigherPlan', { dpi: m })) : undefined}
              className={`absolute text-[10px] font-medium transition-colors ${discrete ? "max-w-[5.5rem] leading-tight" : ""} ${anchor} ${
                locked
                  ? "text-gray-300 cursor-not-allowed"
                  : dpi === m ? "text-[#2F8F6A] font-bold" : "text-gray-400 hover:text-[#2F8F6A]"
              }`}
              style={{ left: `${mp}%` }}>
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const SlideSelector = ({ slides, selected, onToggle, previews }) => {
  const { t } = useI18n();
  return (
  <div className="space-y-2">
    <div className="flex items-center justify-between mb-1">
      <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">
        {t('export.modal.slidesToInclude')}
      </label>
      <div className="flex gap-2">
        <button type="button"
          onClick={() => slides.forEach((s) => !selected.has(s.id) && onToggle(s.id))}
          className="text-[11px] text-[#2F8F6A] hover:text-[#1f352c] font-medium">{t('export.modal.selectAll')}</button>
        <span className="text-gray-300">·</span>
        <button type="button"
          onClick={() => [...selected].forEach((id) => onToggle(id))}
          className="text-[11px] text-gray-400 hover:text-gray-600 font-medium">{t('export.modal.selectNone')}</button>
      </div>
    </div>
    <div className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto pr-1">
      {slides.map((slide, i) => {
        const on      = selected.has(slide.id);
        const preview = previews[slide.id];
        return (
          <button type="button" key={slide.id} onClick={() => onToggle(slide.id)}
            className={`flex items-center gap-3 p-2 rounded-xl border-2 transition-all text-left ${
              on ? "border-[#2F8F6A] bg-[#F2FBF7]" : "border-gray-100 bg-gray-50 hover:border-gray-200"
            }`}>
            <div className="w-16 h-10 rounded-lg overflow-hidden bg-white border border-gray-200 shrink-0 flex items-center justify-center">
              {preview
                ? <img src={preview} alt="" className="w-full h-full object-contain" />
                : <div className="w-full h-full bg-gray-100 animate-pulse" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-gray-700 truncate">{slide.title || t('export.modal.slideNumber', { number: i + 1 })}</div>
              <div className="text-[10px] text-gray-400">{t('export.modal.slideNumber', { number: i + 1 })}</div>
            </div>
            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
              on ? "border-[#2F8F6A] bg-[#2F8F6A]" : "border-gray-300 bg-white"
            }`}>
              {on && <Check size={11} className="text-white" strokeWidth={3} />}
            </div>
          </button>
        );
      })}
    </div>
    <div className="text-[11px] text-gray-400">{t('export.modal.selectedCount', { selected: selected.size, total: slides.length })}</div>
  </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// ExportModal
// ─────────────────────────────────────────────────────────────────────────────

const ExportModal = ({
  isOpen,
  onClose,
  stageRef,          // ← Konva stage ref, passed in as a prop
  slides = [],
  onSwitchSlide,
  activeSlideId,
  illustrationName = "Illustration",
  sketchId,
  sketchMode = "illustration",
  onEnsureSaved,
}) => {
  // Phase 4e -- read from the one entitlement channel; never re-derive a
  // licence answer locally.
  const { t } = useI18n();
  const { can, maxExportDpi, planName } = useEntitlement();
  const canExportPptx = can('export-pptx');

  // Keep local state honest when the entitlement arrives (it resolves after
  // mount) or changes mid-session -- otherwise a user demoted while the modal
  // is open keeps a stale 600 in the box and gets a silent server-side clamp
  // instead of seeing the real ceiling.
  useEffect(() => {
    setDpi((d) => Math.min(d, maxExportDpi));
  }, [maxExportDpi]);

  useEffect(() => {
    if (!canExportPptx) setMode((m) => (m === 'pptx' ? 'images' : m));
  }, [canExportPptx]);

  const [mode,       setMode]       = useState("images");
  const [imgFormat,  setImgFormat]  = useState("PNG");
  const [colorSpace, setColorSpace] = useState("RGB (Screen)");
  const [dpi,        setDpi]        = useState(150);
  const [selected,   setSelected]   = useState(new Set());
  const [previews,   setPreviews]   = useState({});
  const [progress,   setProgress]   = useState(null);
  const [pdfQuality, setPdfQuality] = useState("High");
  const [toast, setToast] = useState(null);
  const showError = (message) => setToast({ type: 'error', title: t('export.modal.exportFailedTitle'), message });
  const showWarning = (message) => setToast({ type: 'warning', title: t('export.modal.cannotExportTitle'), message });

  // Cloud destination: DOWNLOAD (default) or a connected provider enum. The chosen folder is only
  // needed for a first export or an explicit "change folder"; the server remembers it afterwards.
  const { connectedProviders } = useCloudConnections(isOpen);
  const { pickFolder: pickCloudFolder, portal: folderPickerPortal } = useCloudFolderPicker();
  const [destination, setDestination] = useState("DOWNLOAD");
  const [chosenFolder, setChosenFolder] = useState(null);
  const [cloudResult, setCloudResult] = useState(null);
  const isCloud = destination !== "DOWNLOAD";
  const providerName = (p) => t(p === "ONEDRIVE" ? "export.modal.destination.oneDrive" : "export.modal.destination.googleDrive");

  useEffect(() => {
    if (destination !== "DOWNLOAD" && !connectedProviders.includes(destination)) setDestination("DOWNLOAD");
  }, [connectedProviders, destination]);
  useEffect(() => { setChosenFolder(null); setCloudResult(null); }, [destination, isOpen]);

  // Entering pptx mode snaps the shared dpi to the displayed quality tier, so
  // what is shown is exactly what gets sent (150 → nearest marker → 192 "High").
  // Snaps to the nearest *unlocked* tier — never a clamped non-tier value.
  useEffect(() => {
    if (mode === 'pptx') {
      const unlocked = PPTX_QUALITY_MARKERS.filter((m) => m <= maxExportDpi);
      setDpi((d) => nearestMarker(d, unlocked.length ? unlocked : [PPTX_QUALITY_MARKERS[0]]));
    }
  }, [mode, maxExportDpi]);

  const PDF_QUALITY_OPTIONS = ["High", "Medium", "Compact"];
  const PDF_QUALITY_MAP     = { High: 0.92, Medium: 0.85, Compact: 0.75 };

  const backdropRef      = useRef(null);
  const originalSlideRef = useRef(null);
  const cancelPreviewRef = useRef(false);

  const isExporting = !!progress;

  // ── Open / close reset ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) { setPreviews({}); setProgress(null); return; }
    setSelected(new Set(slides.map((s) => s.id)));
    originalSlideRef.current = activeSlideId;
  }, [isOpen]); // eslint-disable-line

  // ── Thumbnail generation ────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen || !slides.length || !stageRef?.current) return;
    cancelPreviewRef.current = false;

    (async () => {
      const result = {};
      for (const slide of slides) {
        if (cancelPreviewRef.current) break;
        if (previews[slide.id]) { result[slide.id] = previews[slide.id]; continue; }
        onSwitchSlide?.(slide.id);
        await new Promise((r) => setTimeout(r, 350));
        if (cancelPreviewRef.current) break;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const cap = captureStage(stageRef.current, 0.25);
        if (cap?.dataUrl) result[slide.id] = cap.dataUrl;
      }
      if (!cancelPreviewRef.current) {
        onSwitchSlide?.(originalSlideRef.current);
        setPreviews((p) => ({ ...p, ...result }));
      }
    })();

    return () => { cancelPreviewRef.current = true; };
  }, [isOpen, slides.length]); // eslint-disable-line

  // ── Keyboard close ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    const h = (e) => { if (e.key === "Escape" && !isExporting) onClose?.(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [isOpen, isExporting, onClose]);

  // ── Poster mode pptx safety check ──────────────────────────────────────────
  useEffect(() => {
    if (sketchMode === "poster" && mode === "pptx") {
      setMode("images");
    }
  }, [sketchMode, mode]);

  const toggleSlide = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });




  const exportOptions = () => ({
    dpi,
    colorSpace,
    imgFormat,
    ...(mode === "pdf" && { pdfQuality: PDF_QUALITY_MAP[pdfQuality] }),
  });

  const handleChooseFolder = async () => {
    try {
      const folder = await pickCloudFolder(destination);
      if (folder) setChosenFolder(folder);
    } catch (err) {
      console.error("Folder picker failed:", err);
      showError(t('export.modal.pickerFailed'));
    }
  };

  const handleCloudExport = async (orderedIds) => {
    const provider = providerName(destination);
    try {
      setCloudResult(null);
      setProgress({ current: 0, total: 1, label: t('export.modal.savingToCloud', { provider }) });
      const { externalFileUrl } = await runCloudExport({
        sketchId,
        format: mode,
        slideIds: orderedIds,
        options: exportOptions(),
        provider: destination,
        initialFolder: chosenFolder,
        pickFolder: () => pickCloudFolder(destination),
        onStatus: (status) => setProgress({ current: 0, total: 1, label: t('export.modal.statusLabel', { status }) }),
      });
      setChosenFolder(null);
      setCloudResult({ url: externalFileUrl, provider: destination, format: mode });
    } catch (err) {
      const code = err?.code;
      if (code === 'CLOUD_CANCELLED') return;
      console.error("Cloud export failed:", err);
      const key = `cloud.error.${code}`;
      const text = code ? t(key, { provider }) : '';
      showError(text && text !== key ? text : t('cloud.error.generic'));
    } finally {
      setProgress(null);
    }
  };

  // ── Export handler ──────────────────────────────────────────────────────────
  const handleExport = async () => {
    if (!selected.size) { showWarning(t('export.modal.selectAtLeastOneSlide')); return; }

    const name = safeName(illustrationName);

    if (!sketchId || sketchId === 'new') {
      showWarning(t('export.modal.saveBeforeExporting'));
      return;
    }

    // BF7 -- the export job reads sceneGraph from the last-saved copy, not
    // from this modal's own idea of the current slides. Flush any pending
    // save first so the two agree; a stale save here is exactly how
    // "Slide slide-<id> not found" happened.
    if (onEnsureSaved) {
      setProgress({ current: 0, total: 1, label: t('export.modal.savingChanges') });
      const { ok, reason } = await onEnsureSaved();
      if (!ok) {
        setProgress(null);
        // Anonymous visitor -- onEnsureSaved already redirected to signup; a toast would just flash over that navigation.
        if (reason === 'signup-required') return;
        showError(reason === 'offline'
          ? t('export.modal.offlineUnsavedChanges')
          : t('export.modal.saveFailedRetry'));
        return;
      }
    }

    const orderedIds = slides.filter((s) => selected.has(s.id)).map(s => s.id);

    if (isCloud) {
      await handleCloudExport(orderedIds);
      return;
    }

    try {
      setProgress({ current: 0, total: 1, label: t('export.modal.requestingExport', { format: mode.toUpperCase() }) });

      const data = await triggerExport(sketchId, {
        format: mode,
        slideIds: orderedIds,
        options: {
          dpi,
          colorSpace,
          imgFormat,
          ...(mode === "pdf" && { pdfQuality: PDF_QUALITY_MAP[pdfQuality] }),
        }
      });

      const jobId = data.jobId;

      // Poll for completion
      let status = data.status || 'PENDING';
      let downloadUrl = null;
      let downloadExt = mode === 'images' ? 'zip' : mode; // sensible default

      const startTime = Date.now();
      const MAX_TIMEOUT_MS = 5 * 60 * 1000;

      while (status === 'PENDING' || status === 'RUNNING') {
        if (Date.now() - startTime > MAX_TIMEOUT_MS) {
          throw Object.assign(new Error(t('export.modal.exportTimedOut')), { userFacing: true });
        }

        await new Promise(r => setTimeout(r, 2000));
        const pollData = await pollExportStatus(jobId);
        status = pollData.status;

        setProgress({ current: 0, total: 1, label: t('export.modal.statusLabel', { status }) });

        if (status === 'COMPLETED') {
          downloadUrl = pollData.downloadUrl;
          // S3 presigned URLs contain the filename in the path before '?'
          // e.g. https://minio/.../jobId/jobId.jpeg?X-Amz-...
          // Use that to derive the actual extension rather than assuming 'zip'
          const s3Path = (downloadUrl || '').split('?')[0];
          const s3Filename = s3Path.split('/').pop() || '';
          const detectedExt = s3Filename.includes('.') ? s3Filename.split('.').pop().toLowerCase() : null;
          if (detectedExt && detectedExt.length <= 5) {
            downloadExt = detectedExt;
          }
          break;
        } else if (status === 'FAILED') {
          throw Object.assign(new Error(t('export.modal.downloadInitiationFailed')), { userFacing: true });
        }
      }

      if (downloadUrl) {
        setProgress({ current: 1, total: 1, label: t('export.modal.downloadingFile') });
        await triggerDownload(downloadUrl, `${name}.${downloadExt}`);
        setToast({ type: 'success', title: t('export.modal.exportedTitle'), message: t('export.modal.exportedMessage', { format: exportLabelFor(mode, imgFormat) }) });
      }

      setProgress(null);
    } catch (err) {
      console.error("Export failed:", err);
      showError(err.userFacing && err.message ? err.message : t('export.modal.unknownError'));
      setProgress(null);
    }
  };

  if (!isOpen) return null;

  const exportLabel = exportLabelFor(mode, imgFormat);

  return (
    <div
      ref={backdropRef}
      onClick={(e) => { if (e.target === backdropRef.current && !isExporting) onClose?.(); }}
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)" }}
    >
      <div
        className="relative bg-white rounded-2xl shadow-2xl flex overflow-hidden"
        style={{ width: 840, maxWidth: "95vw", maxHeight: "92vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── LEFT: Slide selector ──────────────────────────────────────────── */}
        <div className="w-[300px] shrink-0 bg-gray-50 border-r border-gray-100 flex flex-col p-5 overflow-y-auto">
          <div className="text-sm font-bold text-gray-700 mb-4">{t('export.modal.slides')}</div>
          <SlideSelector slides={slides} selected={selected} onToggle={toggleSlide} previews={previews} />
        </div>

        {/* ── RIGHT: Controls ───────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col px-8 py-7 overflow-y-auto min-w-0 [&>*]:shrink-0">

          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900">{t('export.modal.title')}</h2>
            <button type="button" onClick={onClose} disabled={isExporting}
              className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40 transition-colors">
              <X size={18} />
            </button>
          </div>

          {/* Mode tabs */}
          <div className="mb-6">
            <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">
              {t('export.modal.exportAs')}
            </label>
            <div className={`grid ${sketchMode === "poster" ? "grid-cols-2" : "grid-cols-3"} gap-2`}>
              {EXPORT_MODES
                .filter(({ id }) => !(sketchMode === "poster" && id === "pptx"))
                .map(({ id, labelKey, icon: Icon, descKey }) => {
                  // Phase 4e -- PPTX is a gated feature rather than a
                  // watermark target: it is editable OOXML with no raster to
                  // stamp (Salt's call, 2026-08-20). Shown-but-disabled, not
                  // hidden, so the user can see what a paid plan adds.
                  const locked = id === "pptx" && !canExportPptx;
                  return (
                  <button type="button" key={id} disabled={locked}
                    onClick={() => !locked && setMode(id)}
                    title={locked ? t('export.modal.pptxNotInPlan', { planSuffix: planName ? ` ${planName}` : "" }) : undefined}
                    className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all text-center relative ${
                      locked
                        ? "border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed"
                        : mode === id ? "border-[#2F8F6A] bg-[#F2FBF7]" : "border-gray-100 hover:border-gray-200 bg-gray-50"
                    }`}>
                    <Icon size={22} className={locked ? "text-gray-300" : mode === id ? "text-[#2F8F6A]" : "text-gray-400"} />
                    <span className={`text-xs font-bold ${locked ? "text-gray-400" : mode === id ? "text-[#2D4A3E]" : "text-gray-600"}`}>{t(labelKey)}</span>
                    <span className="text-[10px] text-gray-400 leading-tight">
                      {locked ? t('export.modal.notInPlan') : t(descKey)}
                    </span>
                  </button>
                  );
                })}
            </div>
          </div>

          {/* Format + colour space (images only) */}
          {mode === "images" && (
            <div className="mb-5 grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">{t('export.modal.imageFormat')}</label>
                <CustomSelect value={imgFormat} onChange={setImgFormat} options={["PNG", "JPEG"]} />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">{t('export.modal.colorSpace')}</label>
                <CustomSelect value={colorSpace} onChange={setColorSpace} options={COLOR_SPACES} />
              </div>
            </div>
          )}

          {/* Colour space (PDF and PPTX) */}
          {(mode === "pdf" || mode === "pptx") && (
            <div className="mb-5">
              <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">{t('export.modal.colorSpace')}</label>
              <CustomSelect value={colorSpace} onChange={setColorSpace} options={COLOR_SPACES} />
            </div>
          )}

          {/* PDF quality */}
          {mode === "pdf" && (
            <div className="mb-5">
              <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">{t('export.modal.pdfQuality')}</label>
              <CustomSelect value={pdfQuality} onChange={setPdfQuality} options={PDF_QUALITY_OPTIONS} />
            </div>
          )}

          {/* Quality — tier-based for pptx, numeric DPI otherwise */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">
                {mode === "pptx" ? t('export.modal.pptxQualityHeading') : t('export.modal.resolution')}
              </label>
              <span className="bg-[#2D4A3E] text-white text-xs font-bold px-2.5 py-1 rounded-md">
                {mode === "pptx" && PPTX_QUALITY_LABEL_KEYS[dpi]
                  ? t(PPTX_QUALITY_LABEL_KEYS[dpi])
                  : t('export.modal.dpiValue', { dpi })}
              </span>
            </div>
            <p className="text-[11px] text-gray-400 mb-3">
              {mode === "pptx" ? t('export.modal.pptxQualityHint') : t('export.modal.dpiHint')}
            </p>
            {mode === "pptx" ? (
              <DpiSlider dpi={dpi} onChange={setDpi} maxDpi={maxExportDpi} discrete
                markers={PPTX_QUALITY_MARKERS}
                labelForMarker={(m) => t(PPTX_QUALITY_LABEL_KEYS[m])} />
            ) : (
              <DpiSlider dpi={dpi} onChange={setDpi} maxDpi={maxExportDpi} />
            )}
            {maxExportDpi < 600 && (
              <p className="text-[11px] text-gray-500 mt-2">
                {t('export.modal.planDpiLimitPrefix', { planSuffix: planName ? ` ${planName}` : "" })}<strong>{t('export.modal.dpiValue', { dpi: maxExportDpi })}</strong>{t('export.modal.planDpiLimitSuffix')}
              </p>
            )}
          </div>

          {/* PPTX info banner */}
          {mode === "pptx" && (
            <div className="mb-4 text-[11px] text-[#2D4A3E] bg-[#F2FBF7] border border-[#D1D5D0] rounded-xl px-3 py-2.5 leading-relaxed">
              {t('export.modal.pptxInfoBanner')}
            </div>
          )}

          {/* Destination: download (default) or a connected cloud drive */}
          <div className="mb-5">
            <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">{t('export.modal.destination')}</label>
            <CustomDropdown
              value={destination}
              onChange={setDestination}
              options={[
                { value: "DOWNLOAD", label: t('export.modal.destination.download') },
                ...connectedProviders.map((p) => ({ value: p, label: providerName(p) })),
              ]}
              direction="up"
            />
            {!connectedProviders.length && (
              <a href="/dashboard/account" className="block text-[11px] text-[#2F8F6A] hover:underline mt-2">
                {t('export.modal.destinationConnectHint')}
              </a>
            )}
            {isCloud && (
              <div className="mt-2 flex items-start justify-between gap-3">
                <span className="text-[11px] text-gray-500 min-w-0 leading-snug">
                  {chosenFolder ? t('export.modal.folderChosen', { name: chosenFolder.name }) : t('export.modal.folderRemembered')}
                </span>
                <button type="button" onClick={handleChooseFolder} disabled={isExporting}
                  className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2F8F6A] hover:underline disabled:opacity-50">
                  <FolderOpen size={12} />
                  {chosenFolder ? t('export.modal.changeFolder') : t('export.modal.chooseFolder')}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1" />

          {cloudResult && (
            <MessageBox
              visible
              mode="inline"
              type="success"
              message={t('export.modal.savedToCloud', { provider: providerName(cloudResult.provider) })}
              className="mb-4"
              onClose={() => setCloudResult(null)}
              actions={[{
                label: cloudResult.format === "pptx" && cloudResult.provider === "GOOGLE_DRIVE"
                  ? t('export.modal.openInSlides')
                  : t('export.modal.openInProvider', { provider: providerName(cloudResult.provider) }),
                variant: "primary",
                closeOnClick: false,
                onClick: () => window.open(cloudResult.url, "_blank", "noopener"),
              }]}
            />
          )}

          {/* Progress bar */}
          {progress && (
            <div className="mb-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>{progress.label}</span>
                <span>{progress.current}/{progress.total}</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2F8F6A] rounded-full transition-all duration-300"
                  style={{ width: progress.total > 0 ? `${(progress.current / progress.total) * 100}%` : "0%" }}
                />
              </div>
            </div>
          )}

          {/* Export button */}
          <button type="button" onClick={handleExport}
            disabled={isExporting || !selected.size}
            className="w-full flex items-center justify-center gap-2.5 bg-[#2D4A3E] hover:bg-[#1f352c] active:bg-[#12211b] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl transition-all shadow-md"
            style={{ height: 52 }}>
            {isExporting ? (
              <>
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.3"/>
                  <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
                </svg>
                {t('export.modal.exportingSlides', { count: selected.size })}
              </>
            ) : (
              <>
                <Download size={17} />
                {t('export.modal.exportSlidesAs', { count: selected.size, format: exportLabel })}
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 mt-3 text-[11px] text-gray-400">
            <Shield size={11} />
            <span className="uppercase tracking-widest font-medium">{t('export.modal.optimisedForPeerReview')}</span>
          </div>
        </div>
      </div>
      {folderPickerPortal}
      <MessageBox
        visible={!!toast}
        mode="toast"
        position="top-right"
        type={toast?.type || 'info'}
        title={toast?.title}
        message={toast?.message}
        onClose={() => setToast(null)}
        duration={toast?.type === 'success' ? 4000 : 6000}
      />
    </div>
  );
};

export default ExportModal;