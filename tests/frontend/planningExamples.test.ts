import {
  compareTemplates,
  definitionCosts,
  exampleFootprint,
  exampleInventory,
  templateNames,
  templates,
} from '../../frontend/src/utils/planningExamples.js';

describe('read-only planning examples', () => {
  it('uses unique typed definitions and pins only an included tool', () => {
    for (const name of templateNames) {
      const template = templates[name];
      expect(new Set(template.items).size).toBe(template.items.length);
      for (const item of template.items) expect(definitionCosts[item]).toBeGreaterThan(0);
      if (template.pin) {
        expect(template.items).toContain(template.pin);
        expect(template.pin).toContain('/tool/');
      }
    }
  });

  it('compares only upfront definitions and applies the 30% target before rounding', () => {
    expect(exampleFootprint('Reference', 'standard', false)).toMatchObject({
      direct: 750,
      meta: 230,
      pinned: 0,
      smart: 230,
      saved: 520,
      ceiling: 525,
      meetsTarget: true,
    });
    expect(exampleFootprint('Reference', 'progressive', true)).toMatchObject({
      direct: 750,
      meta: 330,
      pinned: 480,
      smart: 810,
      saved: -60,
      percent: -8,
      meetsTarget: false,
    });
    const small = exampleFootprint('Pocket', 'standard', true);
    expect(small).toMatchObject({
      direct: 110,
      smart: 210,
      pinned: 0,
      ceiling: 77,
      meetsTarget: false,
    });
    expect(small.percent).toBeLessThan(0);
  });

  it('counts repeated entries beyond the first listing and keeps unlisted items visible', () => {
    const inventory = exampleInventory('Editorial');
    expect(inventory).toMatchObject({ entries: 6, distinct: 3, extraEntries: 3 });
    expect(inventory.rows).toEqual([
      { item: 'Atlas/tool/find', listedBy: ['Desk', 'Studio', 'Reader'] },
      { item: 'Notebook/tool/find', listedBy: ['Studio'] },
      { item: 'Notebook/prompt/outline', listedBy: ['Desk', 'Studio'] },
      { item: 'Shelf/prompt/summary', listedBy: [] },
    ]);
    expect(exampleInventory('Pocket')).toMatchObject({ entries: 1, distinct: 1, extraEntries: 0 });
  });

  it('distinguishes same-named items on different servers and reverses the comparison', () => {
    const diff = compareTemplates('Reference', 'Editorial');
    expect(diff).toEqual({
      added: ['Notebook/tool/find', 'Notebook/prompt/outline', 'Shelf/prompt/summary'],
      removed: ['Atlas/resource/index', 'Shelf/resource/index'],
      retained: ['Atlas/tool/find'],
      delta: 530,
    });
    const reverse = compareTemplates('Editorial', 'Reference');
    expect(reverse.added).toEqual(diff.removed);
    expect(reverse.removed).toEqual(diff.added);
    expect(reverse.delta).toBe(-diff.delta);
    expect(compareTemplates('Pocket', 'Pocket')).toEqual({
      added: [],
      removed: [],
      retained: ['Shelf/resource/index'],
      delta: 0,
    });
    expect(compareTemplates('Editorial', 'Pocket').retained).toEqual([]);
  });
});
