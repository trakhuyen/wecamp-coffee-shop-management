import "dotenv/config";
import fs from "node:fs/promises";
import pg from "pg";
import request from "supertest";

const TEST_DB_NAME = "freshbrew_test_alerts";
const MIGRATION_URL = new URL(
  "../../database/migrations/001_init_core_schema.sql",
  import.meta.url
);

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
let categoryId;
let unitId;
let supplierId;

async function insertReturningId(sql, params = []) {
  const { rows } = await pool.query(`${sql} RETURNING id`, params);
  return rows[0].id;
}

const insertItem = ({ sku, name, stock, reorderLevel, defaultSupplierId = supplierId }) =>
  insertReturningId(
    `INSERT INTO inventory_items
       (category_id, unit_id, default_supplier_id, sku, name, current_stock, reorder_level, unit_cost)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 100000)`,
    [categoryId, unitId, defaultSupplierId, sku, name, stock, reorderLevel]
  );

beforeAll(async () => {
  await ensureTestDatabaseExists();

  process.env.DATABASE_URL = databaseUrl(TEST_DB_NAME);
  ({ default: pool } = await import("../../src/config/db.js"));
  ({ default: app } = await import("../../src/app.js"));

  const { rows } = await pool.query("SELECT current_database() AS name");
  if (rows[0].name !== TEST_DB_NAME) throw new Error(`Refusing to reset ${rows[0].name}`);

  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await pool.query(await fs.readFile(MIGRATION_URL, "utf8"));
});

beforeEach(async () => {
  await pool.query("TRUNCATE users, categories, units, suppliers CASCADE");
  await insertReturningId(
    "INSERT INTO users (full_name, email, role) VALUES ('Shop Owner', 'owner@test.local', 'OWNER')"
  );
  categoryId = await insertReturningId("INSERT INTO categories (name) VALUES ('Coffee Beans')");
  unitId = await insertReturningId("INSERT INTO units (code, name) VALUES ('kg', 'Kilogram')");
  supplierId = await insertReturningId(
    `INSERT INTO suppliers (name, contact_person, phone, email)
     VALUES ('Da Lat Roasters', 'An Nguyen', '0901234567', 'orders@dalat.vn')`
  );
});

afterEach(() => {
  expect(pool.idleCount).toBe(pool.totalCount);
});

afterAll(async () => {
  await pool?.end();
});

describe("Low-stock restock alert trigger & GET /api/v1/items/alerts", () => {
  it("triggers LOW/OUT alert on OUT movement and clears it on IN recovery", async () => {
    const itemId = await insertItem({
      sku: "CF-ARA",
      name: "Arabica Beans",
      stock: 10,
      reorderLevel: 3,
    });

    const outLowRes = await request(app).post("/api/v1/movements").send({
      itemId,
      movementType: "OUT",
      reason: "DAILY_USAGE",
      quantity: 8,
    });

    expect(outLowRes.status).toBe(201);
    expect(outLowRes.body.data.stockStatus).toBe("LOW");
    expect(outLowRes.body.data.alertTriggered).toBe(true);

    const alertsLowRes = await request(app).get("/api/v1/items/alerts");
    expect(alertsLowRes.status).toBe(200);
    expect(alertsLowRes.body.meta).toEqual({ total: 1, lowCount: 1, outCount: 0 });
    expect(alertsLowRes.body.data[0]).toMatchObject({
      id: itemId,
      stockStatus: "LOW",
      currentStock: 2,
      reorderLevel: 3,
      unit: { id: unitId, code: "kg", name: "Kilogram" },
      defaultSupplier: {
        id: supplierId,
        name: "Da Lat Roasters",
        contactPerson: "An Nguyen",
        phone: "0901234567",
        email: "orders@dalat.vn",
      },
    });

    const outZeroRes = await request(app).post("/api/v1/movements").send({
      itemId,
      movementType: "OUT",
      reason: "DAILY_USAGE",
      quantity: 2,
    });

    expect(outZeroRes.status).toBe(201);
    expect(outZeroRes.body.data.stockStatus).toBe("OUT");
    expect(outZeroRes.body.data.alertTriggered).toBe(true);

    const inRecoverRes = await request(app).post("/api/v1/movements").send({
      itemId,
      movementType: "IN",
      reason: "DELIVERY",
      quantity: 20,
    });

    expect(inRecoverRes.status).toBe(201);
    expect(inRecoverRes.body.data.stockStatus).toBe("OK");
    expect(inRecoverRes.body.data.alertTriggered).toBe(false);

    const alertsAfterIn = await request(app).get("/api/v1/items/alerts");
    expect(alertsAfterIn.status).toBe(200);
    expect(alertsAfterIn.body.data).toEqual([]);
    expect(alertsAfterIn.body.meta).toEqual({ total: 0, lowCount: 0, outCount: 0 });
  });

  it("never returns soft-deleted items in GET /api/v1/items/alerts", async () => {
    const activeLowId = await insertItem({
      sku: "CF-ACT",
      name: "Active Low Item",
      stock: 1,
      reorderLevel: 5,
    });
    const deletedOutId = await insertItem({
      sku: "CF-DEL",
      name: "Deleted Out Item",
      stock: 0,
      reorderLevel: 5,
    });

    await request(app).delete(`/api/v1/items/${deletedOutId}`);

    const res = await request(app).get("/api/v1/items/alerts");
    expect(res.status).toBe(200);
    expect(res.body.data.map((i) => i.id)).toEqual([activeLowId]);
    expect(res.body.meta).toEqual({ total: 1, lowCount: 1, outCount: 0 });
  });

  it("sorts OUT items first, then LOW items by lowest stock-to-reorder ratio, and supports status filter", async () => {
    const okId = await insertItem({ sku: "CF-OK", name: "OK Item", stock: 10, reorderLevel: 5 });
    const lowHighRatioId = await insertItem({
      sku: "CF-LOW2",
      name: "Low 80%",
      stock: 4,
      reorderLevel: 5,
    });
    const lowLowRatioId = await insertItem({
      sku: "CF-LOW1",
      name: "Low 20%",
      stock: 2,
      reorderLevel: 10,
    });
    const outId = await insertItem({
      sku: "CF-OUT",
      name: "Out Item",
      stock: 0,
      reorderLevel: 5,
    });

    const allRes = await request(app).get("/api/v1/items/alerts");
    expect(allRes.status).toBe(200);
    expect(allRes.body.data.map((i) => i.id)).toEqual([outId, lowLowRatioId, lowHighRatioId]);
    expect(allRes.body.data.map((i) => i.id)).not.toContain(okId);
    expect(allRes.body.meta).toEqual({ total: 3, lowCount: 2, outCount: 1 });

    const outOnlyRes = await request(app).get("/api/v1/items/alerts?status=OUT");
    expect(outOnlyRes.status).toBe(200);
    expect(outOnlyRes.body.data.map((i) => i.id)).toEqual([outId]);
    expect(outOnlyRes.body.meta).toEqual({ total: 1, lowCount: 0, outCount: 1 });

    const lowOnlyRes = await request(app).get("/api/v1/items/alerts?status=LOW");
    expect(lowOnlyRes.status).toBe(200);
    expect(lowOnlyRes.body.data.map((i) => i.id)).toEqual([lowLowRatioId, lowHighRatioId]);
    expect(lowOnlyRes.body.meta).toEqual({ total: 2, lowCount: 2, outCount: 0 });

    const invalidRes = await request(app).get("/api/v1/items/alerts?status=OK");
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe("VALIDATION_ERROR");
  });
});
