// SQL for dashboard figures. Returns raw rows; mapping happens in dashboard.service.js.
import { query } from "../config/db.js";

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

/** Number of stock movements recorded today for active items. */
export async function findTodayMovementsCount() {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS today_movements_count
     FROM stock_movements m
     JOIN inventory_items i ON i.id = m.item_id AND i.deleted_at IS NULL
     WHERE m.created_at >= CURRENT_DATE
       AND m.created_at < CURRENT_DATE + 1`
  );
  return rows[0]?.today_movements_count ?? 0;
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

const RESTOCK_ITEMS_LIMIT = 7;

const USAGE_BUCKET_CONFIG = Object.freeze({
  day: {
    cte: `SELECT (CURRENT_DATE - n)::date AS bucket_start,
                 (CURRENT_DATE - n + 1)::date AS bucket_end
          FROM generate_series(6, 0, -1) AS n`,
    labelSql: "to_char(b.bucket_start, 'DD/MM')",
  },
  week: {
    cte: `SELECT (date_trunc('week', CURRENT_DATE)::date - n * 7) AS bucket_start,
                 (date_trunc('week', CURRENT_DATE)::date - n * 7 + 7) AS bucket_end
          FROM generate_series(7, 0, -1) AS n`,
    labelSql: "'W' || to_char(b.bucket_start, 'IW')",
  },
  month: {
    cte: `SELECT (date_trunc('month', CURRENT_DATE) - (n || ' months')::interval)::date AS bucket_start,
                 (date_trunc('month', CURRENT_DATE) - ((n - 1) || ' months')::interval)::date AS bucket_end
          FROM generate_series(5, 0, -1) AS n`,
    labelSql: "to_char(b.bucket_start, 'MM/YYYY')",
  },
});

/** Current stock value grouped by category for active items (Owner only). */
export async function findStockValueByCategory() {
  const { rows } = await query(
    `SELECT c.id AS category_id,
            c.name AS category_name,
            COUNT(i.id)::int AS item_count,
            COALESCE(ROUND(SUM(i.current_stock * i.unit_cost), 2), 0) AS total_value
     FROM inventory_items i
     JOIN categories c ON c.id = i.category_id
     WHERE i.deleted_at IS NULL
     GROUP BY c.id, c.name
     ORDER BY total_value DESC, c.name ASC`
  );
  return rows;
}

/** Zero-filled OUT monetary value buckets for `day` (7d), `week` (8w), or `month` (6m) (Owner only). */
export async function findUsageValueByGranularity(granularity = "day") {
  const cfg = USAGE_BUCKET_CONFIG[granularity] ?? USAGE_BUCKET_CONFIG.day;
  const { rows } = await query(
    `WITH buckets AS (${cfg.cte})
     SELECT to_char(b.bucket_start, 'YYYY-MM-DD') AS period_start,
            ${cfg.labelSql} AS label,
            COALESCE(
              ROUND(SUM(ABS(m.quantity_delta) * COALESCE(m.unit_cost_at_time, i.unit_cost, 0)), 2),
              0
            ) AS total_value,
            COUNT(m.id)::int AS movement_count
     FROM buckets b
     LEFT JOIN stock_movements m
       ON m.movement_type = 'OUT'
      AND DATE(m.created_at) >= b.bucket_start
      AND DATE(m.created_at) < b.bucket_end
     LEFT JOIN inventory_items i ON i.id = m.item_id
     GROUP BY b.bucket_start
     ORDER BY b.bucket_start ASC`
  );
  return rows;
}

/** Active item counts grouped by stock status without any cost/currency fields (Staff & Operations). */
export async function findStockStatusCounts() {
  const { rows } = await query(
    `SELECT
       COUNT(*)::int AS total_items,
       COUNT(*) FILTER (WHERE current_stock > reorder_level)::int AS in_stock_count,
       COUNT(*) FILTER (WHERE current_stock > 0 AND current_stock <= reorder_level)::int AS low_stock_count,
       COUNT(*) FILTER (WHERE current_stock <= 0)::int AS out_of_stock_count
     FROM inventory_items
     WHERE deleted_at IS NULL`
  );
  return rows[0];
}

/** Top active items needing restock (OUT first, then lowest stock-to-threshold ratio), omitting cost fields. */
export async function findRestockItems(limit = RESTOCK_ITEMS_LIMIT) {
  const { rows } = await query(
    `SELECT i.id,
            i.sku,
            i.name,
            c.name AS category_name,
            u.code AS unit_code,
            u.name AS unit_name,
            i.current_stock,
            i.reorder_level
     FROM inventory_items i
     JOIN categories c ON c.id = i.category_id
     JOIN units u ON u.id = i.unit_id
     WHERE i.deleted_at IS NULL
       AND i.current_stock <= i.reorder_level
     ORDER BY
       CASE WHEN i.current_stock <= 0 THEN 0 ELSE 1 END ASC,
       i.current_stock / NULLIF(i.reorder_level, 0) ASC NULLS FIRST,
       i.current_stock ASC,
       i.name ASC,
       i.id ASC
     LIMIT $1`,
    [limit]
  );
  return rows;
}
