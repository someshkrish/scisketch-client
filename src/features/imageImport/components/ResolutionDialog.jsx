import { useMemo, useState } from 'react';
import { Loader2, Info } from 'lucide-react';
import { useI18n } from '@/features/i18n';
import PickerModal, { PickerButton } from './PickerModal';
import {
    DEFAULT_SLIDE_SIZE,
    RESOLUTION_OPTIONS,
    defaultOptionFor,
    formatSizeMb,
    isOptionAllowed,
    planGraph,
    planSlide,
    pxToInches,
} from '../utils/resolution';

/**
 * "Choose import resolution": the last step before a slide or graph is rendered into a new PNG.
 *
 * Shows the frame it is going into (poster only), four resolution choices each with the pixel size
 * and file size it will produce, and the fixed-at-import disclaimer. Choices above the plan's ceiling
 * (`maxDpi`) are disabled. The numbers come from planSlide/planGraph, which mirror the server.
 *
 * Props
 *   kind        'slide' | 'graph'
 *   title       what is being imported (name)
 *   frame       {widthPx, heightPx} of the poster image frame, or null (illustration: no frame)
 *   pixelsPerInch  layout pixels per inch of that frame (the poster's DPI constant)
 *   slideSize   {width, height} px of the slide when known (default 960 x 672)
 *   original    graph only: true when the graph cannot be re-drawn at another resolution; only the
 *               resolution it was saved at is offered
 *   maxDpi      the plan's highest allowed dpi
 *   busy/error  import in progress / message to show
 *   onConfirm({dpi, original})  onBack()  onClose()
 */
export default function ResolutionDialog({ kind, title, frame, pixelsPerInch = 96, slideSize, original = false, maxDpi, busy = false, error = null, onConfirm, onBack, onClose }) {
    const { t } = useI18n();
    const frameIn = useMemo(
        () => (frame ? { width: pxToInches(frame.widthPx, pixelsPerInch), height: pxToInches(frame.heightPx, pixelsPerInch) } : null),
        [frame, pixelsPerInch],
    );
    const size = slideSize || DEFAULT_SLIDE_SIZE;
    const isCapped = (option) => kind === 'slide' && planSlide(size.width, size.height, option.dpi, frameIn).capped;
    // null until the user picks one; until then the default (best resolution that is not cut short) applies.
    const [pickedId, setPickedId] = useState(null);

    const rows = RESOLUTION_OPTIONS.map((option) => {
        const allowed = isOptionAllowed(option, maxDpi);
        if (kind === 'slide') {
            const plan = planSlide(size.width, size.height, option.dpi, frameIn);
            return { option, allowed, width: plan.width, height: plan.height, mb: plan.estimatedMb, capped: plan.capped, approx: !slideSize };
        }
        const plan = planGraph(option.dpi);
        return { option, allowed, width: plan.width, height: plan.height, mb: plan.estimatedMb, capped: false, approx: true };
    });
    const fallback = defaultOptionFor(maxDpi, isCapped);
    const selected = rows.find((r) => r.option.id === (pickedId || fallback.id) && r.allowed) || rows.find((r) => r.allowed) || rows[0];

    return (
        <PickerModal
            stacked
            width="min(580px, 94vw)"
            height="auto"
            title={t('imageImport.resolution.title')}
            onClose={busy ? undefined : onClose}
            onBack={busy ? undefined : onBack}
            closeLabel={t('common.close')}
            footer={
                <>
                    <span>{t('imageImport.resolution.savedAs')}</span>
                    <span className="flex gap-2">
                        <PickerButton disabled={busy} onClick={onBack}>{t('common.back')}</PickerButton>
                        <PickerButton primary disabled={busy} onClick={() => onConfirm({ dpi: original ? 96 : selected.option.dpi, original })}>
                            {busy && <Loader2 size={14} className="animate-spin" />}
                            {busy ? t('imageImport.resolution.importing') : t('imageImport.resolution.import')}
                        </PickerButton>
                    </span>
                </>
            }
        >
            <div className="px-[18px] pb-1 pt-3 text-[13px] text-gray-500">
                <span className="font-semibold text-gray-800">{title}</span>
                {frameIn && (
                    <span>
                        {' → '}
                        {t('imageImport.resolution.frame', { width: frameIn.width.toFixed(1), height: frameIn.height.toFixed(1) })}
                    </span>
                )}
            </div>

            {original ? (
                <div className="mx-[18px] my-3 flex gap-2 rounded-lg bg-[#EFF1E9] px-3 py-2.5 text-[12.5px] text-gray-700">
                    <Info size={15} className="mt-px shrink-0 text-[#2F8F6A]" />
                    <span>{t('imageImport.resolution.originalOnly')}</span>
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-2.5 px-[18px] pb-2 pt-2" role="radiogroup" aria-label={t('imageImport.resolution.title')}>
                    {rows.map((row) => {
                        const isSelected = selected.option.id === row.option.id;
                        return (
                            <button
                                key={row.option.id}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                disabled={!row.allowed || busy}
                                onClick={() => setPickedId(row.option.id)}
                                className={`rounded-[10px] border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${isSelected ? 'border-[#2D4A3E] bg-[#E8F5E9] outline outline-2 outline-[#2D4A3E]' : 'border-[#D1D5D0] bg-white enabled:hover:border-[#2F8F6A]'}`}
                            >
                                <span className="flex justify-between text-[13px] font-semibold text-gray-800">
                                    <span>{t(row.option.labelKey)}</span>
                                    <span>{row.option.dpi} dpi</span>
                                </span>
                                <span className="mt-0.5 block text-[11.5px] text-gray-500">
                                    {row.approx ? '≈ ' : ''}{row.width} × {row.height} px · {formatSizeMb(row.mb)}
                                </span>
                                {!row.allowed && <span className="block text-[11px] text-amber-700">{t('imageImport.resolution.notOnPlan')}</span>}
                                {row.capped && row.allowed && <span className="block text-[11px] text-amber-700">{t('imageImport.resolution.capped')}</span>}
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="mx-[18px] mb-3 rounded-lg bg-orange-50 px-3 py-2.5 text-[12.5px] text-orange-800">
                <strong>{t('imageImport.resolution.disclaimerTitle')}</strong>{' '}
                {t('imageImport.resolution.disclaimer')}
            </div>

            {error && <div role="alert" className="mx-[18px] mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</div>}
        </PickerModal>
    );
}
