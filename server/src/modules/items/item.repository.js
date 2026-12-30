// SQL for inventory_items. Returns raw rows; mapping to API objects happens in item.service.js.
// Functions that take `db` (or `client`) can run inside a transaction client.
import { query } from "../../config/db.js";

const defaultDb = { query };

const ITEM_FROM = `
  FROM inventory_items i
  JOIN categories c ON c.id = i.category_id
  JOIN units u ON u.id = i.unit_id
  LEFT JOIN suppliers s ON s.id = i.default_supplier_id AND s.deleted_at IS NULL
`;

// Stock status is derived, never stored (see PROJECT_CONTEXT §5). Filtering by
// status in SQL must use the same rule as computeStockStatus().
const STOCK_STATUS_SQL = `CASE
  WHEN i.current_stock <= 0 THEN 'OUT'
  WHEN i.current_stock <= i.reorder_level THEN 'LOW'
  ELSE 'OK'
END`;

// Whitelist: ORDER BY cannot be parameterized, so only these columns may reach the SQL.
const SORT_COLUMNS = Object.freeze({
  name: "i.name",
  currentStock: "i.current_stock",
  updatedAt: "i.updated_at",
});

// API field -> column for PUT /items/:id. Only these columns can be updated directly.
const UPDATABLE_COLUMNS = Object.freeze({
  sku: "sku",
  name: "name",
  categoryId: "category_id",
  unitId: "unit_id",
  defaultSupplierId: "default_supplier_id",
  reorderLevel: "reorder_level",
  unitCost: "unit_cost",
});

export const UPDATABLE_FIELDS = Object.freeze(Object.keys(UPDATABLE_COLUMNS));

// Escape LIKE wildcards so a search for "50%" or "a_b" matches literally.
const escapeLike = (text) => text.replace(/[\\%_]/g, "\\$&");

const ITEM_SELECT = `
  SELECT
    i.id,
    i.sku,
    i.name,
    i.category_id,
    c.name AS category_name,
    i.unit_id,
    u.code AS unit_code,
    u.name AS unit_name,
    i.default_supplier_id,
    s.name AS default_supplier_name,
    i.current_stock,
    i.reorder_level,
    i.unit_cost,
    i.created_at,
    i.updated_at
  ${ITEM_FROM}
`;

const ALERT_ITEM_SELECT = `
  SELECT
    i.id,
    i.sku,
    i.name,
    i.category_id,
    c.name AS category_name,
    i.unit_id,
    u.code AS unit_code,
    u.name AS unit_name,
    i.default_supplier_id,
    s.id AS supplier_id,
    s.name AS default_supplier_name,
    s.contact_person AS supplier_contact_person,
    s.phone AS supplier_phone,
    s.email AS supplier_email,
    i.current_stock,
    i.reorder_level,
    i.unit_cost,
    i.created_at,
    i.updated_at
  ${ITEM_FROM}
`;

/** One page of active items plus the total count for the same filters. */
export async function findItems({ search, categoryId, supplierId, statuses, sortBy, sortOrder, limit, offset }) {
  const conditions = ["i.deleted_at IS NULL"];
  const params = [];
  const addParam = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (search) {
    const p = addParam(`%${escapeLike(search)}%`);
    conditions.push(`(i.name ILIKE ${p} OR i.sku ILIKE ${p} OR c.name ILIKE ${p})`);
  }
  if (categoryId) conditions.push(`i.category_id = ${addParam(categoryId)}`);
  if (supplierId) conditions.push(`i.default_supplier_id = ${addParam(supplierId)}`);
  if (statuses.length === 1) {
    conditions.push(`${STOCK_STATUS_SQL} = ${addParam(statuses[0])}`);
  } else if (statuses.length > 1) {
    conditions.push(`${STOCK_STATUS_SQL} = ANY(${addParam(statuses)}::text[])`);
  }

  const where = `WHERE ${conditions.join(" AND ")}`;
  const column = SORT_COLUMNS[sortBy] ?? SORT_COLUMNS.name;
  const orderBy = `${column} ${sortOrder === "desc" ? "DESC" : "ASC"}, i.id ASC`;
  const n = params.length;

  const [rowsRes, countRes] = await Promise.all([
    query(
      `${ITEM_SELECT}
       ${where}
       ORDER BY ${orderBy}
       LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...params, limit, offset]
    ),
    // Same filters without LIMIT/OFFSET, so total does not depend on the requested page.
    query(`SELECT COUNT(*)::int AS total ${ITEM_FROM} ${where}`, params),
  ]);

  return { rows: rowsRes.rows, total: countRes.rows[0]?.total ?? 0 };
}

/** Active items at or below their reorder level, most urgent first. */
export async function findAlertItems({ status } = {}) {
  const conditions = ["i.deleted_at IS NULL", "i.current_stock <= i.reorder_level"];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`${STOCK_STATUS_SQL} = $${params.length}`);
  }

  const { rows } = await query(
    `${ALERT_ITEM_SELECT}
     WHERE ${conditions.join(" AND ")}
     ORDER BY
       CASE WHEN i.current_stock <= 0 THEN 0 ELSE 1 END ASC,
       i.current_stock / NULLIF(i.reorder_level, 0) ASC NULLS FIRST,
       i.current_stock ASC,
       i.name ASC,
       i.id ASC`,
    params
  );
  return rows;
}

export async function findItemById(id, db = defaultDb) {
  const { rows } = await db.query(
    `${ITEM_SELECT}
     WHERE i.id = $1 AND i.deleted_at IS NULL`,
    [id]
  );
  return rows[0];
}

export async function insertItem(client, item) {
  const { rows } = await client.query(
    `INSERT INTO inventory_items (
       category_id,
       default_supplier_id,
       unit_id,
       sku,
       name,
       current_stock,
       reorder_level,
       unit_cost
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      item.categoryId,
      item.defaultSupplierId,
      item.unitId,
      item.sku,
      item.name,
      item.initialStock,
      item.reorderLevel,
      item.unitCost,
    ]
  );
  return rows[0].id;
}

/** Ledger entry for the stock an item is created with. */
export async function insertInitialStockMovement(client, { itemId, supplierId, createdBy, quantity, unitCost }) {
  await client.query(
    `INSERT INTO stock_movements (
       item_id,
       supplier_id,
       created_by,
       movement_type,
       reason,
       quantity_delta,
       stock_before,
       stock_after,
       unit_cost_at_time
     )
     VALUES ($1, $2, $3, 'IN', 'INITIAL_STOCK', $4, 0, $4, $5)`,
    [itemId, supplierId, createdBy, quantity, unitCost]
  );
}

/** Updates the given API fields of an active item. Returns false when the item does not exist. */
export async function updateItemFields(id, changes) {
  const sets = [];
  const values = [];

  for (const [field, column] of Object.entries(UPDATABLE_COLUMNS)) {
    if (!Object.hasOwn(changes, field)) continue;
    values.push(changes[field]);
    sets.push(`${column} = $${values.length}`);
  }

  sets.push("updated_at = NOW()");
  values.push(id);

  const { rowCount } = await query(
    `UPDATE inventory_items
     SET ${sets.join(", ")}
     WHERE id = $${values.length} AND deleted_at IS NULL
     RETURNING id`,
    values
  );
  return rowCount > 0;
}

export async function softDeleteItem(id) {
  const { rows } = await query(
    `UPDATE inventory_items
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, deleted_at`,
    [id]
  );
  return rows[0];
}
