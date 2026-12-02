import type { Group, Server, ServerStatus } from '../../frontend/src/types/index.js';
import {
  filterGroupConnections,
  groupConnections,
} from '../../frontend/src/utils/groupConnections.js';

const servers: Server[] = [
  { name: 'notes', status: 'connected' },
  { name: 'index', status: 'disconnected' },
  { name: 'pause', status: 'connected', enabled: false },
  { name: 'pending', status: 'connecting' },
  { name: 'account', status: 'oauth_required' },
];
const groups: Group[] = [
  { id: 'one', name: 'Team', servers: ['notes', 'index', 'notes', 'missing'] },
  {
    id: 'two',
    name: 'Team',
    servers: [
      { name: 'index', alias: 'lookup' },
      { name: 'pause' },
      { name: 'pending' },
      { name: 'account' },
    ],
  },
  { id: 'three', name: 'Restricted', servers: ['missing'] },
  { id: 'four', name: 'Empty', servers: [] },
];

describe('group connections', () => {
  it('uses visible canonical members, supports both group formats and counts each member once', () => {
    const rows = groupConnections(groups, servers);
    expect(rows[0]).toEqual({
      id: 'one',
      name: 'Team',
      connected: 1,
      members: [
        { name: 'notes', state: 'connected' },
        { name: 'index', state: 'disconnected' },
      ],
    });
    expect(rows[1].connected).toBe(0);
    expect(rows[1].members).toEqual([
      { name: 'index', state: 'disconnected' },
      { name: 'pause', state: 'disabled' },
      { name: 'pending', state: 'connecting' },
      { name: 'account', state: 'oauth_required' },
    ]);
    expect(rows[2].members).toEqual([]);
    expect(JSON.stringify(rows)).not.toMatch(/missing|lookup/);
  });

  it('selects every matching group and retains its other visible members for inspection', () => {
    const rows = groupConnections(groups, servers);
    const ids = (filter: Parameters<typeof filterGroupConnections>[1]) =>
      filterGroupConnections(rows, filter).map((row) => row.id);
    expect(ids('connected')).toEqual(['one']);
    expect(ids('disconnected')).toEqual(['one', 'two']);
    expect(ids('oauth_required')).toEqual(['two']);
    expect(ids('connecting')).toEqual(['two']);
    expect(ids('disabled')).toEqual(['two']);
    expect(ids('empty')).toEqual(['three', 'four']);
    expect(ids('unknown')).toEqual([]);
    expect(filterGroupConnections(rows, 'all')).toBe(rows);
    expect(filterGroupConnections(rows, 'disabled')[0].members).toHaveLength(4);
  });

  it('projects status and name only, preserves unknown states as unknown, and reflects recovery', () => {
    const sample = { name: 'notes', status: 'new-state' as ServerStatus, error: 'diagnostic text' };
    const before = groupConnections(groups, [sample]);
    expect(before[0].members).toEqual([{ name: 'notes', state: 'unknown' }]);
    const after = groupConnections(groups, [{ ...sample, status: 'connected' }]);
    expect(after[0].connected).toBe(1);
    expect(before[0].connected).toBe(0);
    expect(groupConnections([], servers)).toEqual([]);
  });
});
