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
