import { useId, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_READINESS_REPORT_BYTES, readinessStates } from '../utils/operatorReadiness.js';
import {
  appendHandoffEvidence,
  compareHandoffEvidence,
  handoffReviewExport,
  summarizeHandoffs,
  MAX_HANDOFF_REPORTS,
  type HandoffEvidence,
} from '../utils/handoffReview.js';
import {
  matchesReviewFilter,
  MAX_SAVED_REVIEW_BYTES,
  parseSavedReview,
  sampleReview,
  type ReviewFilter,
  type SavedReview,
} from '../utils/savedHandoff.js';
import { HandoffTimeline } from './HandoffTimeline.js';
import {
  defaultTimeline,
  manualChanges,
  timelineExample,
  type TimelineOptions,
} from '../utils/handoffTimeline.js';
import type { ReviewStatus } from '../utils/migrationAcceptance.js';

interface Workspace {
  timeline: TimelineOptions;
  timelineOpen: boolean;
  reports: HandoffEvidence[];
  left: number;
  right: number;
  filter: ReviewFilter;
}

const emptyWorkspace: Workspace = {
  timeline: defaultTimeline,
  timelineOpen: false,
  reports: [],
  left: 0,
  right: 0,
  filter: 'all',
};

const signed = (value: number) => (value > 0 ? '+' + value : String(value));

type ComparisonRow = ReturnType<typeof compareHandoffEvidence>['rows'][number];

