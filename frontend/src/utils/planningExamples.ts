// Fixed, synthetic upfront Definition Costs. Each key identifies a server, kind and item.
export const definitionCosts = {
  'Atlas/tool/find': 480,
  'Atlas/resource/index': 160,
  'Notebook/tool/find': 270,
  'Notebook/prompt/outline': 220,
  'Shelf/prompt/summary': 310,
  'Shelf/resource/index': 110,
} as const;

type Definition = keyof typeof definitionCosts;
interface Template {
  items: readonly Definition[];
  meta: { standard: number; progressive: number };
  pin: Definition | null;
}

export const templates: Record<'Reference' | 'Editorial' | 'Pocket', Template> = {
  Reference: {
    items: ['Atlas/tool/find', 'Atlas/resource/index', 'Shelf/resource/index'],
    meta: { standard: 230, progressive: 330 },
    pin: 'Atlas/tool/find',
  },
  Editorial: {
    items: [
      'Atlas/tool/find',
      'Notebook/tool/find',
      'Notebook/prompt/outline',
      'Shelf/prompt/summary',
    ],
    meta: { standard: 240, progressive: 350 },
    pin: 'Notebook/tool/find',
  },
  Pocket: {
    items: ['Shelf/resource/index'],
    meta: { standard: 210, progressive: 310 },
    pin: null,
  },
};

export type TemplateName = keyof typeof templates;
export type MetaMode = keyof Template['meta'];
export const templateNames = Object.keys(templates) as TemplateName[];
export const clients: Record<'Desk' | 'Studio' | 'Reader', readonly Definition[]> = {
  Desk: ['Atlas/tool/find', 'Atlas/resource/index', 'Notebook/prompt/outline'],
  Studio: ['Atlas/tool/find', 'Notebook/tool/find', 'Notebook/prompt/outline'],
  Reader: ['Atlas/tool/find', 'Shelf/resource/index'],
};
export const clientNames = Object.keys(clients) as (keyof typeof clients)[];

const totalCost = (items: readonly Definition[]) =>
  items.reduce((sum, item) => sum + definitionCosts[item], 0);

export function exampleFootprint(name: TemplateName, mode: MetaMode, includePin: boolean) {
  const template = templates[name];
  const direct = totalCost(template.items);
  const meta = template.meta[mode];
  const pinned = includePin && template.pin ? definitionCosts[template.pin] : 0;
  const smart = meta + pinned;
  const saved = direct - smart;
  const ceiling = Math.floor((direct * 70) / 100);
  return {
    direct,
    meta,
    pinned,
    smart,
    saved,
    percent: (saved * 100) / direct,
    ceiling,
    meetsTarget: smart <= ceiling,
  };
}

export function exampleInventory(name: TemplateName) {
  const rows = templates[name].items.map((item) => ({
    item,
    listedBy: clientNames.filter((client) => clients[client].includes(item)),
  }));
  const entries = rows.reduce((sum, row) => sum + row.listedBy.length, 0);
  const distinct = rows.filter((row) => row.listedBy.length > 0).length;
  return { rows, entries, distinct, extraEntries: entries - distinct };
}

export function compareTemplates(before: TemplateName, after: TemplateName) {
  const a = templates[before].items;
  const b = templates[after].items;
  const added = b.filter((item) => !a.includes(item));
  const removed = a.filter((item) => !b.includes(item));
  const retained = a.filter((item) => b.includes(item));
  return { added, removed, retained, delta: totalCost(added) - totalCost(removed) };
}
