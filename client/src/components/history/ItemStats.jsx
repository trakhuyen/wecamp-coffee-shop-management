// Three stat cards on the Item detail page: current stock · used in the last 30 days · last restock.
// Computed from the item's movement history.
import Icon from '../Icon';
import { formatDate, formatQty, isoDay } from '../../utils/stock';

const TONE = { OK: 'bg-white shadow-[0_2px_12px_rgba(90,22,27,0.05)]', LOW: 'bg-low-bg', OUT: 'bg-out-bg' };

function StatCard({ label, icon, value, hint, tone }) {
  return (
    <div className={`rounded-3xl px-5 py-4 ${tone}`}>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium tracking-wider text-ink-700 uppercase">{label}</p>
        <Icon name={icon} size={18} className="text-ink-900" />
      </div>
      <p className="mt-2 text-3xl font-semibold text-ink-900 tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-ink-700">{hint}</p>
    </div>
  );
}

export default function ItemStats({ item, movements }) {
  const since = isoDay(29);
  const used = movements
    .filter((m) => m.type === 'OUT' && new Date(m.createdAt).toLocaleDateString('en-CA') >= since)
    .reduce((s, m) => s - m.quantityDelta, 0);
  const lastIn = movements.find((m) => m.type === 'IN');
  const status = item.stockStatus;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <StatCard
        label="Current stock"
        icon={status === 'OK' ? 'box' : 'alert'}
        value={formatQty(item.currentStock, item.unit)}
        hint={
          status === 'OUT'
            ? `Out of stock · reorder at ${formatQty(item.reorderLevel, item.unit)}`
            : status === 'LOW'
              ? `At or below reorder level (${formatQty(item.reorderLevel, item.unit)})`
              : `Reorder level ${formatQty(item.reorderLevel, item.unit)}`
        }
        tone={TONE[status] ?? TONE.OK}
      />
      <StatCard
        label="Used · last 30 days"
        icon="arrowUp"
        value={formatQty(Math.round(used * 10) / 10, item.unit)}
        hint={used ? `≈ ${formatQty(Math.round((used / 30) * 100) / 100, item.unit)} / day` : 'No stock-out records yet'}
        tone="bg-ok-bg"
      />
      <StatCard
        label="Last restock"
        icon="arrowDown"
        value={lastIn ? formatDate(lastIn.createdAt) : '—'}
        hint={lastIn ? `+${formatQty(lastIn.quantityDelta, item.unit)}${lastIn.supplierName ? ` from ${lastIn.supplierName}` : ''}` : 'No stock-in recorded yet'}
        tone="bg-info-bg"
      />
    </div>
  );
}
