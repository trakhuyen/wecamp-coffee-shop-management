import { jest } from "@jest/globals";
import jwt from "jsonwebtoken";
import request from "supertest";

process.env.JWT_SECRET = process.env.JWT_SECRET || "unit-test-jwt-secret";

const signToken = (role) =>
  jwt.sign({ role }, process.env.JWT_SECRET, {
    subject: "16000000-0000-4000-8000-000000000001",
    expiresIn: "1h",
  });

// The DB is mocked so these run without PostgreSQL.
const query = jest.fn();
jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: { query, on: jest.fn() },
  query,
}));

const { default: app } = await import("../../src/app.js");
const { usageStatsQuerySchema, usageValueQuerySchema } = await import(
  "../../src/validations/dashboard.validation.js"
);

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [] });
});

describe("usageStatsQuerySchema", () => {
  it("defaults to 7 days", () => {
    expect(usageStatsQuerySchema.validate({}).value).toEqual({ days: 7 });
  });

  it.each(["7", "30"])("converts days=%s to a number", (days) => {
    const { value, error } = usageStatsQuerySchema.validate({ days });
    expect(error).toBeUndefined();
    expect(value).toEqual({ days: Number(days) });
  });
});

describe("usageValueQuerySchema", () => {
  it("defaults granularity to day", () => {
    expect(usageValueQuerySchema.validate({}).value).toEqual({ granularity: "day" });
  });

  it.each(["day", "week", "month"])("accepts granularity=%s", (granularity) => {
    const { value, error } = usageValueQuerySchema.validate({ granularity });
    expect(error).toBeUndefined();
    expect(value).toEqual({ granularity });
  });
});

describe("GET /api/v1/dashboard/usage-stats", () => {
  it.each(["days=99", "days=0", "days=-7", "days=7.5", "days=abc", "days=", "period=7"])(
    "rejects ?%s with 400 VALIDATION_ERROR before touching the DB",
    async (search) => {
      const res = await request(app).get(`/api/v1/dashboard/usage-stats?${search}`);
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ success: false, error: { code: "VALIDATION_ERROR" } });
      expect(query).not.toHaveBeenCalled();
    }
  );
});

describe("Role-based dashboard chart access", () => {
  it.each(["stock-value", "usage-value"])(
    "rejects unauthenticated GET /%s with 401 UNAUTHORIZED before touching the DB",
    async (path) => {
      const res = await request(app).get(`/api/v1/dashboard/${path}`);
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ success: false, error: { code: "UNAUTHORIZED" } });
      expect(query).not.toHaveBeenCalled();
    }
  );

  it.each(["stock-value", "usage-value"])(
    "rejects STAFF token on GET /%s with 403 FORBIDDEN before touching the DB",
    async (path) => {
      const res = await request(app)
        .get(`/api/v1/dashboard/${path}`)
        .set("Authorization", `Bearer ${signToken("STAFF")}`);
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
      expect(query).not.toHaveBeenCalled();
    }
  );

  it.each(["granularity=year", "granularity=hour", "granularity=", "days=7"])(
    "rejects invalid query ?%s on GET /usage-value for OWNER with 400 VALIDATION_ERROR",
    async (search) => {
      const res = await request(app)
        .get(`/api/v1/dashboard/usage-value?${search}`)
        .set("Authorization", `Bearer ${signToken("OWNER")}`);
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ success: false, error: { code: "VALIDATION_ERROR" } });
      expect(query).not.toHaveBeenCalled();
    }
  );
});

describe("dashboard query failures", () => {
  it.each(["summary", "usage-stats", "stock-status", "restock-items"])(
    "GET /%s returns 500 INTERNAL_ERROR without leaking details",
    async (path) => {
      const log = jest.spyOn(console, "log").mockImplementation(() => { });
      query.mockRejectedValue(new Error("connection refused at 10.0.0.1"));
      const res = await request(app).get(`/api/v1/dashboard/${path}`);
      log.mockRestore();
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        success: false,
        error: { code: "INTERNAL_ERROR", message: "Internal server error" },
      });
    }
  );

  it.each(["stock-value", "usage-value"])(
    "GET /%s (OWNER) returns 500 INTERNAL_ERROR without leaking details",
    async (path) => {
      const log = jest.spyOn(console, "log").mockImplementation(() => { });
      query.mockRejectedValue(new Error("connection refused at 10.0.0.1"));
      const res = await request(app)
        .get(`/api/v1/dashboard/${path}`)
        .set("Authorization", `Bearer ${signToken("OWNER")}`);
      log.mockRestore();
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        success: false,
        error: { code: "INTERNAL_ERROR", message: "Internal server error" },
      });
    }
  );
});
