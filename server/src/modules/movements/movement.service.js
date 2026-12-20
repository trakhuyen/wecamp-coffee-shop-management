// Movement transaction & WAC logic
import pool from "../../config/db.js";

// History keeps movements of soft-deleted items, so inventory_items is joined
// without the deleted_at filter.
const FROM_MOVEMENTS = `
  FROM stock_movements m
  JOIN inventory_items i ON i.id = m.item_id
  JOIN units u ON u.id = i.unit_id
  LEFT JOIN suppliers s ON s.id = m.supplier_id
  LEFT JOIN users usr ON usr.id = m.created_by`;

export function toMovement(row) {
  return {
    id: row.id,
    itemId: row.item_id,
    itemName: row.item_name,
    itemSku: row.item_sku,
    unitCode: row.unit_code,
    movementType: row.movement_type,
    reason: row.reason,
    quantityDelta: row.quantity_delta,
    stockBefore: row.stock_before,
    stockAfter: row.stock_after,
    unitCostAtTime: row.unit_cost_at_time,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    note: row.note,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
  };
}

export async function listMovements({ itemId, supplierId, type, from, to, page, limit }) {
  const conditions = [];
  const params = [];
  const addParam = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (itemId) conditions.push(`m.item_id = ${addParam(itemId)}`);
  if (supplierId) conditions.push(`m.supplier_id = ${addParam(supplierId)}`);
  if (type) conditions.push(`m.movement_type = ${addParam(type)}`);
  // `from`/`to` are whole days, both inclusive; day boundaries follow the DB session time zone.
  if (from) conditions.push(`m.created_at >= ${addParam(from)}::date`);
  if (to) conditions.push(`m.created_at < ${addParam(to)}::date + 1`);

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const n = params.length;

  const [rowsResult, countResult] = await Promise.all([
    pool.query(
      `SELECT m.id, m.item_id, i.name AS item_name, i.sku AS item_sku, u.code AS unit_code,
              m.movement_type, m.reason, m.quantity_delta, m.stock_before, m.stock_after,
              m.unit_cost_at_time, m.supplier_id, s.name AS supplier_name, m.note,
              m.created_by, usr.full_name AS created_by_name, m.created_at
       ${FROM_MOVEMENTS}
       ${where}
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...params, limit, (page - 1) * limit],
    ),
    // Same filters without LIMIT/OFFSET, so total does not depend on the requested page.
    pool.query(`SELECT COUNT(*)::int AS total ${FROM_MOVEMENTS} ${where}`, params),
  ]);

  const total = countResult.rows[0].total;
  return {
    data: rowsResult.rows.map(toMovement),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
