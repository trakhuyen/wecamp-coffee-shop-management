// In-browser fake backend used while the Express API is not ready (VITE_USE_MOCK=true).
// It follows the /api/v1 contract in docs/PROJECT_CONTEXT.md: same field names, same filters,
// same error codes, and returns { data, meta } like the real envelope.
// Data is kept in localStorage. Reset: localStorage.removeItem('freshbrew-mock-v3') then refresh.
import { computeStatus } from '../../utils/stock';
import { ApiError } from '../client';

const STORAGE_KEY = 'freshbrew-mock-v3';
const localDay = (d) => new Date(d).toLocaleDateString('en-CA'); // YYYY-MM-DD in the browser's timezone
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
let recipes = [];

// Demo recipes (stage 2, #69): name, description, image file, [sku, quantity per serving].
const RECIPE_SEED = [
  ['Vietnamese Iced Milk Coffee', 'Robusta phin coffee with condensed milk over ice.', 'vietnamese-iced-milk-coffee', [['CF-ROB', 0.025], ['DA-CDM', 0.1], ['PK-CUP', 1], ['PK-STR', 1]]],
  ['Caffe Latte', 'Double espresso with steamed fresh milk.', 'caffe-latte', [['CF-HSB', 0.018], ['DA-MLK', 0.2], ['PK-CUP', 1]]],
  ['Caramel Macchiato', 'Vanilla milk, espresso and caramel drizzle.', 'caramel-macchiato', [['CF-HSB', 0.018], ['DA-MLK', 0.2], ['SY-CAR', 0.03], ['PK-CUP', 1]]],
  ['Mocha', 'Espresso, cocoa and steamed milk with cream.', 'mocha', [['CF-HSB', 0.018], ['DA-MLK', 0.18], ['PW-COC', 0.02], ['DA-WHP', 0.03], ['PK-CUP', 1]]],
  ['Iced Matcha Latte', 'Whisked matcha with cold fresh milk.', 'iced-matcha-latte', [['PW-MAT', 0.004], ['DA-MLK', 0.2], ['SW-SUG', 0.01], ['PK-CUP', 1]]],
  ['Peach Tea', 'Iced peach tea with fruit slices.', 'peach-tea', [['TE-PEA', 0.05], ['SW-SUG', 0.015], ['PK-CUP', 1], ['PK-STR', 1]]],
  ['Salted Cream Coffee', 'Robusta coffee topped with salted cream.', 'salted-cream-coffee', [['CF-ROB', 0.02], ['DA-WHP', 0.04], ['SW-SUG', 0.01], ['PK-CUP', 1]]],
];

function seedRecipes() {
  const bySku = Object.fromEntries(items.map((it) => [it.sku, it.id]));
  const now = new Date().toISOString();
  recipes = RECIPE_SEED.map(([name, description, image, lines], i) => ({
    id: `recipe-${i + 1}`, name, description, imageUrl: `/images/recipes/${image}.jpg`,
    lines: lines.filter(([sku]) => bySku[sku]).map(([sku, quantity]) => ({ itemId: bySku[sku], quantity })),
    deletedAt: null, createdAt: now, updatedAt: now,
  }));
}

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
      if (saved.recipes) recipes = saved.recipes;
      else seedRecipes(); // storage saved before recipes existed
      return;
    }
  } catch {
    /* broken storage: fall back to seed data */
  }
  seed();
  seedRecipes();
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, movements, nextId, recipes }));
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

