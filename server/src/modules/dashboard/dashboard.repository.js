// SQL for dashboard figures. Returns raw rows; mapping happens in dashboard.service.js.
import { query } from "../../config/db.js";

const TOP_USED_LIMIT = 5;

// Whole days including today; day boundaries follow the DB session time zone, as in GET /movements.
const OUT_IN_PERIOD = `
  m.movement_type = 'OUT'
  AND m.created_at >= CURRENT_DATE - ($1::int - 1)
  AND m.created_at < CURRENT_DATE + 1`;

/** Number of active items and their stock value, rounded to 2 decimals. */
export async function findStockTotals() {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS total_items,
            COALESCE(ROUND(SUM(current_stock * unit_cost), 2), 0) AS total_stock_value
     FROM inventory_items
     WHERE deleted_at IS NULL`
  );
  return rows[0];
}

/** OUT totals per day for the last `days` days, oldest first, including days without usage. */
export async function findDailyUsage(days) {
  // generate_series keeps days without usage in the result. The date is returned as text
  // because pg would turn a DATE into a JS Date and could shift it to another day.
  const { rows } = await query(
    `SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
            COALESCE(SUM(ABS(m.quantity_delta)), 0) AS total_quantity,
            COUNT(m.id)::int AS movement_count
     FROM generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, INTERVAL '1 day') AS d(day)
     LEFT JOIN stock_movements m ON DATE(m.created_at) = d.day AND ${OUT_IN_PERIOD}
     GROUP BY d.day
     ORDER BY d.day`,
    [days]
  );
  return rows;
}

/** Most used active items by OUT quantity in the last `days` days. */
export async function findTopUsedItems(days) {
  // Soft-deleted items are left out because their detail page returns 404.
  const { rows } = await query(
    `SELECT i.id AS item_id, i.name AS item_name, i.sku AS item_sku, u.code AS unit_code,
            SUM(ABS(m.quantity_delta)) AS total_used,
            COUNT(*)::int AS movement_count
     FROM stock_movements m
     JOIN inventory_items i ON i.id = m.item_id AND i.deleted_at IS NULL
     JOIN units u ON u.id = i.unit_id
     WHERE ${OUT_IN_PERIOD}
     GROUP BY i.id, u.code
     ORDER BY total_used DESC, i.name ASC, i.id ASC
     LIMIT ${TOP_USED_LIMIT}`,
    [days]
  );
  return rows;
}
