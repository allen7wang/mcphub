import fs from 'node:fs';
import { readinessSnapshot, readinessStates } from '../../frontend/src/utils/operatorReadiness.js';
import {
  startMigrationPlan,
  migrationAcceptanceReport,
} from '../../frontend/src/utils/migrationAcceptance.js';
import {
  parseHandoffEvidence,
  appendHandoffEvidence,
  appendToComparison,
  compareHandoffEvidence,
  summarizeHandoffs,
  handoffReviewExport,
  MAX_HANDOFF_REPORTS,
} from '../../frontend/src/utils/handoffReview.js';
import type { Server } from '../../frontend/src/types/index.js';
const servers: Server[] = [{ name: 'fixture-private-name', status: 'disconnected' }];
const at = new Date('2026-12-10T00:00:00Z');
const report = readinessSnapshot(servers, at);
const plan = startMigrationPlan(servers, [], { kind: 'all' }, [servers[0].name], at)!;
const migration = migrationAcceptanceReport(plan, servers, [], true, false, at)!;
const raw = (object: unknown) => JSON.stringify(object);
describe('safe handoff review', () => {
  it('accepts both native aggregate formats, normalizes and compares three chronological reports', () => {
    const later = readinessSnapshot(
      [...servers, { name: 'fixture-other', status: 'oauth_required' }],
      new Date('2026-12-10T02:00:00Z'),
    );
    const reports = appendHandoffEvidence([], [raw(later), raw(report), raw(migration)])!;
    expect(reports).toHaveLength(3);
    expect(reports[0].exportedAt).toBe(at.toISOString());
    expect(summarizeHandoffs(reports)).toEqual({
      reportCount: 3,
      readinessReportCount: 2,
      migrationReportCount: 1,
      reportsWithManualBlockers: 0,
      reportsWithIncompleteChecklists: 1,
      reportsWithCompleteChecklists: 0,
    });
    const comparison = compareHandoffEvidence(reports[0], reports[2]);
    expect(comparison.totalDelta).toBe(1);
    expect(comparison.serviceIdentityComparable).toBe(false);
    expect(comparison.rows.find((row) => row.state === 'oauthRequired')?.delta).toBe(1);
    const output = handoffReviewExport(reports, 0, 2, at)!;
    expect(output.businessAccessVerified).toBe(false);
    expect(output.sameServiceSetVerified).toBe(false);
    expect(raw(output)).not.toMatch(/fixture-private|fixture-other|https?:/);
    expect(parseHandoffEvidence(raw(output))).toBeNull();
  });
  it('keeps both selected reports across reordered, tied and repeated imports', () => {
    const first = appendToComparison({ reports: [], left: 0, right: 0 }, [raw(report)])!;
    const pair = appendToComparison(first, [raw(migration)])!;
    expect([pair.left, pair.right]).toEqual([0, 1]);
    const earlier = readinessSnapshot(servers, new Date('2026-11-15T00:00:00Z'));
    const draft = { ...pair, left: 1, right: 0 };
    const next = appendToComparison(draft, [raw(earlier), raw(report), raw(migration)])!;
    expect(next.reports).toHaveLength(3);
    expect(next.reports[next.left]).toBe(pair.reports[1]);
    expect(next.reports[next.right]).toBe(pair.reports[0]);
    expect(appendToComparison(next, [raw(earlier)])).toEqual(next);
    expect(appendToComparison({ ...next, left: 1 }, [raw(migration)])).toMatchObject({
      left: 1,
      right: 1,
    });
    expect(appendToComparison(draft, [raw(earlier), '{}'])).toBeNull();
    expect(draft.reports).toHaveLength(2);
  });

  it('rejects invalid/inconsistent fields without accepting partial batch or duplicate reports', () => {
    const existing = appendHandoffEvidence([], [raw(report)])!;
    const wrong = [
      { ...migration, extra: 'fixture-secret' },
      { ...migration, schemaVersion: 2 },
      { ...migration, businessAccessVerified: true },
      { ...migration, selectedTotal: 0 },
      { ...migration, manualBlockersPresent: true },
      { ...migration, checklistComplete: true },
      { ...migration, manualBusinessReview: { ...migration.manualBusinessReview, unreviewed: 0 } },
      { ...migration, startedAt: '2026-12-11T00:00:00.000Z' },
      { ...migration, now: { ...migration.now, disconnected: 0 } },
      { ...migration, before: { ...migration.before, unknown: -1 } },
      { ...migration, scope: 'private-secret' },
    ];
    for (const fixture of wrong) {
      expect(parseHandoffEvidence(raw(fixture))).toBeNull();
      expect(appendHandoffEvidence(existing, [raw(migration), raw(fixture)])).toBeNull();
    }
    expect(existing).toHaveLength(1);
    expect(appendHandoffEvidence(existing, [raw(report), raw(report)])).toHaveLength(1);
    expect(appendHandoffEvidence([], Array(MAX_HANDOFF_REPORTS + 1).fill(raw(report)))).toBeNull();
    expect(parseHandoffEvidence(' '.repeat(16 * 1024) + raw(report))).toBeNull();
  });
  it('has all review controls in all six locales', () => {
    for (const locale of ['en', 'es', 'fr', 'tr', 'vi', 'zh']) {
      const labels = JSON.parse(
        fs.readFileSync('locales/' + locale + '.json', 'utf8'),
      ).handoffReview;
      for (const key of [
        'title',
        'note',
        'import',
        'clear',
        'export',
        'invalid',
        'compare',
        'scopeCaveat',
        'differentScope',
        'manualCounts',
      ])
        expect(labels[key]).toBeTruthy();
    }
    expect(readinessStates).toHaveLength(9);
  });
});
