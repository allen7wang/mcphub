import type { Group } from '../types/index.js';

export const filterGroups = (groups: Group[], search: string): Group[] => {
  const query = search.trim().toLowerCase();
  if (!query) return groups;

  return groups.filter(
    (group) =>
      group.name.toLowerCase().includes(query) ||
      (group.description ?? '').toLowerCase().includes(query),
  );
};
