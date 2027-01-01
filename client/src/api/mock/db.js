// In-browser fake backend used while the Express API is not ready (VITE_USE_MOCK=true).
// It follows the /api/v1 contract in docs/PROJECT_CONTEXT.md: same field names, same filters,
// same error codes, and returns { data, meta } like the real envelope.
// Data is kept in localStorage. Reset: localStorage.removeItem('freshbrew-mock-v3') then refresh.
import { computeStatus } from '../../utils/stock';
import { AUTH_TOKEN_KEY, ApiError } from '../client';

const STORAGE_KEY = 'freshbrew-mock-v3';
const localDay = (d) => new Date(d).toLocaleDateString('en-CA'); // YYYY-MM-DD in the browser's timezone
const pad2 = (n) => String(n).padStart(2, '0');
const round2 = (n) => Math.round(n * 100) / 100;

function requireMockRole(role) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
  if (!token) throw new ApiError('Missing bearer token', 401, 'UNAUTHORIZED');
  const expected = `mock-jwt-${role.toLowerCase()}`;
  if (token !== expected) throw new ApiError('Insufficient permissions', 403, 'FORBIDDEN');
}

function isoWeekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function startOfWeek(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay() || 7; // Monday = 1 .. Sunday = 7
  d.setDate(d.getDate() - (day - 1));
  return d;
}

function buildUsageBuckets(granularity) {
  const today = new Date();
  const buckets = [];
  if (granularity === 'day') {
    for (let i = 6; i >= 0; i--) {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
      buckets.push({
        periodStart: localDay(start),
        startKey: localDay(start),
        endKey: localDay(end),
        label: `${pad2(start.getDate())}/${pad2(start.getMonth() + 1)}`,
        totalValue: 0,
        movementCount: 0,
      });
    }
  } else if (granularity === 'week') {
    const thisMonday = startOfWeek(today);
    for (let i = 7; i >= 0; i--) {
      const start = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - i * 7);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
      buckets.push({
        periodStart: localDay(start),
        startKey: localDay(start),
        endKey: localDay(end),
        label: `W${pad2(isoWeekNumber(start))}`,
        totalValue: 0,
        movementCount: 0,
      });
    }
  } else if (granularity === 'month') {
    for (let i = 5; i >= 0; i--) {
      const start = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      buckets.push({
        periodStart: localDay(start),
        startKey: localDay(start),
        endKey: localDay(end),
        label: `${pad2(start.getMonth() + 1)}/${start.getFullYear()}`,
        totalValue: 0,
        movementCount: 0,
      });
    }
  } else {
    throw new ApiError('Invalid granularity', 400, 'VALIDATION_ERROR');
  }
  return buckets;
}
const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => JSON.parse(JSON.stringify(x));
const round3 = (n) => Math.round(n * 1000) / 1000;
const WHOLE_UNITS = ['pcs', 'can', 'pack', 'bottle'];
const roundFor = (n, unit) => (WHOLE_UNITS.includes(unit) ? Math.round(n) : Math.round(n * 10) / 10);

let nextId = 1000;
const newId = (prefix) => `${prefix}-${nextId++}`;

const CATEGORIES = ['Coffee beans', 'Dairy', 'Powder', 'Syrup', 'Sweetener', 'Tea', 'Packaging', 'Other'].map((name, i) => ({ id: `cat-${i + 1}`, name }));
const UNITS = [
  ['kg', 'Kilogram'], ['g', 'Gram'], ['L', 'Litre'], ['ml', 'Millilitre'],
  ['pcs', 'Pieces'], ['can', 'Can'], ['pack', 'Pack'], ['bottle', 'Bottle'],
].map(([code, name]) => ({ id: `unit-${code}`, code, name }));
const SUPPLIERS = ['Highland Roasters', 'Vinamilk dealer', 'Anchor distributor', 'Tea Garden', 'Local market', 'PackCo', 'Monin', 'Cozy'].map((name, i) => ({
  id: `sup-${i + 1}`, name,
}));
const catId = (name) => CATEGORIES.find((c) => c.name === name).id;
const supId = (name) => SUPPLIERS.find((s) => s.name === name).id;

