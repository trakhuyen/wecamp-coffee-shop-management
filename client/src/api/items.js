import { USE_MOCK, http, toPage } from './client';
import { getLookups } from './masterData';
import { mockDb } from './mock/db';
import { computeStatus } from '../utils/stock';

/**
 * Item as used by the UI. Fills display names from master data when the API only returns ids.
 * { id, sku, name, categoryId, categoryName, unitId, unit, defaultSupplierId, supplierName,
 *   currentStock, reorderLevel, unitCost, stockStatus }
 */
export function normalizeItem(r, lk) {
  if (!r) return r;
  const unit = r.unitCode ?? r.unit?.code ?? (typeof r.unit === 'string' ? r.unit : undefined) ?? lk?.unit[r.unitId]?.code ?? '';
  const currentStock = Number(r.currentStock ?? 0);
  const reorderLevel = Number(r.reorderLevel ?? 0);
  return {
    ...r,
    categoryName: r.categoryName ?? r.category?.name ?? lk?.category[r.categoryId]?.name ?? '',
    unit,
    supplierName: r.supplierName ?? r.defaultSupplierName ?? r.defaultSupplier?.name ?? lk?.supplier[r.defaultSupplierId]?.name ?? '',
    currentStock,
    reorderLevel,
    unitCost: Number(r.unitCost ?? 0),
    stockStatus: r.stockStatus ?? r.status ?? computeStatus(currentStock, reorderLevel),
  };
}

const lookups = () => getLookups().catch(() => null); // names are a nice-to-have: never fail a page for them

/**
 * GET /api/v1/items?search=&categoryId=&status=&sortBy=&sortOrder=&page=&limit=
 * `search` should match item name, SKU or category name (backend: ILIKE on i.name, i.sku, c.name).
 * Returns { rows, total, page, limit, pages }.
 */
export async function listItems(params = {}) {
  const [res, lk] = await Promise.all([USE_MOCK ? mockDb.listItems(params) : http('GET', '/items', { params }), lookups()]);
  const page = toPage(res, params);
  return { ...page, rows: page.rows.map((r) => normalizeItem(r, lk)) };
}

// GET /api/v1/items/:id  (404 NOT_FOUND when missing or soft-deleted)
export async function getItem(id) {
  const [res, lk] = await Promise.all([USE_MOCK ? mockDb.getItem(id) : http('GET', `/items/${id}`), lookups()]);
  return normalizeItem(res.data, lk);
}

// POST /api/v1/items  body: { name, sku?, categoryId, unitId, initialStock, reorderLevel, unitCost, defaultSupplierId? }
export async function createItem(body) {
  const [res, lk] = await Promise.all([USE_MOCK ? mockDb.createItem(body) : http('POST', '/items', { body }), lookups()]);
  return normalizeItem(res.data, lk);
}

// PUT /api/v1/items/:id  (metadata only; stock changes go through /movements)
export async function updateItem(id, body) {
  const [res, lk] = await Promise.all([USE_MOCK ? mockDb.updateItem(id, body) : http('PUT', `/items/${id}`, { body }), lookups()]);
  return normalizeItem(res.data, lk);
}

// DELETE /api/v1/items/:id  (soft delete: hidden from lists, history kept)
export const deleteItem = (id) => (USE_MOCK ? mockDb.deleteItem(id) : http('DELETE', `/items/${id}`));
