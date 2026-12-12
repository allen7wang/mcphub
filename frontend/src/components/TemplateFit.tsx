import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { clientNames } from '../utils/planningExamples.js';
import { defaultFit, templateFit, type FitSelection } from '../utils/templateFit.js';

export function TemplateFit({
  selection,
  onChange,
}: {
  selection: FitSelection;
  onChange: (next: FitSelection) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const detail = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLHeadingElement>(null);
  const msg = (key: string, options?: Record<string, unknown>) => t('templateFit.' + key, options);
  const result = templateFit(selection);
  const selected = result.status === 'ready' ? result.selected : null;
  const focus = (heading: HTMLHeadingElement | null) => {
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  };
  return (
    <>
      <p className="hub-sub">{msg('note')}</p>
      <div className="my-4 flex flex-wrap items-end gap-x-6 gap-y-3 text-sm">
        <fieldset className="min-w-0">
          <legend className="mb-1 font-medium">{msg('clients')}</legend>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {clientNames.map((name) => (
              <label key={name} className="flex min-h-8 items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={selection.clients.includes(name)}
                  onChange={(e) =>
                    onChange({
                      ...selection,
                      clients: e.target.checked
                        ? [...selection.clients, name]
                        : selection.clients.filter((client) => client !== name),
                    })
                  }
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid min-w-0 gap-1">
          <label htmlFor={id + 'budget'}>{msg('budget')}</label>
          <input
            id={id + 'budget'}
            className="hub-input max-w-40 tabular-nums"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={selection.budget}
            placeholder={msg('unlimited')}
            aria-invalid={result.status === 'invalid'}
            onChange={(e) => onChange({ ...selection, budget: e.target.value })}
          />
        </div>
        <div className="grid min-w-0 gap-1">
          <label htmlFor={id + 'mode'}>{msg('basis')}</label>
          <select
            id={id + 'mode'}
            className="hub-input max-w-full"
            value={selection.mode}
            onChange={(e) =>
              onChange({ ...selection, mode: e.target.value as FitSelection['mode'] })
            }
          >
            <option value="separate">{msg('separate')}</option>
            <option value="unique">{msg('unique')}</option>
          </select>
        </div>
        <button type="button" className="hub-btn" onClick={() => onChange(defaultFit)}>
          {msg('reset')}
        </button>
      </div>
      {result.status === 'invalid' && (
        <p role="alert" className="text-sm text-[var(--hub-err)]">
          {msg('invalid')}
        </p>
      )}
      {result.status === 'empty' && (
        <p role="status" className="text-sm">
          {msg('empty')}
        </p>
      )}
      {result.status === 'ready' && selected && (
        <>
          <div
            role="status"
            className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-[var(--hub-bg-2)] px-3 py-2 text-sm tabular-nums"
          >
            <span>
              {msg('summary', {
                required: result.required,
                matching: result.matching,
                total: result.plans.length,
              })}
            </span>
            {result.shortfall !== null && result.shortfall > 0 && (
              <strong className="font-medium">
                {msg('shortfall', { amount: result.shortfall })}
              </strong>
            )}
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
            <div className="min-w-0">
              <h4 ref={list} tabIndex={-1} className="scroll-mt-16 text-sm font-semibold">
                {msg('ranking')}
              </h4>
              <p className="hub-sub">{msg('order')}</p>
              <div className="mt-2 divide-y divide-[var(--hub-line)] overflow-hidden rounded-lg border border-[var(--hub-line)]">
                {result.plans.map((plan) => {
                  const active = plan.id === selected.id;
                  return (
                    <button
                      type="button"
                      key={plan.id}
                      aria-pressed={active}
                      aria-controls={id + 'details'}
                      className={
                        'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 text-left text-sm tabular-nums ' +
                        (active
                          ? 'bg-[var(--hub-accent-soft)]'
                          : 'hover:bg-[var(--hub-surface-hover)]')
                      }
                      onClick={() => {
                        onChange({ ...selection, selected: plan.id });
                        if (window.matchMedia('(max-width: 1023px)').matches) focus(detail.current);
                      }}
                    >
                      <span className="min-w-0 break-words">
                        <span className="font-medium">{plan.id}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
                          <span>
                            {msg('coverage', { covered: plan.covered, required: result.required })}
                          </span>
                          {plan.fits && (
                            <span className="hub-status ok">
                              <span className="hub-dot" />
                              {msg('fits')}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="max-w-32 text-right">
                        <span className="block font-semibold">{plan.cost} token</span>
                        {plan.balance !== null && (
                          <span className="block break-words text-xs text-[var(--hub-ink-2)]">
                            {msg(plan.balance < 0 ? 'over' : 'remaining', {
                              amount: Math.abs(plan.balance),
                            })}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <section id={id + 'details'} aria-labelledby={id + 'heading'} className="min-w-0">
              <h4
                id={id + 'heading'}
                ref={detail}
                tabIndex={-1}
                className="scroll-mt-16 text-sm font-semibold"
              >
                {selected.id} · {selected.cost} token
              </h4>
              <p className="hub-sub">
                {msg('detail', {
                  gross: selected.gross,
                  duplicate: selected.duplicate,
                  net: selected.net,
                })}
              </p>
              <ul className="mt-2 divide-y divide-[var(--hub-line)] border-y border-[var(--hub-line)]">
                {selected.rows.map((row) => (
                  <li key={row.item} className="py-2">
                    <div className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="break-all font-medium">{row.item}</span>
                      <span
                        className={
                          'hub-status ' +
                          (row.kind === 'missing' ? 'err' : row.kind === 'extra' ? 'warn' : 'muted')
                        }
                      >
                        <span className="hub-dot" />
                        {msg(row.kind)}
                      </span>
                      <span className="ml-auto tabular-nums">{row.cost} token</span>
                    </div>
                    <p className="hub-sub break-words">
                      {row.requiredBy.length > 0 &&
                        msg('neededBy', { names: row.requiredBy.join(', ') })}
                      {row.requiredBy.length > 0 && row.sources.length > 0 && ' · '}
                      {row.sources.length > 0 && msg('sources', { names: row.sources.join(', ') })}
                    </p>
                    {row.duplicate > 0 && (
                      <p className="text-xs text-[var(--hub-ink-2)]">
                        {msg('repeat', {
                          unit: row.unit,
                          copies: row.sources.length,
                          duplicate: row.duplicate,
                        })}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="hub-btn mt-3 lg:hidden!"
                onClick={() => focus(list.current)}
              >
                {msg('back')}
              </button>
            </section>
          </div>
        </>
      )}
    </>
  );
}
