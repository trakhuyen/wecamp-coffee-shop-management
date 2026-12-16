// #14 Nice to have: top used items from GET /dashboard/usage-stats?days=7|30.
// Ranks by number of stock-out records (quantities can't be compared across units).
// Never throws: if the endpoint is missing the card shows a short message instead.
import { Link } from 'react-router-dom';
import { Card, Spinner } from '../States';

const PERIODS = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
];

export default function MostUsedCard({ data, loading, error, onRetry, days, onDaysChange }) {
  const items = data?.topItems ?? [];
  const max = Math.max(1, ...items.map((i) => i.count));
  const shortHistory = data?.historyDays != null && data.historyDays < days;

  return (
    <Card className="flex flex-col px-6 py-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Most used</h2>
          <p className="text-xs text-ink-500">
            Stock-out records, last {days} days
            {shortHistory && ` · only ${data.historyDays} day${data.historyDays === 1 ? '' : 's'} of records so far`}
          </p>
        </div>
        <div className="flex rounded-full bg-cream-100 p-0.5 text-xs font-medium" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              type="button"
              aria-pressed={days === p.days}
              onClick={() => onDaysChange(p.days)}
              className={`rounded-full px-3 py-1 transition ${days === p.days ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-900'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <p className="text-sm text-ink-500">Usage statistics are not available yet.</p>
          <button type="button" onClick={onRetry} className="mt-1 text-sm font-medium text-brand-700 hover:underline">
            Try again
          </button>
        </div>
      ) : loading && !data ? (
        <Spinner />
      ) : items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <p className="text-sm font-semibold text-ink-900">No usage recorded yet</p>
          <p className="mt-1 max-w-xs text-xs text-ink-500">Record a Stock out when an ingredient is used and the top 5 will show up here.</p>
        </div>
      ) : (
        <ol className={`mt-6 grid h-52 grid-cols-5 items-end gap-3 ${loading ? 'opacity-60' : ''}`} aria-label={`Top ${items.length} ingredients by stock-out records`}>
          {items.map((it, i) => (
            <li key={it.itemId} className="flex h-full min-w-0 flex-col items-center justify-end gap-1.5">
              <span className={`text-sm font-semibold tabular-nums ${i === 0 ? 'text-brand-700' : 'text-ink-900'}`}>{it.count}×</span>
              <div
                className={`w-full max-w-12 rounded-xl ${i === 0 ? 'bg-brand-700' : 'bg-brand-100'}`}
                style={{ height: `${Math.max(8, (it.count / max) * 100) * 0.7}%` }}
                title={`${it.name}: ${it.count} records, ${it.totalUsed} ${it.unit}`}
                aria-hidden="true"
              />
              <Link to={`/inventory/${it.itemId}`} className="w-full truncate text-center text-xs text-ink-700 hover:text-brand-700 hover:underline" title={it.name}>
                {it.name}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
