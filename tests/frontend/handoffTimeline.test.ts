import {
  defaultTimeline,
  handoffTimeline,
  manualChanges,
  timelineExample,
} from '../../frontend/src/utils/handoffTimeline.js';
import { handoffReviewExport } from '../../frontend/src/utils/handoffReview.js';
import { parseSavedReview } from '../../frontend/src/utils/savedHandoff.js';

const { reports } = timelineExample();
const [ready, first, second, third, fourth, fifth] = reports;

describe('handoff timeline', () => {
  it('keeps the synthetic example compatible with v1 and does not share mutable state', () => {
    const { left, right, exportedAt } = timelineExample();
    const saved = handoffReviewExport(reports, left, right, new Date(exportedAt));
    expect(parseSavedReview(JSON.stringify(saved))).toEqual(timelineExample());
    expect(timelineExample().reports).not.toBe(reports);
  });

  it('separates scope and total changes and ranks absolute changes in counts', () => {
    const result = handoffTimeline(reports, defaultTimeline);
    expect(result.rows.map((row) => row.delta ?? row.reason)).toEqual([
      'first',
      'scopeBreak',
      1,
      1,
      -2,
      'totalBreak',
      -1,
    ]);
    expect(result).toMatchObject({ largest: 2, intervals: 4 });
    expect(result.rows[4]).toMatchObject({ index: 4, previousIndex: 3, delta: -2 });
  });

  it('selects neighbours within a scope, retains source indexes and leaves the input untouched', () => {
    const inputs = Object.freeze([second, ready, first]);
    const { rows } = handoffTimeline(inputs, {
      scope: 'visible-group-selection',
      metric: 'connectedWithTools',
    });
    expect(rows.map((p) => p.index)).toEqual([2, 0]);
    expect(rows[1]).toMatchObject({ previousIndex: 2, delta: -1 });
    expect(inputs[0]).toBe(second);
  });

  it('suppresses both sides of equal timestamps, including a run of three', () => {
    const tied = [
      first,
      second,
      { ...third, exportedAt: second.exportedAt },
      { ...fourth, exportedAt: second.exportedAt },
      fourth,
      fifth,
    ];
    const { rows, largest } = handoffTimeline(tied, defaultTimeline);
    expect(rows.map((p) => p.reason)).toEqual([
      'first',
      'sameTime',
      'sameTime',
      'sameTime',
      'sameTime',
      'totalBreak',
    ]);
    expect(largest).toBeNull();
  });

  it('distinguishes missing manual data from a reported zero and shows all manual differences', () => {
    const options = { ...defaultTimeline, metric: 'blocked' as const };
    const { rows } = handoffTimeline(reports, options);
    expect(rows[0]).toMatchObject({ value: null, reason: 'unavailable' });
    expect(rows[2]).toMatchObject({ value: 0, delta: -1 });
    expect(handoffTimeline(reports, { ...options, metric: 'unreviewed' }).rows[2].delta).toBe(1);
    expect(manualChanges(first, second)?.map((row) => row.delta)).toEqual([1, 0, -1, 0]);
    expect(manualChanges(ready, first)).toBeNull();
  });

  it('does not invent change for an empty selection, one observation or an empty batch', () => {
    expect(handoffTimeline([], defaultTimeline)).toEqual({ rows: [], largest: null, intervals: 0 });
    expect(handoffTimeline([first], defaultTimeline).largest).toBeNull();
    const empty = {
      ...ready,
      total: 0,
      now: { ...ready.now, connectedWithTools: 0, disabled: 0, disconnected: 0 },
    };
    const next = { ...ready, exportedAt: first.exportedAt };
    expect(handoffTimeline([empty, next], defaultTimeline).rows.map((p) => p.reason)).toEqual([
      'noData',
      'noData',
    ]);
  });

  it('preserves flat and equally large intervals', () => {
    expect(
      handoffTimeline([first, second, third], { ...defaultTimeline, metric: 'disabled' }),
    ).toMatchObject({ largest: 0, intervals: 2 });
    expect(
      handoffTimeline([first, second, third], defaultTimeline).rows.map((p) => p.delta),
    ).toEqual([null, 1, 1]);
  });
});
