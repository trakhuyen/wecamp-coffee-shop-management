import "dotenv/config";
import { jest } from "@jest/globals";
import pg from "pg";
import request from "supertest";
import { runMigrations, signedInAsOwner, tokenFor } from "../helpers/testDatabase.js";

const TEST_DB_NAME = "freshbrew_test_movements";
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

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
let supplierId;
let otherSupplierId;

async function insertReturningId(sql, params = []) {
  const { rows } = await pool.query(`${sql} RETURNING id`, params);
  return rows[0].id;
}

const insertSupplier = (name) =>
  insertReturningId("INSERT INTO suppliers (name) VALUES ($1)", [name]);

const insertItem = ({ stock = 10, reorderLevel = 3, unitCost = 100, defaultSupplierId = null } = {}) =>
  insertReturningId(
    `INSERT INTO inventory_items
       (category_id, unit_id, default_supplier_id, sku, name, current_stock, reorder_level, unit_cost)
     VALUES ($1, $2, $3, 'CF-ARA', 'Arabica Beans', $4, $5, $6)`,
    [categoryId, unitId, defaultSupplierId, stock, reorderLevel, unitCost]
  );

const softDelete = (table, id) =>
  pool.query(`UPDATE ${table} SET deleted_at = NOW() WHERE id = $1`, [id]);

async function readState(itemId) {
  const item = await pool.query("SELECT * FROM inventory_items WHERE id = $1", [itemId]);
  const movements = await pool.query(
    "SELECT * FROM stock_movements WHERE item_id = $1 ORDER BY created_at, id",
    [itemId]
  );
  return { item: item.rows[0], movements: movements.rows };
}

const post = (body) => request(app).post("/api/v1/movements").send(body);

const stockIn = (itemId, fields = {}) =>
  post({ itemId, movementType: "IN", reason: "DELIVERY", quantity: 20, ...fields });
const stockOut = (itemId, fields = {}) =>
  post({ itemId, movementType: "OUT", reason: "DAILY_USAGE", quantity: 8, ...fields });
const adjust = (itemId, fields) =>
  post({ itemId, movementType: "ADJUST", reason: "CORRECTION", ...fields });

