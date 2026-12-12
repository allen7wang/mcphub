import type { Group, Server } from '../types/index.js';
import { getGroupServerNames } from './groupMembership.js';
import { readinessCounts, readinessState, type ReadinessState } from './operatorReadiness.js';

export const reviewStatuses = ['unreviewed', 'accepted', 'blocked', 'notApplicable'] as const;
export type ReviewStatus = (typeof reviewStatuses)[number];
type Scope = { kind: 'all' } | { kind: 'group'; id: string };
export type MigrationPlan = {
  scope: Scope;
  scopeNames: string[];
  startedAt: string;
  baseline: ReturnType<typeof readinessCounts>;
  selected: {
    name: string;
    before: ReadinessState;
    review: ReviewStatus;
    reviewedState?: ReadinessState;
  }[];
};

function sameNames(a: string[], b: string[]): boolean {
  const sortedB = [...b].sort();
  return a.length === b.length && [...a].sort().every((name, i) => name === sortedB[i]);
}
export function migrationScope(
  servers: readonly Server[],
  groups: readonly Group[],
  scope: Scope,
): Server[] | null {
  if (new Set(servers.map(({ name }) => name)).size !== servers.length) return null;
  if (scope.kind === 'all') return [...servers];
  const matching = groups.filter((group) => group.id === scope.id);
  if (matching.length !== 1) return null;
  const memberNames = new Set(getGroupServerNames(matching[0].servers));
  // Group memberships not present in the complete authorized visible list
  // never become rows in this workspace.
  return servers.filter(({ name }) => memberNames.has(name));
}

export function startMigrationPlan(
  servers: readonly Server[],
  groups: readonly Group[],
  scope: Scope,
  selectedNames: readonly string[],
  startedAt: Date,
): MigrationPlan | null {
  const cohort = migrationScope(servers, groups, scope);
  if (!cohort || !selectedNames.length || new Set(selectedNames).size !== selectedNames.length)
    return null;
  const selected = cohort.filter(({ name }) => selectedNames.includes(name));
  if (selected.length !== selectedNames.length) return null;
  return {
    scope,
    scopeNames: cohort.map(({ name }) => name),
    startedAt: startedAt.toISOString(),
    baseline: readinessCounts(selected),
    selected: selected.map((server) => ({
      name: server.name,
      before: readinessState(server),
      review: 'unreviewed',
    })),
  };
}

export function migrationPlanCurrent(
  plan: MigrationPlan,
  servers: readonly Server[],
  groups: readonly Group[],
) {
  const cohort = migrationScope(servers, groups, plan.scope);
  if (
    !cohort ||
    !sameNames(
      plan.scopeNames,
      cohort.map(({ name }) => name),
    )
  )
    return null;
  const names = new Set(plan.selected.map(({ name }) => name));
  const selected = cohort.filter(({ name }) => names.has(name));
  if (selected.length !== names.size) return null;
  return selected;
}

export function markMigrationReview(
  plan: MigrationPlan,
  name: string,
  review: ReviewStatus,
  reviewedState: ReadinessState,
): MigrationPlan {
  if (!reviewStatuses.includes(review)) return plan;
  return {
    ...plan,
    selected: plan.selected.map((row) =>
      row.name === name ? { ...row, review, reviewedState } : row,
    ),
  };
}

export function activeMigrationReview(
  row: MigrationPlan['selected'][number],
  state: ReadinessState,
): ReviewStatus {
  return row.reviewedState === state ? row.review : 'unreviewed';
}

export function migrationAcceptanceReport(
  plan: MigrationPlan,
  servers: readonly Server[],
  groups: readonly Group[],
  rollbackPrepared: boolean,
  observationsReviewed: boolean,
  exportedAt: Date,
) {
  const current = migrationPlanCurrent(plan, servers, groups);
  if (!current) return null;
  const manual = Object.fromEntries(reviewStatuses.map((status) => [status, 0])) as Record<
    ReviewStatus,
    number
  >;
  const states = new Map(current.map((server) => [server.name, readinessState(server)]));
  for (const row of plan.selected) manual[activeMigrationReview(row, states.get(row.name)!)]++;
  const currentCounts = readinessCounts(current);
  // This is an operator checklist, not a service authorization/proof of success.
  return {
    schemaVersion: 1,
    evidence: 'displayed-runtime-state-and-operator-checklist',
    scope: plan.scope.kind === 'all' ? 'visible-selection' : 'visible-group-selection',
    startedAt: plan.startedAt,
    exportedAt: exportedAt.toISOString(),
    selectedTotal: current.length,
    before: plan.baseline,
    now: currentCounts,
    rollbackPreparedByOperator: rollbackPrepared,
    observationsReviewedByOperator: observationsReviewed,
    manualBusinessReview: manual,
    checklistComplete: rollbackPrepared && observationsReviewed && manual.unreviewed === 0,
    manualBlockersPresent: manual.blocked > 0,
    businessAccessVerified: false,
  };
}
