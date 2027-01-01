import { USE_MOCK, http } from './client';
import { mockDb } from './mock/db';
import { normalizeItem } from './items';
import { getLookups } from './masterData';
import { normalizeMovement } from './movements';

/**
 * GET /api/v1/dashboard/summary (#13)
 * -> { totalItems, lowStockCount, outOfStockCount, totalStockValue, lowStockItems[], recentActivity[] }
 * lowStockItems are sorted OUT first, then the item furthest below its reorder level.
 */
export async function getDashboardSummary() {
  const [{ data }, lk] = await Promise.all([
    USE_MOCK ? mockDb.getSummary() : http('GET', '/dashboard/summary'),
    getLookups().catch(() => null), // unit / category names when the API only sends ids
  ]);
  const rank = { OUT: 0, LOW: 1, OK: 2 };
  const lowStockItems = (data?.lowStockItems ?? [])
    .map((r) => normalizeItem(r, lk))
    .sort((a, b) => rank[a.stockStatus] - rank[b.stockStatus] || a.currentStock / (a.reorderLevel || 1) - b.currentStock / (b.reorderLevel || 1));
  return {
    totalItems: Number(data?.totalItems ?? 0),
    lowStockCount: Number(data?.lowStockCount ?? 0),
    outOfStockCount: Number(data?.outOfStockCount ?? 0),
    todayMovementsCount: Number(data?.todayMovementsCount ?? 0),
    totalStockValue: data?.totalStockValue != null ? Number(data.totalStockValue) : null,
    lowStockItems,
    recentActivity: (data?.recentActivity ?? []).map(normalizeMovement),
  };
}

/**
 * GET /api/v1/dashboard/usage-stats?days=7|30 (nice to have)
 * -> { days, daily: [{ date, totalQuantity, movementCount }], topItems: [{ itemId, name, unit, totalUsed, count }] }
 */
export async function getUsageStats(days = 7) {
  const { data } = USE_MOCK ? await mockDb.getUsageStats({ days }) : await http('GET', '/dashboard/usage-stats', { params: { days } });
  const top = data?.topItems ?? data?.topUsedItems ?? [];
  return {
    days: Number(data?.days ?? days),
    historyDays: data?.historyDays ?? null,
    topItems: top.map((t) => ({
      itemId: t.itemId ?? t.id,
      name: t.name ?? t.itemName ?? '',
      unit: t.unitCode ?? t.unit ?? '',
      totalUsed: Number(t.totalUsed ?? t.quantity ?? 0),
      count: Number(t.count ?? t.movementCount ?? 0),
    })),
  };
}

/**
 * GET /api/v1/dashboard/stock-value (OWNER only)
 * -> { totalValue, categories: [{ categoryId, categoryName, itemCount, totalValue }] }
 */
export async function getStockValue() {
  const { data } = USE_MOCK ? await mockDb.getStockValue() : await http('GET', '/dashboard/stock-value');
  const categories = (data?.categories ?? []).map((c) => ({
    categoryId: c.categoryId ?? c.id ?? c.categoryName,
    categoryName: String(c.categoryName ?? 'Uncategorized'),
    itemCount: Math.max(0, Number(c.itemCount ?? 0) || 0),
    totalValue: Math.max(0, Number(c.totalValue ?? 0) || 0),
  }));
  const totalValue =
    data?.totalValue != null
      ? Math.max(0, Number(data.totalValue) || 0)
      : Number(categories.reduce((sum, c) => sum + c.totalValue, 0).toFixed(2));
  return { totalValue, categories };
}

/**
 * GET /api/v1/dashboard/usage-value?granularity=day|week|month (OWNER only)
 * -> { granularity, totalValue, averageValue, buckets: [{ periodStart, label, totalValue, movementCount }] }
 */
export async function getUsageValue(granularity = 'day') {
  const { data } = USE_MOCK
    ? await mockDb.getUsageValue({ granularity })
    : await http('GET', '/dashboard/usage-value', { params: { granularity } });
  const buckets = (data?.buckets ?? []).map((b) => ({
    periodStart: String(b.periodStart ?? ''),
    label: String(b.label ?? ''),
    totalValue: Math.max(0, Number(b.totalValue ?? 0) || 0),
    movementCount: Math.max(0, Number(b.movementCount ?? 0) || 0),
  }));
  const totalValue =
    data?.totalValue != null
      ? Math.max(0, Number(data.totalValue) || 0)
      : Number(buckets.reduce((sum, b) => sum + b.totalValue, 0).toFixed(2));
  const averageValue =
    data?.averageValue != null
      ? Math.max(0, Number(data.averageValue) || 0)
      : buckets.length
        ? Number((totalValue / buckets.length).toFixed(2))
        : 0;
  return {
    granularity: data?.granularity ?? granularity,
    totalValue,
    averageValue,
    buckets,
  };
}

/**
 * GET /api/v1/dashboard/stock-status (Staff & Operations, no financial fields)
 * -> { totalItems, statuses: [{ status, label, count }] }
 */
export async function getStockStatus() {
  const { data } = USE_MOCK ? await mockDb.getStockStatus() : await http('GET', '/dashboard/stock-status');
  const statuses = (data?.statuses ?? []).map((s) => ({
    status: String(s.status ?? ''),
    label: String(s.label ?? s.status ?? ''),
    count: Math.max(0, Number(s.count ?? 0) || 0),
  }));
  const totalItems =
    data?.totalItems != null
      ? Math.max(0, Number(data.totalItems) || 0)
      : statuses.reduce((sum, s) => sum + s.count, 0);
  return { totalItems, statuses };
}

/**
 * GET /api/v1/dashboard/restock-items (Staff & Operations, no financial fields)
 * -> { items: [{ itemId, sku, name, categoryName, unitCode, unitName, currentStock, reorderLevel, shortageQuantity, stockRatioPercent, stockStatus }] }
 */
export async function getRestockItems() {
  const { data } = USE_MOCK ? await mockDb.getRestockItems() : await http('GET', '/dashboard/restock-items');
  return {
    items: (data?.items ?? []).map((i) => ({
      itemId: i.itemId ?? i.id,
      sku: String(i.sku ?? ''),
      name: String(i.name ?? ''),
      categoryName: String(i.categoryName ?? ''),
      unitCode: String(i.unitCode ?? ''),
      unitName: String(i.unitName ?? i.unitCode ?? ''),
      currentStock: Math.max(0, Number(i.currentStock ?? 0) || 0),
      reorderLevel: Math.max(0, Number(i.reorderLevel ?? 0) || 0),
      shortageQuantity: Math.max(0, Number(i.shortageQuantity ?? 0) || 0),
      stockRatioPercent: Math.max(0, Number(i.stockRatioPercent ?? 0) || 0),
      stockStatus: String(i.stockStatus ?? 'LOW'),
    })),
  };
}