async function waitForBlockedRequests(count) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS blocked
       FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock'`
    );
    if (rows[0].blocked === count) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Expected ${count} requests to wait for the item lock`);
}

async function sendWhileItemIsLocked(itemId, requests) {
  const blocker = await pool.connect();
  try {
    await blocker.query("BEGIN");
    await blocker.query("SELECT id FROM inventory_items WHERE id = $1 FOR UPDATE", [itemId]);
    const pending = Promise.all(requests.map((send) => send()));
    await waitForBlockedRequests(requests.length);
    await blocker.query("COMMIT");
    return await pending;
  } finally {
    await blocker.query("ROLLBACK");
    blocker.release();
  }
}

async function expectRejected(itemId, send, status, code) {
  const before = await readState(itemId);
  const res = await send();
  expect(res.status).toBe(status);
  expect(res.body.success).toBe(false);
  expect(res.body.error.code).toBe(code);
  expect(await readState(itemId)).toEqual(before);
  return res;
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
  supplierId = await insertSupplier("Da Lat Roasters");
  otherSupplierId = await insertSupplier("Saigon Roasters");
});

afterEach(() => {
  expect(pool.idleCount).toBe(pool.totalCount);
});

afterAll(async () => {
  await pool?.end();
});

describe("POST /api/v1/movements IN", () => {
  it("adds stock, averages the unit cost and records the supplier", async () => {
    const itemId = await insertItem({ stock: 2, unitCost: 320000, defaultSupplierId: supplierId });

    const res = await stockIn(itemId, {
      unitCost: 298000,
      supplierId: otherSupplierId,
      note: "  Invoice 42  ",
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(Object.keys(res.body.data).sort()).toEqual([
      "alertTriggered",
      "item",
      "movement",
      "stockStatus",
    ]);
    expect(res.body.data.stockStatus).toBe("OK");
    expect(res.body.data.alertTriggered).toBe(false);
    expect(res.body.data.movement).toEqual({
      id: expect.any(String),
      itemId,
      itemName: "Arabica Beans",
      itemSku: "CF-ARA",
      unitCode: "kg",
      movementType: "IN",
      reason: "DELIVERY",
      quantityDelta: 20,
      stockBefore: 2,
      stockAfter: 22,
      unitCostAtTime: 298000,
      supplierId: otherSupplierId,
      supplierName: "Saigon Roasters",
      note: "Invoice 42",
      createdBy: ownerId,
      createdByName: "Shop Owner",
      createdAt: expect.any(String),
    });
    expect(res.body.data.item).toMatchObject({ id: itemId, currentStock: 22, unitCost: 300000 });

    const { item, movements } = await readState(itemId);
    expect(item).toMatchObject({ current_stock: 22, unit_cost: 300000 });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      stock_before: 2,
      stock_after: 22,
      quantity_delta: 20,
      unit_cost_at_time: 298000,
      supplier_id: otherSupplierId,
      created_by: ownerId,
    });
  });

  it("returns the same item as GET /items/:id", async () => {
    const itemId = await insertItem({ defaultSupplierId: supplierId });

    const res = await stockIn(itemId);
    const getRes = await request(app).get(`/api/v1/items/${itemId}`);

    expect(getRes.status).toBe(200);
    expect(res.body.data.item).toEqual(getRes.body.data);
  });

  it("uses the import cost when the item has no stock", async () => {
    const itemId = await insertItem({ stock: 0, unitCost: 100 });
    const res = await stockIn(itemId, { unitCost: 150 });
    expect(res.status).toBe(201);
    expect(res.body.data.item.unitCost).toBe(150);
  });

  it("keeps the item cost and saves it on the movement when unitCost is omitted", async () => {
    const itemId = await insertItem({ unitCost: 100 });
    const res = await stockIn(itemId);
    expect(res.status).toBe(201);
    expect(res.body.data.item.unitCost).toBe(100);
    expect(res.body.data.movement.unitCostAtTime).toBe(100);
  });

  it("falls back to the default supplier", async () => {
    const itemId = await insertItem({ defaultSupplierId: supplierId });
    const res = await stockIn(itemId);
    expect(res.status).toBe(201);
    expect(res.body.data.movement).toMatchObject({ supplierId, supplierName: "Da Lat Roasters" });
  });

  it("saves no supplier when the default supplier was deleted", async () => {
    const itemId = await insertItem({ defaultSupplierId: supplierId });
    await softDelete("suppliers", supplierId);
    const res = await stockIn(itemId);
    expect(res.status).toBe(201);
    expect(res.body.data.movement).toMatchObject({ supplierId: null, supplierName: null });
  });

  it("returns 404 for an unknown or deleted supplier", async () => {
    const itemId = await insertItem();
    await softDelete("suppliers", otherSupplierId);

    for (const id of [UNKNOWN_ID, otherSupplierId]) {
      await expectRejected(itemId, () => stockIn(itemId, { supplierId: id }), 404, "NOT_FOUND");
    }
  });

  it("returns 400 when the resulting stock exceeds the column limit", async () => {
    const itemId = await insertItem({ stock: 10 });
    await expectRejected(
      itemId,
      () => stockIn(itemId, { quantity: 999999999.999 }),
      400,
      "VALIDATION_ERROR"
    );
  });
});

describe("POST /api/v1/movements OUT", () => {
  it("subtracts stock without a supplier and keeps the unit cost", async () => {
    const itemId = await insertItem({ stock: 10, unitCost: 100, defaultSupplierId: supplierId });

    const res = await stockOut(itemId);

    expect(res.status).toBe(201);
    expect(res.body.data.movement).toMatchObject({
      movementType: "OUT",
      quantityDelta: -8,
      stockBefore: 10,
      stockAfter: 2,
      unitCostAtTime: 100,
      supplierId: null,
      note: null,
    });
    expect(res.body.data.item).toMatchObject({ currentStock: 2, unitCost: 100 });
  });

  it("allows taking all remaining stock", async () => {
    const itemId = await insertItem({ stock: 8 });
    const res = await stockOut(itemId);
    expect(res.status).toBe(201);
    expect(res.body.data.item.currentStock).toBe(0);
  });

  it("handles decimal quantities without rounding errors", async () => {
    const itemId = await insertItem({ stock: 0.3 });
    const res = await stockOut(itemId, { quantity: 0.1 });
    expect(res.status).toBe(201);
    expect(res.body.data.movement.stockAfter).toBe(0.2);
    expect(res.body.data.item.currentStock).toBe(0.2);
  });

  it("returns 400 INSUFFICIENT_STOCK and changes nothing when quantity exceeds stock", async () => {
    const itemId = await insertItem({ stock: 5 });
    await expectRejected(itemId, () => stockOut(itemId), 400, "INSUFFICIENT_STOCK");
  });
});

describe("POST /api/v1/movements ADJUST", () => {
  it.each([
    ["a lower actualCounted", { actualCounted: 7.5 }, -2.5, 7.5],
    ["a higher actualCounted", { actualCounted: 12 }, 2, 12],
    ["an actualCounted of 0", { actualCounted: 0 }, -10, 0],
    ["a signed quantityDelta", { quantityDelta: -1.25 }, -1.25, 8.75],
  ])("records the difference for %s", async (_label, fields, quantityDelta, stockAfter) => {
    const itemId = await insertItem({ stock: 10, unitCost: 100 });

    const res = await adjust(itemId, fields);

    expect(res.status).toBe(201);
    expect(res.body.data.movement).toMatchObject({
      movementType: "ADJUST",
      quantityDelta,
      stockBefore: 10,
      stockAfter,
      unitCostAtTime: 100,
      supplierId: null,
    });
    expect(res.body.data.item).toMatchObject({ currentStock: stockAfter, unitCost: 100 });
  });

  it.each([
    ["actualCounted equals the current stock", { actualCounted: 10 }],
    ["quantityDelta is 0", { quantityDelta: 0 }],
  ])("returns 400 NO_STOCK_CHANGE when %s", async (_label, fields) => {
    const itemId = await insertItem({ stock: 10 });
    await expectRejected(itemId, () => adjust(itemId, fields), 400, "NO_STOCK_CHANGE");
  });

  it("returns 400 INSUFFICIENT_STOCK when quantityDelta goes below zero", async () => {
    const itemId = await insertItem({ stock: 10 });
    await expectRejected(
      itemId,
      () => adjust(itemId, { quantityDelta: -10.001 }),
      400,
      "INSUFFICIENT_STOCK"
    );
  });
});

describe("POST /api/v1/movements errors", () => {
  it("returns 400 VALIDATION_ERROR for an invalid body", async () => {
    const itemId = await insertItem();
    await expectRejected(
      itemId,
      () => stockOut(itemId, { reason: "DELIVERY" }),
      400,
      "VALIDATION_ERROR"
    );
  });

  it("returns 404 for an unknown item", async () => {
    const res = await stockOut(UNKNOWN_ID);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("returns 404 for a deleted item", async () => {
    const itemId = await insertItem();
    await softDelete("inventory_items", itemId);
    await expectRejected(itemId, () => stockOut(itemId), 404, "NOT_FOUND");
  });

  it("returns 401 when the signed-in account was locked after login", async () => {
    const itemId = await insertItem();
    const token = tokenFor({ id: ownerId, role: "OWNER" });
    await pool.query("UPDATE users SET is_active = FALSE");
    const send = () => stockOut(itemId).set("Authorization", `Bearer ${token}`);
    await expectRejected(itemId, send, 401, "UNAUTHORIZED");
  });

  it("rolls back the stock update when saving the movement fails", async () => {
    const itemId = await insertItem();
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    await pool.query(
      "ALTER TABLE stock_movements ADD CONSTRAINT chk_test_failure CHECK (note <> 'fail')"
    );
    try {
      await expectRejected(itemId, () => stockOut(itemId, { note: "fail" }), 500, "INTERNAL_ERROR");
    } finally {
      await pool.query("ALTER TABLE stock_movements DROP CONSTRAINT chk_test_failure");
      log.mockRestore();
    }
  });
});

describe("POST /api/v1/movements concurrency", () => {
  it("lets only one of two simultaneous OUT requests through when both exceed stock", async () => {
    const itemId = await insertItem({ stock: 10 });

    const responses = await sendWhileItemIsLocked(itemId, [
      () => stockOut(itemId, { quantity: 6 }),
      () => stockOut(itemId, { quantity: 6 }),
    ]);

    expect(responses.map((res) => res.status).sort()).toEqual([201, 400]);
    expect(responses.find((res) => res.status === 400).body.error.code).toBe("INSUFFICIENT_STOCK");

    const { item, movements } = await readState(itemId);
    expect(item.current_stock).toBe(4);
    expect(movements).toHaveLength(1);
  });

  it("keeps the history in order and each response consistent under simultaneous requests", async () => {
    const itemId = await insertItem({ stock: 10 });

    const responses = await sendWhileItemIsLocked(
      itemId,
      Array.from({ length: 8 }, () => () => stockOut(itemId, { quantity: 1 }))
    );

    for (const res of responses) {
      expect(res.status).toBe(201);
      expect(res.body.data.item.currentStock).toBe(res.body.data.movement.stockAfter);
    }

    const { item, movements } = await readState(itemId);
    expect(item.current_stock).toBe(2);
    expect(movements.map((m) => m.stock_after)).toEqual([9, 8, 7, 6, 5, 4, 3, 2]);
  });
});

describe("GET /api/v1/items/:id/movements", () => {
  const history = (itemId, query = "") =>
    request(app).get(`/api/v1/items/${itemId}/movements${query}`);

  it("returns only this item's movements, newest first, with page meta", async () => {
    const itemId = await insertItem({ stock: 10 });
    const otherItemId = await insertReturningId(
      `INSERT INTO inventory_items (category_id, unit_id, sku, name, current_stock)
       VALUES ($1, $2, 'CF-ROB', 'Robusta Beans', 10)`,
      [categoryId, unitId]
    );
    await stockOut(itemId, { quantity: 8 });
    await stockOut(otherItemId, { quantity: 1 });
    await stockIn(itemId, { quantity: 20 });
    await adjust(itemId, { actualCounted: 21.5 });

    const res = await history(itemId);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.map((m) => [m.itemId, m.movementType, m.stockAfter])).toEqual([
      [itemId, "ADJUST", 21.5],
      [itemId, "IN", 22],
      [itemId, "OUT", 2],
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 3, totalPages: 1 });
  });

  it("returns the movement exactly as POST /movements returned it", async () => {
    const itemId = await insertItem({ defaultSupplierId: supplierId });
    const created = await stockIn(itemId, { unitCost: 120, note: "Invoice 42" });

    const res = await history(itemId);

    expect(res.body.data).toEqual([created.body.data.movement]);
  });

  it("splits the history into pages", async () => {
    const itemId = await insertItem({ stock: 10 });
    for (let i = 0; i < 3; i += 1) await stockOut(itemId, { quantity: 1 });

    const res = await history(itemId, "?page=2&limit=2");

    expect(res.status).toBe(200);
    expect(res.body.data.map((m) => m.stockAfter)).toEqual([9]);
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it("returns an empty list for an item without movements", async () => {
    const res = await history(await insertItem());
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
  });

  it("returns 404 for an unknown item", async () => {
    const res = await history(UNKNOWN_ID);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("returns 404 for a deleted item but keeps its rows in GET /movements", async () => {
    const itemId = await insertItem();
    await stockOut(itemId);
    await softDelete("inventory_items", itemId);

    const res = await history(itemId);
    const allRes = await request(app).get(`/api/v1/movements?itemId=${itemId}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(allRes.status).toBe(200);
    expect(allRes.body.data).toHaveLength(1);
  });

  it.each(["?limit=0", "?limit=101", "?page=0", "?page=abc", "?type=IN"])(
    "returns 400 VALIDATION_ERROR for %s",
    async (query) => {
      const res = await history(await insertItem(), query);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
  );

  it("returns 400 VALIDATION_ERROR for a non-UUID id", async () => {
    const res = await history("abc");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
