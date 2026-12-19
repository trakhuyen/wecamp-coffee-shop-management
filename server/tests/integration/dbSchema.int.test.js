import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import pg from 'pg';
import dbPool from '../../src/config/db.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATION_PATH = path.resolve(
  __dirname,
  '../../database/migrations/001_init_core_schema.sql'
);

function resolveTestDatabaseUrl() {
  if (process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }

  const baseUrl = process.env.DATABASE_URL;
  if (!baseUrl) {
    throw new Error('DATABASE_URL or TEST_DATABASE_URL must be set in server/.env');
  }

  const parsed = new URL(baseUrl);
  parsed.pathname = '/freshbrew_test';
  return parsed.toString();
}

function buildAdminDatabaseUrl(testUrl) {
  const parsed = new URL(testUrl);
  parsed.pathname = '/postgres';
  return parsed.toString();
}

async function ensureTestDatabaseExists(testUrl) {
  const targetDbName = new URL(testUrl).pathname.replace(/^\//, '');
  const adminPool = new Pool({ connectionString: buildAdminDatabaseUrl(testUrl) });

  try {
    const { rowCount } = await adminPool.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [targetDbName]
    );

    if (rowCount === 0) {
      // Safe identifier quoting for local test database creation
      const safeIdent = `"${targetDbName.replace(/"/g, '""')}"`;
      await adminPool.query(`CREATE DATABASE ${safeIdent}`);
    }
  } finally {
    await adminPool.end();
  }
}

