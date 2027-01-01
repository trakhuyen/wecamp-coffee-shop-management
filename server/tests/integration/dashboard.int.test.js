import "dotenv/config";
import fs from "node:fs/promises";
import jwt from "jsonwebtoken";
import pg from "pg";
import request from "supertest";

process.env.JWT_SECRET = process.env.JWT_SECRET || "int-test-jwt-secret";

const TEST_DB_NAME = "freshbrew_test_dashboard";
const readSql = (path) => fs.readFile(new URL(`../../database/${path}`, import.meta.url), "utf8");

function databaseUrl(name) {
  const baseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!baseUrl) throw new Error("DATABASE_URL or TEST_DATABASE_URL must be set in server/.env");
  const url = new URL(baseUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

async function ensureTestDatabaseExists() {
  const admin = new pg.Client({ connectionString: databaseUrl("postgres") });
  await admin.connect();
  try {
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      TEST_DB_NAME,
    ]);
    if (rowCount === 0) await admin.query(`CREATE DATABASE ${TEST_DB_NAME}`);
  } finally {
    await admin.end();
  }
}

let app;
let pool;
let ownerId;
let categoryId;
let unitId;

async function insertReturningId(sql, params = []) {
  const { rows } = await pool.query(`${sql} RETURNING id`, params);
  return rows[0].id;
}

const insertItem = (name, { stock = 10, reorderLevel = 3, unitCost = 100 } = {}) =>
  insertReturningId(
    `INSERT INTO inventory_items
       (category_id, unit_id, sku, name, current_stock, reorder_level, unit_cost)
     VALUES ($1, $2, $3, $3, $4, $5, $6)`,
    [categoryId, unitId, name, stock, reorderLevel, unitCost]
  );

// Noon of the day `daysAgo` days before today, so the day never depends on when the test runs.
const insertMovement = (itemId, delta, { daysAgo = 0, type = delta < 0 ? "OUT" : "IN" } = {}) =>
  insertReturningId(
    `INSERT INTO stock_movements
       (item_id, created_by, movement_type, reason, quantity_delta, stock_before, stock_after, created_at)
     VALUES ($1, $2, $3::varchar,
             CASE $3::varchar WHEN 'OUT' THEN 'DAILY_USAGE' WHEN 'IN' THEN 'DELIVERY' ELSE 'CORRECTION' END,
             $4::numeric, 1000, 1000 + $4::numeric, CURRENT_DATE - $5::int + INTERVAL '12 hours')`,
    [itemId, ownerId, type, delta, daysAgo]
  );

const softDelete = (id) =>
  pool.query("UPDATE inventory_items SET deleted_at = NOW() WHERE id = $1", [id]);

async function getData(path, role = null) {
  const req = request(app).get(`/api/v1/dashboard/${path}`);
  if (role) {
    const token = jwt.sign({ role }, process.env.JWT_SECRET, {
      subject: ownerId,
      expiresIn: "1h",
    });
    req.set("Authorization", `Bearer ${token}`);
  }
  const res = await req;
  expect(res.status).toBe(200);
  expect(res.body.success).toBe(true);
  return res.body.data;
}

beforeAll(async () => {
  await ensureTestDatabaseExists();

  process.env.DATABASE_URL = databaseUrl(TEST_DB_NAME);
  ({ default: pool } = await import("../../src/config/db.js"));
  ({ default: app } = await import("../../src/app.js"));

  const { rows } = await pool.query("SELECT current_database() AS name");
  if (rows[0].name !== TEST_DB_NAME) throw new Error(`Refusing to reset ${rows[0].name}`);

  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await pool.query(await readSql("migrations/001_init_core_schema.sql"));
});

beforeEach(async () => {
  await pool.query("TRUNCATE users, categories, units, suppliers CASCADE");
  ownerId = await insertReturningId(
    "INSERT INTO users (full_name, email, role) VALUES ('Shop Owner', 'owner@test.local', 'OWNER')"
  );
  categoryId = await insertReturningId("INSERT INTO categories (name) VALUES ('Coffee Beans')");
  unitId = await insertReturningId("INSERT INTO units (code, name) VALUES ('kg', 'Kilogram')");
});

afterAll(async () => {
  await pool?.end();
});

