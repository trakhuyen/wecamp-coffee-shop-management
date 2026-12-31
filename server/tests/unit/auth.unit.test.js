import { jest } from "@jest/globals";
import request from "supertest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// The DB is mocked so these run without PostgreSQL.
const query = jest.fn();
jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: { query, on: jest.fn() },
  query,
}));

process.env.JWT_SECRET = "test-secret";
const { default: app } = await import("../../src/app.js");

const PASSWORD = "brew-123";
const OWNER = {
  id: "8b1c9d1e-6666-4a2b-9c3d-000000000006",
  full_name: "Shop Owner",
  email: "owner@freshbrew.local",
  role: "OWNER",
  password_hash: bcrypt.hashSync(PASSWORD, 4),
  is_active: true,
};

const returnsUser = (row) => query.mockResolvedValue({ rows: row ? [row] : [] });
const login = (body) => request(app).post("/api/v1/auth/login").send(body);
const tokenFor = (claims = { role: "OWNER" }, options = {}) =>
  jwt.sign(claims, "test-secret", { subject: OWNER.id, expiresIn: "1h", ...options });

beforeEach(() => {
  query.mockReset();
  process.env.JWT_SECRET = "test-secret";
});

describe("POST /api/v1/auth/login", () => {
  it("returns a signed token and the user without the password hash", async () => {
    returnsUser(OWNER);
    const res = await login({ email: OWNER.email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toEqual({ id: OWNER.id, fullName: "Shop Owner", email: OWNER.email, role: "OWNER", canEditInventory: true });
    expect(JSON.stringify(res.body)).not.toContain(OWNER.password_hash);

    const payload = jwt.verify(res.body.data.token, "test-secret");
    expect(payload.sub).toBe(OWNER.id);
    expect(payload.role).toBe("OWNER");
    expect(payload.exp - payload.iat).toBe(8 * 3600);
  });

  it("matches the email case-insensitively", async () => {
    returnsUser(OWNER);
    const res = await login({ email: "  Owner@FreshBrew.LOCAL ", password: PASSWORD });
    expect(res.status).toBe(200);
    expect(query.mock.calls[0][0]).toContain("lower(email) = lower($1)");
    expect(query.mock.calls[0][1]).toEqual(["owner@freshbrew.local"]);
  });

  it.each([
    ["wrong password", OWNER, "wrong"],
    ["unknown email", null, PASSWORD],
    ["user without a password set", { ...OWNER, password_hash: null }, PASSWORD],
  ])("rejects %s with the same 401 INVALID_CREDENTIALS", async (_label, row, password) => {
    returnsUser(row);
    const res = await login({ email: OWNER.email, password });
    expect(res.status).toBe(401);
    expect(res.body.error).toEqual({ code: "INVALID_CREDENTIALS", message: "Email or password is incorrect" });
  });

  it("rejects a disabled account with 403 ACCOUNT_DISABLED", async () => {
    returnsUser({ ...OWNER, is_active: false });
    const res = await login({ email: OWNER.email, password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_DISABLED");
  });

  it.each([
    ["missing password", { email: OWNER.email }],
    ["invalid email", { email: "not-an-email", password: PASSWORD }],
    ["empty body", {}],
  ])("rejects %s with 400 VALIDATION_ERROR before touching the DB", async (_label, body) => {
    const res = await login(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(query).not.toHaveBeenCalled();
  });

  it("fails with 500 instead of issuing tokens when JWT_SECRET is missing", async () => {
    delete process.env.JWT_SECRET;
    returnsUser(OWNER);
    const spy = jest.spyOn(console, "log").mockImplementation(() => {});
    const res = await login({ email: OWNER.email, password: PASSWORD });
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.data).toBeUndefined();
  });
});

describe("GET /api/v1/auth/me", () => {
  const me = (header) => {
    const req = request(app).get("/api/v1/auth/me");
    return header ? req.set("Authorization", header) : req;
  };

  it("returns the current user for a valid token", async () => {
    returnsUser(OWNER);
    const res = await me(`Bearer ${tokenFor()}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: OWNER.id, fullName: "Shop Owner", email: OWNER.email, role: "OWNER", canEditInventory: true });
    expect(query.mock.calls[0][1]).toEqual([OWNER.id]);
  });

  it.each([
    ["no header", undefined],
    ["wrong scheme", `Basic ${tokenFor()}`],
    ["tampered token", `Bearer ${tokenFor()}x`],
    ["token signed with another secret", `Bearer ${jwt.sign({ role: "OWNER" }, "other", { subject: OWNER.id })}`],
    ["expired token", `Bearer ${tokenFor({ role: "OWNER" }, { expiresIn: -10 })}`],
  ])("rejects %s with 401 UNAUTHORIZED", async (_label, header) => {
    const res = await me(header);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects a valid token whose account was disabled after login", async () => {
    returnsUser({ ...OWNER, is_active: false });
    const res = await me(`Bearer ${tokenFor()}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });
});
