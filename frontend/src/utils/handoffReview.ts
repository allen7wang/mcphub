import {
  MAX_READINESS_REPORT_BYTES,
  parseReadinessBaseline,
  readinessStates,
  type ReadinessState,
} from './operatorReadiness.js';
import { reviewStatuses, type ReviewStatus } from './migrationAcceptance.js';

export const MAX_HANDOFF_REPORTS = 12;
type Counts = Record<ReadinessState, number>;
type Manual = Record<ReviewStatus, number>;
export type HandoffEvidence =
  | {
      kind: 'readiness';
      scope: 'visible-server-list';
      exportedAt: string;
      total: number;
      now: Counts;
    }
  | {
      kind: 'migration';
      scope: 'visible-selection' | 'visible-group-selection';
      startedAt: string;
      exportedAt: string;
      total: number;
      before: Counts;
      now: Counts;
      manual: Manual;
      rollbackPreparedByOperator: boolean;
      observationsReviewedByOperator: boolean;
      checklistComplete: boolean;
      manualBlockersPresent: boolean;
    };

function exact(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
  );
}
function validCount(number: unknown): number is number {
  return typeof number === 'number' && Number.isSafeInteger(number) && number >= 0;
}
function safeTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 30) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}
function parseCounts<K extends string>(
  value: unknown,
  keys: readonly K[],
  total: number,
): Record<K, number> | null {
  if (!exact(value, keys)) return null;
  const result = Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
  let sum = 0;
  for (const key of keys) {
    const count = value[key];
    if (!validCount(count)) return null;
    sum += count;
    if (!Number.isSafeInteger(sum)) return null;
    result[key] = count;
  }
  return sum === total ? result : null;
}
export function parseHandoffEvidence(raw: string): HandoffEvidence | null {
  if (new TextEncoder().encode(raw).length > MAX_READINESS_REPORT_BYTES) return null;
  const readiness = parseReadinessBaseline(raw);
  if (readiness)
    return {
      kind: 'readiness',
      scope: 'visible-server-list',
      exportedAt: readiness.exportedAt,
      total: readiness.totalVisible,
      now: readiness.counts,
    };
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !exact(value, [
        'schemaVersion',
        'evidence',
        'scope',
        'startedAt',
        'exportedAt',
        'selectedTotal',
        'before',
        'now',
        'rollbackPreparedByOperator',
        'observationsReviewedByOperator',
        'manualBusinessReview',
        'checklistComplete',
        'manualBlockersPresent',
        'businessAccessVerified',
      ])
    )
      return null;
    if (
      value.schemaVersion !== 1 ||
      value.evidence !== 'displayed-runtime-state-and-operator-checklist' ||
      (value.scope !== 'visible-selection' && value.scope !== 'visible-group-selection') ||
      value.businessAccessVerified !== false ||
      !safeTimestamp(value.startedAt) ||
      !safeTimestamp(value.exportedAt) ||
      Date.parse(value.startedAt) > Date.parse(value.exportedAt) ||
      !validCount(value.selectedTotal) ||
      value.selectedTotal <= 0 ||
      typeof value.rollbackPreparedByOperator !== 'boolean' ||
      typeof value.observationsReviewedByOperator !== 'boolean'
    )
      return null;
    const before = parseCounts(value.before, readinessStates, value.selectedTotal);
    const now = parseCounts(value.now, readinessStates, value.selectedTotal);
    const manual = parseCounts(value.manualBusinessReview, reviewStatuses, value.selectedTotal);
    if (!before || !now || !manual) return null;
    const complete =
      value.rollbackPreparedByOperator &&
      value.observationsReviewedByOperator &&
      manual.unreviewed === 0;
    const blocked = manual.blocked > 0;
    if (value.checklistComplete !== complete || value.manualBlockersPresent !== blocked)
      return null;
    return {
      kind: 'migration',
      scope: value.scope,
      startedAt: value.startedAt,
      exportedAt: value.exportedAt,
      total: value.selectedTotal,
      before,
      now,
      manual,
      rollbackPreparedByOperator: value.rollbackPreparedByOperator,
      observationsReviewedByOperator: value.observationsReviewedByOperator,
      checklistComplete: complete,
      manualBlockersPresent: blocked,
    };
  } catch {
    return null;
  }
}
export function appendHandoffEvidence(
  existing: readonly HandoffEvidence[],
  inputs: readonly string[],
): HandoffEvidence[] | null {
  if (!inputs.length || inputs.length > MAX_HANDOFF_REPORTS) return null;
  const next = [...existing];
  const seen = new Set(existing.map((report) => JSON.stringify(report)));
  for (const input of inputs) {
    const report = parseHandoffEvidence(input);
    if (!report) return null;
    const key = JSON.stringify(report);
    if (!seen.has(key)) {
      next.push(report);
      seen.add(key);
    }
    if (next.length > MAX_HANDOFF_REPORTS) return null;
  }
  return next.sort((a, b) => Date.parse(a.exportedAt) - Date.parse(b.exportedAt));
}

// Sorting can move both sides, including in a reverse comparison. The importer
// retains existing object references even when timestamps tie or files repeat.
export function appendToComparison(
  current: { reports: readonly HandoffEvidence[]; left: number; right: number },
  inputs: readonly string[],
) {
  const reports = appendHandoffEvidence(current.reports, inputs);
  if (!reports) return null;
  if (current.reports.length < 2) return { reports, left: 0, right: reports.length - 1 };
  const left = reports.indexOf(current.reports[current.left]);
  const right = reports.indexOf(current.reports[current.right]);
  if (left < 0 || right < 0) return null;
  return { reports, left, right };
}

export function compareHandoffEvidence(before: HandoffEvidence, now: HandoffEvidence) {
  return {
    scopesMatchByLabelOnly: before.scope === now.scope,
    totalDelta: now.total - before.total,
    serviceIdentityComparable: false,
    rows: readinessStates.map((state) => ({
      state,
      before: before.now[state],
      now: now.now[state],
      delta: now.now[state] - before.now[state],
    })),
  };
}
export function summarizeHandoffs(reports: readonly HandoffEvidence[]) {
  const migrations = reports.filter((report) => report.kind === 'migration');
  return {
    reportCount: reports.length,
    readinessReportCount: reports.length - migrations.length,
    migrationReportCount: migrations.length,
    reportsWithManualBlockers: migrations.filter((report) => report.manualBlockersPresent).length,
    reportsWithIncompleteChecklists: migrations.filter((report) => !report.checklistComplete)
      .length,
    reportsWithCompleteChecklists: migrations.filter((report) => report.checklistComplete).length,
  };
}
// Input reports are canonical projections produced by the strict importer;
// output only those known fields and fresh aggregate comparisons. The export is
// an independent review, not new verification and not an executable work plan.
export function handoffReviewExport(
  reports: readonly HandoffEvidence[],
  left: number,
  right: number,
  at: Date,
) {
  if (!reports[left] || !reports[right]) return null;
  return {
    schemaVersion: 1,
    kind: 'redacted-handoff-review',
    exportedAt: at.toISOString(),
    summary: summarizeHandoffs(reports),
    reports,
    comparison: {
      baselineReportNumber: left + 1,
      currentReportNumber: right + 1,
      ...compareHandoffEvidence(reports[left], reports[right]),
    },
    businessAccessVerified: false,
    sameServiceSetVerified: false,
  };
}