describe("GET /api/v1/dashboard/summary", () => {
  it("returns zeros and empty lists when there is no data", async () => {
    expect(await getData("summary")).toEqual({
      totalItems: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      todayMovementsCount: 0,
      totalStockValue: 0,
      lowStockItems: [],
      recentActivity: [],
    });
  });

  it("omits totalStockValue for STAFF and returns todayMovementsCount", async () => {
    const itemId = await insertItem("Arabica Beans", { stock: 10, unitCost: 300000 });
    await insertMovement(itemId, -2, { daysAgo: 0 });
    await insertMovement(itemId, -1, { daysAgo: 1 });

    const staffSummary = await getData("summary", "STAFF");
    expect(staffSummary.todayMovementsCount).toBe(1);
    expect(staffSummary).not.toHaveProperty("totalStockValue");
  });

  it("counts items by status and rounds the total stock value to 2 decimals", async () => {
    await insertItem("Above level", { stock: 3.001, reorderLevel: 3, unitCost: 10.55 });
    await insertItem("At level", { stock: 3, reorderLevel: 3, unitCost: 100 });
    await insertItem("Empty", { stock: 0, reorderLevel: 0, unitCost: 999 });

    const data = await getData("summary");
    expect(data).toMatchObject({ totalItems: 3, lowStockCount: 1, outOfStockCount: 1 });
    // 3.001 * 10.55 + 3 * 100 = 331.66055
    expect(data.totalStockValue).toBe(331.66);
  });

  it("lists OUT items first, then LOW items by lowest stock-to-reorder ratio", async () => {
    await insertItem("Low 80%", { stock: 4, reorderLevel: 5 });
    await insertItem("Low 20%", { stock: 10, reorderLevel: 50 });
    await insertItem("Out", { stock: 0, reorderLevel: 5 });
    await insertItem("Fine", { stock: 6, reorderLevel: 5 });

    const { lowStockItems } = await getData("summary");
    expect(lowStockItems.map((i) => [i.name, i.stockStatus])).toEqual([
      ["Out", "OUT"],
      ["Low 20%", "LOW"],
      ["Low 80%", "LOW"],
    ]);
  });

  it("returns the 10 newest movements with item, unit and creator names", async () => {
    const itemId = await insertItem("Arabica Beans");
    const ids = [];
    for (let daysAgo = 0; daysAgo < 11; daysAgo += 1) {
      ids.push(await insertMovement(itemId, -1, { daysAgo }));
    }

    const { recentActivity } = await getData("summary");
    expect(recentActivity.map((m) => m.id)).toEqual(ids.slice(0, 10));
    expect(recentActivity[0]).toMatchObject({
      itemName: "Arabica Beans",
      unitCode: "kg",
      createdByName: "Shop Owner",
      movementType: "OUT",
      quantityDelta: -1,
    });
  });

  it("leaves a soft-deleted item out of every figure", async () => {
    const keptId = await insertItem("Kept", { stock: 10, reorderLevel: 3, unitCost: 100 });
    const deletedId = await insertItem("Deleted", { stock: 2, reorderLevel: 3, unitCost: 50 });
    await insertMovement(keptId, -1, { daysAgo: 1 });
    await insertMovement(deletedId, -1);
    expect(await getData("summary")).toMatchObject({
      totalItems: 2,
      lowStockCount: 1,
      totalStockValue: 1100,
    });

    await softDelete(deletedId);

    const data = await getData("summary");
    expect(data).toMatchObject({
      totalItems: 1,
      lowStockCount: 0,
      totalStockValue: 1000,
      lowStockItems: [],
    });
    expect(data.recentActivity.map((m) => m.itemId)).toEqual([keptId]);
  });

  it("matches the demo seed data", async () => {
    await pool.query("TRUNCATE users, categories, units, suppliers CASCADE");
    await pool.query(await readSql("seeds/001_dev_seed.sql"));
    const { rows } = await pool.query("SELECT current_stock, unit_cost FROM inventory_items");
    const expectedValue = rows.reduce((sum, r) => sum + r.current_stock * r.unit_cost, 0);

    const data = await getData("summary");
    expect(data).toMatchObject({ totalItems: 12, lowStockCount: 4, outOfStockCount: 1 });
    expect(data.totalStockValue).toBeCloseTo(expectedValue, 2);
    expect(data.lowStockItems).toHaveLength(5);
    expect(data.recentActivity).toHaveLength(10);
  });
});

