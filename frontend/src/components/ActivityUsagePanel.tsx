import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { activityUsageWindow, type ActivityUsageReview } from '../../../src/types/activityUsage.js';
import { activityUsageReport } from '../utils/activityUsageReport.js';

export function ActivityUsagePanel({
  review,
  filtered,
  loading,
}: {
  review?: ActivityUsageReview;
  filtered: boolean;
  loading: boolean;
}) {
  const { t, i18n } = useTranslation();
  const heading = useId();
  const report = activityUsageReport(review, filtered);
  const windowDates = report && activityUsageWindow(new Date(report.endExclusive));
  const format = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const range = (start: Date, end: Date) =>
    format.format(start) + ' – ' + format.format(new Date(end.getTime() - 1));
  const download = () => {
    if (!report) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `activity-review-before-${report.endExclusive}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section aria-labelledby={heading} className="hub-card px-4 py-3 mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={heading} className="hub-card-title">
          {t('usageReview.title')}
        </h2>
        {!loading && report && (
          <button type="button" className="hub-btn" onClick={download}>
            <Download size={14} aria-hidden="true" />
            {t('usageReview.download')}
          </button>
        )}
      </div>
      {loading || !report || !windowDates ? (
        <p role="status" className="mt-2 text-sm">
          {t(loading ? 'app.loading' : 'usageReview.unavailable')}
        </p>
      ) : (
        <>
          <p className="hub-sub">{t(filtered ? 'usageReview.filtered' : 'usageReview.scope')}</p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              {
                label: t('usageReview.calls'),
                period: range(windowDates.start, windowDates.midpoint),
                value: report.previousWeekCalls,
              },
              {
                label: t('usageReview.calls'),
                period: range(windowDates.midpoint, windowDates.end),
                value: report.lastWeekCalls,
              },
              {
                label: t('usageReview.servers'),
                period: range(windowDates.start, windowDates.end),
                value: report.activeServers,
              },
            ].map(({ label, period, value }) => (
              <div key={period} className="border-l-2 border-[var(--hub-line)] pl-3">
                <dt className="text-sm">
                  {label}
                  <span className="block text-xs text-[var(--hub-ink-3)]">{period}</span>
                </dt>
                <dd className="hub-num mt-1 text-xl font-semibold">
                  {value.toLocaleString(i18n.resolvedLanguage)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-[var(--hub-ink-3)]">{t('usageReview.clients')}</p>
        </>
      )}
    </section>
  );
}
