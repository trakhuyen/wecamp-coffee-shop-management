// Owner Right Chart: Monetary value (VNĐ) of OUT movements by Day (7d) | Week (8w) | Month (6m).
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, EmptyState, ErrorState } from '../States';
import { formatVnd, formatVndShort } from './StockValueByCategoryChart';

const GRANULARITIES = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

function UsageSkeleton() {
  const heights = ['h-24', 'h-36', 'h-16', 'h-40', 'h-28', 'h-32', 'h-20'];
  return (
    <div
      className="mt-4 flex h-60 w-full items-end justify-around gap-3 rounded-2xl bg-cream-50 px-5 pb-8 pt-6"
      role="status"
      aria-label="Loading usage value chart"
    >
      {heights.map((h, idx) => (
        <div key={idx} className="flex flex-1 flex-col items-center gap-2">
          <div className={`w-full max-w-8 animate-pulse rounded-t-xl bg-cream-200 ${h}`} />
          <div className="h-2.5 w-9 animate-pulse rounded bg-cream-200" />
        </div>
      ))}
    </div>
  );
}

function UsageTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-2xl border border-cream-200 bg-white px-3.5 py-2.5 text-xs shadow-md">
      <p className="font-semibold text-ink-900">{point.label}</p>
      <p className="mt-1 text-sm font-semibold text-brand-700 tabular-nums">
        {formatVnd(point.totalValue)}
      </p>
      <p className="mt-0.5 text-ink-500">
        {point.movementCount === 0
          ? 'No usage recorded'
          : `${point.movementCount} ${point.movementCount === 1 ? 'entry' : 'entries'}`}
      </p>
    </div>
  );
}

export default function UsageValueChart({
  data,
  loading,
  error,
  onRetry,
  granularity = 'day',
  onGranularityChange,
}) {
  const { buckets, totalValue, averageValue } = useMemo(() => {
    const rows = Array.isArray(data?.buckets) ? data.buckets : [];
    const total =
      data?.totalValue != null
        ? Math.max(0, Number(data.totalValue) || 0)
        : rows.reduce((sum, b) => sum + (Number(b.totalValue) || 0), 0);
    const avg =
      data?.averageValue != null
        ? Math.max(0, Number(data.averageValue) || 0)
        : rows.length
          ? total / rows.length
          : 0;
    return { buckets: rows, totalValue: total, averageValue: avg };
  }, [data]);

  const hasUsage = buckets.length > 0 && totalValue > 0;

  return (
    <Card className="flex min-h-[22rem] flex-col px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-semibold text-ink-900">Usage value</h2>
          {hasUsage && !error && (
            <span
              className="rounded-full bg-cream-100 px-3 py-1 text-xs font-medium text-ink-700 tabular-nums"
              title={formatVnd(totalValue)}
            >
              Total: {formatVnd(totalValue)}
            </span>
          )}
        </div>

        <div
          className="flex rounded-full bg-cream-100 p-0.5 text-xs font-medium"
          role="group"
          aria-label="Usage period granularity"
        >
          {GRANULARITIES.map((g) => {
            const active = granularity === g.value;
            return (
              <button
                key={g.value}
                type="button"
                aria-pressed={active}
                onClick={() => onGranularityChange?.(g.value)}
                className={`rounded-full px-3 py-1 transition ${
                  active ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-900'
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <div className="flex flex-1 items-center justify-center">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : loading && !data ? (
        <UsageSkeleton />
      ) : !hasUsage ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            icon="history"
            title="No usage value in this period"
            hint="Record a Stock out when ingredients are used and usage cost trends will appear here."
          />
        </div>
      ) : (
        <div className={`mt-4 flex flex-1 flex-col ${loading ? 'opacity-60 transition-opacity' : ''}`}>
          <div className="h-52 w-full" aria-label={`Bar chart of usage value by ${granularity} in VNĐ`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buckets} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-cream-200)"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--color-ink-700)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--color-cream-300)' }}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  domain={[0, 'auto']}
                  tickFormatter={formatVndShort}
                  tick={{ fill: 'var(--color-ink-500)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={76}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-cream-100)', radius: 8 }}
                  content={<UsageTooltip />}
                />
                {averageValue > 0 && (
                  <ReferenceLine
                    y={averageValue}
                    stroke="var(--color-low-fg)"
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                  />
                )}
                <Bar
                  dataKey="totalValue"
                  fill="var(--color-brand-700)"
                  radius={[10, 10, 0, 0]}
                  maxBarSize={38}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-ink-700">
            <span
              className="inline-block w-4 border-t-2 border-dashed"
              style={{ borderColor: 'var(--color-low-fg)' }}
              aria-hidden="true"
            />
            <span className="tabular-nums">Avg: {formatVnd(Math.round(averageValue))}</span>
          </div>
        </div>
      )}
    </Card>
  );
}
