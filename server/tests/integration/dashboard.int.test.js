import "dotenv/config";
import fs from "node:fs/promises";
import pg from "pg";
import request from "supertest";
import { runMigrations, signedInAsOwner } from "../helpers/testDatabase.js";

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

async function getData(path) {
  const res = await request(app).get(`/api/v1/dashboard/${path}`);
  expect(res.status).toBe(200);
  expect(res.body.success).toBe(true);
  return res.body.data;
}

beforeAll(async () => {
  await ensureTestDatabaseExists();

  process.env.DATABASE_URL = databaseUrl(TEST_DB_NAME);
  ({ default: pool } = await import("../../src/config/db.js"));
  app = signedInAsOwner((await import("../../src/app.js")).default, pool);

  const { rows } = await pool.query("SELECT current_database() AS name");
  if (rows[0].name !== TEST_DB_NAME) throw new Error(`Refusing to reset ${rows[0].name}`);

  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await runMigrations(pool);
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
      totalStockValue: 0,
      lowStockItems: [],
      recentActivity: [],
    });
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