function recipeView(r) {
  const lines = r.lines
    .map(({ itemId, quantity }) => {
      const it = items.find((x) => x.id === itemId);
      if (!it) return null;
      return {
        itemId, quantity, itemName: it.name, itemSku: it.sku, unitCode: unitOf(it), currentStock: it.currentStock,
        stockStatus: computeStatus(it.currentStock, it.reorderLevel), available: !it.deletedAt, unitCost: it.unitCost,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.itemName.localeCompare(b.itemName));
  const maxServings = lines.length === 0 || lines.some((l) => !l.available)
    ? 0
    : Math.min(...lines.map((l) => Math.floor(Number((l.currentStock / l.quantity).toFixed(6)))));
  const costPerServing = Number(lines.reduce((s, l) => s + l.quantity * l.unitCost, 0).toFixed(2));
  return { ...r, lines: lines.map(({ unitCost, ...l }) => l), maxServings, costPerServing };
}

function findRecipe(id) {
  const r = recipes.find((x) => x.id === id && !x.deletedAt);
  if (!r) throw new ApiError('Recipe not found', 404, 'NOT_FOUND');
  return r;
}

function validateRecipe({ name, lines }, id) {
  const fields = {};
  if (name !== undefined && !String(name).trim()) fields.name = 'Name is required';
  if (lines !== undefined) {
    if (!Array.isArray(lines) || lines.length === 0) fields.lines = 'Add at least one ingredient';
    else if (lines.some((l) => !(Number(l.quantity) > 0))) fields.lines = 'Every quantity must be greater than 0';
    else if (new Set(lines.map((l) => l.itemId)).size !== lines.length) fields.lines = 'Each ingredient can appear only once';
  }
  if (Object.keys(fields).length) throw new ApiError('Validation failed', 400, 'VALIDATION_ERROR', fields);
  // Same as the API: every ingredient must exist and not be deleted.
  const missing = (lines ?? []).map((l) => l.itemId).filter((itemId) => !items.some((x) => x.id === itemId && !x.deletedAt));
  if (missing.length) throw new ApiError(`Ingredient not found: ${missing.join(', ')}`, 404, 'NOT_FOUND');
  const clash = name && recipes.some((r) => !r.deletedAt && r.id !== id && r.name.toLowerCase() === String(name).trim().toLowerCase());
  if (clash) throw new ApiError('An active recipe with this name already exists', 409, 'DUPLICATE_RECIPE', { name: 'Name already used' });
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
    const recentActivity = [...movements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10);
    return ok({
      totalItems: rows.length,
      lowStockCount: rows.filter((r) => r.stockStatus === 'LOW').length,
      outOfStockCount: rows.filter((r) => r.stockStatus === 'OUT').length,
      totalStockValue: rows.reduce((s, r) => s + r.unitCost * r.currentStock, 0),
      lowStockItems: rows.filter((r) => r.stockStatus !== 'OK'),
      recentActivity,
    });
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

  // GET /recipes
  async listRecipes() {
    await delay();
    const rows = recipes.filter((r) => !r.deletedAt).map(recipeView).sort((a, b) => a.name.localeCompare(b.name));
    return ok(rows, { total: rows.length });
  },

  // POST /recipes  { name, description?, imageUrl?, lines: [{ itemId, quantity }] }
  async createRecipe(body) {
    await delay();
    validateRecipe({ name: body.name ?? '', lines: body.lines ?? [] });
    const now = new Date().toISOString();
    const r = {
      id: newId('recipe'), name: String(body.name).trim(), description: body.description || null, imageUrl: body.imageUrl || null,
      lines: body.lines.map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) })), deletedAt: null, createdAt: now, updatedAt: now,
    };
    recipes.push(r);
    save();
    return ok(recipeView(r));
  },

  // PUT /recipes/:id
  async updateRecipe(id, body) {
    await delay();
    const r = findRecipe(id);
    validateRecipe(body, id);
    if (body.name !== undefined) r.name = String(body.name).trim();
    if (body.description !== undefined) r.description = body.description || null;
    if (body.imageUrl !== undefined) r.imageUrl = body.imageUrl || null;
    if (body.lines) r.lines = body.lines.map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) }));
    r.updatedAt = new Date().toISOString();
    save();
    return ok(recipeView(r));
  },

  // DELETE /recipes/:id (soft delete)
  async deleteRecipe(id) {
    await delay();
    const r = findRecipe(id);
    r.deletedAt = new Date().toISOString();
    save();
    return ok({ id, deletedAt: r.deletedAt });
  },

  // POST /recipes/:id/prepare  { servings, note? }: every ingredient or nothing, like the real API.
  async prepareRecipe(id, { servings, note }) {
    await delay();
    const r = findRecipe(id);
    const n = Number(servings);
    if (!Number.isInteger(n) || n < 1 || n > 1000) {
      throw new ApiError('Validation failed', 400, 'VALIDATION_ERROR', { servings: 'Whole number from 1 to 1000' });
    }
    const plan = r.lines.map(({ itemId, quantity }) => ({ it: items.find((x) => x.id === itemId), need: round3(quantity * n) }));
    const gone = plan.find((p) => !p.it || p.it.deletedAt);
    if (gone) throw new ApiError(`${gone.it?.name ?? 'An ingredient'} has been deleted`, 400, 'INGREDIENT_UNAVAILABLE');
    const short = plan.filter((p) => p.it.currentStock < p.need);
    if (short.length) {
      const list = short.map((p) => `${p.it.name} (need ${p.need}, have ${p.it.currentStock})`).join('; ');
      throw new ApiError(`Not enough stock for: ${list}`, 400, 'INSUFFICIENT_STOCK');
    }
    const now = new Date().toISOString();
    const label = note?.trim() ? `${r.name} x ${n}: ${note.trim()}` : `${r.name} x ${n}`;
    const created = [];
    const alerts = [];
    plan.forEach(({ it, need }) => {
      const before = it.currentStock;
      const after = round3(before - need);
      it.currentStock = after;
      it.updatedAt = now;
      const m = {
        id: newId('mv'), itemId: it.id, itemName: it.name, unitCode: unitOf(it), movementType: 'OUT', reason: 'DAILY_USAGE',
        quantityDelta: -need, stockBefore: before, stockAfter: after, supplierId: null, supplierName: null,
        unitCostAtTime: it.unitCost, note: label, createdAt: now,
      };
      movements.push(m);
      created.push(m);
      if (after <= it.reorderLevel) alerts.push({ itemId: it.id, itemName: it.name, stockAfter: after, stockStatus: computeStatus(after, it.reorderLevel) });
    });
    save();
    return ok({ recipe: { id: r.id, name: r.name }, servings: n, movements: created, alerts, alertTriggered: alerts.length > 0 });
  },
};
