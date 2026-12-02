import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { Group, Server } from '../types/index.js';
import {
  groupConnections,
  filterGroupConnections,
  type ConnectionFilter,
} from '../utils/groupConnections.js';
import { StatusDot, type DotKind } from './ui/StatusDot.js';

const labels = {
  all: 'groupConnections.all',
  disconnected: 'groupConnections.disconnected',
  oauth_required: 'status.oauthRequired',
  connecting: 'status.connecting',
  disabled: 'pages.dashboard.disabledServers',
  connected: 'status.online',
  unknown: 'groupConnections.unknown',
  empty: 'groupConnections.empty',
} satisfies Record<ConnectionFilter, string>;

const tones = {
  connected: 'ok',
  connecting: 'warn',
  disconnected: 'muted',
  oauth_required: 'warn',
  disabled: 'muted',
  unknown: 'muted',
} satisfies Record<Exclude<ConnectionFilter, 'all' | 'empty'>, DotKind>;

interface Props {
  groups: Group[];
  servers: Server[];
  loading: boolean;
  available: boolean;
}

export function GroupConnections({ groups, servers, loading, available }: Props) {
  const { t } = useTranslation();
  const title = useId();
  const [filter, setFilter] = useState<ConnectionFilter>('all');
  const rows = useMemo(
    () => (available ? groupConnections(groups, servers) : []),
    [available, groups, servers],
  );
  const matches = filterGroupConnections(rows, filter);

  return (
    <section aria-labelledby={title} className="hub-card mb-6 p-4">
      <h2 className="hub-card-title" id={title}>
        {t('groupConnections.title')}
      </h2>
      {loading || !available || rows.length === 0 ? (
        <p role="status" className="hub-sub">
          {t(
            loading
              ? 'app.loading'
              : available
                ? 'groupConnections.noGroups'
                : 'membership.unavailable',
          )}
        </p>
      ) : (
        <>
          <p className="hub-sub">{t('groupConnections.scope')}</p>
          <div className="my-3 flex flex-wrap items-center gap-3">
            <label className="flex flex-wrap items-center gap-2 text-sm">
              {t('groupConnections.filter')}
              <select
                className="hub-input w-auto"
                value={filter}
                onChange={(event) => setFilter(event.target.value as ConnectionFilter)}
              >
                {(Object.keys(labels) as ConnectionFilter[]).map((key) => (
                  <option key={key} value={key}>
                    {t(labels[key])}
                  </option>
                ))}
              </select>
            </label>
            <span role="status" className="text-xs text-[var(--hub-ink-3)]">
              {t('groups.searchResultsCount', { matched: matches.length, total: rows.length })}
            </span>
          </div>
          {matches.length === 0 ? (
            <p className="text-sm">{t('groupConnections.noMatches')}</p>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--hub-line-2)]">
              {matches.map((group) =>
                group.members.length === 0 ? (
                  <div
                    key={group.id}
                    className="flex items-center justify-between gap-2 py-2 pl-5 text-sm"
                  >
                    <span title={group.id} className="min-w-0 break-words font-medium">
                      {group.name}
                    </span>
                    <span className="text-xs text-[var(--hub-ink-3)]">{t(labels.empty)}</span>
                  </div>
                ) : (
                  <details key={group.id} className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-2 text-sm">
                      <ChevronRight
                        size={14}
                        aria-hidden="true"
                        className="shrink-0 group-open:rotate-90"
                      />
                      <span title={group.id} className="min-w-0 flex-1 break-words font-medium">
                        {group.name}
                      </span>
                      <span className="text-xs text-[var(--hub-ink-3)]">
                        {t('groupConnections.connected', {
                          connected: group.connected,
                          total: group.members.length,
                        })}
                      </span>
                    </summary>
                    <ul className="space-y-1 pb-3 pl-5">
                      {group.members.map((member) => (
                        <li
                          key={member.name}
                          className="flex items-start justify-between gap-3 text-sm"
                        >
                          <span className="min-w-0 break-words">{member.name}</span>
                          <StatusDot
                            kind={tones[member.state]}
                            label={t(labels[member.state])}
                            className="shrink-0"
                          />
                        </li>
                      ))}
                    </ul>
                  </details>
                ),
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
