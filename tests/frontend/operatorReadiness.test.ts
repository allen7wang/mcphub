import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_READINESS_REPORT_BYTES,
  parseReadinessBaseline,
  readinessDelta,
  readinessCounts,
  readinessRows,
  readinessSnapshot,
  readinessStates,
} from '../../frontend/src/utils/operatorReadiness.js';
import type { Server } from '../../frontend/src/types/index.js';

const tool = {
  name: 'fixture-tool',
  description: 'fixture-definition',
  inputSchema: { type: 'object' },
};
const server = (name: string, fields: Partial<Server> = {}): Server => ({
  name,
  status: 'connected',
  enabled: true,
  ...fields,
});

describe('operator readiness', () => {
  it('distinguishes transport state, tools reported, disabled, and on-demand idle', () => {
    const servers = [
      server('with', { tools: [tool] }),
      server('without', { tools: [] }),
      server('not known'),
      server('oauth', { status: 'oauth_required' }),
      server('offline', { status: 'disconnected' }),
      server('connecting', { status: 'connecting' }),
      server('idle', { status: 'disconnected', config: { startOnDemand: true } }),
      server('disabled even when connected', { enabled: false, tools: [tool] }),
      server('future', { status: 'future' as Server['status'] }),
    ];
    const counts = readinessCounts(servers);
    expect(readinessRows(servers).map((row) => row.state)).toEqual(readinessStates);
    expect(Object.values(counts)).toEqual(Array(9).fill(1));
    expect(Object.values(readinessCounts([]))).toEqual(Array(9).fill(0));
  });

  it('exports fixed aggregate counts without user, config, tools or raw error details', () => {
    const input = [
      server('secret-fixture-name', {
        owner: 'private-owner',
        error: 'private-error',
        tools: [tool],
        config: {
          url: 'https://private.example.invalid/',
          env: { API_KEY: 'private-fixture-key' },
        },
      }),
    ];
    const report = readinessSnapshot(input, new Date('2026-12-10T00:00:00Z'));
    expect(Object.keys(report)).toEqual([
      'schemaVersion',
      'exportedAt',
      'scope',
      'evidence',
      'businessAccessVerified',
      'totalVisible',
      'counts',
    ]);
    const output = JSON.stringify(report);
    for (const forbidden of [
      'secret-fixture-name',
      'private-owner',
      'private-error',
      'private.example',
      'API_KEY',
      'private-fixture-key',
      'fixture-tool',
      'fixture-definition',
    ]) {
      expect(output).not.toContain(forbidden);
    }
    expect(report.businessAccessVerified).toBe(false);
    expect(report.counts.connectedWithTools).toBe(1);
    expect(report.totalVisible).toBe(1);
  });

  it('parses only the exact safe export shape and calculates signed per-state changes', () => {
    const report = readinessSnapshot(
      [
        server('old', { tools: [tool] }),
        server('disabled', { enabled: false }),
        server('old-oauth', { status: 'oauth_required' }),
      ],
      new Date('2026-12-10T00:00:00Z'),
    );
    const baseline = parseReadinessBaseline(JSON.stringify(report));
    expect(baseline).toEqual(report);
    const delta = readinessDelta([server('new', { tools: [tool] })], baseline!);
    expect(delta.visibleDelta).toBe(-2);
    expect(delta.rows.find((row) => row.state === 'connectedWithTools')?.delta).toBe(0);
    expect(delta.rows.find((row) => row.state === 'oauthRequired')?.delta).toBe(-1);
    expect(delta.rows.find((row) => row.state === 'disabled')?.delta).toBe(-1);
    expect(
      parseReadinessBaseline(JSON.stringify(readinessSnapshot([], new Date(0))))?.totalVisible,
    ).toBe(0);
  });

  it('rejects invalid versions, extra or missing fields, count errors and large inputs', () => {
    const valid = readinessSnapshot([server('fixture', { tools: [tool] })], new Date(0));
    const fixtures = [
      null,
      [],
      false,
      { ...valid, schemaVersion: 2 },
      { ...valid, exportedAt: 'not a date' },
      { ...valid, exportedAt: '2000-01-01' },
      { ...valid, scope: 'all' },
      { ...valid, evidence: 'other' },
      { ...valid, businessAccessVerified: true },
      { ...valid, totalVisible: 0 },
      { ...valid, counts: { ...valid.counts, disconnected: -1 } },
      { ...valid, counts: { ...valid.counts, connectedWithTools: 0.5 } },
      { ...valid, counts: { ...valid.counts, connectedWithTools: '1' } },
      { ...valid, counts: { ...valid.counts, disconnected: Number.MAX_SAFE_INTEGER } },
      { ...valid, counts: { connectedWithTools: 1 } },
      { ...valid, counts: { ...valid.counts, privateKey: 'fixture-secret' } },
      { ...valid, serverUrl: 'https://fixture.invalid' },
      JSON.parse(JSON.stringify(valid).replace('"schemaVersion":1', '"__proto__":1')),
    ];
    for (const fixture of fixtures)
      expect(parseReadinessBaseline(JSON.stringify(fixture))).toBeNull();
    expect(parseReadinessBaseline('not-json')).toBeNull();
    expect(
      parseReadinessBaseline(' '.repeat(MAX_READINESS_REPORT_BYTES) + JSON.stringify(valid)),
    ).toBeNull();
  });

  it('includes labels for all readiness states and controls in every supported locale', () => {
    const keys = [
      ...readinessStates,
      'title',
      'scope',
      'download',
      'unavailable',
      'filter',
      'all',
      'visible',
      'noMatches',
      'exportNote',
      'compareTitle',
      'compareNote',
      'importBaseline',
      'clearBaseline',
      'invalidBaseline',
      'baselineAt',
      'scopeChanged',
      'before',
      'now',
      'delta',
    ];
    for (const locale of ['en', 'es', 'fr', 'tr', 'vi', 'zh']) {
      const translation = JSON.parse(
        fs.readFileSync(path.join('locales', locale + '.json'), 'utf8'),
      );
      for (const key of keys) expect(translation.operatorReadiness[key]).toBeTruthy();
    }
  });
});
