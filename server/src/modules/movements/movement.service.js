// Movement transaction & WAC logic
import pool from "../../config/db.js";
import ApiError from "../../utils/apiError.js";
import { computeStockStatus } from "../../utils/stockStatus.js";
import { computeWeightedAverageCost } from "../../utils/weightedAverageCost.js";
import { getItemById } from "../items/item.service.js";
import { MAX_STOCK } from "./movement.schemas.js";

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

export async function listMovements({
  itemId,
  supplierId,
  type,
  from,
  to,
  page,
  limit,
  activeItemsOnly = false,
}) {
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

export async function listItemMovements(itemId, { page, limit }) {
  await getItemById(itemId);
  return listMovements({ itemId, page, limit });
}

const roundStock = (value) => Number(value.toFixed(3));

function resolveQuantityDelta({ movementType, quantity, actualCounted, quantityDelta }, currentStock) {
  if (movementType === "IN") return quantity;
  if (movementType === "OUT") return -quantity;
  if (actualCounted !== undefined) return roundStock(actualCounted - currentStock);
  return quantityDelta;
}

function computeStockAfter(currentStock, quantityDelta) {
  if (quantityDelta === 0) {
    throw new ApiError(
      400,
      "NO_STOCK_CHANGE",
      "Adjusted stock equals current stock; no movement recorded."
    );
  }

  const stockAfter = roundStock(currentStock + quantityDelta);
  if (stockAfter < 0) {
    throw new ApiError(
      400,
      "INSUFFICIENT_STOCK",
      "Stock out quantity exceeds current available stock."
    );
  }
  if (stockAfter > MAX_STOCK) {
    throw new ApiError(400, "VALIDATION_ERROR", `Resulting stock cannot exceed ${MAX_STOCK}`);
  }
  return stockAfter;
}

async function lockItem(client, itemId) {
  const { rows } = await client.query(
    "SELECT * FROM inventory_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
    [itemId]
  );
  if (rows.length === 0) throw new ApiError(404, "NOT_FOUND", "Item not found");
  return rows[0];
}

async function resolveSupplierId(client, { movementType, supplierId }, defaultSupplierId) {
  if (movementType !== "IN") return null;

  const candidateId = supplierId ?? defaultSupplierId;
  if (!candidateId) return null;

  const { rows } = await client.query(
    "SELECT id FROM suppliers WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
    [candidateId]
  );
  if (rows.length > 0) return rows[0].id;
  if (supplierId) throw new ApiError(404, "NOT_FOUND", "Supplier not found");
  return null;
}

async function getDefaultOwnerId(client) {
  const { rows } = await client.query(
    `SELECT id
     FROM users
     WHERE is_active = TRUE
     ORDER BY (role = 'OWNER') DESC, created_at ASC
     LIMIT 1`
  );
  if (rows.length === 0) {
    throw new ApiError(
      400,
      "DEFAULT_OWNER_NOT_FOUND",
      "No active user found to record stock movement"
    );
  }
  return rows[0].id;
}

function resolveUnitCosts({ movementType, quantity, unitCost }, item) {
  if (movementType !== "IN" || unitCost === undefined) {
    return { newUnitCost: item.unit_cost, unitCostAtTime: item.unit_cost };
  }
  const newUnitCost = computeWeightedAverageCost({
    currentStock: item.current_stock,
    currentUnitCost: item.unit_cost,
    quantityIn: quantity,
    importUnitCost: unitCost,
  });
  return { newUnitCost, unitCostAtTime: unitCost };
}

async function insertMovement(client, values) {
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
  return toMovement(rows[0]);
}

export function evaluateRestockAlert(stockAfter, reorderLevel) {
  return {
    stockStatus: computeStockStatus(stockAfter, reorderLevel),
    alertTriggered: stockAfter <= reorderLevel,
  };
}

async function resolveCreatedBy(client, userId) {
  if (!userId) return getDefaultOwnerId(client);
  const { rows } = await client.query(
    "SELECT id FROM users WHERE id = $1 AND is_active = TRUE",
    [userId]
  );
  if (rows.length === 0) {
    throw new ApiError(401, "UNAUTHORIZED", "Invalid or inactive user");
  }
  return rows[0].id;
}

export async function createMovement(input, userId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const lockedItem = await lockItem(client, input.itemId);
    const stockBefore = lockedItem.current_stock;
    const quantityDelta = resolveQuantityDelta(input, stockBefore);
    const stockAfter = computeStockAfter(stockBefore, quantityDelta);
    const supplierId = await resolveSupplierId(client, input, lockedItem.default_supplier_id);
    const createdBy = await resolveCreatedBy(client, userId);
    const { newUnitCost, unitCostAtTime } = resolveUnitCosts(input, lockedItem);

    await client.query(
      `UPDATE inventory_items
       SET current_stock = $2, unit_cost = $3, updated_at = NOW()
       WHERE id = $1`,
      [lockedItem.id, stockAfter, newUnitCost]
    );

    const movement = await insertMovement(client, {
      itemId: lockedItem.id,
      supplierId,
      createdBy,
      movementType: input.movementType,
      reason: input.reason,
      quantityDelta,
      stockBefore,
      stockAfter,
      unitCostAtTime,
      note: input.note || null,
    });
    const item = await getItemById(lockedItem.id, client);
    const { stockStatus, alertTriggered } = evaluateRestockAlert(
      stockAfter,
      lockedItem.reorder_level
    );

    await client.query("COMMIT");
    return { movement, item, stockStatus, alertTriggered };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