describe('Core 6-table PostgreSQL schema & db.js configuration', () => {
  let testPool;
  let userId;
  let categoryId;
  let supplierId;
  let unitId;

  beforeAll(async () => {
    const testUrl = resolveTestDatabaseUrl();
    await ensureTestDatabaseExists(testUrl);

    testPool = new Pool({ connectionString: testUrl });

    // Reset public schema on dedicated test DB so migration runs cleanly from scratch
    await testPool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const migrationSql = await fs.readFile(MIGRATION_PATH, 'utf8');
    await testPool.query(migrationSql);

    const userRes = await testPool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, NULL, 'OWNER')
       RETURNING id`,
      ['Test Owner', 'owner@freshbrew.local']
    );
    userId = userRes.rows[0].id;

    const catRes = await testPool.query(
      `INSERT INTO categories (name, description)
       VALUES ($1, $2)
       RETURNING id`,
      ['Coffee Beans', 'Roasted coffee beans']
    );
    categoryId = catRes.rows[0].id;

    const supRes = await testPool.query(
      `INSERT INTO suppliers (name, contact_person)
       VALUES ($1, $2)
       RETURNING id`,
      ['Highland Roasters', 'An Nguyen']
    );
    supplierId = supRes.rows[0].id;

    const unitRes = await testPool.query(
      `INSERT INTO units (code, name)
       VALUES ($1, $2)
       RETURNING id`,
      ['kg', 'Kilogram']
    );
    unitId = unitRes.rows[0].id;
  });

  afterAll(async () => {
    if (testPool) {
      await testPool.end();
    }
    await dbPool.end();
  });

  it('creates exactly the 6 core Phase 1 tables without restock_status or Phase 2 tables', async () => {
    const { rows } = await testPool.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`
    );

    expect(rows.map((r) => r.table_name)).toEqual([
      'categories',
      'inventory_items',
      'stock_movements',
      'suppliers',
      'units',
      'users',
    ]);

    const { rows: itemCols } = await testPool.query(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'inventory_items'`
    );
    const colNames = itemCols.map((c) => c.column_name);
    expect(colNames).not.toContain('restock_status');
    expect(colNames).not.toContain('stock_status');
  });

  it('rejects negative current_stock and quantity_delta = 0 via CHECK constraints', async () => {
    await expect(
      testPool.query(
        `INSERT INTO inventory_items (category_id, unit_id, sku, name, current_stock)
         VALUES ($1, $2, 'SKU-NEG-01', 'Negative Stock Item', -1)`,
        [categoryId, unitId]
      )
    ).rejects.toMatchObject({ code: '23514' });

    const { rows: itemRows } = await testPool.query(
      `INSERT INTO inventory_items (category_id, default_supplier_id, unit_id, sku, name, current_stock, reorder_level, unit_cost)
       VALUES ($1, $2, $3, 'SKU-CHK-01', 'Arabica Beans', 10.500, 2.000, 250000.00)
       RETURNING id`,
      [categoryId, supplierId, unitId]
    );
    const itemId = itemRows[0].id;

    await expect(
      testPool.query(
        `INSERT INTO stock_movements (item_id, created_by, movement_type, reason, quantity_delta, stock_before, stock_after)
         VALUES ($1, $2, 'ADJUST', 'CORRECTION', 0, 10.500, 10.500)`,
        [itemId, userId]
      )
    ).rejects.toMatchObject({ code: '23514' });

    await expect(
      testPool.query(
        `INSERT INTO stock_movements (item_id, created_by, movement_type, reason, quantity_delta, stock_before, stock_after)
         VALUES ($1, $2, 'IN', 'DELIVERY', -2, 10.500, 8.500)`,
        [itemId, userId]
      )
    ).rejects.toMatchObject({ code: '23514' });

    await expect(
      testPool.query(
        `INSERT INTO stock_movements (item_id, created_by, movement_type, reason, quantity_delta, stock_before, stock_after)
         VALUES ($1, $2, 'IN', 'DELIVERY', 2, 10.500, 99.000)`,
        [itemId, userId]
      )
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('blocks duplicate active sku via partial unique index but allows reusing soft-deleted sku', async () => {
    const { rows: firstRows } = await testPool.query(
      `INSERT INTO inventory_items (category_id, unit_id, sku, name)
       VALUES ($1, $2, 'SKU-REUSE-01', 'First Active Item')
       RETURNING id`,
      [categoryId, unitId]
    );

    await expect(
      testPool.query(
        `INSERT INTO inventory_items (category_id, unit_id, sku, name)
         VALUES ($1, $2, 'SKU-REUSE-01', 'Duplicate Active Item')`,
        [categoryId, unitId]
      )
    ).rejects.toMatchObject({ code: '23505' });

    await testPool.query(
      `UPDATE inventory_items SET deleted_at = NOW() WHERE id = $1`,
      [firstRows[0].id]
    );

    const { rows: reusedRows } = await testPool.query(
      `INSERT INTO inventory_items (category_id, unit_id, sku, name)
       VALUES ($1, $2, 'SKU-REUSE-01', 'Reused After Soft Delete')
       RETURNING id, sku, deleted_at`,
      [categoryId, unitId]
    );

    expect(reusedRows[0].sku).toBe('SKU-REUSE-01');
    expect(reusedRows[0].deleted_at).toBeNull();
  });

  it('enforces ON DELETE RESTRICT on referenced foreign keys', async () => {
    await expect(
      testPool.query('DELETE FROM categories WHERE id = $1', [categoryId])
    ).rejects.toMatchObject({ code: '23503' });

    await expect(
      testPool.query('DELETE FROM suppliers WHERE id = $1', [supplierId])
    ).rejects.toMatchObject({ code: '23503' });

    await expect(
      testPool.query('DELETE FROM units WHERE id = $1', [unitId])
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('parses PostgreSQL NUMERIC values as JS numbers (preserving null) via db.js', async () => {
    const { rows } = await dbPool.query(
      'SELECT 12.345::numeric(12,3) AS qty, 250000.50::numeric(12,2) AS cost, NULL::numeric AS empty'
    );

    expect(typeof rows[0].qty).toBe('number');
    expect(rows[0].qty).toBe(12.345);
    expect(typeof rows[0].cost).toBe('number');
    expect(rows[0].cost).toBe(250000.5);
    expect(rows[0].empty).toBeNull();

    const { rows: itemRows } = await testPool.query(
      `SELECT current_stock, reorder_level, unit_cost
       FROM inventory_items
       WHERE sku = 'SKU-CHK-01'`
    );
    expect(typeof itemRows[0].current_stock).toBe('number');
    expect(itemRows[0].current_stock).toBe(10.5);
    expect(typeof itemRows[0].unit_cost).toBe('number');
    expect(itemRows[0].unit_cost).toBe(250000);
  });
});
