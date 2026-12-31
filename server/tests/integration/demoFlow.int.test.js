import { jest } from "@jest/globals";
import request from "supertest";
import { setupTestApp, signedInAsOwner } from "../helpers/testDatabase.js";

// Steps follow the Primary Demo Flow in docs/convention/testing.md and run in order on one item.
// Dashboard figures are covered by the dashboard module tests.
describe("Primary Demo Flow", () => {
  let app;
  let pool;
  let categoryId;
  let unitId;
  let itemId;

  const move = (body) => request(app).post("/api/v1/movements").send({ itemId, ...body });
  const alertIds = async () => {
    const res = await request(app).get("/api/v1/items/alerts");
    expect(res.status).toBe(200);
    return res.body.data.map((item) => item.id);
  };

  beforeAll(async () => {
    ({ app, pool } = await setupTestApp("freshbrew_test_demo"));
    await pool.query(
      `INSERT INTO users (full_name, email, role) VALUES ('Shop Owner', 'owner@test.local', 'OWNER')`
    );
    await pool.query("INSERT INTO categories (name) VALUES ('Coffee')");
    await pool.query("INSERT INTO units (code, name) VALUES ('kg', 'Kilogram')");
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("loads the categories and units offered by the Add Item form", async () => {
    const categories = await request(app).get("/api/v1/categories");
    const units = await request(app).get("/api/v1/units");
    expect(categories.body.data.map((c) => c.name)).toEqual(["Coffee"]);
    expect(units.body.data.map((u) => u.code)).toEqual(["kg"]);
    categoryId = categories.body.data[0].id;
    unitId = units.body.data[0].id;
  });

  it("creates Arabica Beans with 10 kg and no alert", async () => {
    const res = await request(app).post("/api/v1/items").send({
      name: "Arabica Beans",
      categoryId,
      unitId,
      initialStock: 10,
      reorderLevel: 3,
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ currentStock: 10, stockStatus: "OK" });
    itemId = res.body.data.id;
    expect(await alertIds()).toEqual([]);
  });

  it("takes out 8 kg and raises a LOW alert", async () => {
    const res = await move({ movementType: "OUT", reason: "DAILY_USAGE", quantity: 8 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      item: { currentStock: 2 },
      stockStatus: "LOW",
      alertTriggered: true,
    });
    expect(await alertIds()).toEqual([itemId]);
  });

  it("blocks taking out 5 kg more and keeps the stock at 2 kg", async () => {
    const res = await move({ movementType: "OUT", reason: "DAILY_USAGE", quantity: 5 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INSUFFICIENT_STOCK");
    const item = await request(app).get(`/api/v1/items/${itemId}`);
    expect(item.body.data.currentStock).toBe(2);
  });

  it("receives 20 kg and clears the alert", async () => {
    const res = await move({ movementType: "IN", reason: "DELIVERY", quantity: 20 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      item: { currentStock: 22 },
      stockStatus: "OK",
      alertTriggered: false,
    });
    expect(await alertIds()).toEqual([]);
  });

  it("finds the item by search, category and status", async () => {
    const res = await request(app)
      .get("/api/v1/items")
      .query({ search: "beans", categoryId, status: "OK" });
    expect(res.status).toBe(200);
    expect(res.body.data.map((item) => item.id)).toEqual([itemId]);
  });

  it("keeps the item and its full history after the server restarts", async () => {
    await pool.end();
    jest.resetModules();
    ({ default: pool } = await import("../../src/config/db.js"));
    app = signedInAsOwner((await import("../../src/app.js")).default, pool);

    const item = await request(app).get(`/api/v1/items/${itemId}`);
    expect(item.body.data).toMatchObject({ name: "Arabica Beans", currentStock: 22 });

    const history = await request(app).get(`/api/v1/items/${itemId}/movements`);
    expect(
      history.body.data.map((m) => [m.movementType, m.reason, m.stockBefore, m.stockAfter])
    ).toEqual([
      ["IN", "DELIVERY", 2, 22],
      ["OUT", "DAILY_USAGE", 10, 2],
      ["IN", "INITIAL_STOCK", 0, 10],
    ]);
  });
});
