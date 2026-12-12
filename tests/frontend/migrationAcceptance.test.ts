import fs from 'node:fs';
import {
  migrationScope,
  startMigrationPlan,
  migrationPlanCurrent,
  migrationAcceptanceReport,
  markMigrationReview,
  activeMigrationReview,
  reviewStatuses,
} from '../../frontend/src/utils/migrationAcceptance.js';
import type { Group, Server } from '../../frontend/src/types/index.js';

const servers: Server[] = [
  {
    name: 'fixture-secret-name',
    status: 'connected',
    tools: [{ name: 'fixture-tool', description: 'fixture', inputSchema: { type: 'object' } }],
    config: { url: 'https://fixture.invalid', env: { SECRET: 'fixture-key' } },
  },
  { name: 'fixture-b', status: 'oauth_required' },
  { name: 'fixture-other', status: 'disconnected' },
];
const groups: Group[] = [
  {
    id: 'fixture-group-id',
    name: 'fixture-group',
    servers: [{ name: servers[0].name }, { name: servers[1].name }, { name: 'fixture-invisible' }],
  },
];
const scope = { kind: 'group', id: groups[0].id } as const;
const at = new Date('2026-12-10T00:00:00Z');
const initial = () =>
  startMigrationPlan(servers, groups, scope, [servers[0].name, servers[1].name], at)!;

describe('migration acceptance work package', () => {
  it('selects only visible group members and fails closed on unknown selections/duplicates', () => {
    expect(migrationScope(servers, groups, scope)?.map((s) => s.name)).toEqual([
      servers[0].name,
      servers[1].name,
    ]);
    expect(startMigrationPlan(servers, groups, scope, ['fixture-invisible'], at)).toBeNull();
    expect(startMigrationPlan(servers, groups, scope, [], at)).toBeNull();
    expect(
      startMigrationPlan([...servers, servers[0]], groups, scope, [servers[0].name], at),
    ).toBeNull();
    expect(
      startMigrationPlan(servers, groups, scope, [servers[0].name, servers[0].name], at),
    ).toBeNull();
  });
  it('builds redacted before/now counts and never asserts business access', () => {
    const before = initial();
    const review = markMigrationReview(
      markMigrationReview(before, servers[0].name, 'accepted', 'connectedWithTools'),
      servers[1].name,
      'blocked',
      'oauthRequired',
    );
    const draft = migrationAcceptanceReport(review, servers, groups, true, false, at)!;
    expect(draft.checklistComplete).toBe(false);
    const report = migrationAcceptanceReport(review, servers, groups, true, true, at)!;
    expect(report.checklistComplete).toBe(true);
    expect(report.manualBlockersPresent).toBe(true);
    expect(report.businessAccessVerified).toBe(false);
    expect(report.selectedTotal).toBe(2);
    expect(report.manualBusinessReview).toEqual({
      unreviewed: 0,
      accepted: 1,
      blocked: 1,
      notApplicable: 0,
    });
    expect(JSON.stringify(report)).not.toMatch(/fixture|https?:|SECRET/);
    const changed = [{ ...servers[0], status: 'disconnected' as const }, ...servers.slice(1)];
    expect(activeMigrationReview(review.selected[0], 'disconnected')).toBe('unreviewed');
    const changedReport = migrationAcceptanceReport(review, changed, groups, true, true, at)!;
    expect(changedReport.manualBusinessReview.unreviewed).toBe(1);
    expect(changedReport.checklistComplete).toBe(false);
    expect(changedReport.before.connectedWithTools).toBe(1);
    expect(changedReport.now.disconnected).toBe(1);
  });
  it('invalidates when selected visibility or scope membership changes', () => {
    const plan = initial();
    expect(migrationPlanCurrent(plan, servers.slice(1), groups)).toBeNull();
    expect(migrationPlanCurrent(plan, [...servers].reverse(), groups)).toHaveLength(2);
    expect(migrationPlanCurrent(plan, servers, [])).toBeNull();
    expect(
      migrationAcceptanceReport(
        plan,
        servers,
        [{ ...groups[0], servers: [servers[0].name, servers[1].name, servers[2].name] }],
        true,
        true,
        at,
      ),
    ).toBeNull();
  });
  it('has human-review states and controls in all six locales', () => {
    for (const locale of ['en', 'es', 'fr', 'tr', 'vi', 'zh']) {
      const labels = JSON.parse(
        fs.readFileSync('locales/' + locale + '.json', 'utf8'),
      ).migrationAcceptance;
      for (const key of [
        ...reviewStatuses,
        'title',
        'prepare',
        'rollback',
        'start',
        'scopeChanged',
        'manualNote',
        'handoff',
        'withBlockers',
        'download',
        'reset',
      ])
        expect(labels[key]).toBeTruthy();
    }
  });
});
