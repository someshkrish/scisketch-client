/**
 * ExportModal.jsx
 *
 * Fully self-contained React export modal for Konva-based slide editors.
 * Exports slides as:
 *   • PNG / JPEG  — downloaded as a ZIP (fflate)
 *   • PDF         — pure-JS binary, no external libs
 *   • PPTX        — pure OpenXML, Mac + Windows PowerPoint compatible
 *                   ↳ editable mode: Konva nodes → native PowerPoint shapes
 *
 * Dependencies:  react · lucide-react · fflate · konva-to-pptx-editable.js
 */

import React, { useState, useEffect, useRef } from "react";
import MessageBox from "./ui/MessageBox";

import {
  X, Download, Shield, ChevronDown,
  FileImage, FileText, Presentation, Check,
} from "lucide-react";
import { zipSync } from "fflate";

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const SCREEN_DPI   = 96;
const DPI_MARKERS  = [72, 150, 300, 600];
const COLOR_SPACES = ["RGB (Screen)", "Grayscale"];

const EXPORT_MODES = [
  { id: "images", label: "Images",      icon: FileImage,    desc: "PNG / JPEG per slide as ZIP"      },
  { id: "pdf",    label: "PDF",         icon: FileText,     desc: "All slides in one PDF file"       },
  { id: "pptx",   label: "PowerPoint", icon: Presentation, desc: "Fully editable PPTX (no raster)"  },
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

const loadImage = (src) =>
  new Promise((res, rej) => {
    const img = new Image();
    img.onload  = () => res(img);
    img.onerror = () => rej(new Error("Image load failed"));
    img.src     = src;
  });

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
// Image conversion helpers
// ─────────────────────────────────────────────────────────────────────────────

const toGrayscale = (dataUrl) =>
  new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height);
      const d  = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        d[i] = d[i + 1] = d[i + 2] = l;
      }
      ctx.putImageData(id, 0, 0);
      res(c.toDataURL("image/png"));
    };
    img.src = dataUrl;
  });

const toJpegDataUrl = async (dataUrl, quality = 0.93) => {
  const img = await loadImage(dataUrl);
  const c   = document.createElement("canvas");
  c.width   = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0);
  return c.toDataURL("image/jpeg", quality);
};

const toJpegBytes = async (dataUrl, quality = 0.92) => {
  const jpeg = await toJpegDataUrl(dataUrl, quality);
  const raw  = atob(jpeg.split(",")[1]);
  const buf  = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
  return buf;
};

const embedDpiInPng = (dataUrl, dpi) => {
  const ppm = Math.round(dpi * 39.3701);
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tbl[n] = c;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = tbl[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };

  const raw = atob(dataUrl.split(",")[1]);
  const src = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) src[i] = raw.charCodeAt(i);

  const typeBytes = new TextEncoder().encode("pHYs");
  const data = new Uint8Array(9);
  new DataView(data.buffer).setUint32(0, ppm);
  new DataView(data.buffer).setUint32(4, ppm);
  data[8] = 1;

  const crc   = crc32(new Uint8Array([...typeBytes, ...data]));
  const chunk = new Uint8Array(12 + data.length);
  const cv    = new DataView(chunk.buffer);
  cv.setUint32(0, 9);
  chunk.set(typeBytes, 4); chunk.set(data, 8);
  cv.setUint32(17, crc);

  const IHDR_END = 33;
  const out = new Uint8Array(src.length + chunk.length);
  out.set(src.slice(0, IHDR_END));
  out.set(chunk, IHDR_END);
  out.set(src.slice(IHDR_END), IHDR_END + chunk.length);

  return URL.createObjectURL(new Blob([out], { type: "image/png" }));
};

// ─────────────────────────────────────────────────────────────────────────────
// ZIP builder (fflate)
// ─────────────────────────────────────────────────────────────────────────────

