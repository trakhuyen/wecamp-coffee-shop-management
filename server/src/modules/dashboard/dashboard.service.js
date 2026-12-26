// Dashboard stats & chart queries
import { query } from "../../config/db.js";
import { listAlertItems } from "../items/item.service.js";
import { listMovements } from "../movements/movement.service.js";

const RECENT_ACTIVITY_LIMIT = 10;
const TOP_USED_LIMIT = 5;

// Whole days including today; day boundaries follow the DB session time zone, as in GET /movements.
const OUT_IN_PERIOD = `
  m.movement_type = 'OUT'
  AND m.created_at >= CURRENT_DATE - ($1::int - 1)
  AND m.created_at < CURRENT_DATE + 1`;

export async function getSummary() {
  const [totalsResult, alerts, recent] = await Promise.all([
    query(
      `SELECT COUNT(*)::int AS total_items,
              COALESCE(ROUND(SUM(current_stock * unit_cost), 2), 0) AS total_stock_value
       FROM inventory_items
       WHERE deleted_at IS NULL`
    ),
    listAlertItems(),
    listMovements({ page: 1, limit: RECENT_ACTIVITY_LIMIT, activeItemsOnly: true }),
  ]);

  const totals = totalsResult.rows[0];
  return {
    totalItems: totals.total_items,
    lowStockCount: alerts.meta.lowCount,
    outOfStockCount: alerts.meta.outCount,
    totalStockValue: totals.total_stock_value,
    lowStockItems: alerts.items,
    recentActivity: recent.data,
  };
}

function toDailyUsage(row) {
  return {
    date: row.date,
    totalQuantity: row.total_quantity,
    movementCount: row.movement_count,
  };
}

function toTopUsedItem(row) {
  return {
    itemId: row.item_id,
    itemName: row.item_name,
    itemSku: row.item_sku,
    unitCode: row.unit_code,
    totalUsed: row.total_used,
    movementCount: row.movement_count,
  };
}

export async function getUsageStats({ days }) {
  const [dailyResult, topResult] = await Promise.all([
    // generate_series keeps days without usage in the result. The date is returned as text
    // because pg would turn a DATE into a JS Date and could shift it to another day.
    query(
      `SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
              COALESCE(SUM(ABS(m.quantity_delta)), 0) AS total_quantity,
              COUNT(m.id)::int AS movement_count
       FROM generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, INTERVAL '1 day') AS d(day)
       LEFT JOIN stock_movements m ON DATE(m.created_at) = d.day AND ${OUT_IN_PERIOD}
       GROUP BY d.day
       ORDER BY d.day`,
      [days]
    ),
    // Soft-deleted items are left out because their detail page returns 404.
    query(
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
    ),
  ]);

  return {
    days,
    dailyUsage: dailyResult.rows.map(toDailyUsage),
    topUsedItems: topResult.rows.map(toTopUsedItem),
  };
}
