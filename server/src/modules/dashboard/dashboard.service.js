// Dashboard figures built from items, movements and the dashboard repository.
import { listAlertItems } from "../items/item.service.js";
import { listMovements } from "../movements/movement.service.js";
import * as dashboardRepository from "./dashboard.repository.js";

const RECENT_ACTIVITY_LIMIT = 10;

export async function getSummary() {
  const [totals, alerts, recent] = await Promise.all([
    dashboardRepository.findStockTotals(),
    listAlertItems(),
    listMovements({ page: 1, limit: RECENT_ACTIVITY_LIMIT, activeItemsOnly: true }),
  ]);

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
  const [dailyRows, topRows] = await Promise.all([
    dashboardRepository.findDailyUsage(days),
    dashboardRepository.findTopUsedItems(days),
  ]);

  return {
    days,
    dailyUsage: dailyRows.map(toDailyUsage),
    topUsedItems: topRows.map(toTopUsedItem),
  };
}
