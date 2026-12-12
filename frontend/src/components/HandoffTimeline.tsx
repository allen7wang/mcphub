import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { HandoffEvidence } from '../utils/handoffReview.js';
import { handoffTimeline, type TimelineOptions } from '../utils/handoffTimeline.js';
import { readinessStates } from '../utils/operatorReadiness.js';

interface Props {
  reports: readonly HandoffEvidence[];
  options: TimelineOptions;
  disabled: boolean;
  onChange: (options: TimelineOptions) => void;
  onCompare: (left: number, right: number) => void;
}

export function HandoffTimeline({ reports, options, disabled, onChange, onCompare }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const msg = (key: string, values?: Record<string, unknown>) =>
    t('handoffTimeline.' + key, values);
  const scopes = Array.from(new Set(reports.map((report) => report.scope)));
  const { rows, largest, intervals } = handoffTimeline(reports, options);
  return (
    <section aria-label={msg('title')} className="my-3 text-sm">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-0 gap-1">
          <label htmlFor={id + '-metric'}>{msg('metric')}</label>
          <select
            id={id + '-metric'}
            className="hub-input max-w-full"
            value={options.metric}
            disabled={disabled}
            onChange={(event) =>
              onChange({ ...options, metric: event.target.value as TimelineOptions['metric'] })
            }
          >
            <optgroup label={t('migrationAcceptance.state')}>
              {readinessStates.map((state) => (
                <option key={state} value={state}>
                  {t('operatorReadiness.' + state)}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('migrationAcceptance.manualStatus')}>
              <option value="blocked">{t('migrationAcceptance.blocked')}</option>
              <option value="unreviewed">{t('migrationAcceptance.unreviewed')}</option>
            </optgroup>
          </select>
        </div>
        <div className="grid min-w-0 gap-1">
          <label htmlFor={id + '-scope'}>{msg('scope')}</label>
          <select
            id={id + '-scope'}
            className="hub-input max-w-full"
            value={options.scope}
            disabled={disabled}
            onChange={(event) =>
              onChange({ ...options, scope: event.target.value as TimelineOptions['scope'] })
            }
          >
            <option value="all">{t('common.all')}</option>
            {scopes.map((scope) => (
              <option key={scope} value={scope}>
                {t('handoffReview.' + scope)}
              </option>
            ))}
          </select>
        </div>
        <p className="py-1 font-medium tabular-nums" role="status">
          {largest === null ? msg('none') : msg('summary', { intervals, largest })}
        </p>
      </div>
      <p className="hub-sub my-2">{msg('hint')}</p>
      <ol className="divide-y divide-[var(--hub-line)] overflow-hidden rounded-lg border border-[var(--hub-line)]">
        {rows.map(({ report, index, value, reason, delta, previousIndex }) => {
          const peak =
            largest !== null && largest > 0 && delta !== null && Math.abs(delta) === largest;
          return (
            <li
              key={index}
              className={
                'grid grid-cols-1 items-center gap-2 px-3 py-2 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-4 ' +
                (peak ? 'bg-[var(--hub-accent-soft)]' : '')
              }
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2">
                  <span className="font-semibold tabular-nums">#{index + 1}</span>
                  <time dateTime={report.exportedAt} className="text-xs tabular-nums break-words">
                    {report.exportedAt.replace('T', ' ').replace('.000Z', 'Z')}
                  </time>
                </div>
                <p className="hub-sub">{t('handoffReview.' + report.scope)}</p>
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                {value !== null && report.total > 0 ? (
                  <>
                    <div
                      aria-hidden="true"
                      className="h-2 min-w-6 flex-1 overflow-hidden rounded-full bg-[var(--hub-line)]"
                    >
                      <div
                        className="h-full rounded-full bg-[var(--hub-accent)]"
                        style={{ width: (100 * value) / report.total + '%' }}
                      />
                    </div>
                    <span className="break-all">
                      {value} / {report.total}
                    </span>
                  </>
                ) : (
                  <span aria-hidden="true">—</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 md:justify-end">
                {delta === null || previousIndex === null ? (
                  <span className="text-xs text-[var(--hub-ink-2)]">{msg(reason)}</span>
                ) : (
                  <>
                    {peak && <span className="text-xs font-semibold">{msg('peak')}</span>}
                    <span className="tabular-nums font-semibold">
                      {delta > 0 ? '+' + delta : delta}
                    </span>
                    <button
                      type="button"
                      className="hub-btn sm"
                      disabled={disabled}
                      onClick={() => onCompare(previousIndex, index)}
                    >
                      {msg('compare', { left: previousIndex + 1, right: index + 1 })}
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="hub-sub mt-2">{msg('limit')}</p>
    </section>
  );
}
