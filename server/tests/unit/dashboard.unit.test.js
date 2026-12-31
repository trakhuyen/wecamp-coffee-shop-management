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
const { usageStatsQuerySchema } = await import("../../src/modules/dashboard/dashboard.schemas.js");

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

describe("dashboard query failures", () => {
  it.each(["summary", "usage-stats"])(
    "GET /%s returns 500 INTERNAL_ERROR without leaking details",
    async (path) => {
      const log = jest.spyOn(console, "log").mockImplementation(() => {});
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
});
