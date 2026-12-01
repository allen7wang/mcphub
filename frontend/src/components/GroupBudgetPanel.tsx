import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseBudget, type SelectionFootprint } from '../utils/groupBudget.js';

interface Props {
  saved?: SelectionFootprint;
  draft: SelectionFootprint;
  loading: boolean;
  onInspect: (name: string) => void;
}

export function GroupBudgetPanel({ saved, draft, loading, onInspect }: Props) {
  const { t, i18n } = useTranslation();
  const heading = useId();
  const inputId = useId();
  const [input, setInput] = useState('');
  const budget = parseBudget(input);
  const invalid = input.trim() !== '' && budget === null;
  const ready = !loading && draft.missing === 0;
  const savedReady = saved !== undefined && !loading && saved.missing === 0;
  const format = (n: number) => n.toLocaleString(i18n.resolvedLanguage);
  const estimate = (value: SelectionFootprint) => {
    if (loading || (value.missing && !value.rows.size)) return '—';
    return (value.missing ? '≥ ' : '') + format(value.total);
  };
  const delta = savedReady && ready ? draft.total - saved.total : null;
  const changeFraction = delta !== null && saved && saved.total > 0 ? delta / saved.total : null;
  const downloadReport = () => {
    // Project numeric fields explicitly: the catalog also contains member and capability names.
    const report = {
      schemaVersion: 1,
      estimatedAt: new Date().toISOString(),
      scope: 'direct-upfront-definitions',
      selection: 'editor-draft',
      tokenizer: 'cl100k_base',
      savedTokens: saved?.total ?? null,
      draftTokens: draft.total,
      changeTokens: delta,
      changePercent: changeFraction === null ? null : changeFraction * 100,
      budgetTokens: budget,
      remainingTokens: budget === null ? null : budget - draft.total,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'group-context-budget.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const largest = [...draft.rows.values()]
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, 3);

  return (
    <section aria-labelledby={heading} className="hub-card p-4 space-y-3">
      <div>
        <h3 id={heading} className="font-semibold">
          {t('budget.title')}
        </h3>
        <p className="text-xs text-[var(--hub-ink-3)]">{t('budget.scope')}</p>
      </div>
      <dl className="flex flex-wrap gap-x-7 gap-y-2 text-sm">
        {saved && (
          <div>
            <dt>{t('budget.saved')}</dt>
            <dd className="hub-num font-semibold">{estimate(saved)}</dd>
          </div>
        )}
        <div>
          <dt>{t('budget.draft')}</dt>
          <dd className="hub-num font-semibold">{estimate(draft)}</dd>
        </div>
        {saved && (
          <div>
            <dt>{t('budget.change')}</dt>
            <dd className="hub-num font-semibold">
              {delta === null ? '—' : (delta > 0 ? '+' : '') + format(delta)}
              {changeFraction !== null && (
                <small className="ml-1 font-normal">
                  (
                  {changeFraction.toLocaleString(i18n.resolvedLanguage, {
                    style: 'percent',
                    maximumFractionDigits: 1,
                    signDisplay: 'exceptZero',
                  })}
                  )
                </small>
              )}
            </dd>
          </div>
        )}
      </dl>
      {loading ? (
        <p className="text-xs" role="status">
          {t('app.loading')}
        </p>
      ) : (
        (draft.missing > 0 || (saved?.missing ?? 0) > 0) && (
          <p className="text-xs" role="status">
            {t('budget.partial')}
          </p>
        )
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs" htmlFor={inputId}>
          {t('budget.limit')}
          <input
            id={inputId}
            className="hub-input w-36"
            type="text"
            inputMode="numeric"
            placeholder={t('budget.optional')}
            value={input}
            aria-invalid={invalid}
            aria-describedby={input.trim() ? inputId + '-result' : undefined}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
            onChange={(event) => setInput(event.target.value)}
          />
        </label>
        {saved && (
          <button
            type="button"
            className="hub-btn"
            disabled={!savedReady || saved.total <= 0}
            onClick={() => setInput(String(Math.floor((saved.total * 7) / 10)))}
          >
            {t('budget.reduce30')}
          </button>
        )}
        <button
          type="button"
          className="hub-btn"
          onClick={downloadReport}
          disabled={!ready || invalid || (saved !== undefined && !savedReady)}
        >
          {t('budget.report')}
        </button>
      </div>
      <p id={inputId + '-result'} role="status" className="text-sm font-medium empty:hidden">
        {invalid
          ? t('budget.invalid')
          : budget !== null &&
            ready &&
            t(draft.total > budget ? 'budget.over' : 'budget.within', {
              tokens: format(Math.abs(draft.total - budget)),
            })}
      </p>
      {!loading && largest.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-[var(--hub-ink-3)]">{t('budget.largest')}</p>
          <div className="flex flex-wrap gap-2">
            {largest.map((row) => (
              <button
                key={row.name}
                type="button"
                className="hub-btn max-w-full"
                onClick={() => onInspect(row.name)}
                aria-label={t('budget.inspect', { name: row.name, tokens: format(row.total) })}
              >
                <span className="truncate">{row.name}</span>
                <span className="hub-num">{format(row.total)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
