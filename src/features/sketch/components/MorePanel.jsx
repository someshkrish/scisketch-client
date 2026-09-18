import React from "react";
import { X, Brush, Pencil, Shapes, Type } from "lucide-react";
import { useI18n } from "@/features/i18n";

const TOOL_ITEMS = [
  {
    id: "brush",
    labelKey: "sketch.morePanel.tool.brush.label",
    descKey: "sketch.morePanel.tool.brush.description",
    icon: Brush,
  },
  {
    id: "lines",
    labelKey: "sketch.morePanel.tool.pencil.label",
    descKey: "sketch.morePanel.tool.pencil.description",
    icon: Pencil,
  },
  {
    id: "shapes",
    labelKey: "sketch.morePanel.tool.shapes.label",
    descKey: "sketch.morePanel.tool.shapes.description",
    icon: Shapes,
  },
  {
    id: "text",
    labelKey: "sketch.morePanel.tool.text.label",
    descKey: "sketch.morePanel.tool.text.description",
    icon: Type,
  },
];

const MorePanel = ({ isOpen, isClosing = false, onClose, onOpenPanel }) => {
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div
      className={`${isClosing ? "panel-pop-out pointer-events-none" : "panel-pop-in"} absolute left-20 top-1/2 z-30 flex w-80 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white/95 shadow-xl backdrop-blur-xl`}
    >
      <div className="flex items-center justify-between border-b border-gray-200 p-3">
        <h2 className="text-sm font-semibold text-gray-900">{t('sketch.morePanel.title')}</h2>
        <button
          onClick={onClose}
          className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-100"
        >
          <X size={18} />
        </button>
      </div>

      <div className="space-y-2 p-3">
        {TOOL_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onOpenPanel(item.id)}
              className="flex w-full items-start gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-left transition-all hover:border-emerald-300 hover:bg-emerald-50/40"
            >
              <Icon size={18} className="mt-0.5 text-gray-600" />
              <span>
                <span className="block text-sm font-medium text-gray-800">{t(item.labelKey)}</span>
                <span className="block text-xs text-gray-500">{t(item.descKey)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="border-t border-gray-100 bg-white px-3 py-2 text-xs text-gray-500">
        {t('sketch.morePanel.footerHint')}
      </div>

      <style>{`
        .panel-pop-in {
          animation: panelPopIn 260ms cubic-bezier(0.22, 1, 0.36, 1);
          transform-origin: left center;
        }

        .panel-pop-out {
          animation: panelPopOut 220ms cubic-bezier(0.4, 0, 1, 1) forwards;
        }

        @keyframes panelPopIn {
          0% {
            opacity: 0;
            transform: translateY(-50%) translateX(-10px) scale(0.985);
          }
          100% {
            opacity: 1;
            transform: translateY(-50%) translateX(0) scale(1);
          }
        }

        @keyframes panelPopOut {
          0% {
            opacity: 1;
            transform: translateY(-50%) translateX(0) scale(1);
          }
          100% {
            opacity: 0;
            transform: translateY(-50%) translateX(-12px) scale(0.985);
          }
        }
      `}</style>
    </div>
  );
};

export default MorePanel;

