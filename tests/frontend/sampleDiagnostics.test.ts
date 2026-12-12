import {
  failureRanking,
  observationIntervals,
  observationTime,
  sampleCalls,
  sampleLatency,
} from '../../frontend/src/utils/sampleDiagnostics.js';

describe('fixed activity diagnostics', () => {
  it('ranks failures and counts successful attempts in the operation denominator', () => {
    expect(failureRanking(sampleCalls)).toEqual([
      { name: 'Atlas/lookup', total: 5, failures: 3 },
      { name: 'Atlas/index', total: 3, failures: 1 },
    ]);
    expect(failureRanking(sampleCalls.filter((c) => c.server === 'Shelf'))).toEqual([]);
  });
  it('keeps equally named operations on different servers separate', () => {
    const call = sampleCalls[4];
    expect(failureRanking([call, { ...call, server: 'Shelf' }]).map((row) => row.name)).toEqual([
      'Atlas/lookup',
      'Shelf/lookup',
    ]);
  });
  it('computes nearest ranks for each outcome and returns the three slowest in order', () => {
    const minutes = sampleCalls.map((c) => c.minute);
    expect(sampleLatency(sampleCalls, 'all')).toMatchObject({ count: 15, p50: 130, p95: 1800 });
    expect(sampleLatency(sampleCalls, 'error')).toMatchObject({ count: 4, p50: 1400, p95: 1800 });
    expect(sampleLatency(sampleCalls, 'success')).toMatchObject({ count: 11, p50: 110, p95: 700 });
    expect(sampleLatency(sampleCalls, 'all').slowest.map((c) => c.minute)).toEqual([22, 15, 14]);
    expect(sampleCalls.map((c) => c.minute)).toEqual(minutes);
  });
  it('distinguishes an empty sample from a single zero-duration observation', () => {
    expect(sampleLatency([], 'all')).toEqual({ count: 0, p50: null, p95: null, slowest: [] });
    expect(sampleLatency([{ ...sampleCalls[0], duration: 0 }], 'success')).toMatchObject({
      count: 1,
      p50: 0,
      p95: 0,
    });
  });
  it('places each observation in exactly one half-open interval including the last minute', () => {
    const bins = observationIntervals(sampleCalls);
    expect(bins.map((b) => [b.records.length, b.failures])).toEqual([
      [5, 1],
      [6, 3],
      [0, 0],
      [4, 0],
    ]);
    expect(bins.flatMap((b) => b.records)).toEqual(sampleCalls);
    expect(bins[1].records[0].minute).toBe(15);
    expect(observationTime(60)).toBe('10:00');
  });
});
