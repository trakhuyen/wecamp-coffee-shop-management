// Staff Right Chart: Horizontal Bar Chart of items needing restock in their native units (No VNĐ / No cost data).
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, EmptyState, ErrorState } from '../States';
import { formatQty } from '../../utils/stock';

function truncateName(name, max = 16) {
  const text = String(name ?? '');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function RestockSkeleton() {
  const widths = ['w-1/4', 'w-2/5', 'w-3/5', 'w-1/2', 'w-3/4'];
  return (
    <div
      className="mt-4 flex h-60 w-full flex-col justify-around gap-3 rounded-2xl bg-cream-50 p-5"
      role="status"
      aria-label="Loading need restock chart"
    >
      {widths.map((w, idx) => (
        <div key={idx} className="flex items-center gap-3">
          <div className="h-3 w-24 shrink-0 animate-pulse rounded bg-cream-200" />
          <div className="h-5 flex-1 rounded-full bg-cream-100">
            <div className={`h-5 animate-pulse rounded-full bg-cream-200 ${w}`} />
          </div>
        </div>
      ))}
    </div>
  );
}

function RestockTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;

  return (
    <div className="rounded-2xl border border-cream-200 bg-white px-3.5 py-2.5 text-xs shadow-md">
      <p className="font-semibold text-ink-900">{item.name}</p>
      <p className="mt-1 text-sm font-semibold text-ink-900 tabular-nums">
        {formatQty(item.currentStock, item.unitCode)} remaining
      </p>
      <p className="mt-0.5 text-ink-500 tabular-nums">
        Reorder threshold: {formatQty(item.reorderLevel, item.unitCode)} ({item.stockRatioPercent}%)
      </p>
    </div>
  );
}

export default function NeedRestockChart({ data, loading, error, onRetry }) {
  const chartItems = useMemo(() => {
    const rows = Array.isArray(data?.items) ? data.items : [];
    return rows.map((it) => {
      const ratio = Math.min(100, Math.max(0, Number(it.stockRatioPercent ?? 0) || 0));
      return {
        ...it,
        shortName: truncateName(it.name, 16),
        // Give 0-stock OUT items a small visible burgundy cap inside the 100% threshold track.
        barValue: it.stockStatus === 'OUT' ? 4 : Math.max(6, ratio),
        remainingLabel: `${formatQty(it.currentStock, it.unitCode)} / ${formatQty(it.reorderLevel, it.unitCode)}`,
      };
    });
  }, [data]);

  return (
    <Card className="flex min-h-[22rem] flex-col px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink-900">Need restock</h2>
        {chartItems.length > 0 && !error && (
          <span className="rounded-full bg-cream-100 px-3 py-1 text-xs font-medium text-ink-700 tabular-nums">
            {chartItems.length} {chartItems.length === 1 ? 'item' : 'items'} at/below threshold
          </span>
        )}
      </div>

      {error ? (
        <div className="flex flex-1 items-center justify-center">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : loading && !data ? (
        <RestockSkeleton />
      ) : chartItems.length === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            icon="check"
            title="All stock levels healthy"
            hint="Every active ingredient is currently above its reorder threshold."
          />
        </div>
      ) : (
        <div className={`mt-4 flex flex-1 flex-col ${loading ? 'opacity-60 transition-opacity' : ''}`}>
          <div
            className="h-56 w-full"
            aria-label="Horizontal bar chart of ingredients needing restock in native units"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartItems}
                layout="vertical"
                margin={{ top: 4, right: 92, left: 4, bottom: 4 }}
              >
                <XAxis type="number" domain={[0, 100]} hide />
                <YAxis
                  type="category"
                  dataKey="shortName"
                  width={112}
                  tick={{ fill: 'var(--color-ink-900)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-cream-100)', radius: 8 }}
                  content={<RestockTooltip />}
                />
                <Bar
                  dataKey="barValue"
                  barSize={18}
                  radius={[8, 8, 8, 8]}
                  background={{ fill: 'var(--color-cream-100)', radius: 8 }}
                >
                  {chartItems.map((entry) => (
                    <Cell
                      key={entry.itemId}
                      fill={
                        entry.stockStatus === 'OUT'
                          ? 'var(--color-brand-700)'
                          : 'var(--color-low-fg)'
                      }
                    />
                  ))}
                  <LabelList
                    dataKey="remainingLabel"
                    position="right"
                    style={{ fill: 'var(--color-ink-700)', fontSize: 11, fontWeight: 500 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-700">
            <span className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: 'var(--color-brand-700)' }}
                aria-hidden="true"
              />
              Out of Stock
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: 'var(--color-low-fg)' }}
                aria-hidden="true"
              />
              Low Stock (remaining / threshold)
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}