function ObservationTable({
  rows,
  manual = false,
}: {
  rows: (Omit<ComparisonRow, 'delta' | 'state'> & {
    state: ComparisonRow['state'] | ReviewStatus;
    delta?: number;
  })[];
  manual?: boolean;
}) {
  const { t } = useTranslation();
  const showDelta = rows.length > 0 && 'delta' in rows[0];
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums [&_th]:px-2 [&_td]:px-2 [&_tr]:h-7">
        <thead className="text-[var(--hub-ink-2)]">
          <tr>
            <th scope="col">
              {t(manual ? 'migrationAcceptance.manualStatus' : 'migrationAcceptance.state')}
            </th>
            <th scope="col">{t('operatorReadiness.before')}</th>
            <th scope="col">{t('operatorReadiness.now')}</th>
            {showDelta && <th scope="col">{t('operatorReadiness.delta')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.state} className="odd:bg-[var(--hub-bg-2)]">
              <th scope="row" className="font-normal">
                {t((manual ? 'migrationAcceptance.' : 'operatorReadiness.') + row.state)}
              </th>
              <td>{row.before}</td>
              <td>{row.now}</td>
              {row.delta !== undefined && (
                <td className={row.delta ? 'font-semibold' : 'text-[var(--hub-ink-3)]'}>
                  {signed(row.delta)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HandoffReview() {
  const { t } = useTranslation();
  const id = useId();
  const msg = (key: string, options?: Record<string, unknown>) =>
    t('handoffReview.' + key, options);
  const comparisonHeading = useRef<HTMLHeadingElement>(null);
  const savedInput = useRef<HTMLInputElement>(null);
  const [workspace, setWorkspace] = useState<Workspace>(emptyWorkspace);
  const [reader, setReader] = useState<{
    previous: Workspace;
    source: SavedReview;
    sample: boolean;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<'invalid' | 'openFailed' | null>(null);
  const { reports, left, right, filter } = workspace;
  const visible = reports
    .map((report, index) => ({ report, index }))
    .filter(({ report }) => matchesReviewFilter(report, filter));
  const sum = summarizeHandoffs(reports);
  const comparison =
    reports[left] && reports[right] ? compareHandoffEvidence(reports[left], reports[right]) : null;
  const manual = comparison ? manualChanges(reports[left], reports[right]) : null;
  const label = (report: HandoffEvidence, index: number) =>
    msg('reportLabel', { number: index + 1, time: report.exportedAt });
  const startReading = (source: SavedReview, sample: boolean, timelineOpen = false) => {
    setReader({ previous: workspace, source, sample });
    setWorkspace({ ...emptyWorkspace, ...source, timelineOpen });
    setError(null);
  };
  const openSaved = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || importing || reader) return;
    setImporting(true);
    setError(null);
    try {
      const saved =
        file.size <= MAX_SAVED_REVIEW_BYTES ? parseSavedReview(await file.text()) : null;
      if (saved) startReading(saved, false);
      else setError('openFailed');
    } catch {
      setError('openFailed');
    } finally {
      setImporting(false);
    }
  };
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length || importing) return;
    setImporting(true);
    setError(null);
    try {
      if (
        files.length > MAX_HANDOFF_REPORTS ||
        files.some((file) => file.size > MAX_READINESS_REPORT_BYTES)
      ) {
        setError('invalid');
        return;
      }
      const next = appendHandoffEvidence(
        reports,
        await Promise.all(files.map((file) => file.text())),
      );
      if (!next) {
        setError('invalid');
        return;
      }
      setWorkspace({ ...emptyWorkspace, reports: next, right: next.length - 1 });
    } catch {
      setError('invalid');
    } finally {
      setImporting(false);
    }
  };
  const download = () => {
    const safe = handoffReviewExport(reports, left, right, new Date());
    if (!safe) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(safe, null, 2) + '\n'], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mcphub-handoff-review.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  return (
    <section aria-labelledby={id} className="hub-card mb-6 p-4">
      <h2 id={id} className="hub-card-title">
        {msg('title')}
      </h2>
      {reader ? (
        <div className="my-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--hub-bg-2)] p-3 text-sm">
          <div className="min-w-0">
            <p role="status" className="font-medium break-words">
              {msg(reader.sample ? 'demoViewing' : 'viewing', { time: reader.source.exportedAt })}
            </p>
            <p className="hub-sub">
              {msg('originalPair', {
                left: reader.source.left + 1,
                right: reader.source.right + 1,
              })}
            </p>
          </div>
          <button
            type="button"
            className="hub-btn"
            onClick={() => {
              setWorkspace(reader.previous);
              setReader(null);
            }}
          >
            {msg('back')}
          </button>
        </div>
      ) : (
        <>
          <p className="hub-sub">{msg('note')}</p>
          <div className="my-3 flex flex-wrap items-center gap-2">
            <label className="flex flex-wrap items-center gap-2 text-sm">
              {msg('import')}
              <input
                type="file"
                accept=".json,application/json"
                multiple
                disabled={importing}
                className="max-w-full text-xs"
                onChange={upload}
              />
            </label>
            <button
              type="button"
              className="hub-btn"
              disabled={importing || !reports.length}
              onClick={() => {
                setWorkspace(emptyWorkspace);
                setError(null);
              }}
            >
              {msg('clear')}
            </button>
            <button
              type="button"
              className="hub-btn"
              disabled={importing || !comparison}
              onClick={download}
            >
              {msg('export')}
            </button>
          </div>
          <div className="my-3 border-t border-[var(--hub-line-2)] pt-3">
            <div className="flex flex-wrap gap-2">
              <input
                ref={savedInput}
                hidden
                type="file"
                accept=".json,application/json"
                aria-label={msg('openSaved')}
                disabled={importing}
                onChange={openSaved}
              />
              <button
                type="button"
                className="hub-btn primary"
                disabled={importing}
                onClick={() => savedInput.current?.click()}
              >
                {msg('openSaved')}
              </button>
              <button
                type="button"
                className="hub-btn"
                disabled={importing}
                onClick={() => startReading(sampleReview(), true)}
              >
                {msg('sample')}
              </button>
              <button
                type="button"
                className="hub-btn"
                disabled={importing}
                onClick={() => startReading(timelineExample(), true, true)}
              >
                {t('handoffTimeline.example')}
              </button>
            </div>
            <p className="hub-sub mt-1">{msg('openHint')}</p>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="hub-sub">
          {msg(error)}
        </p>
      )}
      {reports.length > 0 && (
        <>
          <p className="text-sm text-balance text-[var(--hub-ink-2)]" role="status">
            {msg('summary', {
              count: sum.reportCount,
              migrations: sum.migrationReportCount,
              blocked: sum.reportsWithManualBlockers,
              incomplete: sum.reportsWithIncompleteChecklists,
            })}
          </p>
          <div className="my-3 flex gap-2 flex-wrap">
            {(['list', 'title'] as const).map((view) => {
              const timelineOpen = view === 'title';
              const selected = workspace.timelineOpen === timelineOpen;
              return (
                <button
                  type="button"
                  key={view}
                  className={selected ? 'hub-btn primary' : 'hub-btn'}
                  aria-pressed={selected}
                  disabled={importing}
                  onClick={() => setWorkspace({ ...workspace, timelineOpen })}
                >
                  {t('handoffTimeline.' + view)}
                </button>
              );
            })}
          </div>
          {workspace.timelineOpen ? (
            <HandoffTimeline
              reports={reports}
              options={workspace.timeline}
              disabled={importing}
              onChange={(timeline) => setWorkspace({ ...workspace, timeline })}
              onCompare={(left, right) => {
                setWorkspace({ ...workspace, left, right });
                comparisonHeading.current?.focus({ preventScroll: true });
                comparisonHeading.current?.scrollIntoView({ block: 'start' });
              }}
            />
          ) : (
            <>
              <div className="my-2 flex flex-wrap items-center gap-2 text-sm">
                <label htmlFor={id + '-filter'}>{msg('show')}</label>
                <select
                  id={id + '-filter'}
                  className="hub-input max-w-full w-auto!"
                  value={filter}
                  disabled={importing}
                  onChange={(event) =>
                    setWorkspace({ ...workspace, filter: event.target.value as ReviewFilter })
                  }
                >
                  <option value="all">{t('common.all')}</option>
                  <option value="blocked">{msg('blockedFilter')}</option>
                  <option value="incomplete">{msg('incompleteFilter')}</option>
                </select>
                <span role="status">
                  {visible.length} / {reports.length}
                </span>
              </div>
              {filter !== 'all' && <p className="hub-sub">{msg('filterHint')}</p>}
              {!visible.length && (
                <p className="py-3 text-sm" role="status">
                  {msg('noMatches')}
                </p>
              )}
              <div
                key={(reader ? 'reader' : 'draft') + filter}
                className={
                  visible.length > 1
                    ? 'max-h-[28rem] overflow-auto divide-y divide-[var(--hub-line-2)]'
                    : undefined
                }
              >
                {visible.map(({ report, index }) => (
                  <div className="py-2 text-sm break-words" key={index + report.exportedAt}>
                    <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <h3 className="font-semibold">{label(report, index)}</h3>
                      {report.kind === 'migration' && report.manualBlockersPresent && (
                        <span className="hub-status err">
                          <span className="hub-dot" />
                          {msg('blockedFilter')}
                        </span>
                      )}
                      {report.kind === 'migration' && !report.checklistComplete && (
                        <span className="hub-status warn">
                          <span className="hub-dot" />
                          {msg('incomplete')}
                        </span>
                      )}
                    </div>
                    <p className="hub-sub text-balance">
                      {msg(report.scope)} · {msg('total', { total: report.total })} ·{' '}
                      {msg('toolCount', { count: report.now.connectedWithTools })}
                    </p>
                    {report.kind === 'migration' && (
                      <>
                        <p className="mt-1">{msg('manualCounts', report.manual)}</p>
                        <details className="mt-2">
                          <summary className="cursor-pointer">{msg('manualDetail')}</summary>
                          {report.checklistComplete && <p>{msg('recorded')}</p>}
                          {!report.rollbackPreparedByOperator && <p>{msg('missingRecovery')}</p>}
                          {!report.observationsReviewedByOperator && (
                            <p>{msg('missingObservation')}</p>
                          )}
                          <ObservationTable
                            rows={readinessStates.map((state) => ({
                              state,
                              before: report.before[state],
                              now: report.now[state],
                            }))}
                          />
                        </details>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          {comparison && (
            <div className="border-t border-[var(--hub-line-2)] mt-4 pt-3">
              <h3
                ref={comparisonHeading}
                tabIndex={-1}
                className="scroll-mt-16 font-medium text-sm"
              >
                {msg('compare')}
              </h3>
              <div className="my-2 flex flex-wrap items-end gap-2">
                {(['left', 'right'] as const).map((side) => (
                  <div key={side} className="flex flex-wrap max-w-full items-center gap-1 text-sm">
                    <label htmlFor={id + side}>
                      {msg(side === 'left' ? 'baseline' : 'current')}
                    </label>
                    <select
                      id={id + side}
                      className="hub-input max-w-full w-auto!"
                      disabled={importing}
                      value={workspace[side]}
                      onChange={(event) =>
                        setWorkspace({ ...workspace, [side]: Number(event.target.value) })
                      }
                    >
                      {reports.map((report, index) => (
                        <option key={index} value={index}>
                          {label(report, index)}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
                {reader && (
                  <button
                    type="button"
                    className="hub-btn"
                    disabled={left === reader.source.left && right === reader.source.right}
                    onClick={() =>
                      setWorkspace({
                        ...workspace,
                        left: reader.source.left,
                        right: reader.source.right,
                      })
                    }
                  >
                    {msg('restorePair')}
                  </button>
                )}
              </div>
              <p className="hub-sub">{msg('scopeCaveat')}</p>
              {!comparison.scopesMatchByLabelOnly && (
                <p role="status" className="hub-sub">
                  {msg('differentScope')}
                </p>
              )}
              <p className="hub-sub">
                {msg('totalDelta', { delta: signed(comparison.totalDelta) })}
              </p>
              {manual && <ObservationTable rows={manual} manual />}
              <ObservationTable rows={comparison.rows} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
