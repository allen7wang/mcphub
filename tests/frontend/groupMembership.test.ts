import type { Group } from '../../frontend/src/types/index.js';
import { buildGroupMembership } from '../../frontend/src/utils/groupMembership.js';

describe('group membership inventory', () => {
  const servers = [{ name: 'notes' }, { name: 'catalog' }, { name: 'offline' }];
  const groups: Group[] = [
    { id: 'g1', name: 'Research', servers: ['catalog', 'catalog', 'not-visible'] },
    {
      id: 'g2',
      name: 'Writing',
      servers: [
        { name: 'catalog', alias: 'library' },
        { name: 'notes', tools: [], prompts: [], resources: [] },
      ],
    },
  ];

  it('indexes visible server names, counts each group once and includes zero-member servers', () => {
    expect(buildGroupMembership(servers, groups)).toEqual([
      {
        name: 'catalog',
        groups: [
          { id: 'g1', name: 'Research' },
          { id: 'g2', name: 'Writing' },
        ],
      },
      { name: 'notes', groups: [{ id: 'g2', name: 'Writing' }] },
      { name: 'offline', groups: [] },
    ]);
  });

  it('keeps identically named groups distinct and matches canonical server names exactly', () => {
    const groups = [
      { id: 'a', name: 'Team', servers: ['notes'] },
      { id: 'b', name: 'Team', servers: ['notes'] },
      { id: 'c', name: 'Other', servers: ['Notes'] },
    ];
    expect(buildGroupMembership([{ name: 'notes' }], groups)[0].groups.map((g) => g.id)).toEqual([
      'a',
      'b',
    ]);
  });

  it('uses only visible rows and projects names and group IDs', () => {
    const server = { name: 'test', config: { description: 'extra metadata' } };
    const group = { id: 'g', name: 'Group', description: 'extra metadata', servers: ['test'] };
    expect(buildGroupMembership([server], [group])).toEqual([
      { name: 'test', groups: [{ id: 'g', name: 'Group' }] },
    ]);
    expect(buildGroupMembership([], [group])).toEqual([]);
    expect(buildGroupMembership([server], [])).toEqual([{ name: 'test', groups: [] }]);
  });
});
