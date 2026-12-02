// Calendar boundaries use UTC, including across month, year and DST changes.
const dayMs = 24 * 60 * 60 * 1000;

export function activityUsageWindow(asOf: Date) {
  const end = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate());
  return {
    start: new Date(end - 14 * dayMs),
    midpoint: new Date(end - 7 * dayMs),
    end: new Date(end),
  };
}

export interface ActivityUsageReview {
  /** First UTC date excluded from the review, in YYYY-MM-DD format. */
  endExclusive: string;
  previousWeekCalls: number;
  lastWeekCalls: number;
  activeServers: number;
}
