import { DataSource } from 'typeorm';
import { Activity } from '../../../src/db/entities/Activity.js';
import { ActivityRepository } from '../../../src/db/repositories/ActivityRepository.js';

class QuerySource extends DataSource {
  prepareMetadata() {
    return this.buildMetadatas();
  }
}

const mockSource = new QuerySource({ type: 'postgres', entities: [Activity] });
jest.mock('../../../src/db/connection.js', () => ({ getAppDataSource: () => mockSource }));

// Generate SQL with the production driver and execute the aggregates against an in-memory table.
// node:sqlite is available in the Node 22/24 CI releases, but not in early Node 22 builds.
const sqlite = process.getBuiltinModule?.('node:sqlite') as
  | typeof import('node:sqlite')
  | undefined;
(sqlite ? describe : describe.skip)('activity usage review query', () => {
  let db: import('node:sqlite').DatabaseSync;
  const repo = new ActivityRepository();

  beforeAll(async () => {
    await mockSource.prepareMetadata();
    db = new sqlite!.DatabaseSync(':memory:');
    db.exec(
      'CREATE TABLE activities (timestamp TEXT, server TEXT, tool TEXT, status TEXT, duration INTEGER, group_name TEXT)',
    );
    const insert = db.prepare('INSERT INTO activities VALUES (?, ?, ?, ?, ?, ?)');
    const add = (time: string, server: string, status = 'success') =>
      insert.run(time, server, 'read', status, status === 'error' ? 30 : 10, 'planning');
    add('2025-12-21T23:59:59.999Z', 'old');
    add('2025-12-22T00:00:00.000Z', 'one');
    add('2025-12-28T23:59:59.999Z', 'two', 'error');
    add('2025-12-29T00:00:00.000Z', 'one');
    add('2026-01-04T23:59:59.999Z', 'three', 'error');
    add('2026-01-05T00:00:00.000Z', 'today');
    const runner = mockSource.createQueryRunner();
    jest.spyOn(runner, 'query').mockImplementation(async (sql, args = []) => {
      const bindings = Object.fromEntries(
        args.map((arg, i) => ['$' + (i + 1), arg instanceof Date ? arg.toISOString() : arg]),
      );
      return { records: db.prepare(sql).all(bindings) };
    });
    jest.spyOn(mockSource, 'createQueryRunner').mockReturnValue(runner);
    jest.useFakeTimers().setSystemTime(new Date('2026-01-05T15:00:00Z'));
  });
  afterAll(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    db?.close();
  });

  it('counts half-open weeks and unique servers once across both weeks, preserving all-time totals', async () => {
    const result = await repo.getStats();
    expect(result).toEqual({
      totalCalls: 6,
      successCount: 4,
      errorCount: 2,
      avgDuration: 17,
      usageReview: {
        endExclusive: '2026-01-05',
        previousWeekCalls: 2,
        lastWeekCalls: 2,
        activeServers: 3,
      },
    });
  });

  it('applies the current filters to the review and preserves the original status facets', async () => {
    const result = await repo.getStats({ status: 'error', group: 'plan', tool: 'rea' });
    expect(result).toMatchObject({
      totalCalls: 2,
      successCount: 4,
      errorCount: 2,
      avgDuration: 30,
      usageReview: { previousWeekCalls: 1, lastWeekCalls: 1, activeServers: 2 },
    });
    const narrowed = await repo.getStats({
      server: 'one',
      startDate: new Date('2025-12-29'),
      endDate: new Date('2026-01-04'),
    });
    expect(narrowed.usageReview).toMatchObject({
      previousWeekCalls: 0,
      lastWeekCalls: 1,
      activeServers: 1,
    });
  });

  it('returns measured zeroes for an empty filter result', async () => {
    const result = await repo.getStats({ server: 'absent' });
    expect(result).toMatchObject({
      totalCalls: 0,
      avgDuration: 0,
      usageReview: { previousWeekCalls: 0, lastWeekCalls: 0, activeServers: 0 },
    });
  });
});
