// Staff Left Chart: Active inventory item counts grouped by stock status (No VNĐ / No cost data).
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, EmptyState, ErrorState } from '../States';

const STATUS_COLOR = {
  OK: 'var(--color-ok-fg)',
  LOW: 'var(--color-low-fg)',
  OUT: 'var(--color-brand-700)',
};

function StatusSkeleton() {
  const heights = ['h-40', 'h-24', 'h-14'];
  return (
    <div
      className="mt-4 flex h-60 w-full items-end justify-around gap-6 rounded-2xl bg-cream-50 px-8 pb-8 pt-6"
      role="status"
      aria-label="Loading stock status chart"
    >
      {heights.map((h, idx) => (
        <div key={idx} className="flex flex-1 flex-col items-center gap-2">
          <div className={`w-full max-w-12 animate-pulse rounded-t-xl bg-cream-200 ${h}`} />
          <div className="h-2.5 w-16 animate-pulse rounded bg-cream-200" />
        </div>
      ))}
    </div>
  );
}

function StatusTooltip({ active, payload, totalItems }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const share = totalItems > 0 ? Math.round((row.count / totalItems) * 100) : 0;

  return (
    <div className="rounded-2xl border border-cream-200 bg-white px-3.5 py-2.5 text-xs shadow-md">
      <p className="font-semibold text-ink-900">{row.label}</p>
      <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
        {row.count} {row.count === 1 ? 'item' : 'items'}
      </p>
      {totalItems > 0 && <p className="mt-0.5 text-ink-500">{share}% of active inventory</p>}
    </div>
  );
}

export default function StockStatusChart({ data, loading, error, onRetry }) {
  const { statuses, totalItems } = useMemo(() => {
    const rows = Array.isArray(data?.statuses) ? data.statuses : [];
    const total =
      data?.totalItems != null
        ? Math.max(0, Number(data.totalItems) || 0)
        : rows.reduce((sum, s) => sum + (Number(s.count) || 0), 0);
    return { statuses: rows, totalItems: total };
  }, [data]);

  return (
    <Card className="flex min-h-[22rem] flex-col px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink-900">Stock status</h2>
        {totalItems > 0 && !error && (
          <span className="rounded-full bg-cream-100 px-3 py-1 text-xs font-medium text-ink-700 tabular-nums">
            Total: {totalItems} {totalItems === 1 ? 'item' : 'items'}
          </span>
        )}
      </div>

      {error ? (
        <div className="flex flex-1 items-center justify-center">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : loading && !data ? (
        <StatusSkeleton />
      ) : totalItems === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            icon="box"
            title="No ingredients yet"
            hint="Add ingredients in Inventory to monitor stock health status."
          />
        </div>
      ) : (
        <div className={`mt-4 flex flex-1 flex-col ${loading ? 'opacity-60 transition-opacity' : ''}`}>
          <div className="h-52 w-full" aria-label="Bar chart of inventory counts by stock status">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statuses} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-cream-200)"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--color-ink-700)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--color-cream-300)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tickFormatter={(v) => `${v}`}
                  tick={{ fill: 'var(--color-ink-500)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-cream-100)', radius: 8 }}
                  content={<StatusTooltip totalItems={totalItems} />}
                />
                <Bar dataKey="count" radius={[10, 10, 0, 0]} maxBarSize={56}>
                  {statuses.map((entry) => (
                    <Cell
                      key={entry.status}
                      fill={STATUS_COLOR[entry.status] ?? 'var(--color-brand-600)'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5" aria-label="Stock status legend">
            {statuses.map((entry) => (
              <li key={entry.status} className="flex items-center gap-1.5 text-xs text-ink-700">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: STATUS_COLOR[entry.status] ?? 'var(--color-brand-600)' }}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {entry.label}: <strong>{entry.count}</strong>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
