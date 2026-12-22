// #12 Filters for the global History page: ingredient · date range · type · Reset.
// Values are plain strings; dates are 'YYYY-MM-DD' (sent as from / to).
import { useEffect, useState } from 'react';
import Icon from '../Icon';
import { selectClass } from '../FormField';
import { listItems } from '../../api/items';
import { MAX_LIST_LIMIT } from '../../api/client';
import { MOVEMENT_LABEL, MOVEMENT_TYPES, isoDay } from '../../utils/stock';

const dateInput = 'w-[8.6rem] bg-transparent text-sm text-ink-900 outline-none [&::-webkit-calendar-picker-indicator]:opacity-50';

export default function HistoryFilters({ itemId, from, to, type, onChange }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    listItems({ limit: MAX_LIST_LIMIT, sortBy: 'name', sortOrder: 'asc' })
      .then((r) => setItems(r.rows))
      .catch(() => setItems([]));
  }, []);

  const rangeError = from && to && from > to;
  const active = itemId || from || to || type;
  const last7 = from === isoDay(6) && !to;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="h-item" className="sr-only">
          Ingredient
        </label>
        <select id="h-item" className={selectClass(false, 'w-auto min-w-52')} value={itemId} onChange={(e) => onChange({ itemId: e.target.value })}>
          <option value="">All ingredients</option>
          {items.map((it) => (
            <option key={it.id} value={it.id}>
              {it.name}
            </option>
          ))}
        </select>

        <fieldset
          className={`flex h-11 items-center gap-2 rounded-xl border bg-white px-3.5 focus-within:ring-2 focus-within:ring-brand-100 ${
            rangeError ? 'border-out-fg/60' : 'border-cream-300 focus-within:border-brand-500'
          }`}
        >
          <legend className="sr-only">Date range</legend>
          <Icon name="calendar" size={16} className="text-ink-700" />
          <label htmlFor="h-from" className="sr-only">
            From
          </label>
          <input id="h-from" type="date" className={dateInput} value={from} onChange={(e) => onChange({ from: e.target.value })} />
          <span className="text-ink-500" aria-hidden="true">
            –
          </span>
          <label htmlFor="h-to" className="sr-only">
            To
          </label>
          <input id="h-to" type="date" className={dateInput} value={to} onChange={(e) => onChange({ to: e.target.value })} />
        </fieldset>

        <button
          type="button"
          onClick={() => onChange({ from: last7 ? '' : isoDay(6), to: '' })}
          aria-pressed={last7}
          className={`h-11 rounded-xl border px-3.5 text-sm font-medium transition ${
            last7 ? 'border-brand-700 bg-brand-50 text-brand-700' : 'border-cream-300 bg-white text-ink-700 hover:bg-cream-50'
          }`}
        >
          Last 7 days
        </button>

        <label htmlFor="h-type" className="sr-only">
          Type
        </label>
        <select id="h-type" className={selectClass(false, 'w-auto min-w-32')} value={type} onChange={(e) => onChange({ type: e.target.value })}>
          <option value="">All types</option>
          {MOVEMENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {MOVEMENT_LABEL[t]}
            </option>
          ))}
        </select>

        {active && (
          <button type="button" onClick={() => onChange({ itemId: '', from: '', to: '', type: '' })} className="px-1 text-sm font-semibold text-brand-700 hover:underline">
            Reset filters
          </button>
        )}
      </div>
      {rangeError && (
        <p className="text-xs text-out-fg" role="alert">
          The start date must be on or before the end date.
        </p>
      )}
    </div>
  );
}
