import type { Group, Server, ServerStatus } from '../types/index.js';
import { getGroupServerNames } from './groupMembership.js';

export type ConnectionState = ServerStatus | 'disabled' | 'unknown';
export type ConnectionFilter = ConnectionState | 'all' | 'empty';

function connectionState(server: Pick<Server, 'enabled' | 'status'>): ConnectionState {
  if (server.enabled === false) return 'disabled';
  switch (server.status) {
    case 'connected':
    case 'disconnected':
    case 'connecting':
    case 'oauth_required':
      return server.status;
    default:
      return 'unknown';
  }
}

export function groupConnections(
  groups: Group[],
  servers: Pick<Server, 'name' | 'enabled' | 'status'>[],
) {
  const states = new Map(servers.map((server) => [server.name, connectionState(server)]));
  return groups.map((group) => {
    const members = [];
    for (const name of new Set(getGroupServerNames(group.servers))) {
      const state = states.get(name);
      if (state !== undefined) members.push({ name, state });
    }
    return {
      id: group.id,
      name: group.name,
      members,
      connected: members.filter((member) => member.state === 'connected').length,
    };
  });
}

export function filterGroupConnections(
  rows: ReturnType<typeof groupConnections>,
  filter: ConnectionFilter,
) {
  if (filter === 'all') return rows;
  if (filter === 'empty') return rows.filter((group) => group.members.length === 0);
  return rows.filter((group) => group.members.some((member) => member.state === filter));
}
