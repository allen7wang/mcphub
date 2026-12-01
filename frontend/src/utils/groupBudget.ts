import type { Group, ItemCost, Server, ServerCost } from '../types/index.js';

type CapabilityKind = 'tools' | 'prompts' | 'resources';
type MemberCosts = Record<CapabilityKind, Map<string, number>>;
const kindKey: Record<ItemCost['kind'], CapabilityKind> = {
  tool: 'tools',
  prompt: 'prompts',
  resource: 'resources',
};
const kinds = ['tools', 'prompts', 'resources'] as const;

export const shortCapabilityName = (server: string, name: string, separator: string) => {
  const prefix = server + separator;
  return name.startsWith(prefix) ? name.slice(prefix.length) : name;
};

// The server list and the cost list load separately. Only compare members whose
// connected state and enabled definitions agree in both snapshots.
export function indexMemberCosts(servers: Server[], costs: ServerCost[]) {
  const byName = new Map(costs.map((cost) => [cost.name, cost]));
  const catalog = new Map<string, MemberCosts>();
  for (const server of servers) {
    const cost = byName.get(server.name);
    if (!cost?.connected || server.enabled === false || server.status !== 'connected') continue;
    const indexed: MemberCosts = { tools: new Map(), prompts: new Map(), resources: new Map() };
    for (const item of cost.items) {
      if (item.enabled) indexed[kindKey[item.kind]].set(item.name, item.cost);
    }
    const names = {
      tools: (server.tools ?? []).filter((item) => item.enabled !== false).map((item) => item.name),
      prompts: (server.prompts ?? [])
        .filter((item) => item.enabled !== false)
        .map((item) => item.name),
      resources: (server.resources ?? [])
        .filter((item) => item.enabled !== false)
        .map((item) => item.uri),
    };
    if (
      kinds.every(
        (kind) =>
          indexed[kind].size === names[kind].length &&
          names[kind].every((n) => indexed[kind].has(n)),
      )
    ) {
      catalog.set(server.name, indexed);
    }
  }
  return catalog;
}

export function measureSelection(
  members: Group['servers'],
  catalog: Map<string, MemberCosts>,
  separator: string,
) {
  const rows = new Map<
    string,
    { name: string; total: number; tools: number; prompts: number; resources: number }
  >();
  let total = 0;
  for (const member of members) {
    const config = typeof member === 'string' ? { name: member } : member;
    const costs = catalog.get(config.name);
    if (!costs) continue;
    const row = { name: config.name, total: 0, tools: 0, prompts: 0, resources: 0 };
    for (const kind of kinds) {
      const selection = config[kind];
      const selected = Array.isArray(selection) ? new Set(selection) : null;
      for (const [name, tokens] of costs[kind]) {
        const key = kind === 'resources' ? name : shortCapabilityName(config.name, name, separator);
        if (!selected || selected.has(key)) row[kind] += tokens;
      }
      row.total += row[kind];
    }
    rows.set(row.name, row);
    total += row.total;
  }
  return { rows, total, missing: members.length - rows.size };
}

export type SelectionFootprint = ReturnType<typeof measureSelection>;

export function parseBudget(input: string): number | null {
  const value = input.trim();
  if (!/^\d+$/.test(value)) return null;
  const tokens = Number(value);
  return Number.isSafeInteger(tokens) ? tokens : null;
}
