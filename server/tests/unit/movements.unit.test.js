import { jest } from "@jest/globals";
import request from "supertest";
import ownerAuthMock from "../helpers/ownerAuthMock.js";

// The DB is mocked so these run without PostgreSQL.
const query = jest.fn();
jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: { query, on: jest.fn() },
  query,
}));

jest.unstable_mockModule("../../src/middlewares/requireAuth.js", ownerAuthMock);
const { default: app } = await import("../../src/app.js");
const { listMovementsQuerySchema } = await import("../../src/modules/movements/movement.schemas.js");

const ITEM_ID = "8b1c9d1e-1111-4a2b-9c3d-000000000001";
const SUPPLIER_ID = "8b1c9d1e-4444-4a2b-9c3d-000000000004";
const ROW = {
  id: "8b1c9d1e-5555-4a2b-9c3d-000000000005",
  item_id: ITEM_ID,
  item_name: "Arabica Beans",
  item_sku: "CF-ARA",
  unit_code: "kg",
  movement_type: "OUT",
  reason: "DAILY_USAGE",
  quantity_delta: -8,
  stock_before: 10,
  stock_after: 2,
  unit_cost_at_time: 320000,
  supplier_id: null,
  supplier_name: null,
  note: null,
  created_by: "8b1c9d1e-6666-4a2b-9c3d-000000000006",
  created_by_name: "Shop Owner",
  created_at: "2026-12-15T02:30:00.000Z",
};

function mockDb({ rows = [ROW], total = 1 } = {}) {
  query.mockImplementation(async (sql) => (sql.includes("COUNT(*)") ? { rows: [{ total }] } : { rows }));
}

const listCall = () => query.mock.calls.find(([sql]) => !sql.includes("COUNT(*)"));
const countCall = () => query.mock.calls.find(([sql]) => sql.includes("COUNT(*)"));

beforeEach(() => {
  query.mockReset();
  mockDb();
});

describe("listMovementsQuerySchema", () => {
  it("applies paging defaults", () => {
    const { value, error } = listMovementsQuerySchema.validate({});
    expect(error).toBeUndefined();
    expect(value).toEqual({ page: 1, limit: 20 });
  });

  it("accepts a one-day range and normalises the type", () => {
    const { value, error } = listMovementsQuerySchema.validate({ type: "out", from: "2026-12-15", to: "2026-12-15" });
    expect(error).toBeUndefined();
    expect(value).toMatchObject({ type: "OUT", from: "2026-12-15", to: "2026-12-15" });
  });

  it.each([
    ["from after to", { from: "2026-12-16", to: "2026-12-15" }],
    ["unknown type", { type: "TRANSFER" }],
    ["non-ISO date", { from: "15/12/2026" }],
    ["impossible date", { to: "2026-02-30" }],
    ["non-UUID itemId", { itemId: "abc" }],
    ["non-UUID supplierId", { supplierId: "abc" }],
    ["limit above 100", { limit: "101" }],
  ])("rejects %s", (_label, input) => {
    expect(listMovementsQuerySchema.validate(input).error).toBeDefined();
  });
});

describe("GET /api/v1/movements", () => {
  it("returns camelCase movements newest first with page meta", async () => {
    mockDb({ total: 45 });
    const res = await request(app).get("/api/v1/movements?page=2&limit=20");

    expect(res.status).toBe(200);
    expect(res.body.data[0]).toEqual({
      id: ROW.id,
      itemId: ITEM_ID,
      itemName: "Arabica Beans",
      itemSku: "CF-ARA",
      unitCode: "kg",
      movementType: "OUT",
      reason: "DAILY_USAGE",
      quantityDelta: -8,
      stockBefore: 10,
      stockAfter: 2,
      unitCostAtTime: 320000,
      supplierId: null,
      supplierName: null,
      note: null,
      createdBy: ROW.created_by,
      createdByName: "Shop Owner",
      createdAt: ROW.created_at,
    });
    expect(res.body.meta).toEqual({ page: 2, limit: 20, total: 45, totalPages: 3 });

    const [sql, params] = listCall();
    expect(sql).toContain("ORDER BY m.created_at DESC, m.id DESC");
    expect(sql).not.toContain("WHERE");
    expect(params).toEqual([20, 20]);
  });

  it("keeps history of soft-deleted items", async () => {
    await request(app).get("/api/v1/movements");
    expect(listCall()[0]).not.toContain("deleted_at");
  });

  it("combines item, supplier, type and inclusive date filters as parameters", async () => {
    await request(app).get(`/api/v1/movements?itemId=${ITEM_ID}&supplierId=${SUPPLIER_ID}&type=OUT&from=2026-12-10&to=2026-12-15`);
    const [sql, params] = listCall();
    expect(sql).toContain("m.item_id = $1");
    expect(sql).toContain("m.supplier_id = $2");
    expect(sql).toContain("m.movement_type = $3");
    expect(sql).toContain("m.created_at >= $4::date");
    expect(sql).toContain("m.created_at < $5::date + 1");
    expect(params.slice(0, 5)).toEqual([ITEM_ID, SUPPLIER_ID, "OUT", "2026-12-10", "2026-12-15"]);
    expect(countCall()[1]).toEqual([ITEM_ID, SUPPLIER_ID, "OUT", "2026-12-10", "2026-12-15"]);
  });

  it("rejects from > to with 400 VALIDATION_ERROR before touching the DB", async () => {
    const res = await request(app).get("/api/v1/movements?from=2026-12-16&to=2026-12-15");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.message).toBe('"from" must be on or before "to"');
    expect(query).not.toHaveBeenCalled();
  });
});
