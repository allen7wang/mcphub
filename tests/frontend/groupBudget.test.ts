import type { Server, ServerCost } from '../../frontend/src/types/index.js';
import {
  indexMemberCosts,
  measureSelection,
  parseBudget,
} from '../../frontend/src/utils/groupBudget.js';

const visible: Server = {
  name: 'demo',
  status: 'connected',
  tools: [{ name: 'demo::list', description: '', inputSchema: { type: 'object' } }],
  prompts: [{ name: 'demo::list', description: '' }],
  resources: [{ uri: 'demo::doc', name: 'doc' }],
};
const cost: ServerCost = {
  name: 'demo',
  connected: true,
  exposed: 160,
  gross: 180,
  items: [
    { kind: 'tool', name: 'demo::list', enabled: true, cost: 100 },
    { kind: 'prompt', name: 'demo::list', enabled: true, cost: 40 },
    { kind: 'resource', name: 'demo::doc', enabled: true, cost: 20 },
    { kind: 'tool', name: 'disabled', enabled: false, cost: 20 },
  ],
};
const catalog = indexMemberCosts([visible], [cost]);

describe('group definition budget', () => {
  it('prices legacy members, all and omitted selections on the same catalog', () => {
    expect(measureSelection(['demo'], catalog, '::').total).toBe(160);
    expect(measureSelection([{ name: 'demo', tools: 'all' }], catalog, '::').total).toBe(160);
  });
  it('keeps tools and prompts distinct, and matches resource URIs literally', () => {
    const draft = measureSelection(
      [
        {
          name: 'demo',
          tools: [],
          prompts: ['list'],
          resources: ['demo::doc'],
          pinnedTools: ['list'],
        },
      ],
      catalog,
      '::',
    );
    expect(draft.rows.get('demo')).toEqual({
      name: 'demo',
      tools: 0,
      prompts: 40,
      resources: 20,
      total: 60,
    });
    expect(draft.total).toBe(60);
    expect(draft.missing).toBe(0);
  });
  it('treats a known empty selection as zero', () => {
    const draft = measureSelection(
      [{ name: 'demo', tools: [], prompts: [], resources: [] }],
      catalog,
      '::',
    );
    expect([draft.total, draft.missing]).toEqual([0, 0]);
    expect(measureSelection([], catalog, '::').missing).toBe(0);
  });
  it('counts missing members separately and excludes members outside the visible list', () => {
    const draft = measureSelection(
      ['demo', 'missing'],
      indexMemberCosts([visible], [cost, { ...cost, name: 'missing' }]),
      '::',
    );
    expect([draft.total, draft.missing, ...draft.rows.keys()]).toEqual([160, 1, 'demo']);
  });
  it('withholds a complete estimate for disconnected members and mismatched snapshots', () => {
    for (const unavailable of [
      indexMemberCosts([{ ...visible, status: 'disconnected' }], [cost]),
      indexMemberCosts([visible], [{ ...cost, connected: false }]),
      indexMemberCosts([{ ...visible, enabled: false }], [cost]),
      indexMemberCosts([visible], []),
      indexMemberCosts([{ ...visible, prompts: [] }], [cost]),
    ])
      expect(measureSelection(['demo'], unavailable, '::').missing).toBe(1);
  });
  it('accepts exact non-negative integers and rejects ambiguous or unsafe input', () => {
    expect(parseBudget(' 000 ')).toBe(0);
    expect(parseBudget('1520')).toBe(1520);
    for (const invalid of ['', '   ', '-1', '9.3', '1e3', '1,000', '9007199254740992'])
      expect(parseBudget(invalid)).toBeNull();
  });
});
