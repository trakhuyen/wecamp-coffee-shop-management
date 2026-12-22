import crypto from 'node:crypto';
import pool, { query } from '../../config/db.js';
import ApiError from '../../utils/apiError.js';
import { computeStockStatus } from '../../utils/stockStatus.js';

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
  name: 'i.name',
  currentStock: 'i.current_stock',
  updatedAt: 'i.updated_at',
});

// Escape LIKE wildcards so a search for "50%" or "a_b" matches literally.
const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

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

const UPDATABLE_COLUMNS = {
  name: 'name',
  categoryId: 'category_id',
  unitId: 'unit_id',
  defaultSupplierId: 'default_supplier_id',
  reorderLevel: 'reorder_level',
  unitCost: 'unit_cost',
};

function mapItemRow(row) {
  const currentStock = Number(row.current_stock);
  const reorderLevel = Number(row.reorder_level);
  const unitCost = Number(row.unit_cost);

  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    unitId: row.unit_id,
    unitCode: row.unit_code,
    unitName: row.unit_name,
    defaultSupplierId: row.default_supplier_id,
    defaultSupplierName: row.default_supplier_name ?? null,
    currentStock,
    reorderLevel,
    unitCost,
    stockStatus: computeStockStatus(currentStock, reorderLevel),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAlertItemRow(row) {
  const base = mapItemRow(row);

  return {
    ...base,
    unit: {
      id: row.unit_id,
      code: row.unit_code,
      name: row.unit_name,
    },
    defaultSupplier: row.supplier_id
      ? {
          id: row.supplier_id,
          name: row.default_supplier_name,
          contactPerson: row.supplier_contact_person ?? null,
          phone: row.supplier_phone ?? null,
          email: row.supplier_email ?? null,
        }
      : null,
  };
}

function normalizeOrGenerateSku(sku) {
  if (typeof sku === 'string' && sku.trim().length > 0) {
    return sku.trim().toUpperCase();
  }
  return `FB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function handlePgError(err) {
  if (err?.code === '23505') {
    throw new ApiError(409, 'DUPLICATE_SKU', 'An active item with this SKU already exists');
  }
  throw err;
}

export async function listItems({
  search,
  categoryId,
  supplierId,
  status,
  sortBy = 'name',
  sortOrder = 'asc',
  page = 1,
  limit = 20,
} = {}) {
  const conditions = ['i.deleted_at IS NULL'];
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
  if (status) {
    const statuses = status.split(',').filter(Boolean);
    if (statuses.length === 1) {
      conditions.push(`${STOCK_STATUS_SQL} = ${addParam(statuses[0])}`);
    } else if (statuses.length > 1) {
      conditions.push(`${STOCK_STATUS_SQL} = ANY(${addParam(statuses)}::text[])`);
    }
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const column = SORT_COLUMNS[sortBy] ?? SORT_COLUMNS.name;
  const orderBy = `${column} ${sortOrder === 'desc' ? 'DESC' : 'ASC'}, i.id ASC`;
  const n = params.length;

  const [rowsRes, countRes] = await Promise.all([
    query(
      `${ITEM_SELECT}
       ${where}
       ORDER BY ${orderBy}
       LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...params, limit, (page - 1) * limit]
    ),
    // Same filters without LIMIT/OFFSET, so total does not depend on the requested page.
    query(`SELECT COUNT(*)::int AS total ${ITEM_FROM} ${where}`, params),
  ]);

  const total = countRes.rows[0]?.total ?? 0;

  return {
    items: rowsRes.rows.map(mapItemRow),
    meta: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function listAlertItems({ status } = {}) {
  const conditions = [
    'i.deleted_at IS NULL',
    'i.current_stock <= i.reorder_level',
  ];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`${STOCK_STATUS_SQL} = $${params.length}`);
  }

  const { rows } = await query(
    `${ALERT_ITEM_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY
       CASE WHEN i.current_stock <= 0 THEN 0 ELSE 1 END ASC,
       i.current_stock / NULLIF(i.reorder_level, 0) ASC NULLS FIRST,
       i.current_stock ASC,
       i.name ASC,
       i.id ASC`,
    params
  );

  const items = rows.map(mapAlertItemRow);
  let lowCount = 0;
  let outCount = 0;

  for (const item of items) {
    if (item.stockStatus === 'OUT') {
      outCount += 1;
    } else if (item.stockStatus === 'LOW') {
      lowCount += 1;
    }
  }

  return {
    items,
    meta: {
      total: items.length,
      lowCount,
      outCount,
    },
  };
}

