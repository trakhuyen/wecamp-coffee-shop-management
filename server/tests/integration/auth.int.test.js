import request from "supertest";
import { setupTestApp, tokenFor } from "../helpers/testDatabase.js";

// Owner sign-up, staff accounts and what each role may do, against a real database.
let api; // the app without the automatic owner token
let pool;

const PASSWORD = "brew-12345";
const newAccount = (name) => ({ fullName: name, email: `${name.toLowerCase()}@test.local`, password: PASSWORD });

const send = (method, path, { token, body } = {}) => {
  const req = request(api)[method](`/api/v1${path}`);
  if (token) req.set("Authorization", `Bearer ${token}`);
  return body ? req.send(body) : req;
};
const register = (body) => send("post", "/auth/register", { body });
const login = (email, password = PASSWORD) => send("post", "/auth/login", { body: { email, password } });

async function ownerAndStaff() {
  const owner = (await register(newAccount("Owner"))).body.data.token;
  const staffId = (await send("post", "/auth/staff", { token: owner, body: newAccount("Staff") })).body.data.id;
  const staff = (await login("staff@test.local")).body.data.token;
  return { owner, staff, staffId };
}

beforeAll(async () => {
  ({ anonymousApp: api, pool } = await setupTestApp("freshbrew_test_auth"));
});
beforeEach(async () => {
  delete process.env.OPEN_OWNER_SIGNUP;
  await pool.query("TRUNCATE users, categories, units, suppliers CASCADE");
});
afterAll(() => pool?.end());

describe("owner sign-up", () => {
  const isOpen = async () => (await send("get", "/auth/signup-status")).body.data.open;

  it("makes the first account the owner, signs it in, then closes", async () => {
    expect(await isOpen()).toBe(true);
    const res = await register({ ...newAccount("Owner"), email: " Owner@Test.LOCAL " });
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ fullName: "Owner", email: "owner@test.local", role: "OWNER" });
    expect((await send("get", "/auth/me", { token: res.body.data.token })).status).toBe(200);

    expect(await isOpen()).toBe(false);
    const second = await register(newAccount("Intruder"));
    expect(second.status).toBe(403);
    expect(second.body.error.code).toBe("SIGNUP_CLOSED");
  });

  it("creates only one owner when several people sign up at the same time", async () => {
    const results = await Promise.all(["A", "B", "C", "D"].map((n) => register(newAccount(n))));
    expect(results.map((r) => r.status).sort()).toEqual([201, 403, 403, 403]);
  });

  it("stays open with OPEN_OWNER_SIGNUP=true, but not for an email already in use", async () => {
    process.env.OPEN_OWNER_SIGNUP = "true";
    await register(newAccount("Owner"));
    expect((await register(newAccount("Second"))).status).toBe(201);
    const duplicate = await register(newAccount("Owner"));
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("EMAIL_TAKEN");
  });

  it.each([
    ["a short password", { password: "1234567" }],
    ["a missing name", { fullName: " " }],
    ["a role in the body", { role: "OWNER" }],
  ])("rejects %s with 400", async (_label, patch) => {
    const res = await register({ ...newAccount("Owner"), ...patch });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("staff accounts", () => {
  it("lets the owner create a staff account that can sign in", async () => {
    const { owner, staffId } = await ownerAndStaff();
    const list = await send("get", "/auth/staff", { token: owner });
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ id: staffId, role: "STAFF", isActive: true });
    expect(JSON.stringify(list.body)).not.toContain("password");
    expect((await login("staff@test.local")).body.data.user.role).toBe("STAFF");
  });

  it("locks an account at once, including tokens already issued, and can unlock it", async () => {
    const { owner, staff, staffId } = await ownerAndStaff();
    expect((await send("get", "/items", { token: staff })).status).toBe(200);

    await send("patch", `/auth/staff/${staffId}`, { token: owner, body: { isActive: false } });
    expect((await send("get", "/items", { token: staff })).status).toBe(401);
    expect((await login("staff@test.local")).body.error.code).toBe("ACCOUNT_DISABLED");

    await send("patch", `/auth/staff/${staffId}`, { token: owner, body: { isActive: true } });
    expect((await login("staff@test.local")).status).toBe(200);
  });

  it("sets a new password without unlocking or changing anything else", async () => {
    const { owner, staffId } = await ownerAndStaff();
    const res = await send("patch", `/auth/staff/${staffId}`, { token: owner, body: { password: "another-pass" } });
    expect(res.body.data).toMatchObject({ isActive: true, fullName: "Staff" });
    expect((await login("staff@test.local")).status).toBe(401);
    expect((await login("staff@test.local", "another-pass")).status).toBe(200);
  });

  it("renames a staff account without touching the rest", async () => {
    const { owner, staff, staffId } = await ownerAndStaff();
    const rename = (fullName) => send("patch", `/auth/staff/${staffId}`, { token: owner, body: { fullName } });

    const res = await rename("  Nguyen Lan  ");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ fullName: "Nguyen Lan", email: "staff@test.local", isActive: true });
    expect((await send("get", "/auth/me", { token: staff })).body.data.fullName).toBe("Nguyen Lan");
    expect((await login("staff@test.local")).status).toBe(200);

    expect((await rename("   ")).status).toBe(400);
    expect((await rename("x".repeat(101))).status).toBe(400);
  });

  it("cannot be used on an owner account", async () => {
    const { owner } = await ownerAndStaff();
    const { id } = (await send("get", "/auth/me", { token: owner })).body.data;
    const res = await send("patch", `/auth/staff/${id}`, { token: owner, body: { isActive: false } });
    expect(res.status).toBe(404);
  });

  it("is closed to staff and to visitors", async () => {
    const { staff, staffId } = await ownerAndStaff();
    for (const [method, path, body] of [
      ["get", "/auth/staff"],
      ["post", "/auth/staff", newAccount("Friend")],
      ["patch", `/auth/staff/${staffId}`, { password: "another-pass" }],
    ]) {
      expect((await send(method, path, { token: staff, body })).status).toBe(403);
      expect((await send(method, path, { body })).status).toBe(401);
    }
  });
});

