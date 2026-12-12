import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  failureRanking,
  observationIntervals,
  observationTime,
  sampleCalls,
  sampleLatency,
  sampleServers,
  type Outcome,
  type SampleCall,
} from '../utils/sampleDiagnostics.js';

function CallList({ calls }: { calls: readonly SampleCall[] }) {
  const { t } = useTranslation();
  return (
    <ul className="divide-y divide-[var(--hub-line-2)]">
      {calls.map((call) => (
        <li key={call.minute} className="flex flex-wrap gap-x-3 gap-y-1 py-1.5 text-sm">
          <span className="hub-num">{observationTime(call.minute)}</span>
          <span className="min-w-0 flex-1">
            {call.server}/{call.operation}
          </span>
          <span>
            {t(call.status === 'error' ? 'activity.statusError' : 'activity.statusSuccess')}
          </span>
          <span className="hub-num">{call.duration} ms</span>
        </li>
      ))}
    </ul>
  );
}

function FailureView({ calls }: { calls: readonly SampleCall[] }) {
  const { t, i18n } = useTranslation();
  const rows = failureRanking(calls);
  const failures = rows.reduce((sum, row) => sum + row.failures, 0);
  const rate = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  return (
    <>
      <p className="hub-sub mb-2" role="status">
        {t('diagnostics.failureCount', { failures, total: calls.length })}
      </p>
      {rows.length ? (
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('diagnostics.failures')}</caption>
          <thead>
            <tr>
              {['operation', 'failedCalls', 'failureRate'].map((key) => (
                <th scope="col" key={key} className="pb-1">
                  {t('diagnostics.' + key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr className="border-t border-[var(--hub-line-2)]" key={row.name}>
                <th scope="row" className="py-2 font-medium">
                  {row.name}
                </th>
                <td>
                  {row.failures} / {row.total}
                </td>
                <td>{rate.format(row.failures / row.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm">{t('diagnostics.noFailures')}</p>
      )}
    </>
  );
}

function LatencyView({ calls }: { calls: readonly SampleCall[] }) {
  const { t } = useTranslation();
  const id = useId();
  const [outcome, setOutcome] = useState<Outcome | 'all'>('all');
  const { count, p50, p95, slowest } = sampleLatency(calls, outcome);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor={id}>{t('activity.status')}</label>
        <select
          id={id}
          className="hub-input max-w-44"
          value={outcome}
          onChange={(e) => setOutcome(e.target.value as Outcome | 'all')}
        >
          <option value="all">{t('common.all')}</option>
          <option value="success">{t('activity.statusSuccess')}</option>
          <option value="error">{t('activity.statusError')}</option>
        </select>
      </div>
      <p className="hub-sub my-2">{t('diagnostics.percentiles', { count })}</p>
      <dl className="mb-3 flex flex-wrap gap-8">
        {[
          ['P50', p50],
          ['P95', p95],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs">{label}</dt>
            <dd className="hub-num text-xl font-semibold">
              {value === null ? '—' : value + ' ms'}
            </dd>
          </div>
        ))}
      </dl>
      {count ? (
        <>
          <h4 className="text-sm font-medium">{t('diagnostics.slowest')}</h4>
          <CallList calls={slowest} />
        </>
      ) : (
        <p role="status" className="text-sm">
          {t('diagnostics.noSamples')}
        </p>
      )}
    </>
  );
}

function TimelineView({ calls }: { calls: readonly SampleCall[] }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(0);
  const intervals = observationIntervals(calls);
  const interval = intervals[selected];
  return (
    <>
      <p className="hub-sub mb-2">{t('diagnostics.intervalHint')}</p>
      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        role="group"
        aria-label={t('diagnostics.timeline')}
      >
        {intervals.map(({ start, records, failures }, index) => (
          <button
            type="button"
            key={start}
            aria-pressed={selected === index}
            className={
              'rounded border px-2 py-2 text-left text-sm ' +
              (index === selected
                ? 'border-current bg-[var(--hub-bg-2)]'
                : 'border-[var(--hub-line)]')
            }
            onClick={() => setSelected(index)}
          >
            <span className="block hub-num font-medium">
              {observationTime(start)}–{observationTime(start + 15)}
            </span>
            <span className="text-xs">
              {records.length
                ? t('diagnostics.failureCount', { failures, total: records.length })
                : t('diagnostics.noSamples')}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-3">
        <h4 className="text-sm font-medium">
          {t('diagnostics.records')} · {observationTime(interval.start)}–
          {observationTime(interval.start + 15)} UTC
        </h4>
        {interval.records.length ? (
          <CallList calls={interval.records} />
        ) : (
          <p role="status" className="hub-sub">
            {t('diagnostics.noSamples')}
          </p>
        )}
      </div>
    </>
  );
}

export function SampleDiagnostics() {
  const { t } = useTranslation();
  const id = useId();
  const [server, setServer] = useState('all');
  const [view, setView] = useState<'failures' | 'latency' | 'timeline'>('failures');
  const calls =
    server === 'all' ? sampleCalls : sampleCalls.filter((call) => call.server === server);
  return (
    <details className="hub-card mb-6 p-4">
      <summary className="hub-card-title cursor-pointer">{t('diagnostics.title')}</summary>
      <p className="hub-sub my-2">{t('diagnostics.scope')}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor={id}>{t('activity.server')}</label>
        <select
          id={id}
          className="hub-input max-w-44"
          value={server}
          onChange={(e) => setServer(e.target.value)}
        >
          <option value="all">{t('common.all')}</option>
          {sampleServers.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <div role="group" aria-label={t('diagnostics.title')} className="my-3 flex flex-wrap gap-2">
        {(['failures', 'latency', 'timeline'] as const).map((key) => (
          <button
            type="button"
            className={'hub-btn' + (view === key ? ' primary' : '')}
            aria-pressed={view === key}
            key={key}
            onClick={() => setView(key)}
          >
            {t('diagnostics.' + key)}
          </button>
        ))}
      </div>
      <section
        aria-label={t('diagnostics.' + view)}
        className="border-t border-[var(--hub-line)] pt-3"
      >
        {view === 'failures' && <FailureView calls={calls} />}
        {view === 'latency' && <LatencyView calls={calls} />}
        {view === 'timeline' && <TimelineView calls={calls} />}
      </section>
    </details>
  );
}