// name, sku, category, unit, stock now, reorder level, unit cost, supplier, qty per use, uses per day
const SEED = [
  ['House Blend Beans', 'CF-HSB', 'Coffee beans', 'kg', 4.5, 2, 320000, 'Highland Roasters', 0.3, 2],
  ['Robusta Beans', 'CF-ROB', 'Coffee beans', 'kg', 1.2, 3, 180000, 'Highland Roasters', 0.4, 1],
  ['Fresh Milk', 'DA-MLK', 'Dairy', 'L', 14, 10, 38000, 'Vinamilk dealer', 1.2, 3],
  ['Condensed Milk', 'DA-CDM', 'Dairy', 'can', 0, 6, 22000, 'Vinamilk dealer', 1, 2],
  ['Whipping Cream', 'DA-WHP', 'Dairy', 'L', 1.5, 1, 120000, 'Anchor distributor', 0.3, 1],
  ['Matcha Powder', 'PW-MAT', 'Powder', 'kg', 0.8, 0.5, 650000, 'Tea Garden', 0.08, 1],
  ['Cocoa Powder', 'PW-COC', 'Powder', 'kg', 0, 0.5, 280000, 'Tea Garden', 0.15, 1],
  ['White Sugar', 'SW-SUG', 'Sweetener', 'kg', 6, 3, 25000, 'Local market', 0.4, 1],
  ['Plastic Cups 500ml', 'PK-CUP', 'Packaging', 'pcs', 120, 200, 900, 'PackCo', 40, 2],
  ['Paper Straws', 'PK-STR', 'Packaging', 'pcs', 450, 200, 300, 'PackCo', 50, 1],
  ['Caramel Syrup', 'SY-CAR', 'Syrup', 'bottle', 4, 2, 210000, 'Monin', 1, 1],
  ['Peach Tea', 'TE-PEA', 'Tea', 'pack', 6, 2, 95000, 'Cozy', 1, 1],
];

let items = [];
let movements = [];

function at(daysAgo, hour, minute) {
  const t = new Date();
  t.setDate(t.getDate() - daysAgo);
  t.setHours(hour, minute, 0, 0);
  return t;
}

// Builds 30 days of history *backwards* from today's stock so stockBefore/stockAfter are always >= 0
// and the newest movement ends exactly at currentStock. The oldest movement is INITIAL_STOCK.
function seed() {
  const now = new Date();
  let rnd = 7;
  const random = () => {
    rnd = (rnd * 9301 + 49297) % 233280;
    return rnd / 233280;
  };

  SEED.forEach(([name, sku, category, unit, target, min, unitCost, supplier, use, perDay], idx) => {
    const item = {
      id: `item-${idx + 1}`, sku, name, categoryId: catId(category), unitId: `unit-${unit}`, defaultSupplierId: supId(supplier),
      currentStock: target, reorderLevel: min, unitCost, deletedAt: null,
      createdAt: at(30, 7, 0).toISOString(), updatedAt: now.toISOString(),
    };
    items.push(item);
    let stock = target; // stock *after* the movement being created (walking back in time)
    const push = (type, delta, reason, when, extra = {}) => {
      const after = roundFor(stock, unit);
      const before = roundFor(stock - delta, unit);
      movements.push({
        id: newId('mv'), itemId: item.id, itemName: name, unitCode: unit, movementType: type, reason,
        quantityDelta: round3(after - before), stockBefore: before, stockAfter: after,
        supplierId: null, supplierName: null, unitCostAtTime: unitCost, note: null, createdAt: when.toISOString(), ...extra,
      });
      stock = before;
    };

    for (let d = 0; d < 30; d++) {
      if ((d + idx) % 9 === 1) {
        const when = at(d, 21, 10);
        const q = roundFor(Math.max(use * 0.3, unit === 'pcs' ? 5 : 0.1), unit);
        if (when < now && q > 0 && stock - -q >= 0) push('ADJUST', -q, 'CORRECTION', when, { note: 'End-of-day count' });
      }
      const skip = (d * (idx + 3)) % (idx % 3 === 0 ? 7 : 4) === 1 && d > 1;
      const uses = skip ? 0 : perDay;
      for (let k = uses - 1; k >= 0; k--) {
        const q = roundFor(use * (0.6 + random() * 0.9), unit) || 1;
        const when = at(d, 7 + Math.floor((k * 12) / perDay) + Math.floor(random() * 3), Math.floor(random() * 12) * 5);
        if (when < now) {
          const waste = k === 0 && (d + idx) % 11 === 4;
          push('OUT', -q, waste ? 'WASTE' : 'DAILY_USAGE', when, waste ? { note: 'Expired box' } : {});
        }
      }
      if (stock > min * 3 + use) {
        const q = roundFor(stock - min * (0.5 + random() * 0.4), unit);
        const when = at(d, 8, 30);
        if (when < now && q > 0) push('IN', q, 'DELIVERY', when, { supplierId: supId(supplier), supplierName: supplier });
      }
    }
    if (stock > 0) push('IN', stock, 'INITIAL_STOCK', at(30, 7, 0), { supplierId: supId(supplier), supplierName: supplier });
  });
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.items && saved?.movements) {
      ({ items, movements, nextId } = saved);
      return;
    }
  } catch {
    /* broken storage: fall back to seed data */
  }
  seed();
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, movements, nextId }));
  } catch {
    /* storage unavailable: keep working in memory */
  }
}
load();

