import { jest } from "@jest/globals";
import request from "supertest";

const query = jest.fn();
jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: { query, on: jest.fn() },
}));

const { default: app } = await import("../../src/app.js");

const CREATED_AT = "2026-12-01T00:00:00.000Z";
const UPDATED_AT = "2026-12-02T00:00:00.000Z";

beforeEach(() => {
  query.mockReset();
});

describe("master data list endpoints", () => {
  it("maps category rows to camelCase", async () => {
    query.mockResolvedValue({
      rows: [{ id: "c1", name: "Coffee Beans", description: null, created_at: CREATED_AT }],
    });

    const res = await request(app).get("/api/v1/categories");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: [{ id: "c1", name: "Coffee Beans", description: null, createdAt: CREATED_AT }],
    });
  });

  it("maps unit rows to camelCase", async () => {
    query.mockResolvedValue({
      rows: [{ id: "u1", code: "kg", name: "Kilogram", created_at: CREATED_AT }],
    });

    const res = await request(app).get("/api/v1/units");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: [{ id: "u1", code: "kg", name: "Kilogram", createdAt: CREATED_AT }],
    });
  });

  it("maps supplier rows to camelCase", async () => {
    query.mockResolvedValue({
      rows: [
        {
          id: "s1",
          name: "Highland Roasters",
          contact_person: "An Nguyen",
          phone: "0900000000",
          email: "an@example.com",
          notes: null,
          created_at: CREATED_AT,
          updated_at: UPDATED_AT,
        },
      ],
    });

    const res = await request(app).get("/api/v1/suppliers");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: [
        {
          id: "s1",
          name: "Highland Roasters",
          contactPerson: "An Nguyen",
          phone: "0900000000",
          email: "an@example.com",
          notes: null,
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        },
      ],
    });
  });

  it.each(["categories", "units", "suppliers"])(
    "returns an empty array when there are no %s",
    async (resource) => {
      query.mockResolvedValue({ rows: [] });

      const res = await request(app).get(`/api/v1/${resource}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: [] });
    }
  );

  it("returns 500 INTERNAL_ERROR without leaking details when the query fails", async () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    query.mockRejectedValue(new Error("connection lost"));

    const res = await request(app).get("/api/v1/suppliers");
    log.mockRestore();

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      success: false,
      error: { code: "INTERNAL_ERROR", message: "Internal server error" },
    });
  });
});
