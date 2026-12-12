import {
  defaultFit,
  templateFit,
  type FitSelection,
} from '../../frontend/src/utils/templateFit.js';

function calculate(changes: Partial<FitSelection> = {}) {
  const result = templateFit({ ...defaultFit, ...changes });
  if (result.status !== 'ready') throw new Error('Expected comparison');
  return result;
}
describe('synthetic template fit', () => {
  it('compares all seven combinations and counts distinct required definitions', () => {
    const result = calculate();
    expect(result.required).toBe(5);
    expect(new Set(result.plans.map((plan) => plan.id)).size).toBe(7);
    expect(result.plans.every((plan) => plan.names.length > 0)).toBe(true);
    expect(result.matching).toBe(1);
    expect(result.selected).toMatchObject({
      id: 'Reference + Editorial',
      cost: 2030,
      covered: 5,
      duplicate: 480,
      balance: 70,
      fits: true,
    });
    expect(result.selected.rows.find((row) => row.item === 'Atlas/tool/find')).toMatchObject({
      requiredBy: ['Desk', 'Studio', 'Reader'],
      sources: ['Reference', 'Editorial'],
      cost: 960,
    });
    expect(result.selected.rows.find((row) => row.item === 'Notebook/tool/find')).toMatchObject({
      requiredBy: ['Studio'],
      sources: ['Editorial'],
      cost: 270,
    });
  });
  it('does not offset missing requirements with extra definitions', () => {
    const { selected } = calculate({ selected: 'Editorial' });
    expect(selected).toMatchObject({ covered: 3, complete: false, balance: 820, fits: false });
    expect(selected.rows.filter((r) => r.kind === 'missing').map((r) => r.item)).toEqual([
      'Atlas/resource/index',
      'Shelf/resource/index',
    ]);
    expect(selected.rows.filter((r) => r.kind === 'extra').map((r) => r.item)).toEqual([
      'Shelf/prompt/summary',
    ]);
  });
  it('reports minimum shortfall, including a zero budget and exact boundaries', () => {
    expect(calculate({ budget: '0' })).toMatchObject({ matching: 0, shortfall: 2030 });
    expect(calculate({ budget: '2029' })).toMatchObject({ matching: 0, shortfall: 1 });
    expect(calculate({ budget: '2030' })).toMatchObject({
      matching: 1,
      shortfall: 0,
      selected: { balance: 0, fits: true },
    });
    expect(calculate({ budget: '' })).toMatchObject({
      matching: 2,
      shortfall: null,
      selected: { balance: null },
    });
  });
  it('keeps the original duplicate cost visible in hypothetical single-count mode', () => {
    const result = calculate({ mode: 'unique', budget: '1550' });
    expect(result.matching).toBe(2);
    expect(result.selected).toMatchObject({
      id: 'Reference + Editorial',
      cost: 1550,
      duplicate: 480,
    });
    expect(result.plans[1]).toMatchObject({
      cost: 1550,
      duplicate: 590,
      id: 'Reference + Editorial + Pocket',
    });
    for (const plan of result.plans) {
      const other = calculate({ selected: plan.id }).selected;
      expect(plan.cost + plan.duplicate).toBe(other.cost);
      expect(plan.covered).toBe(other.covered);
    }
  });
  it('recomputes the best combination and inspected detail for a new set of clients', () => {
    expect(calculate({ clients: ['Reader'] })).toMatchObject({
      required: 2,
      selected: { id: 'Reference', cost: 750 },
    });
    expect(calculate({ clients: ['Studio'] })).toMatchObject({
      required: 3,
      selected: { id: 'Editorial', cost: 1280 },
    });
    const updated = calculate({ clients: ['Studio'], selected: 'Reference' });
    expect(updated.selected).toMatchObject({ covered: 1, complete: false });
    expect(updated.selected.rows.find((r) => r.item === 'Atlas/resource/index')?.kind).toBe(
      'extra',
    );
  });
  it('shows an empty state instead of declaring vacuous coverage', () => {
    expect(templateFit({ ...defaultFit, clients: [] })).toEqual({ status: 'empty' });
  });
  it.each(['-1', '1.1', '2e3', '1,000', '9007199254740992'])(
    'rejects invalid budget %s',
    (budget) => {
      expect(templateFit({ ...defaultFit, budget })).toEqual({ status: 'invalid' });
    },
  );
});
