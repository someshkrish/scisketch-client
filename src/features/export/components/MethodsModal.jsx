/**
 * MethodsModal.jsx
 * Phase 10e -- the per-figure half of adjustment provenance: one copyable
 * paragraph aggregating every adjusted image across every slide in the
 * sketch, for pasting into a methods section. Deliberately not an export
 * sidecar file (see handoff.md's Decisions made) -- this is presentation
 * of already-persisted values, not a new artifact.
 */
import React, { useMemo, useState } from "react";
import { X, Copy, Check, FileText } from "lucide-react";
import { buildMethodsParagraph } from "@/utils/adjustmentProvenance";
import { useI18n } from "@/features/i18n";

const MethodsModal = ({ slides, onClose }) => {
  const { t } = useI18n();
  const paragraph = useMemo(() => buildMethodsParagraph(slides), [slides]);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(paragraph);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)" }}
    >
      <div
        className="relative bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        style={{ width: 560, maxWidth: "92vw", maxHeight: "80vh" }}
      >
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div className="flex items-center gap-2">
            <FileText size={18} className="text-gray-500" />
            <h2 className="text-lg font-bold text-gray-900">{t('export.methods.title')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 pb-2 text-xs text-gray-400">
          {t('export.methods.description')}
        </div>

        <div className="mx-6 mb-6 mt-2 flex-1 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50 p-4">
          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{paragraph}</p>
        </div>

        <div className="px-6 pb-6 -mt-3">
          <button
            type="button"
            onClick={handleCopy}
            className="w-full flex items-center justify-center gap-2 h-10 rounded-lg text-sm font-semibold transition-colors"
            style={{ background: "#23493E", color: "#FFFFFF" }}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? t('export.methods.copied') : t('export.methods.copyParagraph')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MethodsModal;
