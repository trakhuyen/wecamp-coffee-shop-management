// #7 Inventory table: name, SKU, category, stock (with unit), reorder level, supplier, status badge, row actions.
import { useNavigate } from 'react-router-dom';
import StatusBadge from '../StatusBadge';
import { IconButton } from '../Button';
import Icon from '../Icon';
import ItemThumb from '../ItemThumb';
import { formatQty } from '../../utils/stock';

export const th = 'px-3 py-3.5 text-left text-[11px] font-medium tracking-wider text-ink-500 uppercase whitespace-nowrap';
export const td = 'px-3 py-3.5 whitespace-nowrap';

// Click cycle on "Current stock": not sorted -> asc -> desc -> not sorted.
const NEXT = { '': 'asc', asc: 'desc', desc: '' };

export default function ItemTable({ items, stockSort = '', onSortStock, onEdit, onDelete, onStock }) {
  const navigate = useNavigate();
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="bg-cream-50">
          <tr>
            <th className={th}>Ingredient</th>
            <th className={th}>SKU</th>
            <th className={th}>Category</th>
            <th className={th} aria-sort={stockSort === 'asc' ? 'ascending' : stockSort === 'desc' ? 'descending' : 'none'}>
              <button
                type="button"
                onClick={() => onSortStock(NEXT[stockSort])}
                className={`inline-flex items-center gap-1 uppercase hover:text-brand-700 ${stockSort ? 'text-brand-700' : ''}`}
                title="Sort by current stock"
              >
                Current stock
                <Icon name={stockSort === 'asc' ? 'arrowUp' : stockSort === 'desc' ? 'arrowDown' : 'sort'} size={12} />
              </button>
            </th>
            <th className={th}>Reorder level</th>
            <th className={th}>Supplier</th>
            <th className={th}>Status</th>
            <th className={th}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-cream-200">
          {items.map((it) => (
            <tr key={it.id} onClick={() => navigate(`/inventory/${it.id}`)} className="cursor-pointer transition hover:bg-cream-50">
              <td className={`${td} max-w-48 truncate font-semibold text-ink-900`} title={it.name}>
                {/* Real link for keyboard and screen-reader users; the row click is a mouse shortcut. */}
                <span className="flex items-center gap-2.5">
                  <ItemThumb sku={it.sku} name={it.name} />
                  <a href={`/inventory/${it.id}`} onClick={(e) => e.preventDefault()} className="truncate hover:text-brand-700 focus-visible:underline">
                    {it.name}
                  </a>
                </span>
              </td>
              <td className={`${td} font-mono text-xs text-ink-500`}>{it.sku || '—'}</td>
              <td className={`${td} text-ink-500`}>{it.categoryName || '—'}</td>
              <td className={`${td} text-ink-900 tabular-nums`}>{formatQty(it.currentStock, it.unit)}</td>
              <td className={`${td} text-ink-700 tabular-nums`}>{formatQty(it.reorderLevel, it.unit)}</td>
              <td className={`${td} max-w-36 truncate text-ink-700`} title={it.supplierName || undefined}>
                {it.supplierName || '—'}
              </td>
              <td className={td}>
                <StatusBadge status={it.stockStatus} />
              </td>
              <td className={`${td} text-right`} onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-end gap-1">
                  <IconButton icon="swap" label={`Stock in / out ${it.name}`} onClick={() => onStock(it)} />
                  <IconButton icon="pencil" label={`Edit ${it.name}`} onClick={() => onEdit(it)} />
                  <IconButton icon="trash" label={`Delete ${it.name}`} onClick={() => onDelete(it)} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
