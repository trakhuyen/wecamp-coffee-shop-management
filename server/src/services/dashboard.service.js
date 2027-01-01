// Dashboard figures built from items, movements and the dashboard repository.
import { listAlertItems } from "./item.service.js";
import { listMovements } from "./movement.service.js";
import * as dashboardRepository from "../repositories/dashboard.repository.js";

const RECENT_ACTIVITY_LIMIT = 10;

export async function getSummary({ role } = {}) {
  const [totals, todayMovementsCount, alerts, recent] = await Promise.all([
    dashboardRepository.findStockTotals(),
    dashboardRepository.findTodayMovementsCount(),
    listAlertItems(),
    listMovements({ page: 1, limit: RECENT_ACTIVITY_LIMIT, activeItemsOnly: true }),
  ]);

  const summary = {
    totalItems: totals.total_items,
    lowStockCount: alerts.meta.lowCount,
    outOfStockCount: alerts.meta.outCount,
    todayMovementsCount: Number(todayMovementsCount ?? 0),
    lowStockItems: alerts.items,
    recentActivity: recent.data,
  };

  if (role !== "STAFF") {
    summary.totalStockValue = totals.total_stock_value;
  }

  return summary;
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

export async function getStockValue() {
  const rows = await dashboardRepository.findStockValueByCategory();
  const categories = rows.map((row) => ({
    categoryId: row.category_id,
    categoryName: row.category_name,
    itemCount: Number(row.item_count ?? 0),
    totalValue: Number(row.total_value ?? 0),
  }));
  const totalValue = Number(
    categories.reduce((sum, cat) => sum + cat.totalValue, 0).toFixed(2)
  );

  return {
    totalValue,
    categories,
  };
}

export async function getUsageValue({ granularity = "day" } = {}) {
  const rows = await dashboardRepository.findUsageValueByGranularity(granularity);
  const buckets = rows.map((row) => ({
    periodStart: row.period_start,
    label: row.label,
    totalValue: Number(row.total_value ?? 0),
    movementCount: Number(row.movement_count ?? 0),
  }));
  const totalValue = Number(
    buckets.reduce((sum, b) => sum + b.totalValue, 0).toFixed(2)
  );
  const averageValue = buckets.length
    ? Number((totalValue / buckets.length).toFixed(2))
    : 0;

  return {
    granularity,
    totalValue,
    averageValue,
    buckets,
  };
}

export async function getStockStatus() {
  const row = (await dashboardRepository.findStockStatusCounts()) ?? {};
  const inStock = Number(row.in_stock_count ?? 0);
  const lowStock = Number(row.low_stock_count ?? 0);
  const outOfStock = Number(row.out_of_stock_count ?? 0);

  return {
    totalItems: Number(row.total_items ?? inStock + lowStock + outOfStock),
    statuses: [
      { status: "OK", label: "In Stock", count: inStock },
      { status: "LOW", label: "Low Stock", count: lowStock },
      { status: "OUT", label: "Out of Stock", count: outOfStock },
    ],
  };
}

export async function getRestockItems() {
  const rows = await dashboardRepository.findRestockItems();
  const items = rows.map((row) => {
    const currentStock = Number(row.current_stock ?? 0);
    const reorderLevel = Number(row.reorder_level ?? 0);
    const shortageQuantity = Number(Math.max(0, reorderLevel - currentStock).toFixed(3));
    const stockRatioPercent =
      currentStock <= 0
        ? 0
        : reorderLevel > 0
          ? Math.round((currentStock / reorderLevel) * 100)
          : 0;

    return {
      itemId: row.id,
      sku: row.sku,
      name: row.name,
      categoryName: row.category_name,
      unitCode: row.unit_code,
      unitName: row.unit_name,
      currentStock,
      reorderLevel,
      shortageQuantity,
      stockRatioPercent,
      stockStatus: currentStock <= 0 ? "OUT" : "LOW",
    };
  });

  return { items };
}
