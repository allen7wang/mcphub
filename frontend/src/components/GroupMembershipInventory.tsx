import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import type { Group, Server } from '../types/index.js';
import { buildGroupMembership } from '../utils/groupMembership.js';

interface Props {
  servers: Server[];
  groups: Group[];
  loading: boolean;
  available: boolean;
}

type Filter = 'all' | 'ungrouped' | 'multiple';

function MembershipList({ servers, groups }: Pick<Props, 'servers' | 'groups'>) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const rows = useMemo(() => buildGroupMembership(servers, groups), [servers, groups]);
  const counts = {
    all: rows.length,
    ungrouped: rows.filter((row) => row.groups.length === 0).length,
    multiple: rows.filter((row) => row.groups.length > 1).length,
  };
  const query = search.trim().toLowerCase();
  const matches = rows.filter(
    ({ name, groups }) =>
      name.toLowerCase().includes(query) &&
      (filter === 'all' || (filter === 'ungrouped' ? groups.length === 0 : groups.length > 1)),
  );

  if (!rows.length) return <p>{t('membership.empty')}</p>;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'ungrouped', 'multiple'] as const).map((key) => (
          <button
            type="button"
            className={filter === key ? 'hub-btn primary' : 'hub-btn'}
            aria-pressed={filter === key}
            key={key}
            onClick={() => setFilter(key)}
          >
            {t(`membership.${key}`)} <span className="hub-num">{counts[key]}</span>
          </button>
        ))}
        <input
          type="search"
          className="hub-input w-full sm:max-w-64"
          aria-label={t('membership.search')}
          placeholder={t('membership.search')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <p role="status" className="text-xs text-[var(--hub-ink-3)]">
        {matches.length
          ? t('membership.results', { matched: matches.length, total: rows.length })
          : t('membership.noMatches')}
      </p>
      {matches.length > 0 && (
        <div className="max-h-80 overflow-y-auto">
          <table
            className="w-full table-fixed text-left text-sm"
            aria-label={t('membership.title')}
          >
            <thead className="sticky top-0 bg-[var(--hub-surface)]">
              <tr>
                <th scope="col" className="w-2/5 py-1.5 pr-2">
                  {t('activity.server')}
                </th>
                <th scope="col" className="py-1.5">
                  {t('membership.groups')}
                </th>
              </tr>
            </thead>
            <tbody>
              {matches.map(({ name, groups }) => (
                <tr key={name} className="border-t border-[var(--hub-line-2)] align-top">
                  <th scope="row" className="break-words py-2 pr-2 font-medium">
                    {name}
                  </th>
                  <td className="py-2">
                    {groups.length ? (
                      <ul className="flex flex-wrap gap-1">
                        {groups.map((group) => (
                          <li
                            key={group.id}
                            title={group.id}
                            className="max-w-full break-words rounded border border-[var(--hub-line)] px-2"
                          >
                            {group.name}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-[var(--hub-ink-3)]">{t('membership.ungrouped')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function GroupMembershipInventory({ servers, groups, loading, available }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="hub-card mb-4">
      <h2>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left font-semibold"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {t('membership.title')}
          <ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180' : ''} />
        </button>
      </h2>
      <div id={id} hidden={!open} className="space-y-3 px-4 pb-4 text-sm">
        {open &&
          (loading || !available ? (
            <p role="status">{loading ? t('app.loading') : t('membership.unavailable')}</p>
          ) : (
            <MembershipList servers={servers} groups={groups} />
          ))}
      </div>
    </section>
  );
}
