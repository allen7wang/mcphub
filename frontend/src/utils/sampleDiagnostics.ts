export const sampleServers = ['Atlas', 'Notebook', 'Shelf'] as const;
type ServerName = (typeof sampleServers)[number];
export type Outcome = 'success' | 'error';
export interface SampleCall {
  minute: number;
  server: ServerName;
  operation: string;
  status: Outcome;
  duration: number;
}

// Fixed observations in the synthetic 09:00–10:00 UTC hour, in chronological order.
const rows: [number, ServerName, string, Outcome, number][] = [
  [0, 'Atlas', 'lookup', 'success', 120],
  [2, 'Notebook', 'outline', 'success', 90],
  [6, 'Atlas', 'index', 'success', 150],
  [10, 'Shelf', 'browse', 'success', 75],
  [14, 'Atlas', 'lookup', 'error', 1400],
  [15, 'Atlas', 'lookup', 'error', 1600],
  [16, 'Notebook', 'outline', 'success', 95],
  [19, 'Atlas', 'index', 'error', 800],
  [22, 'Atlas', 'lookup', 'error', 1800],
  [24, 'Shelf', 'browse', 'success', 85],
  [29, 'Notebook', 'outline', 'success', 110],
  [45, 'Atlas', 'lookup', 'success', 130],
  [47, 'Notebook', 'preview', 'success', 700],
  [55, 'Atlas', 'index', 'success', 240],
  [59, 'Shelf', 'browse', 'success', 80],
];
export const sampleCalls: readonly SampleCall[] = rows.map(
  ([minute, server, operation, status, duration]) => ({
    minute,
    server,
    operation,
    status,
    duration,
  }),
);

export function failureRanking(calls: readonly SampleCall[]) {
  const operations = new Map<string, { name: string; total: number; failures: number }>();
  for (const call of calls) {
    const name = call.server + '/' + call.operation;
    const row = operations.get(name) ?? { name, total: 0, failures: 0 };
    row.total++;
    if (call.status === 'error') row.failures++;
    operations.set(name, row);
  }
  return [...operations.values()]
    .filter((row) => row.failures > 0)
    .sort((a, b) => b.failures - a.failures || a.name.localeCompare(b.name));
}

export function sampleLatency(calls: readonly SampleCall[], outcome: Outcome | 'all') {
  const sorted = calls
    .filter((call) => outcome === 'all' || call.status === outcome)
    .sort((a, b) => a.duration - b.duration || b.minute - a.minute);
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1]?.duration ?? null;
  return {
    count: sorted.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    slowest: sorted.slice(-3).reverse(),
  };
}

export function observationIntervals(calls: readonly SampleCall[]) {
  return [0, 15, 30, 45].map((start) => {
    const records = calls.filter((call) => call.minute >= start && call.minute < start + 15);
    return { start, records, failures: records.filter((call) => call.status === 'error').length };
  });
}

export function observationTime(minute: number) {
  return minute === 60 ? '10:00' : '09:' + String(minute).padStart(2, '0');
}
