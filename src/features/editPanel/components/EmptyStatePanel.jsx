import { Palette, Beaker, Minus, Square, Type } from "lucide-react";
import { useI18n } from "@/features/i18n";

const EmptyStatePanel = () => {
  const { t } = useI18n();
  return (
    <div className="h-full flex flex-col items-center justify-center bg-white p-6 text-center select-none">
      <Palette size={48} className="text-gray-300 mb-4" />
      <h3 className="text-sm font-medium text-gray-500 mb-1">{t('editPanel.emptyState.title')}</h3>
      <p className="text-xs text-gray-400 mb-8 max-w-[200px]">
        {t('editPanel.emptyState.subtitle')}
      </p>

      <div className="grid grid-cols-2 gap-3 w-full">
        {/* Card 1 */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-2 transition hover:bg-gray-100 hover:border-gray-200">
          <Beaker size={16} className="text-gray-400 shrink-0" />
          <span className="text-xs text-gray-500 text-left leading-tight">{t('editPanel.emptyState.clickProteinIcon')}</span>
        </div>

        {/* Card 2 */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-2 transition hover:bg-gray-100 hover:border-gray-200">
          <Minus size={16} className="text-gray-400 shrink-0" />
          <span className="text-xs text-gray-500 text-left leading-tight">{t('editPanel.emptyState.drawPathwayLine')}</span>
        </div>

        {/* Card 3 */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-2 transition hover:bg-gray-100 hover:border-gray-200">
          <Square size={16} className="text-gray-400 shrink-0" />
          <span className="text-xs text-gray-500 text-left leading-tight">{t('editPanel.emptyState.addShape')}</span>
        </div>

        {/* Card 4 */}
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-2 transition hover:bg-gray-100 hover:border-gray-200">
          <Type size={16} className="text-gray-400 shrink-0" />
          <span className="text-xs text-gray-500 text-left leading-tight">{t('editPanel.emptyState.insertTextLabel')}</span>
        </div>
      </div>
    </div>
  );
};

export default EmptyStatePanel;
