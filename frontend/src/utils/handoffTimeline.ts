import type { HandoffEvidence } from './handoffReview.js';
import { reviewStatuses, type ReviewStatus } from './migrationAcceptance.js';
import { readinessCounts, type ReadinessState } from './operatorReadiness.js';
import { sampleReview, type SavedReview } from './savedHandoff.js';

export interface TimelineOptions {
  startDay?: string;
  endDay?: string;
  focus?: 'all' | 'up' | 'down' | 'gaps';
  scope: HandoffEvidence['scope'] | 'all';
  metric: ReadinessState | 'blocked' | 'unreviewed';
}

export const defaultTimeline: TimelineOptions = { scope: 'all', metric: 'disconnected' };

export function manualChanges(before: HandoffEvidence, after: HandoffEvidence) {
  if (before.kind !== 'migration' || after.kind !== 'migration') return null;
  return reviewStatuses.map((state) => ({
    state,
    before: before.manual[state],
    now: after.manual[state],
    delta: after.manual[state] - before.manual[state],
  }));
}

function countFor(report: HandoffEvidence, metric: TimelineOptions['metric']) {
  if (metric === 'blocked' || metric === 'unreviewed') {
    return report.kind === 'migration' ? report.manual[metric] : null;
  }
  return report.now[metric];
}

export function handoffTimeline(
  reports: readonly HandoffEvidence[],
  { scope, metric, startDay, endDay, focus }: TimelineOptions,
) {
  const points = reports
    .map((report, index) => ({ report, index, value: countFor(report, metric) }))
    .filter(({ report }) => scope === 'all' || report.scope === scope)
    .filter(({ report }) => {
      const day = report.exportedAt.slice(0, 10);
      return (!startDay || day >= startDay) && (!endDay || day <= endDay);
    })
    .sort((a, b) => Date.parse(a.report.exportedAt) - Date.parse(b.report.exportedAt));

  // An arbitrary order within a tie must not affect either neighbouring interval.
  const tied = (i: number) => {
    const at = points[i].report.exportedAt;
    return points[i - 1]?.report.exportedAt === at || points[i + 1]?.report.exportedAt === at;
  };
  const rows = points.map((point, i) => {
    const previous = points[i - 1];
    const { report, value } = point;
    const gap = (
      reason: 'unavailable' | 'noData' | 'sameTime' | 'first' | 'scopeBreak' | 'totalBreak',
    ) => ({ ...point, reason, delta: null, previousIndex: null });
    if (value === null) return gap('unavailable');
    if (!report.total) return gap('noData');
    if (tied(i)) return gap('sameTime');
    if (!previous) return gap('first');
    if (tied(i - 1)) return gap('sameTime');
    if (previous.report.scope !== report.scope) return gap('scopeBreak');
    if (!previous.report.total || previous.value === null) return gap('noData');
    if (previous.report.total !== report.total) return gap('totalBreak');
    return { ...point, reason: null, delta: value - previous.value, previousIndex: previous.index };
  });
  // Focus is a display filter. Never create a new interval across a hidden row.
  const shown = rows.filter((row) => {
    if (focus === 'gaps') return row.delta === null && row.reason !== 'first';
    if (focus === 'up') return row.delta !== null && row.delta > 0;
    if (focus === 'down') return row.delta !== null && row.delta < 0;
    return true;
  });
  const deltas = shown.flatMap((row) => (row.delta === null ? [] : [Math.abs(row.delta)]));
  return {
    rows: shown,
    largest: deltas.length ? Math.max(...deltas) : null,
    intervals: deltas.length,
  };
}

// Only validated timestamps, enum values and aggregate counts are exported.
export function timelineCsv(reports: readonly HandoffEvidence[], options: TimelineOptions) {
  const { rows } = handoffTimeline(reports, options);
  const header =
    'report,utc,scope,metric,total,count,previous_report,delta,gap,business_access_verified';
  return (
    [
      header,
      ...rows.map(({ report, index, value, previousIndex, delta, reason }) =>
        [
          index + 1,
          report.exportedAt,
          report.scope,
          options.metric,
          report.total,
          report.total === 0 ? '' : (value ?? ''),
          previousIndex === null ? '' : previousIndex + 1,
          delta ?? '',
          reason ?? '',
          false,
        ].join(','),
      ),
    ].join('\r\n') + '\r\n'
  );
}

// Extend the original three-observation example without changing its saved pair.
export function timelineExample(): SavedReview {
  const source = sampleReview();
  const point = (
    at: string,
    disconnected: number,
    manual: Record<ReviewStatus, number>,
  ): HandoffEvidence => {
    const total = manual.accepted + manual.blocked + manual.unreviewed + manual.notApplicable;
    const previous = source.reports[source.reports.length - 1];
    return {
      kind: 'migration',
      scope: 'visible-group-selection',
      total,
      manual,
      startedAt: previous.exportedAt,
      exportedAt: '2026-12-01T' + at + ':00.000Z',
      before:
        previous.total === total ? previous.now : { ...readinessCounts([]), disconnected: total },
      now: { ...readinessCounts([]), disconnected, connectedWithTools: total - disconnected },
      manualBlockersPresent: manual.blocked > 0,
      checklistComplete: manual.unreviewed === 0,
      observationsReviewedByOperator: true,
      rollbackPreparedByOperator: true,
    };
  };
  source.reports.push(
    point('09:30', 2, { accepted: 0, blocked: 1, unreviewed: 1, notApplicable: 0 }),
  );
  source.reports.push(
    point('09:40', 0, { accepted: 1, blocked: 0, unreviewed: 1, notApplicable: 0 }),
  );
  source.reports.push(
    point('09:50', 2, { accepted: 1, blocked: 2, unreviewed: 0, notApplicable: 0 }),
  );
  source.reports.push(
    point('10:00', 1, { accepted: 1, blocked: 1, unreviewed: 1, notApplicable: 0 }),
  );
  return { ...source, exportedAt: '2026-12-01T10:05:00.000Z' };
}
