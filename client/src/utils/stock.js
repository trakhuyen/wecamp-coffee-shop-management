// Shared stock helpers. Keep in sync with server/src/utils/stockStatus.js.

export const STATUS = { OK: 'OK', LOW: 'LOW', OUT: 'OUT' };
export const STATUS_LABEL = { OK: 'In stock', LOW: 'Low stock', OUT: 'Out of stock' };

export const MOVEMENT_TYPES = ['IN', 'OUT', 'ADJUST'];
export const MOVEMENT_LABEL = { IN: 'Stock in', OUT: 'Stock out', ADJUST: 'Adjust' };

// stock_movements.reason CHECK values (docs/PROJECT_CONTEXT.md §4) and their display labels.
export const REASON_LABEL = {
  DELIVERY: 'Delivery',
  DAILY_USAGE: 'Daily usage',
  WASTE: 'Waste',
  SPOILAGE: 'Spoilage',
  CORRECTION: 'Count correction',
  INITIAL_STOCK: 'Initial stock',
};
// Reasons a user can pick for each type (INITIAL_STOCK is set by the server when an item is created).
export const MOVEMENT_REASONS = {
  IN: ['DELIVERY'],
  OUT: ['DAILY_USAGE', 'WASTE', 'SPOILAGE'],
  ADJUST: ['CORRECTION'],
};
export const reasonLabel = (r) => REASON_LABEL[r] ?? r ?? '—';

/** OUT when nothing left, LOW when at or below the reorder level, else OK. */
export function computeStatus(currentStock, reorderLevel) {
  const stock = Number(currentStock);
  if (stock <= 0) return STATUS.OUT;
  if (stock <= Number(reorderLevel)) return STATUS.LOW;
  return STATUS.OK;
}

export function formatQty(value, unit) {
  const n = Number(value);
  const text = Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/\.?0+$/, '');
  return unit ? `${text} ${unit}` : text;
}

/** 12400000 -> "12.4M ₫", 850000 -> "850K ₫" (dashboard card). */
export function formatMoneyShort(value) {
  const n = Number(value) || 0;
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B ₫`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M ₫`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}K ₫`;
  return `${Math.round(n)} ₫`;
}

/** 180000 -> "180,000 ₫" */
export function formatMoney(value) {
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(value) || 0)} ₫`;
}

const pad = (n) => String(n).padStart(2, '0');

/** "15/12 08:30" as in the history table. */
export function formatDateTime(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "08/12/2026" */
export function formatDate(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** "08:30" for today, "Yesterday", otherwise "13/12". Used in the dashboard activity list. */
export function formatRelativeTime(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

/** Local YYYY-MM-DD, n days before today (0 = today). */
export function isoDay(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString('en-CA');
}

/** Signed change as shown in history tables: +10 L, -0.5 kg. */
export function signedQty(movement, withUnit = true) {
  const d = Number(movement.quantityDelta) || 0;
  const text = `${d >= 0 ? '+' : '-'}${formatQty(Math.abs(d))}`;
  return withUnit && movement.unit ? `${text} ${movement.unit}` : text;
}
