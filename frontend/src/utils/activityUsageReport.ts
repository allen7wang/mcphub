import type { ActivityUsageReview } from '../../../src/types/activityUsage.js';

export function activityUsageReport(review: ActivityUsageReview | undefined, filtered: boolean) {
  if (!review || !/^\d{4}-\d{2}-\d{2}$/.test(review.endExclusive)) return null;
  const end = new Date(review.endExclusive);
  if (!Number.isFinite(end.getTime()) || end.toISOString().slice(0, 10) !== review.endExclusive)
    return null;
  const { previousWeekCalls, lastWeekCalls, activeServers } = review;
  if (
    ![previousWeekCalls, lastWeekCalls, activeServers].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    activeServers > previousWeekCalls + lastWeekCalls
  )
    return null;

  // Allowlist the report fields. Neither raw activity nor filter values belong in a download.
  return {
    schemaVersion: 1,
    timeZone: 'UTC',
    days: 14,
    filtered,
    endExclusive: review.endExclusive,
    previousWeekCalls,
    lastWeekCalls,
    activeServers,
  };
}

export function downloadActivityReport(report: object, filename: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
