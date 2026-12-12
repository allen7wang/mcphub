import {
  handoffReviewExport,
  parseHandoffEvidence,
  MAX_HANDOFF_REPORTS,
} from '../../frontend/src/utils/handoffReview.js';
import {
  MAX_SAVED_REVIEW_BYTES,
  matchesReviewFilter,
  parseSavedReview,
  sampleReview,
} from '../../frontend/src/utils/savedHandoff.js';

const example = sampleReview();
const time = new Date(example.exportedAt);
const build = () => handoffReviewExport(example.reports, 1, 2, time)!;
const parse = (value: unknown) => parseSavedReview(JSON.stringify(value));

describe('reopen a redacted review', () => {
  it('reconstructs mixed evidence and keeps the original pair, independent of object key order', () => {
    const file = build();
    const reordered = Object.fromEntries(Object.entries(file).reverse());
    expect(parse(reordered)).toEqual(example);
    expect(parseHandoffEvidence(JSON.stringify(file))).toBeNull();
    expect(parse(handoffReviewExport(example.reports, 2, 0, time))).toMatchObject({
      left: 2,
      right: 0,
    });
    expect(parse(handoffReviewExport([example.reports[0]], 0, 0, time))).toMatchObject({
      left: 0,
      right: 0,
    });
  });

  it('checks the summary, both comparison indexes, all deltas and all verification flags', () => {
    const file = build();
    for (const changed of [
      { kind: 'unknown' },
      { schemaVersion: 2 },
      { exportedAt: 'invalid' },
      { businessAccessVerified: true },
      { sameServiceSetVerified: true },
      { name: 'fixture-private' },
      { summary: { ...file.summary, reportsWithManualBlockers: 0 } },
      ...[
        { baselineReportNumber: 0 },
        { currentReportNumber: 4 },
        { currentReportNumber: 1.25 },
        { serviceIdentityComparable: true },
        { totalDelta: 9 },
        { rows: file.comparison.rows.slice(1) },
        { rows: file.comparison.rows.map((row) => ({ ...row, delta: 11 })) },
      ].map((partial) => ({ comparison: { ...file.comparison, ...partial } })),
    ])
      expect(parse({ ...file, ...changed })).toBeNull();
  });

  it('refuses internally consistent exports containing invalid or noncanonical source projections', () => {
    const [first, second, last] = example.reports;
    if (second.kind !== 'migration') throw new Error('Expected a sample migration');
    for (const reports of [
      [first, first],
      [last, second],
      [{ ...first, raw: 'fixture-private' }],
      [{ ...first, total: -1 }],
      [{ ...second, now: { ...second.now, unknown: 1 } }],
      [{ ...second, manual: { ...second.manual, blocked: 0 } }],
      [{ ...second, manualBlockersPresent: false }],
      [{ ...second, checklistComplete: false }],
      [{ ...second, startedAt: example.exportedAt }],
    ])
      expect(parse(handoffReviewExport(reports, 0, 0, time))).toBeNull();
  });

  it('accepts a full twelve-report pretty-printed bundle and rejects oversized inputs', () => {
    const reports = Array.from({ length: MAX_HANDOFF_REPORTS + 1 }, (_, i) => ({
      ...example.reports[1],
      exportedAt: new Date(time.getTime() + i).toISOString(),
    }));
    const full = JSON.stringify(handoffReviewExport(reports.slice(0, -1), 0, 11, time), null, 2);
    expect(parseSavedReview(full)?.reports).toHaveLength(MAX_HANDOFF_REPORTS);
    expect(parse(handoffReviewExport(reports, 0, 11, time))).toBeNull();
    expect(parseSavedReview(' '.repeat(MAX_SAVED_REVIEW_BYTES) + full)).toBeNull();
    expect(parseSavedReview('{')).toBeNull();
    expect(parse({ ...build(), reports: [] })).toBeNull();
  });

  it('tracks incomplete and blocked separately, even when both apply', () => {
    const [first, second, last] = example.reports;
    expect(example.reports.filter((r) => matchesReviewFilter(r, 'blocked'))).toEqual([second]);
    expect(example.reports.filter((r) => matchesReviewFilter(r, 'incomplete'))).toEqual([last]);
    expect(matchesReviewFilter(first, 'all')).toBe(true);
    if (second.kind === 'migration') {
      const both = { ...second, checklistComplete: false, observationsReviewedByOperator: false };
      expect(matchesReviewFilter(both, 'blocked')).toBe(true);
      expect(matchesReviewFilter(both, 'incomplete')).toBe(true);
    }
  });
});