describe("GET /api/v1/dashboard/usage-stats", () => {
  it.each([
    ["usage-stats", 7],
    ["usage-stats?days=30", 30],
  ])("%s returns %i consecutive days with zero totals when nothing was used", async (path, days) => {
    const { rows } = await pool.query(
      `SELECT to_char(CURRENT_DATE - n, 'YYYY-MM-DD') AS date
       FROM generate_series($1::int - 1, 0, -1) AS n`,
      [days]
    );
    expect(await getData(path)).toEqual({
      days,
      dailyUsage: rows.map(({ date }) => ({ date, totalQuantity: 0, movementCount: 0 })),
      topUsedItems: [],
    });
  });

  it("totals only OUT movements inside the period, grouped by day", async () => {
    const itemId = await insertItem("Arabica Beans");
    await insertMovement(itemId, -1.5);
    await insertMovement(itemId, -2.25);
    await insertMovement(itemId, -4, { daysAgo: 6 });
    await insertMovement(itemId, -100, { daysAgo: 7 });
    await insertMovement(itemId, 50);
    await insertMovement(itemId, -5, { type: "ADJUST" });

    const week = await getData("usage-stats?days=7");
    expect(week.dailyUsage.map((d) => d.totalQuantity)).toEqual([4, 0, 0, 0, 0, 0, 3.75]);
    expect(week.dailyUsage.map((d) => d.movementCount)).toEqual([1, 0, 0, 0, 0, 0, 2]);
    expect(week.topUsedItems).toEqual([
      {
        itemId,
        itemName: "Arabica Beans",
        itemSku: "Arabica Beans",
        unitCode: "kg",
        totalUsed: 7.75,
        movementCount: 3,
      },
    ]);

    const month = await getData("usage-stats?days=30");
    expect(month.topUsedItems[0].totalUsed).toBe(107.75);
  });

  it("returns the 5 most used active items, highest quantity first", async () => {
    for (const quantity of [1, 2, 3, 4, 5, 6]) {
      await insertMovement(await insertItem(`Item ${quantity}`), -quantity);
    }
    const deletedId = await insertItem("Deleted");
    await insertMovement(deletedId, -100);
    await softDelete(deletedId);

    const { topUsedItems, dailyUsage } = await getData("usage-stats");
    expect(topUsedItems.map((i) => i.totalUsed)).toEqual([6, 5, 4, 3, 2]);
    // Past usage of a deleted item still happened, so the daily total keeps it.
    expect(dailyUsage.at(-1).totalQuantity).toBe(121);
  });
});

