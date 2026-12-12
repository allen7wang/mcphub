import type { Server } from '../types/index.js';

export const readinessStates = [
  'connectedWithTools',
  'connectedNoTools',
  'connectedToolsUnknown',
  'oauthRequired',
  'disconnected',
  'connecting',
  'idleOnDemand',
  'disabled',
  'unknown',
] as const;

export type ReadinessState = (typeof readinessStates)[number];
type ServerObservation = Pick<Server, 'name' | 'enabled' | 'status' | 'tools' | 'config'>;

export function readinessState(server: ServerObservation): ReadinessState {
  if (server.enabled === false) return 'disabled';
  switch (server.status) {
    case 'connected':
      if (!Array.isArray(server.tools)) return 'connectedToolsUnknown';
      return server.tools.length > 0 ? 'connectedWithTools' : 'connectedNoTools';
    case 'oauth_required':
      return 'oauthRequired';
    case 'disconnected':
      return server.config?.startOnDemand === true ? 'idleOnDemand' : 'disconnected';
    case 'connecting':
      return 'connecting';
    default:
      return 'unknown';
  }
}

export function readinessRows(servers: readonly ServerObservation[]) {
  return servers.map((server) => ({ name: server.name, state: readinessState(server) }));
}

export function readinessCounts(
  servers: readonly ServerObservation[],
): Record<ReadinessState, number> {
  const counts = Object.fromEntries(readinessStates.map((state) => [state, 0])) as Record<
    ReadinessState,
    number
  >;
  for (const server of servers) counts[readinessState(server)] += 1;
  return counts;
}

// Deliberately project only fixed categorical counts. Never copy server objects,
// identities, URLs, tool definitions, headers, errors, or connection arguments.
export function readinessSnapshot(servers: readonly ServerObservation[], exportedAt: Date) {
  return {
    schemaVersion: 1,
    exportedAt: exportedAt.toISOString(),
    scope: 'visible-server-list',
    evidence: 'last-displayed-runtime-state',
    businessAccessVerified: false,
    totalVisible: servers.length,
    counts: readinessCounts(servers),
  };
}

export const MAX_READINESS_REPORT_BYTES = 16 * 1024;

type ReadinessSnapshot = ReturnType<typeof readinessSnapshot>;

function hasExactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
  );
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

// Compare only our own aggregate report format. Reject unfamiliar fields rather
// than reflecting or retaining them (older/full configuration exports may contain
// secrets). Never display filenames, raw JSON or parse-error content.
export function parseReadinessBaseline(raw: string): ReadinessSnapshot | null {
  if (new TextEncoder().encode(raw).length > MAX_READINESS_REPORT_BYTES) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !hasExactKeys(value, [
        'schemaVersion',
        'exportedAt',
        'scope',
        'evidence',
        'businessAccessVerified',
        'totalVisible',
        'counts',
      ])
    )
      return null;
    if (
      value.schemaVersion !== 1 ||
      value.scope !== 'visible-server-list' ||
      value.evidence !== 'last-displayed-runtime-state' ||
      value.businessAccessVerified !== false ||
      !isCount(value.totalVisible) ||
      typeof value.exportedAt !== 'string' ||
      !hasExactKeys(value.counts, readinessStates)
    )
      return null;
    const timestamp = new Date(value.exportedAt);
    if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString() !== value.exportedAt)
      return null;
    const counts = Object.fromEntries(readinessStates.map((state) => [state, 0])) as Record<
      ReadinessState,
      number
    >;
    let sum = 0;
    for (const state of readinessStates) {
      const count = value.counts[state];
      if (!isCount(count)) return null;
      counts[state] = count;
      sum += count;
      if (!Number.isSafeInteger(sum)) return null;
    }
    if (sum !== value.totalVisible) return null;
    return {
      schemaVersion: 1,
      exportedAt: timestamp.toISOString(),
      scope: 'visible-server-list',
      evidence: 'last-displayed-runtime-state',
      businessAccessVerified: false,
      totalVisible: sum,
      counts,
    };
  } catch {
    return null;
  }
}

export function readinessDelta(servers: readonly ServerObservation[], baseline: ReadinessSnapshot) {
  const current = readinessCounts(servers);
  return {
    visibleDelta: servers.length - baseline.totalVisible,
    rows: readinessStates.map((state) => ({
      state,
      before: baseline.counts[state],
      now: current[state],
      delta: current[state] - baseline.counts[state],
    })),
  };
}
