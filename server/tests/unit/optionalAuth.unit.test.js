import { jest } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";

const query = jest.fn();
const clientQuery = jest.fn();
const release = jest.fn();
const connect = jest.fn(async () => ({ query: clientQuery, release }));

jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: { query, connect, on: jest.fn() },
  query,
}));

process.env.JWT_SECRET = "test-secret";
const { default: app } = await import("../../src/app.js");

const ITEM_ID = "8b1c9d1e-1111-4a2b-9c3d-000000000001";
const OWNER_ID = "16000000-0000-4000-8000-000000000001";
const STAFF_ID = "16000000-0000-4000-8000-000000000002";

function mockCreateMovementDb({ resolvedUserId = OWNER_ID, createdByName = "FreshBrew Owner" } = {}) {
  clientQuery.mockImplementation(async (sql, params) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.includes("FROM inventory_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE")) {
      return {
        rows: [{
          id: ITEM_ID,
          current_stock: 10,
          unit_cost: 320000,
          default_supplier_id: null,
        }],
      };
    }
    if (sql.includes("FROM users") && sql.includes("WHERE id = $1 AND is_active = TRUE")) {
      return { rows: params[0] === resolvedUserId ? [{ id: resolvedUserId }] : [] };
    }
    if (sql.includes("ORDER BY (role = 'OWNER') DESC")) {
      return { rows: [{ id: OWNER_ID }] };
    }
    if (sql.includes("UPDATE inventory_items")) return { rows: [] };
    if (sql.includes("INSERT INTO stock_movements")) {
      return {
        rows: [{
          id: "8b1c9d1e-5555-4a2b-9c3d-000000000005",
          item_id: ITEM_ID,
          item_name: "Arabica Beans",
          item_sku: "CF-ARA",
          unit_code: "kg",
          movement_type: "OUT",
          reason: "DAILY_USAGE",
          quantity_delta: -2,
          stock_before: 10,
          stock_after: 8,
          unit_cost_at_time: 320000,
          supplier_id: null,
          supplier_name: null,
          note: null,
          created_by: params[2],
          created_by_name: createdByName,
          created_at: "2026-12-22T07:00:00.000Z",
        }],
      };
    }
    if (sql.includes("FROM inventory_items i")) {
      return {
        rows: [{
          id: ITEM_ID,
          sku: "CF-ARA",
          name: "Arabica Beans",
          current_stock: 8,
          reorder_level: 4,
          unit_cost: 320000,
          category_id: "cat-1",
          category_name: "Coffee Beans",
          unit_id: "unit-1",
          unit_code: "kg",
          unit_name: "Kilogram",
          default_supplier_id: null,
          default_supplier_name: null,
          created_at: "2026-12-22T07:00:00.000Z",
          updated_at: "2026-12-22T07:00:00.000Z",
        }],
      };
    }
    return { rows: [] };
  });
}

beforeEach(() => {
  query.mockReset();
  clientQuery.mockReset();
  release.mockReset();
  connect.mockClear();
  process.env.JWT_SECRET = "test-secret";
});

describe("POST /api/v1/movements attribution", () => {
  const payload = {
    itemId: ITEM_ID,
    movementType: "OUT",
    reason: "DAILY_USAGE",
    quantity: 2,
  };

  it("uses req.user.id as created_by when a valid Bearer token is provided", async () => {
    mockCreateMovementDb({ resolvedUserId: STAFF_ID, createdByName: "FreshBrew Staff" });
    query.mockResolvedValue({
      rows: [{ id: STAFF_ID, full_name: "FreshBrew Staff", email: "staff@freshbrew.local", role: "STAFF", is_active: true, can_edit_inventory: true }],
    });
    const token = jwt.sign({ role: "STAFF" }, "test-secret", { subject: STAFF_ID, expiresIn: "1h" });

    const res = await request(app)
      .post("/api/v1/movements")
      .set("Authorization", `Bearer ${token}`)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.movement.createdBy).toBe(STAFF_ID);
    expect(res.body.data.movement.createdByName).toBe("FreshBrew Staff");
  });

  it("rejects a request without an Authorization header with 401 UNAUTHORIZED", async () => {
    const res = await request(app).post("/api/v1/movements").send(payload);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(connect).not.toHaveBeenCalled();
  });

  it("rejects an invalid Bearer token with 401 UNAUTHORIZED", async () => {
    const res = await request(app)
      .post("/api/v1/movements")
      .set("Authorization", "Bearer invalid-token")
      .send(payload);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(connect).not.toHaveBeenCalled();
  });
});
