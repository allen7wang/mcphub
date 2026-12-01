import type { Group, Server } from '../types/index.js';

export const getGroupServerNames = (members: Group['servers']): string[] =>
  members.map((member) => (typeof member === 'string' ? member : member.name));

type GroupLabel = Pick<Group, 'id' | 'name'>;

export function buildGroupMembership(
  servers: readonly Pick<Server, 'name'>[],
  groups: readonly Group[],
) {
  const byServer = new Map<string, GroupLabel[]>(servers.map(({ name }) => [name, []]));
  for (const { id, name, servers: members } of groups) {
    for (const serverName of new Set(getGroupServerNames(members))) {
      byServer.get(serverName)?.push({ id, name });
    }
  }
  return Array.from(byServer, ([name, groups]) => ({ name, groups })).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}
