import { jest } from "@jest/globals";
import request from "supertest";
import ownerAuthMock from "../helpers/ownerAuthMock.js";

// The DB is mocked so these run without PostgreSQL; SQL against a real schema
// belongs in tests/integration once 001_init_core_schema.sql is filled in.
const query = jest.fn();
jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: { query, on: jest.fn() },
  query,
}));

jest.unstable_mockModule("../../src/middlewares/requireAuth.js", ownerAuthMock);
const { default: app } = await import("../../src/app.js");
const { listItemsQuerySchema } = await import("../../src/modules/items/item.schemas.js");

const ROW = {
  id: "8b1c9d1e-1111-4a2b-9c3d-000000000001",
  sku: "CF-ARA",
  name: "Arabica Beans",
  category_id: "8b1c9d1e-2222-4a2b-9c3d-000000000002",
  category_name: "Coffee beans",
  unit_id: "8b1c9d1e-3333-4a2b-9c3d-000000000003",
  unit_code: "kg",
  unit_name: "Kilogram",
  default_supplier_id: null,
  default_supplier_name: null,
  current_stock: 2,
  reorder_level: 3,
  unit_cost: 320000,
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-02T00:00:00.000Z",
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

describe("listItemsQuerySchema", () => {
  it("applies defaults for paging and sorting", () => {
    const { value, error } = listItemsQuerySchema.validate({});
    expect(error).toBeUndefined();
    expect(value).toEqual({ sortBy: "name", sortOrder: "asc", page: 1, limit: 20 });
  });

  it("converts query strings to numbers and normalises case", () => {
    const { value } = listItemsQuerySchema.validate({ page: "2", limit: "50", status: "low", sortOrder: "DESC" });
    expect(value).toMatchObject({ page: 2, limit: 50, status: "LOW", sortOrder: "desc" });
  });

  it("accepts comma-separated stock statuses and deduplicates them", () => {
    const { value, error } = listItemsQuerySchema.validate({ status: "low,out,low" });
    expect(error).toBeUndefined();
    expect(value.status).toBe("LOW,OUT");
  });

  it.each([
    ["limit above 100", { limit: "101" }],
    ["limit 0", { limit: "0" }],
    ["page 0", { page: "0" }],
    ["unknown status", { status: "EMPTY" }],
    ["partially unknown status list", { status: "LOW,EMPTY" }],
    ["empty status list", { status: "," }],
    ["unknown sortBy", { sortBy: "sku; DROP TABLE inventory_items" }],
    ["non-UUID categoryId", { categoryId: "abc" }],
    ["unknown parameter", { foo: "bar" }],
  ])("rejects %s", (_label, input) => {
    expect(listItemsQuerySchema.validate(input).error).toBeDefined();
  });
});

describe("GET /api/v1/items", () => {
  it("returns camelCase items with page meta", async () => {
    mockDb({ total: 21 });
    const res = await request(app).get("/api/v1/items?limit=10&page=2");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data[0]).toEqual({
      id: ROW.id,
      sku: "CF-ARA",
      name: "Arabica Beans",
      categoryId: ROW.category_id,
      categoryName: "Coffee beans",
      unitId: ROW.unit_id,
      unitCode: "kg",
      unitName: "Kilogram",
      defaultSupplierId: null,
      defaultSupplierName: null,
      currentStock: 2,
      reorderLevel: 3,
      unitCost: 320000,
      stockStatus: "LOW",
      createdAt: ROW.created_at,
      updatedAt: ROW.updated_at,
    });
    expect(res.body.meta).toEqual({ page: 2, limit: 10, total: 21, totalPages: 3 });
  });

  it("only lists active items and pages with LIMIT/OFFSET", async () => {
    await request(app).get("/api/v1/items?limit=10&page=3");
    const [sql, params] = listCall();
    expect(sql).toContain("i.deleted_at IS NULL");
    expect(sql).toMatch(/LIMIT \$1 OFFSET \$2/);
    expect(params).toEqual([10, 20]);
    expect(countCall()[1]).toEqual([]);
  });

  it("searches name, SKU and category name with one parameter", async () => {
    await request(app).get("/api/v1/items?search=%20beans%20");
    const [sql, params] = listCall();
    expect(sql).toContain("i.name ILIKE $1 OR i.sku ILIKE $1 OR c.name ILIKE $1");
    expect(params[0]).toBe("%beans%");
    expect(countCall()[1]).toEqual(["%beans%"]);
  });

  it("escapes LIKE wildcards in the search text", async () => {
    await request(app).get(`/api/v1/items?search=${encodeURIComponent("50%_off")}`);
    expect(listCall()[1][0]).toBe("%50\\%\\_off%");
  });

  it("combines category and status filters as parameters", async () => {
    await request(app).get(`/api/v1/items?categoryId=${ROW.category_id}&status=OUT`);
    const [sql, params] = listCall();
    expect(sql).toContain("i.category_id = $1");
    expect(sql).toMatch(/END = \$2/);
    expect(params.slice(0, 2)).toEqual([ROW.category_id, "OUT"]);
  });

  it("filters by multiple comma-separated statuses using ANY", async () => {
    await request(app).get("/api/v1/items?status=LOW,OUT");
    const [sql, params] = listCall();
    expect(sql).toMatch(/END = ANY\(\$1::text\[\]\)/);
    expect(params[0]).toEqual(["LOW", "OUT"]);
  });

  it("filters by default supplier", async () => {
    const supplierId = "8b1c9d1e-4444-4a2b-9c3d-000000000004";
    await request(app).get(`/api/v1/items?supplierId=${supplierId}`);
    const [sql, params] = listCall();
    expect(sql).toContain("i.default_supplier_id = $1");
    expect(params[0]).toBe(supplierId);
  });

  it("sorts by the mapped column with a stable tie-breaker", async () => {
    await request(app).get("/api/v1/items?sortBy=currentStock&sortOrder=desc");
    expect(listCall()[0]).toContain("ORDER BY i.current_stock DESC, i.id ASC");
  });

  it("returns an empty page with totalPages 0 when nothing matches", async () => {
    mockDb({ rows: [], total: 0 });
    const res = await request(app).get("/api/v1/items?search=zzz");
    expect(res.body.data).toEqual([]);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
  });

  it("rejects an invalid query with 400 VALIDATION_ERROR before touching the DB", async () => {
    const res = await request(app).get("/api/v1/items?limit=1000");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(query).not.toHaveBeenCalled();
  });
});
