import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, TriangleAlert, Loader2, Check, Undo2, Wrench } from 'lucide-react';
import { Tooltip } from '@/components/ui';
import { useI18n } from '@/features/i18n';
import { requestNodeSelection } from '../../store/selectionRequest';

const SEVERITIES = ['error', 'warning', 'info'];
const COLOURS = { error: '#DC2626', warning: '#F59E0B', info: '#3B82F6' };
const GREEN = '#2F8F6A';
const RED = '#DC2626';

/**
 * The top bar's layout check: green while the active slide has no errors or warnings, red (with a ripple radiating outwards) when it has;
 * click to list them. Info-level suggestions are listed too but don't turn it red. Clicking an issue selects its objects on the canvas.
 * `lint` is the result of useSlideLint.
 */
export default function LintButton({ lint }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!lint || lint.status === 'unavailable') return null; // the rules couldn't be loaded: no dead button

  const { status, issues, resolved = [], objects, ignored, ignoreRule, restoreIgnored, applyFix, revertFix } = lint;
  const blocking = issues.filter((i) => i.severity !== 'info');
  const known = status === 'ready';
  const bad = known && blocking.length > 0;
  const colour = !known ? '#9CA3AF' : bad ? RED : GREEN;
  const label = !known
    ? t(status === 'error' ? 'lint.panel.unavailable' : 'lint.button.scanning')
    : bad ? t('lint.button.issues', { count: blocking.length }) : t('lint.button.clean');

  const grouped = SEVERITIES.map((sev) => ({ sev, items: issues.filter((i) => i.severity === sev) })).filter((g) => g.items.length);

  // no hover tooltip while the panel is open: it would sit on top of the panel's header
  const trigger = (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      onClick={() => setOpen((o) => !o)}
      className={`lint-button relative flex h-[26px] w-[26px] items-center justify-center rounded-full text-white transition-colors ${bad ? 'lint-button--alert' : ''}`}
      style={{ background: colour }}
      data-lint-state={!known ? status : bad ? 'issues' : 'clean'}
    >
      {!known ? (status === 'error' ? <TriangleAlert size={13} /> : <Loader2 size={13} className="animate-spin" />) : bad ? <TriangleAlert size={13} /> : <ShieldCheck size={13} />}
      {bad && (
        <span
          className="absolute -right-1 -top-1 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-white px-1 text-[9px] font-bold leading-none"
          style={{ color: RED, boxShadow: '0 0 0 1px rgba(220,38,38,0.35)' }}
        >
          {blocking.length > 99 ? '99+' : blocking.length}
        </span>
      )}
    </button>
  );

  return (
    <div ref={rootRef} className="relative">
      {open ? trigger : <Tooltip label={label}>{trigger}</Tooltip>}

      {open && (
        <div
          role="dialog"
          aria-label={t('lint.panel.title')}
          className="absolute right-0 top-full z-50 mt-3 w-[360px] max-w-[90vw] overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-800 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <span className="text-[13px] font-semibold" style={{ color: '#23493E' }}>{t('lint.panel.title')}</span>
            {known && <span className="text-[11px] text-gray-400">{t('lint.panel.checked', { count: objects })}</span>}
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {known && grouped.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <ShieldCheck size={28} color={GREEN} />
                <p className="text-[12px] text-gray-500">{t('lint.panel.clean')}</p>
              </div>
            )}
            {!known && <p className="px-4 py-6 text-center text-[12px] text-gray-500">{label}</p>}

            {grouped.map(({ sev, items }) => (
              <div key={sev}>
                <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide" style={{ color: COLOURS[sev] }}>
                  {t(`lint.panel.severity.${sev}`)} · {items.length}
                </div>
                {items.map((issue, idx) => {
                  const advice = issue.adviceKey ? t(issue.adviceKey, issue.params) : null;
                  // a suggested text colour is shown as a swatch next to its hex
                  const swatch = issue.rule === 'low-contrast' ? issue.updates?.[0]?.fill : null;
                  return (
                    <div key={`${issue.rule}-${issue.nodeIds.join('+')}-${idx}`} className="group border-t border-gray-50 px-4 py-2 hover:bg-gray-50">
                      <button
                        type="button"
                        disabled={!issue.nodeIds.length}
                        onClick={() => requestNodeSelection(issue.nodeIds)}
                        className="flex w-full items-start gap-2 text-left disabled:cursor-default"
                      >
                        <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full" style={{ background: COLOURS[sev] }} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] leading-snug text-gray-800">{t(issue.key, issue.params)}</span>
                          {advice && (
                            <span className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-snug text-gray-500">
                              {swatch && <span aria-hidden className="inline-block h-3 w-3 shrink-0 rounded-sm border border-gray-300" style={{ background: swatch }} />}
                              <span>{advice}</span>
                            </span>
                          )}
                        </span>
                      </button>
                      <div className="mt-1 flex items-center justify-between gap-2 pl-4">
                        <span className="flex items-center gap-2">
                          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">{t(`lint.rule.${issue.rule}`)}</span>
                          <button type="button" onClick={() => ignoreRule(issue.rule)} className="text-[10px] text-gray-400 opacity-0 transition-opacity hover:text-gray-700 group-hover:opacity-100 focus:opacity-100">
                            {t('lint.panel.ignoreRule')}
                          </button>
                        </span>
                        {issue.fix !== 'none' && (
                          <button
                            type="button"
                            disabled={issue.fix !== 'ready'}
                            title={issue.fix === 'busy' ? t('lint.panel.fixBusy') : undefined}
                            onClick={() => applyFix(issue)}
                            className="flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:cursor-wait disabled:opacity-50"
                            style={{ borderColor: GREEN, color: GREEN }}
                          >
                            <Wrench size={11} />
                            {t('lint.panel.fix')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

            {resolved.length > 0 && (
              <div>
                <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide" style={{ color: GREEN }}>
                  {t('lint.panel.resolved')} · {resolved.length}
                </div>
                {resolved.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-2 border-t border-gray-50 px-4 py-2">
                    <Check size={13} className="mt-[3px] shrink-0" color={GREEN} />
                    <span className="min-w-0 flex-1 text-[12px] leading-snug text-gray-500">{t(entry.issue.key, entry.issue.params)}</span>
                    <button
                      type="button"
                      title={t('lint.panel.revertHint')}
                      onClick={() => revertFix(entry.id)}
                      className="flex shrink-0 items-center gap-1 rounded-md border border-gray-300 px-2 py-0.5 text-[11px] font-semibold text-gray-600 transition-colors hover:bg-gray-100"
                    >
                      <Undo2 size={11} />
                      {t('lint.panel.revert')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2 text-[11px] text-gray-400">
            {ignored.length > 0 ? (
              <>
                <span>{t('lint.panel.ignored', { count: ignored.length })}</span>
                <button type="button" onClick={restoreIgnored} className="font-medium hover:text-gray-700" style={{ color: '#23493E' }}>{t('lint.panel.showIgnored')}</button>
              </>
            ) : (
              <span>{t('lint.panel.hint')}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
