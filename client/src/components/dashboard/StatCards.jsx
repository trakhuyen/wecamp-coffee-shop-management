// #14 Four summary cards: Total items, Low stock, Out of stock, Total stock value.
import { Link } from 'react-router-dom';
import Icon from '../Icon';
import { formatMoney, formatMoneyShort } from '../../utils/stock';

export function StatCard({ label, value, hint, icon, tone, to, ariaLabel, title }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium tracking-wider text-ink-700 uppercase">{label}</p>
        <Icon name={icon} size={18} className="text-ink-900" />
      </div>
      <p className="mt-3 text-4xl font-semibold text-ink-900 tabular-nums" title={title}>
        {value}
      </p>
      <p className="mt-auto pt-3 text-xs text-ink-700">{hint}</p>
    </>
  );
  const cls = `flex min-h-36 flex-col rounded-3xl px-5 py-4 ${tone}`;
  return to ? (
    <Link to={to} aria-label={ariaLabel} className={`${cls} transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-700`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export default function SummaryCards({ summary, isOwner = false }) {
  const todayCount = Number(summary.todayMovementsCount ?? 0);

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Total items"
        value={summary.totalItems}
        hint="Active ingredients"
        icon="box"
        tone="bg-ok-bg"
        to="/inventory"
        ariaLabel={`${summary.totalItems} active ingredients`}
      />
      <StatCard
        label="Low stock"
        value={summary.lowStockCount}
        hint={summary.lowStockCount ? 'At or below reorder level' : 'Nothing below reorder level'}
        icon="alert"
        tone="bg-low-bg"
        to="/inventory?status=LOW"
        ariaLabel={`${summary.lowStockCount} low stock ingredients`}
      />
      <StatCard
        label="Out of stock"
        value={summary.outOfStockCount}
        hint={summary.outOfStockCount ? 'Restock before opening' : 'Nothing has run out'}
        icon="alert"
        tone="bg-out-bg"
        to="/inventory?status=OUT"
        ariaLabel={`${summary.outOfStockCount} out of stock ingredients`}
      />
      {isOwner ? (
        <StatCard
          label="Total stock value"
          value={formatMoneyShort(summary.totalStockValue ?? 0)}
          title={formatMoney(summary.totalStockValue ?? 0)}
          hint="Current stock × unit cost"
          icon="cup"
          tone="bg-info-bg"
        />
      ) : (
        <StatCard
          label="Today's movements"
          value={todayCount}
          hint={todayCount === 1 ? '1 action today' : `${todayCount} actions today`}
          icon="swap"
          tone="bg-info-bg"
          to="/history"
          ariaLabel={`${todayCount} stock movements today`}
        />
      )}
    </div>
  );
}
