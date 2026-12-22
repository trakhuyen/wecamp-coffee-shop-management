import { MAX_LIST_LIMIT, USE_MOCK, http, toPage } from './client';
import { mockDb } from './mock/db';
import { normalizeItem } from './items';
import { getLookups } from './masterData';

/**
 * Movement as used by the UI:
 * { id, itemId, itemName, unit, type, reason, quantityDelta, stockBefore, stockAfter,
 *   supplierId, supplierName, unitCostAtTime, note, createdAt }
 */
export function normalizeMovement(r) {
  return {
    ...r,
    type: r.movementType ?? r.type,
    itemName: r.itemName ?? r.item?.name ?? '',
    unit: r.unitCode ?? r.unit?.code ?? (typeof r.unit === 'string' ? r.unit : '') ?? '',
    supplierName: r.supplierName ?? r.supplier?.name ?? '',
    quantityDelta: Number(r.quantityDelta ?? 0),
    stockBefore: r.stockBefore == null ? null : Number(r.stockBefore),
    stockAfter: r.stockAfter == null ? null : Number(r.stockAfter),
  };
}

/** GET /api/v1/movements?itemId=&type=&from=&to=&page=&limit=  -> { rows, total, page, limit, pages } (newest first) */
export async function listMovements(params = {}) {
  const res = USE_MOCK ? await mockDb.listMovements(params) : await http('GET', '/movements', { params });
  const page = toPage(res, params);
  return { ...page, rows: page.rows.map(normalizeMovement) };
}

/** GET /api/v1/items/:id/movements  -> movement[] (newest first) */
export async function listItemMovements(itemId, params = { limit: MAX_LIST_LIMIT }) {
  const res = USE_MOCK ? await mockDb.listMovements({ ...params, itemId }) : await http('GET', `/items/${itemId}/movements`, { params });
  return toPage(res, params).rows.map(normalizeMovement);
}

/**
 * POST /api/v1/movements (#5). The real Stock IN/OUT/ADJUST form is #8; this is used by the temporary dialog.
 * input: { itemId, type, quantity, actualCounted, reason, note, supplierId, unitCost }
 * Field names sent to the API live only here, so they are easy to align with the backend.
 */
export function toMovementBody({ itemId, type, quantity, actualCounted, reason, note, supplierId, unitCost }) {
  const body = { itemId, movementType: type, reason, note: note || undefined };
  if (type === 'ADJUST') body.actualCounted = Number(actualCounted);
  else body.quantity = Number(quantity);
  if (type === 'IN') {
    if (supplierId) body.supplierId = supplierId;
    if (unitCost !== '' && unitCost != null) body.unitCost = Number(unitCost);
  }
  return body;
}

/** Returns { movement, item, stockStatus, alertTriggered }. */
export async function createMovement(input) {
  const body = toMovementBody(input);
  const [{ data }, lk] = await Promise.all([
    USE_MOCK ? mockDb.createMovement(body) : http('POST', '/movements', { body }),
    getLookups().catch(() => null),
  ]);
  const item = data?.item ? normalizeItem(data.item, lk) : null;
  const movement = normalizeMovement(data?.movement ?? data ?? {});
  const stockStatus = data?.stockStatus ?? item?.stockStatus;
  return { movement, item, stockStatus, alertTriggered: Boolean(data?.alertTriggered ?? (stockStatus && stockStatus !== 'OK')) };
}
