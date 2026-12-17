// Movement log table ("Table row/Movements" in Figma). Read-only.
// Used by the global History page (#12) and the Item detail page (#7).
import { Link } from 'react-router-dom';
import { MovementBadge } from '../StatusBadge';
import { th, td } from '../inventory/ItemTable';
import { formatDateTime, formatQty, reasonLabel, signedQty } from '../../utils/stock';

export default function HistoryTable({ movements, showItem = true }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="bg-cream-50">
          <tr>
            <th className={th}>Date &amp; time</th>
            <th className={th}>Type</th>
            {showItem && <th className={th}>Ingredient</th>}
            <th className={th}>Change</th>
            <th className={th}>Stock before → after</th>
            <th className={th}>Reason</th>
            <th className={th}>Supplier / note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-cream-200">
          {movements.map((m) => (
            <tr key={m.id}>
              <td className={`${td} text-ink-500 tabular-nums`}>{formatDateTime(m.createdAt)}</td>
              <td className={td}>
                <MovementBadge type={m.type} />
              </td>
              {showItem && (
                <td className={`${td} max-w-52 truncate font-semibold text-ink-900`} title={m.itemName}>
                  <Link to={`/inventory/${m.itemId}`} className="hover:text-brand-700 hover:underline">
                    {m.itemName || 'Unknown item'}
                  </Link>
                </td>
              )}
              <td className={`${td} tabular-nums ${m.quantityDelta >= 0 ? 'text-ok-fg' : 'text-out-fg'}`}>{signedQty(m)}</td>
              <td className={`${td} text-ink-700 tabular-nums`}>
                {m.stockBefore == null ? '—' : formatQty(m.stockBefore)} → {m.stockAfter == null ? '—' : formatQty(m.stockAfter, m.unit)}
              </td>
              <td className={`${td} text-ink-700`}>{reasonLabel(m.reason)}</td>
              <td className={`${td} max-w-56 truncate text-ink-700`} title={[m.supplierName, m.note].filter(Boolean).join(' · ') || undefined}>
                {[m.supplierName, m.note].filter(Boolean).join(' · ') || '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
