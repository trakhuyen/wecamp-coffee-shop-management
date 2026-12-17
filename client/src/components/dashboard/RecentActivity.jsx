// #14 Recent activity: latest movements from /dashboard/summary. Full log is on /history.
import { Link } from 'react-router-dom';
import Icon from '../Icon';
import { Card } from '../States';
import { MOVEMENT_LABEL, formatRelativeTime, reasonLabel, signedQty } from '../../utils/stock';

const ICON = { IN: 'arrowDown', OUT: 'arrowUp', ADJUST: 'adjust' };
const TONE = { IN: 'bg-ok-bg text-ok-fg', OUT: 'bg-out-bg text-out-fg', ADJUST: 'bg-info-bg text-info-fg' };

export default function RecentActivity({ movements }) {
  return (
    <Card className="flex flex-col px-6 py-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ink-900">Recent activity</h2>
        <Link to="/history" className="text-sm font-semibold text-brand-700 hover:underline">
          View all
        </Link>
      </div>
      {movements.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-500">No stock movements recorded yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {movements.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 text-sm hover:bg-cream-50">
              <span className="w-16 shrink-0 text-xs text-ink-500 tabular-nums">{formatRelativeTime(m.createdAt)}</span>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${TONE[m.type] ?? 'bg-cream-100'}`}>
                <Icon name={ICON[m.type] ?? 'swap'} size={14} strokeWidth={2.2} />
              </span>
              <span className="min-w-0 flex-1 truncate text-ink-900">
                {MOVEMENT_LABEL[m.type]} ·{' '}
                <Link to={`/inventory/${m.itemId}`} className="font-medium hover:text-brand-700 hover:underline">
                  {m.itemName}
                </Link>{' '}
                <span className="text-ink-500">· {reasonLabel(m.reason)}</span>
              </span>
              <span className={`shrink-0 tabular-nums ${m.quantityDelta >= 0 ? 'text-ok-fg' : 'text-out-fg'}`}>{signedQty(m)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