describe("Role-based Owner & Staff dashboard chart endpoints", () => {
  it("blocks STAFF from reading Owner financial endpoints with 403 FORBIDDEN", async () => {
    const staffToken = jwt.sign({ role: "STAFF" }, process.env.JWT_SECRET, {
      subject: ownerId,
      expiresIn: "1h",
    });

    for (const path of ["stock-value", "usage-value", "usage-value?granularity=month"]) {
      const res = await request(app)
        .get(`/api/v1/dashboard/${path}`)
        .set("Authorization", `Bearer ${staffToken}`);
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    }
  });

  it("returns Owner stock value grouped by category and excludes soft-deleted items", async () => {
    const dairyId = await insertReturningId("INSERT INTO categories (name) VALUES ('Dairy')");
    await insertItem("Arabica Beans", { stock: 4.5, unitCost: 320000 });
    await insertItem("Robusta Beans", { stock: 1.2, unitCost: 180000 });
    const deletedId = await insertItem("Deleted Beans", { stock: 5, unitCost: 500000 });
    await softDelete(deletedId);
    await insertReturningId(
      `INSERT INTO inventory_items
         (category_id, unit_id, sku, name, current_stock, reorder_level, unit_cost)
       VALUES ($1, $2, 'DA-MLK', 'Fresh Milk', 10, 4, 38000)`,
      [dairyId, unitId]
    );

    const data = await getData("stock-value", "OWNER");
    expect(data).toEqual({
      totalValue: 2036000,
      categories: [
        { categoryId, categoryName: "Coffee Beans", itemCount: 2, totalValue: 1656000 },
        { categoryId: dairyId, categoryName: "Dairy", itemCount: 1, totalValue: 380000 },
      ],
    });
  });

  it("returns zero-filled Usage Value buckets for day (7), week (8) and month (6) using snapshot or item unit_cost", async () => {
    const itemId = await insertItem("Arabica Beans", { stock: 20, unitCost: 300000 });

    // Today: 1.5 kg * snapshot 320,000 = 480,000; plus 0.5 kg with NULL snapshot -> fallback 300,000 = 150,000 => 630,000
    await pool.query(
      `INSERT INTO stock_movements
         (item_id, created_by, movement_type, reason, quantity_delta, stock_before, stock_after, unit_cost_at_time, created_at)
       VALUES ($1, $2, 'OUT', 'DAILY_USAGE', -1.5, 20, 18.5, 320000, CURRENT_DATE + INTERVAL '10 hours')`,
      [itemId, ownerId]
    );
    await insertMovement(itemId, -0.5, { daysAgo: 0, type: "OUT" });

    // 6 days ago: 2 kg * fallback 300,000 = 600,000
    await insertMovement(itemId, -2, { daysAgo: 6, type: "OUT" });

    // Excluded: IN movement and ADJUST movement
    await insertMovement(itemId, 10, { daysAgo: 0, type: "IN" });
    await insertMovement(itemId, -1, { daysAgo: 1, type: "ADJUST" });

    const dayData = await getData("usage-value?granularity=day", "OWNER");
    expect(dayData.granularity).toBe("day");
    expect(dayData.buckets).toHaveLength(7);
    expect(dayData.buckets.map((b) => b.totalValue)).toEqual([600000, 0, 0, 0, 0, 0, 630000]);
    expect(dayData.totalValue).toBe(1230000);
    expect(dayData.averageValue).toBe(175714.29);

    const weekData = await getData("usage-value?granularity=week", "OWNER");
    expect(weekData.granularity).toBe("week");
    expect(weekData.buckets).toHaveLength(8);
    expect(weekData.buckets.every((b) => /^W\d{2}$/.test(b.label))).toBe(true);
    expect(weekData.totalValue).toBe(1230000);

    const monthData = await getData("usage-value?granularity=month", "OWNER");
    expect(monthData.granularity).toBe("month");
    expect(monthData.buckets).toHaveLength(6);
    expect(monthData.buckets.every((b) => /^\d{2}\/\d{4}$/.test(b.label))).toBe(true);
    expect(monthData.totalValue).toBe(1230000);
  });

  it("counts Staff stock-status accurately and omits all financial/cost fields", async () => {
    await insertItem("Healthy 1", { stock: 10, reorderLevel: 3, unitCost: 200000 });
    await insertItem("Healthy 2", { stock: 5, reorderLevel: 3, unitCost: 100000 });
    await insertItem("Low 1", { stock: 3, reorderLevel: 3, unitCost: 150000 });
    await insertItem("Out 1", { stock: 0, reorderLevel: 4, unitCost: 500000 });
    const deletedId = await insertItem("Deleted Out", { stock: 0, reorderLevel: 4, unitCost: 900000 });
    await softDelete(deletedId);

    const data = await getData("stock-status", "STAFF");
    expect(data).toEqual({
      totalItems: 4,
      statuses: [
        { status: "OK", label: "In Stock", count: 2 },
        { status: "LOW", label: "Low Stock", count: 1 },
        { status: "OUT", label: "Out of Stock", count: 1 },
      ],
    });
    expect(JSON.stringify(data)).not.toMatch(/unitCost|unit_cost|totalValue|total_value|currency|VNĐ/i);
  });

  it("returns Staff restock-items with native units and strictly omits all financial/cost fields", async () => {
    const litreId = await insertReturningId("INSERT INTO units (code, name) VALUES ('L', 'Litre')");
    await insertItem("Healthy Beans", { stock: 12, reorderLevel: 4, unitCost: 320000 });
    await insertItem("Out Beans", { stock: 0, reorderLevel: 4, unitCost: 320000 });
    await insertReturningId(
      `INSERT INTO inventory_items
         (category_id, unit_id, sku, name, current_stock, reorder_level, unit_cost)
       VALUES ($1, $2, 'DA-MLK', 'Fresh Milk', 2, 8, 38000)`,
      [categoryId, litreId]
    );

    const data = await getData("restock-items", "STAFF");
    expect(data.items).toHaveLength(2);
    expect(data.items.map((i) => [i.name, i.currentStock, i.reorderLevel, i.unitCode, i.stockStatus])).toEqual([
      ["Out Beans", 0, 4, "kg", "OUT"],
      ["Fresh Milk", 2, 8, "L", "LOW"],
    ]);
    expect(JSON.stringify(data)).not.toMatch(/unitCost|unit_cost|totalValue|total_value|currency|VNĐ/i);
  });
});
