import { type ChangeEvent, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import type { Server } from '../types/index.js';
import {
  MAX_READINESS_REPORT_BYTES,
  parseReadinessBaseline,
  readinessDelta,
  readinessCounts,
  readinessRows,
  readinessSnapshot,
  readinessStates,
  type ReadinessState,
} from '../utils/operatorReadiness.js';

interface Props {
  servers: Server[];
  available: boolean;
  loading: boolean;
}

export function OperatorReadiness({ servers, available, loading }: Props) {
  const { t } = useTranslation();
  const title = useId();
  const [filter, setFilter] = useState<ReadinessState | 'all'>('all');
  const [baseline, setBaseline] = useState<ReturnType<typeof parseReadinessBaseline>>(null);
  const [importing, setImporting] = useState(false);
  const [invalidBaseline, setInvalidBaseline] = useState(false);
  const ready = available && !loading;
  const counts = useMemo(() => readinessCounts(servers), [servers]);
  const rows = useMemo(() => readinessRows(servers), [servers]);
  const matches = rows.filter((row) => filter === 'all' || row.state === filter);

  const comparison = baseline ? readinessDelta(servers, baseline) : null;
  const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

  const importBaseline = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !ready || importing) return;
    setImporting(true);
    setInvalidBaseline(false);
    setBaseline(null);
    try {
      const parsed =
        file.size <= MAX_READINESS_REPORT_BYTES ? parseReadinessBaseline(await file.text()) : null;
      setBaseline(parsed);
      setInvalidBaseline(parsed === null);
    } catch {
      setInvalidBaseline(true);
    } finally {
      setImporting(false);
    }
  };

  const download = () => {
    if (!ready) return;
    const snapshot = readinessSnapshot(servers, new Date());
    const blob = new Blob([JSON.stringify(snapshot, null, 2) + '\n'], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'mcphub-readiness-' + snapshot.exportedAt.slice(0, 10) + '.json';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <section aria-labelledby={title} className="hub-card mb-6 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="hub-card-title" id={title}>
            {t('operatorReadiness.title')}
          </h2>
          <p className="hub-sub">{t('operatorReadiness.scope')}</p>
        </div>
        <button className="hub-btn" disabled={!ready} onClick={download}>
          <Download size={13} />
          {t('operatorReadiness.download')}
        </button>
      </div>
      {!ready ? (
        <p className="hub-sub" role="status">
          {t(loading ? 'app.loading' : 'operatorReadiness.unavailable')}
        </p>
      ) : (
        <>
          <div className="my-3 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
            {readinessStates.map((state) => (
              <button
                key={state}
                type="button"
                className="hub-btn flex flex-col items-start justify-center text-left whitespace-normal min-h-14"
                aria-pressed={filter === state}
                onClick={() => setFilter(filter === state ? 'all' : state)}
              >
                <span className="hub-num text-lg">{counts[state]}</span>
                <span className="text-xs">{t('operatorReadiness.' + state)}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex flex-wrap items-center gap-2 text-sm">
              {t('operatorReadiness.filter')}
              <select
                className="hub-input w-auto"
                value={filter}
                onChange={(event) => setFilter(event.target.value as ReadinessState | 'all')}
              >
                <option value="all">{t('operatorReadiness.all')}</option>
                {readinessStates.map((state) => (
                  <option key={state} value={state}>
                    {t('operatorReadiness.' + state)}
                  </option>
                ))}
              </select>
            </label>
            <span role="status" className="text-xs text-[var(--hub-ink-3)]">
              {t('operatorReadiness.visible', { matched: matches.length, total: rows.length })}
            </span>
          </div>
          {matches.length === 0 ? (
            <p className="hub-sub">{t('operatorReadiness.noMatches')}</p>
          ) : (
            <ul className="mt-2 max-h-48 overflow-y-auto divide-y divide-[var(--hub-line-2)]">
              {matches.map((row) => (
                <li
                  key={row.name}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span className="hub-mono text-sm break-all">{row.name}</span>
                  <span className="hub-tag">{t('operatorReadiness.' + row.state)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="hub-sub">{t('operatorReadiness.exportNote')}</p>
          <div className="mt-4 border-t border-[var(--hub-line-2)] pt-3">
            <h3 className="text-sm font-medium">{t('operatorReadiness.compareTitle')}</h3>
            <p className="hub-sub">{t('operatorReadiness.compareNote')}</p>
            <div className="my-2 flex flex-wrap items-center gap-2">
              <label className="flex flex-wrap items-center gap-2 text-sm">
                {t('operatorReadiness.importBaseline')}
                <input
                  className="max-w-full text-xs"
                  type="file"
                  accept=".json,application/json"
                  disabled={importing}
                  onChange={importBaseline}
                />
              </label>
              {baseline && (
                <button type="button" className="hub-btn" onClick={() => setBaseline(null)}>
                  {t('operatorReadiness.clearBaseline')}
                </button>
              )}
            </div>
            {invalidBaseline && (
              <p className="hub-sub" role="alert">
                {t('operatorReadiness.invalidBaseline')}
              </p>
            )}
            {baseline && comparison && (
              <>
                <p className="hub-sub">
                  {t('operatorReadiness.baselineAt', { timestamp: baseline.exportedAt })}
                </p>
                {comparison.visibleDelta !== 0 && (
                  <p className="text-sm" role="status">
                    {t('operatorReadiness.scopeChanged', {
                      delta: signed(comparison.visibleDelta),
                    })}
                  </p>
                )}
                <div className="overflow-x-auto">
                  <table className="mt-3 w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th scope="col">{t('operatorReadiness.filter')}</th>
                        <th scope="col">{t('operatorReadiness.before')}</th>
                        <th scope="col">{t('operatorReadiness.now')}</th>
                        <th scope="col">{t('operatorReadiness.delta')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparison.rows.map((row) => (
                        <tr key={row.state} className="border-b border-[var(--hub-line-2)]">
                          <th scope="row" className="py-1 font-normal">
                            {t('operatorReadiness.' + row.state)}
                          </th>
                          <td>{row.before}</td>
                          <td>{row.now}</td>
                          <td>{signed(row.delta)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