describe("what each role may do", () => {
  it.each(["/items", "/items/alerts", "/movements", "/suppliers", "/categories", "/units", "/dashboard/summary"])(
    "GET %s needs a signed-in user",
    async (path) => {
      expect((await send("get", path)).status).toBe(401);
      const { staff } = await ownerAndStaff();
      expect((await send("get", path, { token: staff })).status).toBe(200);
    }
  );

  it("trusts the role in the database, not the one in the token", async () => {
    const { staffId } = await ownerAndStaff();
    const forged = tokenFor({ id: staffId, role: "OWNER" });
    expect((await send("get", "/auth/staff", { token: forged })).status).toBe(403);
  });

  it("lets staff only view the inventory by default", async () => {
    const { owner, staff } = await ownerAndStaff();
    const { rows: [category] } = await pool.query("INSERT INTO categories (name) VALUES ('Coffee') RETURNING id");
    const { rows: [unit] } = await pool.query("INSERT INTO units (code, name) VALUES ('kg', 'Kilogram') RETURNING id");
    const item = { name: "Arabica", categoryId: category.id, unitId: unit.id, initialStock: 5 };
    const itemId = (await send("post", "/items", { token: owner, body: item })).body.data.id;

    const attempts = [
      ["post", "/items", { ...item, name: "Robusta" }],
      ["put", `/items/${itemId}`, { name: "X" }],
      ["delete", `/items/${itemId}`],
      ["post", "/movements", { itemId, movementType: "IN", reason: "DELIVERY", quantity: 3 }],
      ["post", "/movements", { itemId, movementType: "OUT", reason: "DAILY_USAGE", quantity: 1 }],
      ["post", "/movements", { itemId, movementType: "ADJUST", reason: "CORRECTION", actualCounted: 4 }],
    ];
    for (const [method, path, body] of attempts) {
      const res = await send(method, path, { token: staff, body });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    }
    const after = await send("get", `/items/${itemId}`, { token: staff });
    expect(after.body.data).toMatchObject({ name: "Arabica", currentStock: 5 });
  });

  it("lets staff edit the inventory while the owner allows it, without a new login", async () => {
    const { owner, staff, staffId } = await ownerAndStaff();
    const { rows: [category] } = await pool.query("INSERT INTO categories (name) VALUES ('Coffee') RETURNING id");
    const { rows: [unit] } = await pool.query("INSERT INTO units (code, name) VALUES ('kg', 'Kilogram') RETURNING id");
    const add = (name) =>
      send("post", "/items", { token: staff, body: { name, categoryId: category.id, unitId: unit.id, initialStock: 5 } });
    const allow = (canEditInventory) =>
      send("patch", `/auth/staff/${staffId}`, { token: owner, body: { canEditInventory } });
    const canEdit = async () => (await send("get", "/auth/me", { token: staff })).body.data.canEditInventory;

    expect(await canEdit()).toBe(false);
    expect((await add("Arabica")).status).toBe(403);

    expect((await allow(true)).body.data).toMatchObject({ canEditInventory: true, isActive: true });
    expect(await canEdit()).toBe(true);
    const created = await add("Arabica");
    expect(created.status).toBe(201);
    const path = `/items/${created.body.data.id}`;
    expect((await send("put", path, { token: staff, body: { name: "Arabica Beans" } })).status).toBe(200);
    const adjust = { itemId: created.body.data.id, movementType: "ADJUST", reason: "CORRECTION", actualCounted: 4 };
    expect((await send("post", "/movements", { token: staff, body: adjust })).status).toBe(201);
    const stockIn = { itemId: created.body.data.id, movementType: "IN", reason: "DELIVERY", quantity: 3 };
    const moved = await send("post", "/movements", { token: staff, body: stockIn });
    expect(moved.status).toBe(201);
    expect(moved.body.data.movement.createdBy).toBe(staffId);
    // Editing the inventory does not open anything else.
    expect((await send("get", "/auth/staff", { token: staff })).status).toBe(403);
    expect((await send("post", "/suppliers", { token: staff, body: { name: "S" } })).status).toBe(403);

    await allow(false);
    expect((await send("delete", path, { token: staff })).status).toBe(403);
  });

  it("can give the permission when the account is created", async () => {
    const { owner } = await ownerAndStaff();
    const res = await send("post", "/auth/staff", { token: owner, body: { ...newAccount("Lan"), canEditInventory: true } });
    expect(res.body.data.canEditInventory).toBe(true);
    expect((await register({ ...newAccount("X"), canEditInventory: true })).status).toBe(400);
  });

  it("lets staff read suppliers, but only the owner change them", async () => {
    const { owner, staff } = await ownerAndStaff();
    const created = await send("post", "/suppliers", { token: owner, body: { name: "Da Lat Roasters" } });
    expect(created.status).toBe(201);
    const path = `/suppliers/${created.body.data.id}`;
    expect((await send("get", "/suppliers", { token: staff })).body.data).toHaveLength(1);
    expect((await send("post", "/suppliers", { token: staff, body: { name: "Other" } })).status).toBe(403);
    expect((await send("put", path, { token: staff, body: { name: "Other" } })).status).toBe(403);
    expect((await send("delete", path, { token: staff })).status).toBe(403);
  });
});
