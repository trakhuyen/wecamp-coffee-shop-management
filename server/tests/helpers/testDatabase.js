// Isolated PostgreSQL database per integration test file, so demo data is never touched.
import "dotenv/config";
import fs from "node:fs/promises";
import pg from "pg";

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

async function ensureDatabaseExists(name) {
  const admin = new pg.Client({ connectionString: databaseUrl("postgres") });
  await admin.connect();
  try {
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (rowCount === 0) await admin.query(`CREATE DATABASE ${name}`);
  } finally {
    await admin.end();
  }
}

// Recreates the schema in `name`, then loads the app. The app must not be imported before
// this runs, because db.js reads DATABASE_URL when it is first loaded.
export async function setupTestApp(name) {
  if (!/^freshbrew_test_[a-z_]+$/.test(name)) throw new Error(`Not a test database name: ${name}`);
  await ensureDatabaseExists(name);

  process.env.DATABASE_URL = databaseUrl(name);
  const { default: pool } = await import("../../src/config/db.js");
  const { default: app } = await import("../../src/app.js");

  const { rows } = await pool.query("SELECT current_database() AS name");
  if (rows[0].name !== name) throw new Error(`Refusing to reset ${rows[0].name}`);

  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await pool.query(await fs.readFile(MIGRATION_URL, "utf8"));
  return { app, pool };
}
