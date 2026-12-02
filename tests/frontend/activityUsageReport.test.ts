import { activityUsageWindow } from '../../src/types/activityUsage.js';
import { activityUsageReport } from '../../frontend/src/utils/activityUsageReport.js';

describe('activity usage review', () => {
  const summary = {
    endExclusive: '2026-01-05',
    previousWeekCalls: 0,
    lastWeekCalls: 3,
    activeServers: 1,
  };

  it('anchors both half-open weeks on UTC midnight across a year boundary', () => {
    const { start, midpoint, end } = activityUsageWindow(new Date('2026-01-04T21:30:00-08:00'));
    expect([start, midpoint, end].map((d) => d.toISOString())).toEqual([
      '2025-12-22T00:00:00.000Z',
      '2025-12-29T00:00:00.000Z',
      '2026-01-05T00:00:00.000Z',
    ]);
  });

  it('exports only dated counts and the filter flag, including valid zeroes', () => {
    const input = { ...summary, server: 'example', username: 'fixture' };
    expect(activityUsageReport(input, true)).toEqual({
      schemaVersion: 1,
      timeZone: 'UTC',
      days: 14,
      filtered: true,
      ...summary,
    });
    expect(
      activityUsageReport({ ...summary, lastWeekCalls: 0, activeServers: 0 }, false),
    ).not.toBeNull();
  });

  it('keeps missing or invalid aggregates separate from zero', () => {
    for (const input of [
      undefined,
      { ...summary, endExclusive: '2026-02-30' },
      { ...summary, previousWeekCalls: -1 },
      { ...summary, activeServers: 4 },
      { ...summary, lastWeekCalls: 0.5 },
    ]) {
      expect(activityUsageReport(input, false)).toBeNull();
    }
  });
});
