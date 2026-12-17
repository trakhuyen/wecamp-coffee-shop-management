// Item business logic & SQL queries
import pool from "../../config/db.js";

// Stock status is derived, never stored (see PROJECT_CONTEXT §5), so filtering
// by status must use the same expression as computeStockStatus().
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

const FROM_ITEMS = `
  FROM inventory_items i
  JOIN categories c ON c.id = i.category_id
  JOIN units u ON u.id = i.unit_id
  LEFT JOIN suppliers s ON s.id = i.default_supplier_id`;

// Escape LIKE wildcards so a search for "50%" or "a_b" matches literally.
const escapeLike = (text) => text.replace(/[\\%_]/g, "\\$&");

export function toItem(row) {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    unitId: row.unit_id,
    unitCode: row.unit_code,
    defaultSupplierId: row.default_supplier_id,
    supplierName: row.supplier_name,
    currentStock: row.current_stock,
    reorderLevel: row.reorder_level,
    unitCost: row.unit_cost,
    stockStatus: row.stock_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listItems({ search, categoryId, supplierId, status, sortBy, sortOrder, page, limit }) {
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
  if (status) conditions.push(`${STOCK_STATUS_SQL} = ${addParam(status)}`);

  const where = `WHERE ${conditions.join(" AND ")}`;
  const orderBy = `${SORT_COLUMNS[sortBy]} ${sortOrder === "desc" ? "DESC" : "ASC"}, i.id ASC`;
  const n = params.length;

  const [rowsResult, countResult] = await Promise.all([
    pool.query(
      `SELECT i.id, i.sku, i.name, i.category_id, c.name AS category_name,
              i.unit_id, u.code AS unit_code, i.default_supplier_id, s.name AS supplier_name,
              i.current_stock, i.reorder_level, i.unit_cost,
              ${STOCK_STATUS_SQL} AS stock_status, i.created_at, i.updated_at
       ${FROM_ITEMS}
       ${where}
       ORDER BY ${orderBy}
       LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...params, limit, (page - 1) * limit],
    ),
    // Same filters without LIMIT/OFFSET, so total does not depend on the requested page.
    pool.query(`SELECT COUNT(*)::int AS total ${FROM_ITEMS} ${where}`, params),
  ]);

  const total = countResult.rows[0].total;
  return {
    data: rowsResult.rows.map(toItem),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
