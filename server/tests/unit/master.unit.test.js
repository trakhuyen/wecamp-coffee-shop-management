import { jest } from "@jest/globals";
import request from "supertest";
import ownerAuthMock from "../helpers/ownerAuthMock.js";

const query = jest.fn();
jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: { query, on: jest.fn() },
  query,
}));

jest.unstable_mockModule("../../src/middlewares/requireAuth.js", ownerAuthMock);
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

describe("supplier write validation", () => {
  const SUPPLIER_ID = "8b1c9d1e-1111-4a2b-9c3d-000000000001";
  const expectValidationError = (res) => {
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(query).not.toHaveBeenCalled();
  };

  it.each([
    ["name is missing", { phone: "0900000000" }],
    ["name is blank", { name: "   " }],
    ["name is null", { name: null }],
    ["name is longer than 150 characters", { name: "a".repeat(151) }],
    ["contactPerson is longer than 100 characters", { name: "A", contactPerson: "a".repeat(101) }],
    ["phone is longer than 30 characters", { name: "A", phone: "1".repeat(31) }],
    ["email is malformed", { name: "A", email: "not-an-email" }],
    ["email is longer than 150 characters", { name: "A", email: `a@${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(40)}.com` }],
    ["an unknown field is sent", { name: "A", deletedAt: null }],
  ])("rejects POST /suppliers when %s", async (_case, body) => {
    expectValidationError(await request(app).post("/api/v1/suppliers").send(body));
  });

  it("rejects POST /suppliers without a body", async () => {
    expectValidationError(await request(app).post("/api/v1/suppliers"));
  });

  it.each([
    ["the body is empty", {}],
    ["name is null", { name: null }],
    ["name is blank", { name: "" }],
    ["email is malformed", { email: "not-an-email" }],
    ["an unknown field is sent", { id: SUPPLIER_ID }],
  ])("rejects PUT /suppliers/:id when %s", async (_case, body) => {
    expectValidationError(await request(app).put(`/api/v1/suppliers/${SUPPLIER_ID}`).send(body));
  });

  it("rejects PUT /suppliers/:id when the id is not a UUID", async () => {
    expectValidationError(await request(app).put("/api/v1/suppliers/abc").send({ name: "A" }));
  });
});

describe("master data delete endpoints", () => {
  it.each(["suppliers", "categories"])(
    "rejects DELETE /%s/:id when the id is not a UUID",
    async (resource) => {
      const res = await request(app).delete(`/api/v1/${resource}/abc`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(query).not.toHaveBeenCalled();
    }
  );

  it("returns 500 when deleting a category fails for a reason other than a foreign key", async () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    query.mockRejectedValue(new Error("connection lost"));

    const res = await request(app).delete(
      "/api/v1/categories/8b1c9d1e-1111-4a2b-9c3d-000000000001"
    );
    log.mockRestore();

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
  });
});
