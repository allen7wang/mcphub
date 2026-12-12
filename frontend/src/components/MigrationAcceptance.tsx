import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Group, Server } from '../types/index.js';
import {
  migrationScope,
  startMigrationPlan,
  migrationPlanCurrent,
  migrationAcceptanceReport,
  activeMigrationReview,
  markMigrationReview,
  reviewStatuses,
  type MigrationPlan,
  type ReviewStatus,
} from '../utils/migrationAcceptance.js';
import { readinessState, readinessStates } from '../utils/operatorReadiness.js';

interface Props {
  groups: Group[];
  servers: Server[];
  available: boolean;
  loading: boolean;
}

export function MigrationAcceptance({ groups, servers, available, loading }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const msg = (key: string, options?: Record<string, unknown>) =>
    t('migrationAcceptance.' + key, options);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [plan, setPlan] = useState<MigrationPlan | null>(null);
  const [rollback, setRollback] = useState(false);
  const [reviewedSignature, setReviewedSignature] = useState<string | null>(null);
  const [scopeLost, setScopeLost] = useState(false);
  const ready = available && !loading;
  const scope =
    groupId === null ? { kind: 'all' as const } : { kind: 'group' as const, id: groupId };
  const candidates = ready ? migrationScope(servers, groups, scope) : null;
  const current = ready && plan ? migrationPlanCurrent(plan, servers, groups) : null;
  const currentStates = useMemo(
    () => new Map((current ?? []).map((server) => [server.name, readinessState(server)])),
    [current],
  );
  const signature = current
    ? JSON.stringify([...currentStates].sort(([a], [b]) => a.localeCompare(b)))
    : null;
  const reviewed = signature !== null && reviewedSignature === signature;
  useEffect(() => {
    if (ready && plan && !current) setScopeLost(true);
  }, [ready, plan, current]);
  useEffect(() => {
    if (!ready || !current || !plan || scopeLost) return;
    if (reviewedSignature !== null && !reviewed) setReviewedSignature(null);
    const obsolete = plan.selected.filter(
      (row) => row.review !== 'unreviewed' && row.reviewedState !== currentStates.get(row.name),
    );
    if (obsolete.length)
      setPlan((previous) =>
        previous
          ? {
              ...previous,
              selected: previous.selected.map((row) =>
                obsolete.some((item) => item.name === row.name)
                  ? { ...row, review: 'unreviewed', reviewedState: undefined }
                  : row,
              ),
            }
          : previous,
      );
  }, [ready, current, plan, scopeLost, reviewedSignature, reviewed, currentStates]);
  const active = plan !== null && current !== null && !scopeLost;
  const report = active
    ? migrationAcceptanceReport(plan, servers, groups, rollback, reviewed, new Date())
    : null;
  const select = (name: string, checked: boolean) =>
    setSelected((names) =>
      checked ? [...new Set([...names, name])] : names.filter((item) => item !== name),
    );
  const reset = () => {
    setPlan(null);
    setSelected([]);
    setGroupId(null);
    setRollback(false);
    setReviewedSignature(null);
    setScopeLost(false);
  };
  const download = () => {
    if (!ready || !plan || scopeLost) return;
    const safe = migrationAcceptanceReport(plan, servers, groups, rollback, reviewed, new Date());
    if (!safe) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(safe, null, 2) + '\n'], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mcphub-migration-acceptance.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  return (
    <section aria-labelledby={id} className="hub-card mb-6 p-4">
      <h2 id={id} className="hub-card-title">
        {msg('title')}
      </h2>
      <p className="hub-sub">{msg('note')}</p>
      {!ready ? (
        <p role="status" className="hub-sub">
          {msg('unavailable')}
        </p>
      ) : !plan ? (
        <>
          <h3 className="my-3 text-sm font-medium">{msg('prepare')}</h3>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            {msg('scope')}{' '}
            <select
              className="hub-input w-auto"
              value={groupId === null ? 'all' : 'group:' + groupId}
              onChange={(event) => {
                setGroupId(event.target.value === 'all' ? null : event.target.value.slice(6));
                setSelected([]);
                setRollback(false);
              }}
            >
              <option value="all">{t('operatorReadiness.all')}</option>
              {groups.map((group) => (
                <option key={group.id} value={'group:' + group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="hub-btn my-2"
            disabled={!candidates?.length}
            onClick={() => setSelected(candidates?.map(({ name }) => name) ?? [])}
          >
            {msg('selectAll')}
          </button>
          <button type="button" className="hub-btn my-2 ml-2" onClick={() => setSelected([])}>
            {msg('clearSelection')}
          </button>
          <p className="hub-sub">{msg('selected', { count: selected.length })}</p>
          <div className="max-h-48 overflow-y-auto">
            {candidates?.map((server) => (
              <label key={server.name} className="flex items-center gap-2 py-1 text-sm break-all">
                <input
                  type="checkbox"
                  checked={selected.includes(server.name)}
                  onChange={(event) => select(server.name, event.target.checked)}
                />
                <span>{server.name}</span>
                <span className="hub-tag">{t('operatorReadiness.' + readinessState(server))}</span>
              </label>
            ))}
            {!candidates?.length && <p className="hub-sub">{msg('none')}</p>}
          </div>
          <label className="flex gap-2 items-start text-sm my-3">
            <input
              type="checkbox"
              checked={rollback}
              onChange={(event) => setRollback(event.target.checked)}
            />
            {msg('rollback')}
          </label>
          <button
            type="button"
            className="hub-btn"
            disabled={
              !rollback ||
              !selected.length ||
              !candidates ||
              selected.some((name) => !candidates.some((server) => server.name === name))
            }
            onClick={() => {
              if (rollback && ready)
                setPlan(startMigrationPlan(servers, groups, scope, selected, new Date()));
            }}
          >
            {msg('start')}
          </button>
        </>
      ) : !active ? (
        <p role="alert" className="hub-sub">
          {msg('scopeChanged')}
        </p>
      ) : (
        report && (
          <>
            <h3 className="my-3 text-sm font-medium">{msg('observe')}</h3>
            <p className="hub-sub">{msg('baseline', { time: plan.startedAt })}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th scope="col">{msg('state')}</th>
                    <th scope="col">{t('operatorReadiness.before')}</th>
                    <th scope="col">{t('operatorReadiness.now')}</th>
                  </tr>
                </thead>
                <tbody>
                  {readinessStates.map((state) => (
                    <tr key={state}>
                      <th scope="row" className="font-normal">
                        {t('operatorReadiness.' + state)}
                      </th>
                      <td>{report.before[state]}</td>
                      <td>{report.now[state]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <label className="my-3 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(event) => setReviewedSignature(event.target.checked ? signature : null)}
              />
              {msg('observed')}
            </label>
            <h3 className="my-3 text-sm font-medium">{msg('manual')}</h3>
            <p className="hub-sub">{msg('manualNote')}</p>
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--hub-line-2)]">
              {plan.selected.map((row) => (
                <div
                  key={row.name}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                >
                  <span className="break-all">{row.name}</span>
                  <span>
                    {t('operatorReadiness.' + row.before)} →{' '}
                    {t('operatorReadiness.' + currentStates.get(row.name))}
                  </span>
                  <label className="flex items-center gap-2">
                    <span>{msg('manualStatus')}</span>
                    <select
                      aria-label={msg('manualStatus') + ': ' + row.name}
                      className="hub-input w-auto"
                      value={activeMigrationReview(row, currentStates.get(row.name)!)}
                      onChange={(event) =>
                        setPlan((previous) =>
                          previous
                            ? markMigrationReview(
                                previous,
                                row.name,
                                event.target.value as ReviewStatus,
                                currentStates.get(row.name)!,
                              )
                            : previous,
                        )
                      }
                    >
                      {reviewStatuses.map((status) => (
                        <option value={status} key={status}>
                          {msg(status)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ))}
            </div>
            <p role="status" className="hub-sub my-3">
              {msg(
                report.checklistComplete
                  ? report.manualBlockersPresent
                    ? 'withBlockers'
                    : 'handoff'
                  : 'draft',
              )}
            </p>
            <button type="button" className="hub-btn" onClick={download}>
              {msg('download')}
            </button>
          </>
        )
      )}
      {plan && (
        <button type="button" className="hub-btn mt-3 ml-2" onClick={reset}>
          {msg('reset')}
        </button>
      )}
    </section>
  );
}
