import { activityUsageReport } from '../../frontend/src/utils/activityUsageReport.js';
import { usageAssessment } from '../../frontend/src/utils/usageAssessment.js';

const measured = {
  endExclusive: '2026-01-05',
  previousWeekCalls: 50,
  lastWeekCalls: 50,
  activeServers: 1,
};
const report = activityUsageReport(measured, false)!;

describe('gateway usage assessment', () => {
  it('uses both weeks independently and includes the exact targets', () => {
    const result = usageAssessment(report, '3');
    expect(result?.outcome).toBe('met');
    expect(result?.targets).toEqual({ callsPerWeek: 50, clientsInPeriod: 3 });
    expect(result?.shortfall).toEqual({ previousWeekCalls: 0, lastWeekCalls: 0, clients: 0 });
    expect(
      usageAssessment({ ...report, previousWeekCalls: 49, lastWeekCalls: 100 }, '4'),
    ).toMatchObject({
      outcome: 'belowTarget',
      shortfall: { previousWeekCalls: 1, lastWeekCalls: 0, clients: 0 },
    });
    expect(usageAssessment({ ...report, lastWeekCalls: 48 }, '2')).toMatchObject({
      outcome: 'belowTarget',
      shortfall: { previousWeekCalls: 0, lastWeekCalls: 2, clients: 1 },
    });
  });

  it('distinguishes an explicit zero from missing, fractional or unsafe counts', () => {
    for (const text of [
      '',
      '  ',
      '-1',
      '+3',
      '3.1',
      '1e2',
      '0x3',
      'Infinity',
      '9007199254740992',
    ]) {
      expect(usageAssessment(report, text)).toMatchObject({
        outcome: 'incomplete',
        selfReported: { distinctClients: null },
        shortfall: { clients: null },
      });
    }
    expect(usageAssessment(report, '0')).toMatchObject({
      outcome: 'belowTarget',
      selfReported: { distinctClients: 0 },
      shortfall: { clients: 3 },
    });
    expect(usageAssessment(report, ' 03 ')?.outcome).toBe('met');
  });

  it('separates self-reported clients from recorded counts and rejects a filtered scope', () => {
    expect(usageAssessment({ ...report, filtered: true }, '3')).toBeNull();
    const extra = { ...report, server: 'omitted', username: 'omitted' };
    expect(usageAssessment(extra, '3')).toEqual({
      reportType: 'gateway-usage-assessment',
      schemaVersion: 1,
      timeZone: 'UTC',
      days: 14,
      endExclusive: '2026-01-05',
      recorded: { previousWeekCalls: 50, lastWeekCalls: 50, activeServers: 1 },
      selfReported: { distinctClients: 3 },
      targets: { callsPerWeek: 50, clientsInPeriod: 3 },
      shortfall: { previousWeekCalls: 0, lastWeekCalls: 0, clients: 0 },
      outcome: 'met',
    });
  });
});
