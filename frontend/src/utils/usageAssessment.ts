import type { activityUsageReport } from './activityUsageReport.js';

export type UsageReport = NonNullable<ReturnType<typeof activityUsageReport>>;

const callsPerWeek = 50;
const clientsInPeriod = 3;

export function usageAssessment(report: UsageReport, input: string) {
  if (report.filtered) return null;
  const text = input.trim();
  const parsed = /^\d+$/.test(text) ? Number(text) : NaN;
  const clients = Number.isSafeInteger(parsed) ? parsed : null;
  const shortfall = {
    previousWeekCalls: Math.max(0, callsPerWeek - report.previousWeekCalls),
    lastWeekCalls: Math.max(0, callsPerWeek - report.lastWeekCalls),
    clients: clients === null ? null : Math.max(0, clientsInPeriod - clients),
  };
  const outcome =
    clients === null
      ? 'incomplete'
      : shortfall.previousWeekCalls || shortfall.lastWeekCalls || shortfall.clients
        ? 'belowTarget'
        : 'met';
  return {
    reportType: 'gateway-usage-assessment',
    schemaVersion: 1,
    timeZone: report.timeZone,
    days: report.days,
    endExclusive: report.endExclusive,
    recorded: {
      previousWeekCalls: report.previousWeekCalls,
      lastWeekCalls: report.lastWeekCalls,
      activeServers: report.activeServers,
    },
    selfReported: { distinctClients: clients },
    targets: { callsPerWeek, clientsInPeriod },
    shortfall,
    outcome,
  };
}
