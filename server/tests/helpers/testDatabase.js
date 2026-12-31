// Isolated PostgreSQL database per integration test file, so demo data is never touched.
import "dotenv/config";
import fs from "node:fs/promises";
import express from "express";
import jwt from "jsonwebtoken";
import pg from "pg";

const MIGRATIONS_DIR = new URL("../../database/migrations/", import.meta.url);

// Every migration file, in name order (001_..., 002_...).
export async function runMigrations(pool) {
  const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) await pool.query(await fs.readFile(new URL(f, MIGRATIONS_DIR), "utf8"));
}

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

export const tokenFor = (user) =>
  jwt.sign({ role: user.role }, process.env.JWT_SECRET, { subject: user.id, expiresIn: "1h" });

async function activeOwner(pool) {
  const { rows } = await pool.query("SELECT id, role FROM users WHERE role = 'OWNER' AND is_active ORDER BY created_at LIMIT 1");
  if (rows[0]) return rows[0];
  const created = await pool.query(
    "INSERT INTO users (full_name, email, role) VALUES ('Test Owner', gen_random_uuid()::text || '@test.local', 'OWNER') RETURNING id, role"
  );
  return created.rows[0];
}

// Requests without an Authorization header are sent as an active owner, so a test only
// deals with tokens when it is about sign-in or roles.
export function signedInAsOwner(app, pool) {
  const wrapper = express();
  wrapper.use(async (req, res, next) => {
    req.headers.authorization ??= `Bearer ${tokenFor(await activeOwner(pool))}`;
    next();
  }, app);
  return wrapper;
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
  await runMigrations(pool);
  return { app: signedInAsOwner(app, pool), anonymousApp: app, pool };
}
