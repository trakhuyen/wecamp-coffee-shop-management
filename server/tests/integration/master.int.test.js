import "dotenv/config";
import fs from "node:fs/promises";
import pg from "pg";
import request from "supertest";

const TEST_DB_NAME = "freshbrew_test_master";
const MIGRATION_URL = new URL(
  "../../database/migrations/001_init_core_schema.sql",
  import.meta.url
);

function databaseUrl(name) {
  const baseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!baseUrl) throw new Error("DATABASE_URL or TEST_DATABASE_URL must be set in server/.env");
  const url = new URL(baseUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

async function ensureTestDatabaseExists() {
  const admin = new pg.Client({ connectionString: databaseUrl("postgres") });
  await admin.connect();
  try {
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      TEST_DB_NAME,
    ]);
    if (rowCount === 0) await admin.query(`CREATE DATABASE ${TEST_DB_NAME}`);
  } finally {
    await admin.end();
  }
}

let app;
let pool;

beforeAll(async () => {
  await ensureTestDatabaseExists();

  process.env.DATABASE_URL = databaseUrl(TEST_DB_NAME);
  ({ default: pool } = await import("../../src/config/db.js"));
  ({ default: app } = await import("../../src/app.js"));

  const { rows } = await pool.query("SELECT current_database() AS name");
  if (rows[0].name !== TEST_DB_NAME) throw new Error(`Refusing to reset ${rows[0].name}`);

  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await pool.query(await fs.readFile(MIGRATION_URL, "utf8"));
});

beforeEach(async () => {
  await pool.query("TRUNCATE categories, units, suppliers CASCADE");
});

afterAll(async () => {
  await pool?.end();
});

describe("master data list endpoints", () => {
  it("GET /categories returns all categories sorted by name", async () => {
    await pool.query(
      `INSERT INTO categories (name, description)
       VALUES ('Tea', NULL), ('Coffee Beans', 'Roasted beans')`
    );

    const res = await request(app).get("/api/v1/categories");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual([
      {
        id: expect.any(String),
        name: "Coffee Beans",
        description: "Roasted beans",
        createdAt: expect.any(String),
      },
      { id: expect.any(String), name: "Tea", description: null, createdAt: expect.any(String) },
    ]);
  });

  it("GET /units returns all units sorted by name", async () => {
    await pool.query("INSERT INTO units (code, name) VALUES ('L', 'Liter'), ('kg', 'Kilogram')");

    const res = await request(app).get("/api/v1/units");

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { id: expect.any(String), code: "kg", name: "Kilogram", createdAt: expect.any(String) },
      { id: expect.any(String), code: "L", name: "Liter", createdAt: expect.any(String) },
    ]);
  });

  it("GET /suppliers returns active suppliers sorted by name and hides soft-deleted ones", async () => {
    await pool.query(
      `INSERT INTO suppliers (name, contact_person, deleted_at)
       VALUES ('PackCo', NULL, NULL),
              ('Highland Roasters', 'An Nguyen', NULL),
              ('Closed Supplier', NULL, NOW())`
    );

    const res = await request(app).get("/api/v1/suppliers");

    expect(res.status).toBe(200);
    expect(res.body.data.map((s) => s.name)).toEqual(["Highland Roasters", "PackCo"]);
    expect(res.body.data[0]).toEqual({
      id: expect.any(String),
      name: "Highland Roasters",
      contactPerson: "An Nguyen",
      phone: null,
      email: null,
      notes: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });
});

describe("POST /suppliers", () => {
  it("creates a supplier and returns it in the list", async () => {
    const body = {
      name: "  Highland Roasters  ",
      contactPerson: "An Nguyen",
      phone: "0900000000",
      email: "an@highland.vn",
      notes: "Delivers on Mondays",
    };

    const res = await request(app).post("/api/v1/suppliers").send(body);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      success: true,
      data: {
        ...body,
        name: "Highland Roasters",
        id: expect.any(String),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });

    const list = await request(app).get("/api/v1/suppliers");
    expect(list.body.data).toEqual([res.body.data]);
  });

  it("stores omitted and empty optional fields as NULL", async () => {
    const res = await request(app)
      .post("/api/v1/suppliers")
      .send({ name: "PackCo", phone: "", email: null });

    expect(res.status).toBe(201);
    const { rows } = await pool.query(
      "SELECT contact_person, phone, email, notes FROM suppliers WHERE id = $1",
      [res.body.data.id]
    );
    expect(rows).toEqual([{ contact_person: null, phone: null, email: null, notes: null }]);
  });

  it("allows two suppliers with the same name", async () => {
    await request(app).post("/api/v1/suppliers").send({ name: "PackCo" }).expect(201);
    await request(app).post("/api/v1/suppliers").send({ name: "PackCo" }).expect(201);
  });
});