export async function getItemById(id, db = { query }) {
  const { rows } = await db.query(
    `${ITEM_SELECT}
     WHERE i.id = $1 AND i.deleted_at IS NULL`,
    [id]
  );

  if (rows.length === 0) {
    throw new ApiError(404, 'NOT_FOUND', 'Item not found');
  }

  return mapItemRow(rows[0]);
}

export async function createItem(payload) {
  const {
    name,
    sku,
    categoryId,
    unitId,
    defaultSupplierId = null,
    initialStock = 0,
    reorderLevel = 0,
    unitCost = 0,
  } = payload;

  const normalizedSku = normalizeOrGenerateSku(sku);
  const client = await pool.connect();
  let insertedId;

  try {
    await client.query('BEGIN');

    const insertItemRes = await client.query(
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
        categoryId,
        defaultSupplierId,
        unitId,
        normalizedSku,
        name.trim(),
        initialStock,
        reorderLevel,
        unitCost,
      ]
    );

    insertedId = insertItemRes.rows[0].id;

    if (initialStock > 0) {
      const ownerRes = await client.query(
        `SELECT id
         FROM users
         WHERE is_active = TRUE
         ORDER BY (role = 'OWNER') DESC, created_at ASC
         LIMIT 1`
      );

      if (ownerRes.rows.length === 0) {
        throw new ApiError(
          400,
          'DEFAULT_OWNER_NOT_FOUND',
          'No active user found to record initial stock movement'
        );
      }

      const defaultOwnerId = ownerRes.rows[0].id;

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
        [insertedId, defaultSupplierId, defaultOwnerId, initialStock, unitCost]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    handlePgError(err);
  } finally {
    client.release();
  }

  return getItemById(insertedId);
}

export async function updateItem(id, payload) {
  if (Object.hasOwn(payload, 'currentStock')) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'currentStock cannot be updated directly; use /api/v1/movements'
    );
  }

  const sets = [];
  const values = [];

  if (Object.hasOwn(payload, 'sku')) {
    const trimmedSku = typeof payload.sku === 'string' ? payload.sku.trim().toUpperCase() : '';
    if (!trimmedSku) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'sku cannot be empty');
    }
    values.push(trimmedSku);
    sets.push(`sku = $${values.length}`);
  }

  for (const [key, column] of Object.entries(UPDATABLE_COLUMNS)) {
    if (!Object.hasOwn(payload, key)) continue;
    const val = key === 'name' && typeof payload[key] === 'string' ? payload[key].trim() : payload[key];
    values.push(val);
    sets.push(`${column} = $${values.length}`);
  }

  if (sets.length === 0) {
    return getItemById(id);
  }

  sets.push('updated_at = NOW()');
  values.push(id);

  try {
    const { rowCount } = await query(
      `UPDATE inventory_items
       SET ${sets.join(', ')}
       WHERE id = $${values.length} AND deleted_at IS NULL
       RETURNING id`,
      values
    );

    if (rowCount === 0) {
      throw new ApiError(404, 'NOT_FOUND', 'Item not found');
    }
  } catch (err) {
    handlePgError(err);
  }

  return getItemById(id);
}

export async function softDeleteItem(id) {
  const { rows, rowCount } = await query(
    `UPDATE inventory_items
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, deleted_at`,
    [id]
  );

  if (rowCount === 0) {
    throw new ApiError(404, 'NOT_FOUND', 'Item not found');
  }

  return {
    id: rows[0].id,
    deletedAt: rows[0].deleted_at,
  };
}
