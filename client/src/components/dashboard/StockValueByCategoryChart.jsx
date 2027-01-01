// Owner Left Chart: Current stock value grouped by category (Bar Chart, VNĐ).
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
import { formatMoneyShort } from '../../utils/stock';

const CATEGORY_COLORS = [
  'var(--color-brand-700)',
  'var(--color-info-fg)',
  'var(--color-ok-fg)',
  'var(--color-low-fg)',
  'var(--color-brand-500)',
  '#9a5b3c',
  '#5b6d5b',
  '#7c5c78',
];

const vndFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 2,
});

export function formatVnd(value) {
  const n = Number(value) || 0;
  return `${vndFormatter.format(n)} VNĐ`;
}

export function formatVndShort(value) {
  return formatMoneyShort(value).replace('₫', 'VNĐ');
}

function BarChartSkeleton() {
  const heights = ['h-40', 'h-28', 'h-36', 'h-20', 'h-24'];
  return (
    <div
      className="mt-4 flex h-60 w-full items-end justify-around gap-4 rounded-2xl bg-cream-50 px-6 pb-8 pt-6"
      role="status"
      aria-label="Loading stock value by category chart"
    >
      {heights.map((h, idx) => (
        <div key={idx} className="flex flex-1 flex-col items-center gap-2">
          <div className={`w-full max-w-10 animate-pulse rounded-t-xl bg-cream-200 ${h}`} />
          <div className="h-2.5 w-12 animate-pulse rounded bg-cream-200" />
        </div>
      ))}
    </div>
  );
}

function CategoryTooltip({ active, payload, grandTotal }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const share = grandTotal > 0 ? Math.round((row.totalValue / grandTotal) * 100) : 0;

  return (
    <div className="rounded-2xl border border-cream-200 bg-white px-3.5 py-2.5 text-xs shadow-md">
      <p className="font-semibold text-ink-900">{row.categoryName}</p>
      <p className="mt-1 text-sm font-semibold text-brand-700 tabular-nums">
        {formatVnd(row.totalValue)}
      </p>
      <p className="mt-0.5 text-ink-500">
        {row.itemCount} {row.itemCount === 1 ? 'ingredient' : 'ingredients'}
        {grandTotal > 0 ? ` · ${share}% of total` : ''}
      </p>
    </div>
  );
}

export default function StockValueByCategoryChart({ data, loading, error, onRetry }) {
  const { chartData, grandTotal } = useMemo(() => {
    const categories = Array.isArray(data?.categories) ? data.categories : [];
    const rows = categories
      .map((c) => ({
        categoryId: c.categoryId ?? c.categoryName,
        categoryName: String(c.categoryName ?? 'Uncategorized'),
        itemCount: Math.max(0, Number(c.itemCount ?? 0) || 0),
        totalValue: Math.max(0, Number(c.totalValue ?? 0) || 0),
      }))
      .sort((a, b) => b.totalValue - a.totalValue || a.categoryName.localeCompare(b.categoryName));

    const total =
      data?.totalValue != null
        ? Math.max(0, Number(data.totalValue) || 0)
        : rows.reduce((sum, r) => sum + r.totalValue, 0);
    return { chartData: rows, grandTotal: total };
  }, [data]);

  const hasItems = chartData.length > 0;
  const hasPositiveValue = grandTotal > 0;

  return (
    <Card className="flex min-h-[22rem] flex-col px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink-900">Stock value by category</h2>
        {hasPositiveValue && !error && (
          <span
            className="rounded-full bg-cream-100 px-3 py-1 text-xs font-medium text-ink-700 tabular-nums"
            title={formatVnd(grandTotal)}
          >
            Total: {formatVnd(grandTotal)}
          </span>
        )}
      </div>

      {error ? (
        <div className="flex flex-1 items-center justify-center">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : loading && !data ? (
        <BarChartSkeleton />
      ) : !hasItems ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            icon="box"
            title="No ingredients yet"
            hint="Add ingredients in Inventory to see how your stock value is split across categories."
          />
        </div>
      ) : !hasPositiveValue ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            icon="box"
            title="No inventory value yet"
            hint="Your current stock value is 0 VNĐ. Record a Stock in to update category totals."
          />
        </div>
      ) : (
        <div className={`mt-4 flex flex-1 flex-col ${loading ? 'opacity-60 transition-opacity' : ''}`}>
          <div
            className="h-52 w-full"
            aria-label="Bar chart of current stock value by category in VNĐ"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-cream-200)"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="categoryName"
                  tick={false}
                  axisLine={{ stroke: 'var(--color-cream-300)' }}
                  tickLine={false}
                  height={8}
                />
                <YAxis
                  tickFormatter={formatVndShort}
                  tick={{ fill: 'var(--color-ink-500)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={76}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-cream-100)', radius: 8 }}
                  content={<CategoryTooltip grandTotal={grandTotal} />}
                />
                <Bar dataKey="totalValue" radius={[10, 10, 0, 0]} maxBarSize={44}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={entry.categoryId}
                      fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Category color legend">
            {chartData.map((entry, idx) => (
              <li key={entry.categoryId} className="flex items-center gap-1.5 text-xs text-ink-700">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                  aria-hidden="true"
                />
                <span>{entry.categoryName}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
