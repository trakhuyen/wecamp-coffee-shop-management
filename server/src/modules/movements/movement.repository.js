// SQL for stock_movements and the row locks a movement needs.
// Functions that take `client` must run inside withTransaction().
import { query } from "../../config/db.js";

// History keeps movements of soft-deleted items, so inventory_items is joined
// without the deleted_at filter.
const FROM_MOVEMENTS = `
  FROM stock_movements m
  JOIN inventory_items i ON i.id = m.item_id
  JOIN units u ON u.id = i.unit_id
  LEFT JOIN suppliers s ON s.id = m.supplier_id
  LEFT JOIN users usr ON usr.id = m.created_by`;

/** One page of movements, newest first, plus the total for the same filters. */
export async function findMovements({ activeItemsOnly, itemId, supplierId, type, from, to, limit, offset }) {
  const conditions = [];
  const params = [];
  const addParam = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (activeItemsOnly) conditions.push("i.deleted_at IS NULL");
  if (itemId) conditions.push(`m.item_id = ${addParam(itemId)}`);
  if (supplierId) conditions.push(`m.supplier_id = ${addParam(supplierId)}`);
  if (type) conditions.push(`m.movement_type = ${addParam(type)}`);
  // `from`/`to` are whole days, both inclusive; day boundaries follow the DB session time zone.
  if (from) conditions.push(`m.created_at >= ${addParam(from)}::date`);
  if (to) conditions.push(`m.created_at < ${addParam(to)}::date + 1`);

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const n = params.length;

  const [rowsResult, countResult] = await Promise.all([
    query(
      `SELECT m.id, m.item_id, i.name AS item_name, i.sku AS item_sku, u.code AS unit_code,
              m.movement_type, m.reason, m.quantity_delta, m.stock_before, m.stock_after,
              m.unit_cost_at_time, m.supplier_id, s.name AS supplier_name, m.note,
              m.created_by, usr.full_name AS created_by_name, m.created_at
       ${FROM_MOVEMENTS}
       ${where}
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...params, limit, offset],
    ),
    // Same filters without LIMIT/OFFSET, so total does not depend on the requested page.
    query(`SELECT COUNT(*)::int AS total ${FROM_MOVEMENTS} ${where}`, params),
  ]);

  return { rows: rowsResult.rows, total: countResult.rows[0].total };
}

/** Locks the item row until the transaction ends, so concurrent movements queue up. */
export async function lockItemForUpdate(client, itemId) {
  const { rows } = await client.query(
    "SELECT * FROM inventory_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
    [itemId]
  );
  return rows[0];
}

/** Returns the supplier id if it is active, holding a share lock so it cannot be deleted mid-transaction. */
export async function findActiveSupplierIdForShare(client, supplierId) {
  const { rows } = await client.query(
    "SELECT id FROM suppliers WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
    [supplierId]
  );
  return rows[0]?.id ?? null;
}

export async function updateItemStockAndCost(client, { itemId, currentStock, unitCost }) {
  await client.query(
    `UPDATE inventory_items
     SET current_stock = $2, unit_cost = $3, updated_at = NOW()
     WHERE id = $1`,
    [itemId, currentStock, unitCost]
  );
}

/** Inserts one ledger row and returns it joined with item, unit, supplier and user names. */
export async function insertMovement(client, values) {
  const { rows } = await client.query(
    `WITH m AS (
       INSERT INTO stock_movements (
         item_id, supplier_id, created_by, movement_type, reason, quantity_delta,
         stock_before, stock_after, unit_cost_at_time, note, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, clock_timestamp())
       RETURNING *
     )
     SELECT m.*, i.name AS item_name, i.sku AS item_sku, u.code AS unit_code,
            s.name AS supplier_name, usr.full_name AS created_by_name
     FROM m
     JOIN inventory_items i ON i.id = m.item_id
     JOIN units u ON u.id = i.unit_id
     JOIN users usr ON usr.id = m.created_by
     LEFT JOIN suppliers s ON s.id = m.supplier_id`,
    [
      values.itemId,
      values.supplierId,
      values.createdBy,
      values.movementType,
      values.reason,
      values.quantityDelta,
      values.stockBefore,
      values.stockAfter,
      values.unitCostAtTime,
      values.note,
    ]
  );
  return rows[0];
}