describe("PUT /suppliers/:id", () => {
  async function insertSupplier({ deleted = false } = {}) {
    const { rows } = await pool.query(
      `INSERT INTO suppliers (name, contact_person, phone, deleted_at, updated_at)
       VALUES ('PackCo', 'Binh Tran', '0911111111', $1, NOW() - INTERVAL '1 day')
       RETURNING id, updated_at`,
      [deleted ? new Date() : null]
    );
    return rows[0];
  }

  it("updates only the fields that were sent and refreshes updatedAt", async () => {
    const { id, updated_at: before } = await insertSupplier();

    const res = await request(app)
      .put(`/api/v1/suppliers/${id}`)
      .send({ contactPerson: "Chi Le", email: "chi@packco.vn" });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id,
      name: "PackCo",
      contactPerson: "Chi Le",
      phone: "0911111111",
      email: "chi@packco.vn",
      notes: null,
    });
    expect(new Date(res.body.data.updatedAt).getTime()).toBeGreaterThan(before.getTime());
  });

  it("clears optional fields sent as null or an empty string", async () => {
    const { id } = await insertSupplier();

    const res = await request(app)
      .put(`/api/v1/suppliers/${id}`)
      .send({ contactPerson: null, phone: "" });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: "PackCo", contactPerson: null, phone: null });
  });

  it("returns 404 for an unknown supplier", async () => {
    const res = await request(app)
      .put("/api/v1/suppliers/00000000-0000-4000-8000-000000000000")
      .send({ name: "Nobody" });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("returns 404 for a soft-deleted supplier and leaves it unchanged", async () => {
    const { id } = await insertSupplier({ deleted: true });

    const res = await request(app).put(`/api/v1/suppliers/${id}`).send({ name: "Changed" });

    expect(res.status).toBe(404);
    const { rows } = await pool.query("SELECT name FROM suppliers WHERE id = $1", [id]);
    expect(rows[0].name).toBe("PackCo");
  });
});

const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

async function insertItem({ deleted = false } = {}) {
  const { rows: [category] } = await pool.query(
    "INSERT INTO categories (name) VALUES ('Coffee Beans') RETURNING id"
  );
  const { rows: [unit] } = await pool.query(
    "INSERT INTO units (code, name) VALUES ('kg', 'Kilogram') RETURNING id"
  );
  const { rows: [supplier] } = await pool.query(
    "INSERT INTO suppliers (name) VALUES ('Highland Roasters') RETURNING id"
  );
  const { rows: [item] } = await pool.query(
    `INSERT INTO inventory_items (category_id, unit_id, default_supplier_id, sku, name, deleted_at)
     VALUES ($1, $2, $3, 'CF-ARA', 'Arabica Beans', $4)
     RETURNING id`,
    [category.id, unit.id, supplier.id, deleted ? new Date() : null]
  );
  return { itemId: item.id, categoryId: category.id, supplierId: supplier.id };
}

describe("DELETE /suppliers/:id", () => {
  it("hides the supplier from the list but keeps the row and item references", async () => {
    const { itemId, supplierId } = await insertItem();

    const res = await request(app).delete(`/api/v1/suppliers/${supplierId}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { id: supplierId, deletedAt: expect.any(String) },
    });

    const list = await request(app).get("/api/v1/suppliers");
    expect(list.body.data).toEqual([]);

    const { rows: suppliers } = await pool.query(
      "SELECT name, deleted_at, updated_at FROM suppliers WHERE id = $1",
      [supplierId]
    );
    expect(suppliers[0].name).toBe("Highland Roasters");
    expect(suppliers[0].deleted_at.toISOString()).toBe(res.body.data.deletedAt);
    expect(suppliers[0].updated_at).toEqual(suppliers[0].deleted_at);

    const { rows: items } = await pool.query(
      "SELECT default_supplier_id FROM inventory_items WHERE id = $1",
      [itemId]
    );
    expect(items[0].default_supplier_id).toBe(supplierId);
  });

  it("returns 404 on a second delete and keeps the original deletedAt", async () => {
    const { supplierId } = await insertItem();
    const first = await request(app).delete(`/api/v1/suppliers/${supplierId}`);

    const second = await request(app).delete(`/api/v1/suppliers/${supplierId}`);

    expect(second.status).toBe(404);
    expect(second.body.error.code).toBe("NOT_FOUND");
    const { rows } = await pool.query("SELECT deleted_at FROM suppliers WHERE id = $1", [
      supplierId,
    ]);
    expect(rows[0].deleted_at.toISOString()).toBe(first.body.data.deletedAt);
  });

  it("returns 404 for an unknown supplier", async () => {
    const res = await request(app).delete(`/api/v1/suppliers/${UNKNOWN_ID}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});

describe("DELETE /categories/:id", () => {
  it("permanently deletes an unused category", async () => {
    const { rows: [category] } = await pool.query(
      "INSERT INTO categories (name) VALUES ('Tea') RETURNING id"
    );

    const res = await request(app).delete(`/api/v1/categories/${category.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { id: category.id } });
    const { rowCount } = await pool.query("SELECT 1 FROM categories WHERE id = $1", [category.id]);
    expect(rowCount).toBe(0);
  });

  it.each([
    ["an active item", false],
    ["a soft-deleted item", true],
  ])("returns 409 RESOURCE_IN_USE when %s uses the category", async (_case, deleted) => {
    const { categoryId } = await insertItem({ deleted });

    const res = await request(app).delete(`/api/v1/categories/${categoryId}`);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("RESOURCE_IN_USE");
    const { rowCount } = await pool.query("SELECT 1 FROM categories WHERE id = $1", [categoryId]);
    expect(rowCount).toBe(1);
  });

  it("returns 404 for an unknown category", async () => {
    const res = await request(app).delete(`/api/v1/categories/${UNKNOWN_ID}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
