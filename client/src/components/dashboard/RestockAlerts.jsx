// #14 Low-stock alerts panel: OUT first, then LOW. Each row links to the item and can open Stock in.
import { Link } from 'react-router-dom';
import Button from '../Button';
import Icon from '../Icon';
import ItemThumb from '../ItemThumb';
import { Card } from '../States';
import { formatQty } from '../../utils/stock';

const MAX_ALERTS = 5;

export default function RestockAlerts({ items, onStockIn }) {
  const shown = items.slice(0, MAX_ALERTS);
  const outCount = items.filter((i) => i.stockStatus === 'OUT').length;
  return (
    <Card id="restock-alerts" className="flex scroll-mt-6 flex-col px-6 py-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Low-stock alerts</h2>
          <p className="text-xs text-ink-500">
            {items.length ? `${outCount} out of stock · ${items.length - outCount} low` : 'Items at or below their reorder level'}
          </p>
        </div>
        {items.length > MAX_ALERTS && (
          <Link to="/inventory?status=LOW,OUT" className="text-sm font-semibold text-brand-700 hover:underline">
            View all
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-ok-bg px-4 py-4 text-ok-fg">
          <Icon name="check" size={20} />
          <div>
            <p className="text-sm font-semibold">All ingredients have enough stock</p>
            <p className="text-xs">Nothing is at or below its reorder level.</p>
          </div>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2.5">
          {shown.map((it) => {
            const out = it.stockStatus === 'OUT';
            return (
              <li key={it.id} className="flex items-center gap-3 rounded-2xl bg-cream-100 px-4 py-3">
                <Icon name="alert" size={20} className={out ? 'text-out-fg' : 'text-low-fg'} />
                <ItemThumb sku={it.sku} name={it.name} size="md" />
                <div className="min-w-0 flex-1">
                  <Link to={`/inventory/${it.id}`} className="block truncate text-sm font-semibold text-ink-900 hover:underline" title={it.name}>
                    {it.name}
                  </Link>
                  <p className="truncate text-xs text-ink-700">
                    {out ? 'Out of stock' : 'Low'} · {formatQty(it.currentStock)} / {formatQty(it.reorderLevel, it.unit)}
                  </p>
                </div>
                <Button size="sm" onClick={() => onStockIn(it)} aria-label={`Stock in ${it.name}`}>
                  Stock in
                </Button>
              </li>
            );
          })}
          {items.length > MAX_ALERTS && (
            <li className="text-center text-xs text-ink-500">+{items.length - MAX_ALERTS} more items need restocking</li>
          )}
        </ul>
      )}
    </Card>
  );
}