const active = () => items.filter((x) => !x.deletedAt);
const withStatus = (it) => ({ ...it, stockStatus: computeStatus(it.currentStock, it.reorderLevel) });
const has = (text, q) => String(text ?? '').toLowerCase().includes(q);
const ok = (data, meta = {}) => clone({ data, meta });
const unitOf = (it) => UNITS.find((u) => u.id === it.unitId)?.code ?? '';

function paginate(rows, { page = 1, limit = 20 }) {
  const l = Math.max(1, Number(limit) || 20);
  const p = Math.max(1, Number(page) || 1);
  return ok(rows.slice((p - 1) * l, p * l), { page: p, limit: l, total: rows.length });
}

function validateItem(body, id) {
  const fields = {};
  if (!String(body.name ?? '').trim()) fields.name = 'Name is required';
  if (!CATEGORIES.some((c) => c.id === body.categoryId)) fields.categoryId = 'Category is required';
  if (!UNITS.some((u) => u.id === body.unitId)) fields.unitId = 'Unit is required';
  if (body.reorderLevel != null && (Number.isNaN(Number(body.reorderLevel)) || Number(body.reorderLevel) < 0)) fields.reorderLevel = 'Must be 0 or more';
  if (body.unitCost != null && (Number.isNaN(Number(body.unitCost)) || Number(body.unitCost) < 0)) fields.unitCost = 'Must be 0 or more';
  if (Object.keys(fields).length) throw new ApiError('Validation failed', 400, 'VALIDATION_ERROR', fields);
  const sku = String(body.sku ?? '').trim().toUpperCase();
  if (sku && active().some((x) => x.sku === sku && x.id !== id)) {
    throw new ApiError(`SKU "${sku}" already exists`, 409, 'DUPLICATE_SKU', { sku: 'This SKU is already used by another item' });
  }
  return sku;
}

function findActive(id) {
  const it = items.find((x) => x.id === id && !x.deletedAt);
  if (!it) throw new ApiError('Item not found', 404, 'NOT_FOUND');
  return it;
}

