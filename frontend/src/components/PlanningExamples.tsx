import { useId, useState } from 'react';
import { TemplateFit } from './TemplateFit.js';
import { defaultFit } from '../utils/templateFit.js';
import { useTranslation } from 'react-i18next';
import {
  clientNames,
  compareTemplates,
  definitionCosts,
  exampleFootprint,
  exampleInventory,
  templateNames,
  templates,
  type MetaMode,
  type TemplateName,
} from '../utils/planningExamples.js';

function TemplatePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: TemplateName;
  onChange: (name: TemplateName) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className="hub-input max-w-44"
        value={value}
        onChange={(e) => onChange(e.target.value as TemplateName)}
      >
        {templateNames.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </div>
  );
}

function Footprint({ name }: { name: TemplateName }) {
  const { t, i18n } = useTranslation();
  const modeId = useId();
  const [mode, setMode] = useState<MetaMode>('standard');
  const [includePin, setIncludePin] = useState(false);
  const { direct, smart, meta, pinned, percent, ceiling, meetsTarget } = exampleFootprint(
    name,
    mode,
    includePin,
  );
  const pin = templates[name].pin;
  const savings = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(percent / 100);
  return (
    <>
      <p className="hub-sub">{t('planning.costScope')}</p>
      <div className="my-3 flex flex-wrap items-center gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor={modeId}>{t('planning.meta')}</label>
          <select
            className="hub-input w-auto"
            id={modeId}
            value={mode}
            onChange={(e) => setMode(e.target.value as MetaMode)}
          >
            <option value="standard">{t('planning.standard')}</option>
            <option value="progressive">{t('planning.progressive')}</option>
          </select>
        </div>
        {pin && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includePin}
              onChange={(e) => setIncludePin(e.target.checked)}
            />
            {t('planning.pin', { item: pin })}
          </label>
        )}
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          [t('planning.direct'), direct],
          [t('planning.smart'), smart],
          [t('planning.reduction'), savings],
        ].map(([label, value]) => (
          <div key={label} className="border-l-2 border-[var(--hub-line)] pl-3">
            <dt className="text-xs text-[var(--hub-ink-2)]">{label}</dt>
            <dd className="hub-num text-xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="hub-sub mt-3">{t('planning.breakdown', { meta, pinned })}</p>
      <p role="status" className="mt-1 text-sm">
        {t(meetsTarget ? 'planning.within' : 'planning.above', { ceiling })}
      </p>
    </>
  );
}

function Inventory({ name }: { name: TemplateName }) {
  const { t } = useTranslation();
  const filterId = useId();
  const [filter, setFilter] = useState('all');
  const { rows, entries, distinct, extraEntries } = exampleInventory(name);
  const visible = rows.filter(
    (row) =>
      filter === 'all' ||
      (filter === 'repeated' ? row.listedBy.length > 1 : row.listedBy.length === 0),
  );
  return (
    <>
      <p className="hub-sub">{t('planning.inventoryScope')}</p>
      <div className="my-3 flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor={filterId}>{t('planning.show')}</label>
        <select
          className="hub-input w-auto"
          id={filterId}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">{t('common.all')}</option>
          <option value="repeated">{t('planning.repeated')}</option>
          <option value="absent">{t('planning.absent')}</option>
        </select>
      </div>
      <p className="mb-2 text-sm">{t('planning.totals', { entries, distinct, extraEntries })}</p>
      {visible.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('planning.inventory')}</caption>
            <thead>
              <tr>
                <th scope="col" className="py-1">
                  {t('planning.definition')}
                </th>
                {clientNames.map((client) => (
                  <th scope="col" key={client} className="px-1 text-center">
                    {client}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.item} className="border-t border-[var(--hub-line-2)]">
                  <th scope="row" className="break-all py-2 pr-1 font-normal">
                    {row.item}
                  </th>
                  {clientNames.map((client) => (
                    <td key={client} className="px-1 text-center">
                      <span aria-hidden="true">{row.listedBy.includes(client) ? '✓' : '—'}</span>
                      <span className="sr-only">
                        {t(row.listedBy.includes(client) ? 'planning.listed' : 'planning.unlisted')}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p role="status" className="hub-sub">
          {t('planning.noMatches')}
        </p>
      )}
    </>
  );
}

function TemplateDiff({ name }: { name: TemplateName }) {
  const { t, i18n } = useTranslation();
  const [before, setBefore] = useState<TemplateName>('Editorial');
  const diff = compareTemplates(before, name);
  const delta = new Intl.NumberFormat(i18n.resolvedLanguage, { signDisplay: 'exceptZero' }).format(
    diff.delta,
  );
  return (
    <>
      <TemplatePicker label={t('planning.baseline')} value={before} onChange={setBefore} />
      <p role="status" className="my-3 text-sm">
        {t('planning.delta', { before, after: name, delta })}
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        {(['added', 'removed', 'retained'] as const).map((key) => (
          <div key={key}>
            <h4 className="text-sm font-semibold">
              {t('planning.' + key)} ({diff[key].length})
            </h4>
            {diff[key].length ? (
              <ul className="mt-1 divide-y divide-[var(--hub-line-2)]">
                {diff[key].map((item) => (
                  <li key={item} className="flex flex-wrap justify-between gap-x-2 py-1 text-sm">
                    <span className="break-all">{item}</span>
                    <span className="hub-num text-[var(--hub-ink-2)]">{definitionCosts[item]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hub-sub">{t('planning.none')}</p>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export function PlanningExamples() {
  const { t } = useTranslation();
  const heading = useId();
  const [name, setName] = useState<TemplateName>('Reference');
  const [selection, setSelection] = useState(defaultFit);
  const [view, setView] = useState<'footprint' | 'inventory' | 'diff' | 'fit'>('footprint');
  return (
    <details className="hub-card mb-4 p-4">
      <summary className="hub-card-title cursor-pointer">{t('planning.title')}</summary>
      <p className="hub-sub my-2">{t('planning.scope')}</p>
      {view !== 'fit' && (
        <TemplatePicker label={t('planning.template')} value={name} onChange={setName} />
      )}
      <div className="my-4 flex flex-wrap gap-2" role="group" aria-label={t('planning.title')}>
        {(['footprint', 'inventory', 'diff', 'fit'] as const).map((key) => (
          <button
            type="button"
            className={'hub-btn' + (view === key ? ' primary' : '')}
            key={key}
            aria-pressed={view === key}
            onClick={() => setView(key)}
          >
            {t('planning.' + key)}
          </button>
        ))}
      </div>
      <section aria-labelledby={heading} className="border-t border-[var(--hub-line)] pt-3">
        <h3 id={heading} className="mb-2 text-sm font-semibold">
          {t('planning.' + view)}
        </h3>
        {view === 'footprint' && <Footprint name={name} />}
        {view === 'inventory' && <Inventory name={name} />}
        {view === 'diff' && <TemplateDiff name={name} />}
        {view === 'fit' && <TemplateFit selection={selection} onChange={setSelection} />}
      </section>
    </details>
  );
}