const buildZip = (files) => {
  const entries = {};
  for (const f of files) {
    let bytes;
    if (f.bytes instanceof Uint8Array) {
      bytes = f.bytes;
    } else if (typeof f.dataUrl === "string") {
      // decode the base64 data-URL into raw bytes
      const b64 = f.dataUrl.split(",")[1];   // ← fixed: was referencing undefined `c`
      const raw = atob(b64);
      bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    } else {
      console.warn("buildZip: skipping", f.name);
      continue;
    }
    entries[f.name] = [bytes, { level: 0 }];
  }
  const zipped = zipSync(entries);
  return URL.createObjectURL(new Blob([zipped], { type: "application/octet-stream" }));
};

// ─────────────────────────────────────────────────────────────────────────────
// PDF builder — pure JS, no libraries
// ─────────────────────────────────────────────────────────────────────────────

const buildPdf = async (slideEntries, jpegQuality = 0.92) => {
  const enc    = new TextEncoder();
  const parts  = [];
  const offMap = {};

  const push    = (s) => parts.push(typeof s === "string" ? enc.encode(s) : s);
  const byteLen = ()  => parts.reduce((n, p) => n + p.length, 0);

  push("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const A4W = 1280;
  const A4H = 720;
  const n   = slideEntries.length;

  const jpegs = await Promise.all(slideEntries.map(async ({ dataUrl }) => {
    const img = await loadImage(dataUrl);
    const c   = document.createElement("canvas");
    c.width   = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    const b64 = c.toDataURL("image/jpeg", jpegQuality).split(",")[1];
    const raw = atob(b64);
    const buf = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
    return { buf, w: img.naturalWidth, h: img.naturalHeight };
  }));

  const imgBase     = 1;
  const contentBase = n + 1;
  const pageBase    = 2 * n + 1;
  const pagesId     = 3 * n + 1;
  const catalogId   = 3 * n + 2;

  for (let i = 0; i < n; i++) {
    const id = imgBase + i;
    const { buf, w, h } = jpegs[i];
    offMap[id] = byteLen();
    push(`${id} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${buf.length} >>\nstream\n`);
    push(buf);
    push(`\nendstream\nendobj\n`);
  }

  for (let i = 0; i < n; i++) {
    const id       = contentBase + i;
    const { w, h } = jpegs[i];
    const scale    = Math.min(A4W / w, A4H / h);
    const pw       = Math.round(w * scale), ph = Math.round(h * scale);
    const ox       = Math.round((A4W - pw) / 2), oy = Math.round((A4H - ph) / 2);
    const stream   = enc.encode(`q ${pw} 0 0 ${ph} ${ox} ${oy} cm /Img${i} Do Q`);
    offMap[id] = byteLen();
    push(`${id} 0 obj\n<< /Length ${stream.length} >>\nstream\n`);
    push(stream);
    push(`\nendstream\nendobj\n`);
  }

  for (let i = 0; i < n; i++) {
    const id = pageBase + i;
    offMap[id] = byteLen();
    push(`${id} 0 obj\n<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${A4W} ${A4H}] /Contents ${contentBase + i} 0 R /Resources << /XObject << /Img${i} ${imgBase + i} 0 R >> >> >>\nendobj\n`);
  }

  offMap[pagesId] = byteLen();
  const kids = Array.from({ length: n }, (_, i) => `${pageBase + i} 0 R`).join(" ");
  push(`${pagesId} 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${n} >>\nendobj\n`);

  offMap[catalogId] = byteLen();
  push(`${catalogId} 0 obj\n<< /Type /Catalog /Pages ${pagesId} 0 R >>\nendobj\n`);

  const xrefOffset = byteLen();
  const maxId      = catalogId;
  let xref = `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id++) {
    xref += `${String(offMap[id] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size ${maxId + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const total = parts.reduce((s, p) => s + p.length, 0);
  const out   = new Uint8Array(total);
  let cur = 0;
  for (const p of parts) { out.set(p, cur); cur += p.length; }
  return URL.createObjectURL(new Blob([out], { type: "application/pdf" }));
};



// ─────────────────────────────────────────────────────────────────────────────
// PPTX raster builder (original — kept for reference, not used in pptx mode)
// ─────────────────────────────────────────────────────────────────────────────

// rId1 = layout  rId2 = image
const pptxSlideRels = (idx) =>
`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout"
    Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
    Target="../media/image${idx + 1}.jpeg"/>
</Relationships>`;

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
                value === opt ? "text-blue-600 font-semibold bg-blue-50/60" : "text-gray-700"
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
        <div className="absolute top-0 left-0 h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
        <input type="range" min={min} max={max} value={dpi}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        <div className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-[3px] border-blue-600 shadow-md pointer-events-none"
          style={{ left: `calc(${pct}% - 8px)` }} />
      </div>
      <div className="relative h-4">
        {DPI_MARKERS.map((m) => {
          const mp = ((m - min) / (max - min)) * 100;
          return (
            <button type="button" key={m} onClick={() => onChange(m)}
              className={`absolute text-[10px] font-medium -translate-x-1/2 hover:text-blue-500 transition-colors ${
                dpi === m ? "text-blue-600 font-bold" : "text-gray-400"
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

const SlideSelector = ({ slides, selected, onToggle, previews }) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between mb-1">
      <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">
        Slides to include
      </label>
      <div className="flex gap-2">
        <button type="button"
          onClick={() => slides.forEach((s) => !selected.has(s.id) && onToggle(s.id))}
          className="text-[11px] text-blue-500 hover:text-blue-700 font-medium">All</button>
        <span className="text-gray-300">·</span>
        <button type="button"
          onClick={() => [...selected].forEach((id) => onToggle(id))}
          className="text-[11px] text-gray-400 hover:text-gray-600 font-medium">None</button>
      </div>
    </div>
    <div className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto pr-1">
      {slides.map((slide, i) => {
        const on      = selected.has(slide.id);
        const preview = previews[slide.id];
        return (
          <button type="button" key={slide.id} onClick={() => onToggle(slide.id)}
            className={`flex items-center gap-3 p-2 rounded-xl border-2 transition-all text-left ${
              on ? "border-blue-500 bg-blue-50/50" : "border-gray-100 bg-gray-50 hover:border-gray-200"
            }`}>
            <div className="w-16 h-10 rounded-lg overflow-hidden bg-white border border-gray-200 shrink-0 flex items-center justify-center">
              {preview
                ? <img src={preview} alt="" className="w-full h-full object-contain" />
                : <div className="w-full h-full bg-gray-100 animate-pulse" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-gray-700 truncate">{slide.title || `Slide ${i + 1}`}</div>
              <div className="text-[10px] text-gray-400">Slide {i + 1}</div>
            </div>
            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
              on ? "border-blue-500 bg-blue-500" : "border-gray-300 bg-white"
            }`}>
              {on && <Check size={11} className="text-white" strokeWidth={3} />}
            </div>
          </button>
        );
      })}
    </div>
    <div className="text-[11px] text-gray-400">{selected.size} of {slides.length} selected</div>
  </div>
);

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
}) => {
  const [mode,       setMode]       = useState("images");
  const [imgFormat,  setImgFormat]  = useState("PNG");
  const [colorSpace, setColorSpace] = useState("RGB (Screen)");
  const [dpi,        setDpi]        = useState(150);
  const [selected,   setSelected]   = useState(new Set());
  const [previews,   setPreviews]   = useState({});
  const [progress,   setProgress]   = useState(null);
  const [pdfQuality, setPdfQuality] = useState("High");
  const [errorDialog, setErrorDialog] = useState(null);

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

  const toggleSlide = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  // ── Capture selected slides at export resolution (images + PDF) ─────────────
  const captureSelected = async (pixelRatio) => {
    const ordered = slides.filter((s) => selected.has(s.id));
    const results = [];

    for (let i = 0; i < ordered.length; i++) {
      const slide = ordered[i];
      setProgress({
        current: i + 1,
        total:   ordered.length,
        label:   `Capturing "${slide.title || `Slide ${i + 1}`}"…`,
      });

      onSwitchSlide?.(slide.id);
      await new Promise((r) => setTimeout(r, 400));

      let capture = null;
      for (let attempt = 0; attempt < 10; attempt++) {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        capture = captureStage(stageRef.current, pixelRatio);
        if (capture?.dataUrl) break;
        await new Promise((r) => setTimeout(r, 150));
      }

      if (!capture?.dataUrl) {
        console.warn(`Skipping "${slide.title}" — capture failed`);
        continue;
      }

      let { dataUrl } = capture;
      if (colorSpace === "Grayscale") dataUrl = await toGrayscale(dataUrl);

      results.push({
        dataUrl,
        W:     capture.W,
        H:     capture.H,
        title: slide.title || `Slide ${i + 1}`,
        index: i,
        id:    slide.id,
      });
    }

    if (originalSlideRef.current) {
      onSwitchSlide?.(originalSlideRef.current);
      await new Promise((r) => setTimeout(r, 200));
    }

    return results;
  };


  // ── Export handler ──────────────────────────────────────────────────────────
  const handleExport = async () => {
    if (!selected.size) { alert("Select at least one slide."); return; }

    const name = safeName(illustrationName);

    if (!sketchId || sketchId === 'new') {
      alert("Please save the sketch before exporting.");
      return;
    }

    const orderedIds = slides.filter((s) => selected.has(s.id)).map(s => s.id);

    try {
      setProgress({ current: 0, total: 1, label: `Requesting ${mode.toUpperCase()} export...` });

      const res = await fetch(`/api/sketch/v1/${sketchId}/exports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: mode,
          slideIds: orderedIds,
          options: {
            dpi,
            colorSpace,
            imgFormat,
            ...(mode === "pdf" && { pdfQuality: PDF_QUALITY_MAP[pdfQuality] }),
          }
        })
      });

      if (!res.ok) throw new Error(`Failed to initiate export: ${await res.text()}`);
      const data = await res.json();
      const jobId = data.jobId;

      // Poll for completion
      let status = data.status || 'PENDING';
      let downloadUrl = null;

      const startTime = Date.now();
      const MAX_TIMEOUT_MS = 5 * 60 * 1000;

      while (status === 'PENDING' || status === 'RUNNING') {
        if (Date.now() - startTime > MAX_TIMEOUT_MS) {
          throw new Error('Export job timed out after 5 minutes');
        }

        await new Promise(r => setTimeout(r, 2000));
        const pollRes = await fetch(`/api/sketch/v1/exports/${jobId}`);
        if (!pollRes.ok) throw new Error("Failed to poll job status");
        const pollData = await pollRes.json();
        status = pollData.status;

        setProgress({ current: 0, total: 1, label: `Status: ${status}...` });

        if (status === 'COMPLETED') {
          downloadUrl = pollData.downloadUrl;
          break;
        } else if (status === 'FAILED') {
          throw new Error(pollData.errorMessage || 'Export job failed on server');
        }
      }

      if (downloadUrl) {
        setProgress({ current: 1, total: 1, label: 'Downloading file...' });
        // Determine the file extension for the download
        const ext = mode === 'images' ? 'zip' : mode;
        triggerDownload(downloadUrl, `${name}.${ext}`);
      }

      setProgress(null);
    } catch (err) {
      console.error("Export failed:", err);
      setErrorDialog(err.message || "An unknown error occurred.");
      setProgress(null);
    }
  };

  if (!isOpen) return null;

  const exportLabel = mode === "images" ? imgFormat : mode === "pdf" ? "PDF" : "PPTX";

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
          <div className="text-sm font-bold text-gray-700 mb-4">Slides</div>
          <SlideSelector slides={slides} selected={selected} onToggle={toggleSlide} previews={previews} />
        </div>

        {/* ── RIGHT: Controls ───────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col px-8 py-7 overflow-y-auto min-w-0">

          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900">Export Publication</h2>
            <button type="button" onClick={onClose} disabled={isExporting}
              className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40 transition-colors">
              <X size={18} />
            </button>
          </div>

          {/* Mode tabs */}
          <div className="mb-6">
            <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">
              Export As
            </label>
            <div className="grid grid-cols-3 gap-2">
              {EXPORT_MODES.map(({ id, label, icon: Icon, desc }) => (
                <button type="button" key={id} onClick={() => setMode(id)}
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all text-center ${
                    mode === id ? "border-blue-500 bg-blue-50" : "border-gray-100 hover:border-gray-200 bg-gray-50"
                  }`}>
                  <Icon size={22} className={mode === id ? "text-blue-500" : "text-gray-400"} />
                  <span className={`text-xs font-bold ${mode === id ? "text-blue-600" : "text-gray-600"}`}>{label}</span>
                  <span className="text-[10px] text-gray-400 leading-tight">{desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Format + colour space (images only) */}
          {mode === "images" && (
            <div className="mb-5 grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">Image Format</label>
                <CustomSelect value={imgFormat} onChange={setImgFormat} options={["PNG", "JPEG"]} />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">Color Space</label>
                <CustomSelect value={colorSpace} onChange={setColorSpace} options={COLOR_SPACES} />
              </div>
            </div>
          )}

          {/* Colour space (PDF and PPTX) */}
          {(mode === "pdf" || mode === "pptx") && (
            <div className="mb-5">
              <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">Color Space</label>
              <CustomSelect value={colorSpace} onChange={setColorSpace} options={COLOR_SPACES} />
            </div>
          )}

          {/* PDF quality */}
          {mode === "pdf" && (
            <div className="mb-5">
              <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest block mb-2">PDF Quality</label>
              <CustomSelect value={pdfQuality} onChange={setPdfQuality} options={PDF_QUALITY_OPTIONS} />
            </div>
          )}

          {/* DPI — hidden for pptx (editable mode has no raster, DPI irrelevant) */}
          {mode !== "pptx" && (
            <div className="mb-6">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">Resolution</label>
                <span className="bg-blue-600 text-white text-xs font-bold px-2.5 py-1 rounded-md">{dpi} DPI</span>
              </div>
              <p className="text-[11px] text-gray-400 mb-3">
                150 DPI for screen · 300 DPI for print / journals · 600 DPI for high-fidelity output
              </p>
              <DpiSlider dpi={dpi} onChange={setDpi} />
            </div>
          )}

          {/* PPTX info banner */}
          {mode === "pptx" && (
            <div className="mb-4 text-[11px] text-blue-700 bg-blue-50 border border-blue-100 rounded-xl px-3 py-2.5 leading-relaxed">
              Exports fully editable shapes — text, rectangles, ellipses, lines and arrows
              become native PowerPoint objects. Opens on Mac and Windows without a repair prompt.
            </div>
          )}

          <div className="flex-1" />

          {/* Progress bar */}
          {progress && (
            <div className="mb-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>{progress.label}</span>
                <span>{progress.current}/{progress.total}</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-300"
                  style={{ width: progress.total > 0 ? `${(progress.current / progress.total) * 100}%` : "0%" }}
                />
              </div>
            </div>
          )}

          {/* Export button */}
          <button type="button" onClick={handleExport}
            disabled={isExporting || !selected.size}
            className="w-full flex items-center justify-center gap-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl transition-all shadow-md"
            style={{ height: 52 }}>
            {isExporting ? (
              <>
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.3"/>
                  <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
                </svg>
                Exporting {selected.size} slide{selected.size !== 1 ? "s" : ""}…
              </>
            ) : (
              <>
                <Download size={17} />
                Export {selected.size} slide{selected.size !== 1 ? "s" : ""} as {exportLabel}
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 mt-3 text-[11px] text-gray-400">
            <Shield size={11} />
            <span className="uppercase tracking-widest font-medium">Optimised for Peer Review</span>
          </div>
        </div>
      </div>
      <MessageBox
        visible={!!errorDialog}
        mode="toast"
        position="top-right"
        type="error"
        title="Export Failed"
        message={errorDialog}
        onClose={() => setErrorDialog(null)}
        duration={5000}
      />
    </div>
  );
};

export default ExportModal;