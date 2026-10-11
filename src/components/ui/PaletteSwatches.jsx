import { Fragment } from 'react';
import { PALETTE_V2 } from '@/theme/palette';
import { useI18n } from '@/features/i18n';

/**
 * SciSketch palette v2 swatch grid: one row per colour family, six steps per row.
 * The label column sizes to the longest family name (capped at 96px, then wraps).
 * Picking a swatch calls onPick(hex); the swatch matching `value` shows a ring.
 */
export function PaletteSwatches({ value, onPick }) {
  const { t } = useI18n();
  const current = (value || '').toLowerCase();

  return (
    <div className="grid grid-cols-[fit-content(96px)_minmax(0,1fr)] items-center gap-x-2 gap-y-1 p-2 bg-white border border-gray-200 rounded-lg" role="group" aria-label={t('palette.title')}>
      {PALETTE_V2.map((family) => (
        <Fragment key={family.key}>
          <span className="text-[10px] leading-tight text-gray-500 break-words">{t(`palette.family.${family.key}`)}</span>
          <div className="grid grid-cols-6 gap-1">
            {family.steps.map((s) => {
              const label = t('palette.swatchLabel', {
                family: t(`palette.family.${family.key}`),
                step: t(`palette.step.${s.step}`),
                hex: s.hex,
              });
              return (
                <button
                  key={s.hex}
                  type="button"
                  onClick={() => onPick(s.hex)}
                  title={label}
                  aria-label={label}
                  aria-pressed={current === s.hex.toLowerCase()}
                  className={`h-5 rounded border border-black/10 hover:scale-110 transition-transform ${current === s.hex.toLowerCase() ? 'ring-2 ring-offset-1 ring-blue-500' : ''}`}
                  style={{ backgroundColor: s.hex }}
                />
              );
            })}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
