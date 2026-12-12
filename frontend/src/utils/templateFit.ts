import {
  clientNames,
  clients,
  definitionCosts,
  templateNames,
  templates,
  type TemplateName,
} from './planningExamples.js';

export type SampleClient = (typeof clientNames)[number];
export type CountingMode = 'separate' | 'unique';

export interface FitSelection {
  clients: SampleClient[];
  mode: CountingMode;
  budget: string;
  selected: string | null;
}

export const defaultFit: FitSelection = {
  clients: [...clientNames],
  mode: 'separate',
  budget: '2100',
  selected: null,
};

// Only the three built-in templates participate. No live groups or server definitions.
const combinations = templateNames.reduce<TemplateName[][]>(
  (sets, name) => [...sets, [name], ...sets.map((set) => [...set, name])],
  [],
);
const definitions = Object.keys(definitionCosts) as (keyof typeof definitionCosts)[];

export function templateFit(selection: FitSelection) {
  const raw = selection.budget.trim();
  if (raw && (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)))) {
    return { status: 'invalid' } as const;
  }
  const budget = raw ? Number(raw) : null;
  const needs = definitions.map((item) => ({
    item,
    requiredBy: clientNames.filter(
      (client) => selection.clients.includes(client) && clients[client].includes(item),
    ),
  }));
  const required = needs.filter((entry) => entry.requiredBy.length).length;
  if (!required) return { status: 'empty' } as const;

  const plans = combinations
    .map((names) => {
      const rows = needs
        .map(({ item, requiredBy }) => {
          const sources = names.filter((name) => templates[name].items.includes(item));
          const unit = definitionCosts[item];
          const count = sources.length;
          const kind = !count ? 'missing' : requiredBy.length ? 'covered' : 'extra';
          return {
            item,
            kind,
            requiredBy,
            sources,
            unit,
            duplicate: unit * Math.max(0, count - 1),
            cost: unit * (selection.mode === 'unique' ? Math.min(count, 1) : count),
          };
        })
        .filter((row) => row.requiredBy.length || row.sources.length);
      const cost = rows.reduce((sum, row) => sum + row.cost, 0);
      const duplicate = rows.reduce((sum, row) => sum + row.duplicate, 0);
      const covered = rows.filter((row) => row.kind === 'covered').length;
      const complete = covered === required;
      const balance = budget === null ? null : budget - cost;
      return {
        id: names.join(' + '),
        names,
        rows,
        cost,
        duplicate,
        gross: selection.mode === 'separate' ? cost : cost + duplicate,
        net: selection.mode === 'unique' ? cost : cost - duplicate,
        covered,
        complete,
        balance,
        fits: complete && (balance === null || balance >= 0),
      };
    })
    .sort((a, b) => b.covered - a.covered || a.cost - b.cost || a.names.length - b.names.length);

  const cheapest = plans.find((plan) => plan.complete);
  const shortfall = cheapest && cheapest.balance !== null ? Math.max(0, -cheapest.balance) : null;
  const selected = plans.find((plan) => plan.id === selection.selected) ?? plans[0];
  return {
    status: 'ready',
    required,
    plans,
    selected,
    shortfall,
    matching: plans.filter((plan) => plan.fits).length,
  } as const;
}