export const mockDb = {
  async listCategories() {
    await delay(40);
    return ok(CATEGORIES);
  },
  async listUnits() {
    await delay(40);
    return ok(UNITS);
  },
  async listSuppliers() {
    await delay(40);
    return ok(SUPPLIERS);
  },

  // GET /items?search=&categoryId=  (search: name, SKU or category name)&status=&sortBy=&sortOrder=&page=&limit=
  async listItems({ search, categoryId, status, sortBy = 'name', sortOrder = 'asc', page, limit } = {}) {
    await delay();
    const q = search?.trim().toLowerCase();
    let rows = active().map(withStatus);
    // search matches name, SKU or category name ("coffee" finds everything in "Coffee beans").
    const catName = (r) => CATEGORIES.find((c) => c.id === r.categoryId)?.name;
    if (q) rows = rows.filter((r) => has(r.name, q) || has(r.sku, q) || has(catName(r), q));
    if (categoryId) rows = rows.filter((r) => r.categoryId === categoryId);
    if (status) {
      const allowed = new Set(String(status).toUpperCase().split(','));
      rows = rows.filter((r) => allowed.has(r.stockStatus));
    }
    const dir = sortOrder === 'desc' ? -1 : 1;
    const key = { name: 'name', currentStock: 'currentStock', updatedAt: 'updatedAt' }[sortBy] ?? 'name';
    rows.sort((a, b) => (key === 'currentStock' ? a[key] - b[key] : String(a[key]).localeCompare(String(b[key]))) * dir);
    return paginate(rows, { page, limit });
  },

  async getItem(id) {
    await delay();
    return ok(withStatus(findActive(id)));
  },

  async createItem(body) {
    await delay();
    let sku = validateItem(body);
    if (!sku) sku = `FB-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const now = new Date().toISOString();
    const initialStock = Number(body.initialStock) || 0;
    const it = {
      id: newId('item'), sku, name: String(body.name).trim(), categoryId: body.categoryId, unitId: body.unitId,
      defaultSupplierId: body.defaultSupplierId || null, currentStock: initialStock, reorderLevel: Number(body.reorderLevel) || 0,
      unitCost: Number(body.unitCost) || 0, deletedAt: null, createdAt: now, updatedAt: now,
    };
    items.push(it);
    if (initialStock > 0) {
      const sup = SUPPLIERS.find((s) => s.id === it.defaultSupplierId);
      movements.push({
        id: newId('mv'), itemId: it.id, itemName: it.name, unitCode: unitOf(it), movementType: 'IN', reason: 'INITIAL_STOCK',
        quantityDelta: initialStock, stockBefore: 0, stockAfter: initialStock, supplierId: sup?.id ?? null, supplierName: sup?.name ?? null,
        unitCostAtTime: it.unitCost, note: null, createdAt: now,
      });
    }
    save();
    return ok(withStatus(it));
  },

  async updateItem(id, body) {
    await delay();
    const it = findActive(id);
    const sku = validateItem(body, id);
    Object.assign(it, {
      name: String(body.name).trim(), sku: sku || it.sku, categoryId: body.categoryId, unitId: body.unitId,
      defaultSupplierId: body.defaultSupplierId || null, reorderLevel: Number(body.reorderLevel) || 0,
      unitCost: Number(body.unitCost) || 0, updatedAt: new Date().toISOString(),
    });
    save();
    return ok(withStatus(it));
  },

  async deleteItem(id) {
    await delay();
    const it = findActive(id);
    it.deletedAt = new Date().toISOString();
    save();
    return ok({ id });
  },

  // GET /movements?itemId=&type=&from=&to=&page=&limit=
  async listMovements({ itemId, type, from, to, page, limit } = {}) {
    await delay();
    const rows = movements
      .filter((m) => !itemId || m.itemId === itemId)
      .filter((m) => !type || m.movementType === type)
      .filter((m) => !from || localDay(m.createdAt) >= from)
      .filter((m) => !to || localDay(m.createdAt) <= to)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, { page, limit });
  },

  // POST /movements  { itemId, movementType, quantity | actualCounted, reason, note, supplierId?, unitCost? }
  async createMovement({ itemId, movementType, quantity, actualCounted, reason, note, supplierId, unitCost }) {
    await delay();
    const it = findActive(itemId);
    let delta;
    if (movementType === 'ADJUST') {
      if (actualCounted == null || Number.isNaN(Number(actualCounted)) || Number(actualCounted) < 0) {
        throw new ApiError('Validation failed', 400, 'VALIDATION_ERROR', { actualCounted: 'Enter the counted quantity (0 or more)' });
      }
      delta = round3(Number(actualCounted) - it.currentStock);
      if (delta === 0) throw new ApiError('Adjusted stock equals current stock; no movement recorded.', 400, 'NO_STOCK_CHANGE');
    } else {
      const q = Number(quantity);
      if (!q || Number.isNaN(q) || q <= 0) throw new ApiError('Validation failed', 400, 'VALIDATION_ERROR', { quantity: 'Quantity must be greater than 0' });
      delta = movementType === 'OUT' ? -q : q;
    }
    const before = it.currentStock;
    const after = round3(before + delta);
    if (after < 0) throw new ApiError('Stock out quantity exceeds current available stock.', 400, 'INSUFFICIENT_STOCK');

    let costAtTime = it.unitCost;
    if (movementType === 'IN' && unitCost != null && Number(unitCost) >= 0) {
      costAtTime = Number(unitCost);
      it.unitCost = before === 0 || it.unitCost === 0 ? costAtTime : Number(((before * it.unitCost + delta * costAtTime) / after).toFixed(2));
    }
    const sup = movementType === 'IN' ? SUPPLIERS.find((s) => s.id === (supplierId || it.defaultSupplierId)) : null;
    it.currentStock = after;
    it.updatedAt = new Date().toISOString();
    const m = {
      id: newId('mv'), itemId: it.id, itemName: it.name, unitCode: unitOf(it), movementType, reason,
      quantityDelta: delta, stockBefore: before, stockAfter: after, supplierId: sup?.id ?? null, supplierName: sup?.name ?? null,
      unitCostAtTime: costAtTime, note: note || null, createdAt: new Date().toISOString(),
    };
    movements.push(m);
    save();
    const stockStatus = computeStatus(after, it.reorderLevel);
    return ok({ movement: m, item: withStatus(it), stockStatus, alertTriggered: after <= it.reorderLevel });
  },

  // GET /dashboard/summary
  async getSummary() {
    await delay();
    const rows = active().map(withStatus);
    const activeIds = new Set(rows.map((r) => r.id));
    const todayKey = localDay(new Date());
    const todayMovementsCount = movements.filter(
      (m) => activeIds.has(m.itemId) && localDay(m.createdAt) === todayKey
    ).length;
    const recentActivity = [...movements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10);
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
    const summary = {
      totalItems: rows.length,
      lowStockCount: rows.filter((r) => r.stockStatus === 'LOW').length,
      outOfStockCount: rows.filter((r) => r.stockStatus === 'OUT').length,
      todayMovementsCount,
      lowStockItems: rows.filter((r) => r.stockStatus !== 'OK'),
      recentActivity,
    };
    if (token !== 'mock-jwt-staff') {
      summary.totalStockValue = rows.reduce((s, r) => s + r.unitCost * r.currentStock, 0);
    }
    return ok(summary);
  },

  // GET /dashboard/usage-stats?days=7|30 (nice to have)
  async getUsageStats({ days = 7 } = {}) {
    await delay();
    const since = new Date();
    since.setDate(since.getDate() - (days - 1));
    since.setHours(0, 0, 0, 0);
    const outs = movements.filter((m) => m.movementType === 'OUT' && m.createdAt >= since.toISOString());
    const daily = [];
    for (let d = days - 1; d >= 0; d--) {
      const key = localDay(at(d, 12, 0));
      const dayMoves = outs.filter((m) => localDay(m.createdAt) === key);
      daily.push({ date: key, movementCount: dayMoves.length, totalQuantity: round3(dayMoves.reduce((s, m) => s - m.quantityDelta, 0)) });
    }
    const totals = {};
    outs.forEach((m) => {
      totals[m.itemId] ??= { itemId: m.itemId, name: m.itemName, unitCode: m.unitCode, totalUsed: 0, count: 0 };
      totals[m.itemId].totalUsed = round3(totals[m.itemId].totalUsed - m.quantityDelta);
      totals[m.itemId].count += 1;
    });
    const first = movements.reduce((min, m) => (m.createdAt < min ? m.createdAt : min), new Date().toISOString());
    return ok({
      days,
      historyDays: Math.max(1, Math.ceil((Date.now() - new Date(first).getTime()) / 86400000)),
      daily,
      // Ranked by number of stock-out records: quantities can't be compared across units (kg vs pcs).
      topItems: Object.values(totals).sort((a, b) => b.count - a.count || b.totalUsed - a.totalUsed).slice(0, 5),
    });
  },

  // GET /dashboard/stock-value (OWNER only)
  async getStockValue() {
    await delay();
    requireMockRole('OWNER');
    const byCategory = new Map();
    active().forEach((it) => {
      const cat = CATEGORIES.find((c) => c.id === it.categoryId);
      const prev = byCategory.get(it.categoryId) ?? {
        categoryId: it.categoryId,
        categoryName: cat?.name ?? 'Uncategorized',
        itemCount: 0,
        rawValue: 0,
      };
      prev.itemCount += 1;
      prev.rawValue += (Number(it.currentStock) || 0) * (Number(it.unitCost) || 0);
      byCategory.set(it.categoryId, prev);
    });
    const categories = Array.from(byCategory.values())
      .map(({ categoryId, categoryName, itemCount, rawValue }) => ({
        categoryId,
        categoryName,
        itemCount,
        totalValue: round2(rawValue),
      }))
      .sort((a, b) => b.totalValue - a.totalValue || a.categoryName.localeCompare(b.categoryName));
    const totalValue = round2(categories.reduce((sum, c) => sum + c.totalValue, 0));
    return ok({ totalValue, categories });
  },

  // GET /dashboard/usage-value?granularity=day|week|month (OWNER only)
  async getUsageValue({ granularity = 'day' } = {}) {
    await delay();
    requireMockRole('OWNER');
    const buckets = buildUsageBuckets(granularity);
    const itemCostById = new Map(items.map((it) => [it.id, Number(it.unitCost) || 0]));

    movements.forEach((m) => {
      if (m.movementType !== 'OUT') return;
      const dayKey = localDay(m.createdAt);
      const bucket = buckets.find((b) => dayKey >= b.startKey && dayKey < b.endKey);
      if (!bucket) return;
      const cost = m.unitCostAtTime != null ? Number(m.unitCostAtTime) : (itemCostById.get(m.itemId) ?? 0);
      bucket.totalValue = round2(bucket.totalValue + Math.abs(Number(m.quantityDelta) || 0) * cost);
      bucket.movementCount += 1;
    });

    const formattedBuckets = buckets.map(({ periodStart, label, totalValue, movementCount }) => ({
      periodStart,
      label,
      totalValue,
      movementCount,
    }));
    const totalValue = round2(formattedBuckets.reduce((sum, b) => sum + b.totalValue, 0));
    const averageValue = formattedBuckets.length ? round2(totalValue / formattedBuckets.length) : 0;

    return ok({ granularity, totalValue, averageValue, buckets: formattedBuckets });
  },

  // GET /dashboard/stock-status (Staff & Operations, no financial fields)
  async getStockStatus() {
    await delay();
    const rows = active().map(withStatus);
    const inStock = rows.filter((r) => r.stockStatus === 'OK').length;
    const lowStock = rows.filter((r) => r.stockStatus === 'LOW').length;
    const outOfStock = rows.filter((r) => r.stockStatus === 'OUT').length;
    return ok({
      totalItems: rows.length,
      statuses: [
        { status: 'OK', label: 'In Stock', count: inStock },
        { status: 'LOW', label: 'Low Stock', count: lowStock },
        { status: 'OUT', label: 'Out of Stock', count: outOfStock },
      ],
    });
  },

  // GET /dashboard/restock-items (Staff & Operations, no financial fields)
  async getRestockItems() {
    await delay();
    const rank = { OUT: 0, LOW: 1, OK: 2 };
    const restockRows = active()
      .map(withStatus)
      .filter((r) => r.stockStatus !== 'OK')
      .sort(
        (a, b) =>
          rank[a.stockStatus] - rank[b.stockStatus] ||
          (a.reorderLevel > 0 ? a.currentStock / a.reorderLevel : 0) -
            (b.reorderLevel > 0 ? b.currentStock / b.reorderLevel : 0) ||
          a.currentStock - b.currentStock ||
          a.name.localeCompare(b.name)
      )
      .slice(0, 7)
      .map((r) => {
        const currentStock = Number(r.currentStock) || 0;
        const reorderLevel = Number(r.reorderLevel) || 0;
        const unit = UNITS.find((u) => u.id === r.unitId);
        const cat = CATEGORIES.find((c) => c.id === r.categoryId);
        return {
          itemId: r.id,
          sku: r.sku,
          name: r.name,
          categoryName: cat?.name ?? 'Uncategorized',
          unitCode: unit?.code ?? '',
          unitName: unit?.name ?? unit?.code ?? '',
          currentStock,
          reorderLevel,
          shortageQuantity: round3(Math.max(0, reorderLevel - currentStock)),
          stockRatioPercent:
            currentStock <= 0 ? 0 : reorderLevel > 0 ? Math.round((currentStock / reorderLevel) * 100) : 0,
          stockStatus: r.stockStatus,
        };
      });
    return ok({ items: restockRows });
  },
};
