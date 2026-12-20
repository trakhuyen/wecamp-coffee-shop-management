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
    totalStockValue: Number(data?.totalStockValue ?? 0),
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
