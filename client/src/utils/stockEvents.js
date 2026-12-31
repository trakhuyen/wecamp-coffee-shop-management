export const STOCK_CHANGED = 'freshbrew:stock-changed';
/** Call after any mutation so the notifications and the dashboard refresh. */
export const notifyStockChanged = () => window.dispatchEvent(new Event(STOCK_CHANGED));
