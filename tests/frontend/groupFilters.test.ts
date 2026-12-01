import fs from 'fs';
import path from 'path';
import type { Group } from '../../frontend/src/types/index.js';
import { filterGroups } from '../../frontend/src/utils/groupFilters.js';

const groups: Group[] = [
  { id: '1', name: 'Research', description: 'Read-only reference', servers: [] },
  { id: '2', name: 'Writing', description: 'Draft research notes', servers: [] },
  { id: '3', name: '资料', servers: [] },
  { id: '4', name: 'Other', instructions: 'research', servers: [] },
];

describe('group list search', () => {
  it('matches only displayed names and descriptions, ignoring case and surrounding spaces', () => {
    expect(filterGroups(groups, '  ReSeArCh  ').map((group) => group.id)).toEqual(['1', '2']);
  });

  it('supports non-Latin names and absent descriptions', () => {
    expect(filterGroups(groups, '资料').map((group) => group.id)).toEqual(['3']);
    expect(filterGroups(groups, 'unknown')).toEqual([]);
  });

  it('keeps the original order and returns all groups for an empty search', () => {
    expect(filterGroups(groups, '  ')).toEqual(groups);
    expect(filterGroups([], 'research')).toEqual([]);
  });

  it('includes search labels and result-count interpolation in all supported languages', () => {
    for (const locale of ['en', 'es', 'fr', 'tr', 'vi', 'zh']) {
      const file = path.join(process.cwd(), 'locales', locale + '.json');
      const translations = JSON.parse(fs.readFileSync(file, 'utf8')).groups;
      expect(translations.searchPlaceholder).toBeTruthy();
      expect(translations.noSearchResults).toBeTruthy();
      expect(translations.searchResultsCount).toContain('{{matched}}');
      expect(translations.searchResultsCount).toContain('{{total}}');
    }
  });
});
