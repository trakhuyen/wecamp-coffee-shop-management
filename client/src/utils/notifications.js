// Notifications are worked out from the stock history, so nothing extra is stored on the server.
import { STATUS, computeStatus, formatQty } from './stock';

/** How far back the list goes. Ingredients that still need restocking are always listed. */
export const NOTIFICATION_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

const MESSAGE = {
  OUT: () => 'is out of stock',
  LOW: (stock, item) => `is low on stock: ${formatQty(stock, item.unit)} left, reorder at ${formatQty(item.reorderLevel, item.unit)}`,
  OK: (stock, item) => `is back in stock: ${formatQty(stock, item.unit)}`,
};
const build = (id, item, status, stock, createdAt) => ({
  id, itemId: item.id, itemName: item.name, status, message: MESSAGE[status](stock, item), createdAt,
});

/**
 * One entry each time a movement moved an ingredient to another status (OK / LOW / OUT), newest first.
 * items: active items; movements: newest first.
 */
export function buildNotifications(items, movements) {
  const byId = new Map(items.map((it) => [it.id, it]));
  const latest = new Map(); // itemId -> status of its newest entry
  const list = [];

  movements.forEach((m) => {
    const item = byId.get(m.itemId);
    if (!item || m.stockBefore == null || m.stockAfter == null) return;
    const after = computeStatus(m.stockAfter, item.reorderLevel);
    const isNewItem = m.reason === 'INITIAL_STOCK' && after === STATUS.OK;
    if (isNewItem || after === computeStatus(m.stockBefore, item.reorderLevel)) return;
    if (!latest.has(item.id)) latest.set(item.id, after);
    list.push(build(m.id, item, after, m.stockAfter, m.createdAt));
  });

  // Still LOW or OUT, but since before the loaded history (or because the reorder level was raised).
  items.forEach((item) => {
    if (item.stockStatus === STATUS.OK || latest.get(item.id) === item.stockStatus) return;
    list.push(build(`${item.id}:${item.stockStatus}`, item, item.stockStatus, item.currentStock, item.updatedAt));
  });

  return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export const isRecent = (n) => Date.now() - new Date(n.createdAt) < DAY;

/** "Just now", "19 min ago", "4 hr ago", "2 days ago" */
export function timeAgo(iso) {
  const minutes = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
