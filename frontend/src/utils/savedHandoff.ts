import {
  handoffReviewExport,
  MAX_HANDOFF_REPORTS,
  parseHandoffEvidence,
  type HandoffEvidence,
} from './handoffReview.js';
import { readinessCounts } from './operatorReadiness.js';

export const MAX_SAVED_REVIEW_BYTES = 64 * 1024;

export interface SavedReview {
  reports: HandoffEvidence[];
  left: number;
  right: number;
  exportedAt: string;
}

export type ReviewFilter = 'all' | 'blocked' | 'incomplete';

export function matchesReviewFilter(report: HandoffEvidence, filter: ReviewFilter) {
  if (filter === 'all') return true;
  if (report.kind !== 'migration') return false;
  return filter === 'blocked' ? report.manualBlockersPresent : !report.checklistComplete;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// Walk only the shape of the reconstructed export. JSON object key order is immaterial.
function sameJson(expected: unknown, actual: unknown): boolean {
  if (expected === actual) return true;
  if (Array.isArray(expected)) {
    return (
      Array.isArray(actual) &&
      expected.length === actual.length &&
      expected.every((entry, i) => sameJson(entry, actual[i]))
    );
  }
  if (!isRecord(expected) || !isRecord(actual)) return false;
  const keys = Object.keys(expected);
  return (
    keys.length === Object.keys(actual).length &&
    keys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(actual, key) && sameJson(expected[key], actual[key]),
    )
  );
}

// Saved reviews contain compact projections. Reuse the native report validators for
// counts, timestamps and checklist invariants before comparing the entire envelope.
function restoreEvidence(entry: unknown): HandoffEvidence | null {
  if (!isRecord(entry)) return null;
  const common = {
    schemaVersion: 1,
    scope: entry.scope,
    exportedAt: entry.exportedAt,
    businessAccessVerified: false,
  };
  if (entry.kind === 'readiness') {
    return parseHandoffEvidence(
      JSON.stringify({
        ...common,
        evidence: 'last-displayed-runtime-state',
        totalVisible: entry.total,
        counts: entry.now,
      }),
    );
  }
  if (entry.kind !== 'migration') return null;
  return parseHandoffEvidence(
    JSON.stringify({
      ...common,
      evidence: 'displayed-runtime-state-and-operator-checklist',
      startedAt: entry.startedAt,
      selectedTotal: entry.total,
      before: entry.before,
      now: entry.now,
      manualBusinessReview: entry.manual,
      rollbackPreparedByOperator: entry.rollbackPreparedByOperator,
      observationsReviewedByOperator: entry.observationsReviewedByOperator,
      checklistComplete: entry.checklistComplete,
      manualBlockersPresent: entry.manualBlockersPresent,
    }),
  );
}

export function parseSavedReview(raw: string): SavedReview | null {
  if (new TextEncoder().encode(raw).length > MAX_SAVED_REVIEW_BYTES) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !isRecord(value) ||
      value.kind !== 'redacted-handoff-review' ||
      value.schemaVersion !== 1 ||
      typeof value.exportedAt !== 'string' ||
      !Array.isArray(value.reports) ||
      !value.reports.length ||
      value.reports.length > MAX_HANDOFF_REPORTS ||
      !isRecord(value.comparison)
    )
      return null;

    const { baselineReportNumber, currentReportNumber } = value.comparison;
    if (
      typeof baselineReportNumber !== 'number' ||
      !Number.isInteger(baselineReportNumber) ||
      typeof currentReportNumber !== 'number' ||
      !Number.isInteger(currentReportNumber)
    )
      return null;
    const left = baselineReportNumber - 1;
    const right = currentReportNumber - 1;
    const reports: HandoffEvidence[] = [];
    const seen = new Set<string>();
    for (const entry of value.reports) {
      const report = restoreEvidence(entry);
      if (!report) return null;
      const key = JSON.stringify(report);
      const previous = reports[reports.length - 1];
      if (
        seen.has(key) ||
        (previous && Date.parse(previous.exportedAt) > Date.parse(report.exportedAt))
      )
        return null;
      seen.add(key);
      reports.push(report);
    }
    const rebuilt = handoffReviewExport(reports, left, right, new Date(value.exportedAt));
    if (!rebuilt || !sameJson(rebuilt, value)) return null;
    return { reports, left, right, exportedAt: rebuilt.exportedAt };
  } catch {
    return null;
  }
}

// Synthetic aggregates only. No servers, identities or runtime state enter the example.
export function sampleReview(): SavedReview {
  const before = { ...readinessCounts([]), connectedWithTools: 1, disconnected: 1 };
  const now = { ...readinessCounts([]), connectedWithTools: 2 };
  const migration = {
    kind: 'migration',
    scope: 'visible-group-selection',
    total: 2,
    startedAt: '2026-12-01T09:05:00.000Z',
    exportedAt: '2026-12-01T09:10:00.000Z',
    before,
    now,
    manual: { accepted: 1, blocked: 1, unreviewed: 0, notApplicable: 0 },
    rollbackPreparedByOperator: true,
    observationsReviewedByOperator: true,
    checklistComplete: true,
    manualBlockersPresent: true,
  } as const;
  return {
    exportedAt: '2026-12-01T09:30:00.000Z',
    left: 1,
    right: 2,
    reports: [
      {
        kind: 'readiness',
        scope: 'visible-server-list',
        total: 3,
        now: { ...before, disabled: 1 },
        exportedAt: '2026-12-01T09:00:00.000Z',
      },
      migration,
      {
        ...migration,
        startedAt: '2026-12-01T09:15:00.000Z',
        exportedAt: '2026-12-01T09:20:00.000Z',
        now: before,
        manual: { accepted: 1, blocked: 0, unreviewed: 1, notApplicable: 0 },
        checklistComplete: false,
        manualBlockersPresent: false,
      },
    ],
  };
}
