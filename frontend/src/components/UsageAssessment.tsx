import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { downloadActivityReport } from '../utils/activityUsageReport.js';
import { usageAssessment, type UsageReport } from '../utils/usageAssessment.js';

interface Props {
  report: UsageReport;
  previousWeek: string;
  lastWeek: string;
  clientInput: string;
  setClientInput: (value: string) => void;
}

export function UsageAssessment({
  report,
  previousWeek,
  lastWeek,
  clientInput,
  setClientInput,
}: Props) {
  const { t } = useTranslation();
  const hint = useId();
  const error = useId();
  const assessment = usageAssessment(report, clientInput);
  if (!assessment) return <p className="hub-sub mt-3">{t('usageAssessment.clearFilters')}</p>;
  const { recorded, targets, selfReported, shortfall, outcome } = assessment;
  const invalid = clientInput.trim() !== '' && selfReported.distinctClients === null;
  const rows = [
    {
      label: previousWeek,
      value: recorded.previousWeekCalls,
      target: targets.callsPerWeek,
      gap: shortfall.previousWeekCalls,
    },
    {
      label: lastWeek,
      value: recorded.lastWeekCalls,
      target: targets.callsPerWeek,
      gap: shortfall.lastWeekCalls,
    },
    {
      label: t('usageAssessment.clients'),
      value: selfReported.distinctClients,
      target: targets.clientsInPeriod,
      gap: shortfall.clients,
    },
  ];

  return (
    <details className="mt-3 border-t border-[var(--hub-line)] pt-3">
      <summary className="cursor-pointer text-sm font-medium">{t('usageAssessment.title')}</summary>
      <p className="hub-sub mt-2">{t('usageAssessment.rule', targets)}</p>
      <div className="my-3">
        <label className="flex flex-wrap items-center gap-2 text-sm">
          {t('usageAssessment.clients')}
          <input
            className="hub-input max-w-28"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={clientInput}
            onChange={(event) => setClientInput(event.target.value)}
            aria-describedby={invalid ? hint + ' ' + error : hint}
            aria-invalid={invalid}
          />
        </label>
        <p id={hint} className="hub-sub mt-1">
          {t('usageAssessment.hint')}
        </p>
        {invalid && (
          <p id={error} role="alert" className="text-sm">
            {t('usageAssessment.invalid')}
          </p>
        )}
      </div>
      <ul className="grid gap-1 text-sm">
        {rows.map(({ label, value, target, gap }) => (
          <li
            key={label}
            className="flex flex-wrap justify-between gap-x-3 border-b border-[var(--hub-line-2)] py-1"
          >
            <span>{label}</span>
            <span className="hub-num">
              {value ?? '—'} / {target} ·{' '}
              {gap === null
                ? t('usageAssessment.pending')
                : gap === 0
                  ? t('usageAssessment.reached')
                  : t('usageAssessment.short', { amount: gap })}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm font-medium">
          {t('usageAssessment.' + outcome)}
        </p>
        <button
          type="button"
          className="hub-btn"
          disabled={outcome === 'incomplete'}
          onClick={() =>
            downloadActivityReport(
              assessment,
              'gateway-usage-before-' + report.endExclusive + '.json',
            )
          }
        >
          <Download size={14} aria-hidden="true" />
          {t('usageAssessment.download')}
        </button>
      </div>
    </details>
  );
}
