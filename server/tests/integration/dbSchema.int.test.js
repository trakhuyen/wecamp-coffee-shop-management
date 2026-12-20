import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import dbPool from '../../src/config/db.js';
import { computeStockStatus } from '../../src/utils/stockStatus.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATION_PATH = path.resolve(
  __dirname,
  '../../database/migrations/001_init_core_schema.sql'
);
const SEED_PATH = path.resolve(__dirname, '../../database/seeds/001_dev_seed.sql');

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

  it.each([
    ['a fresh database', false],
    ['existing demo accounts', true],
  ])('seeds realistic demo data once with consistent stock history for %s', async (_, existingDemoUsers) => {
    const client = await testPool.connect();
    const schema = `seed_${randomUUID().replaceAll('-', '')}`;
    const ownerId = existingDemoUsers ? randomUUID() : '16000000-0000-4000-8000-000000000001';
    const staffId = '16000000-0000-4000-8000-000000000002';

    try {
      await client.query(`CREATE SCHEMA ${schema}`);
      await client.query(`SET search_path TO ${schema}`);
      await client.query(await fs.readFile(MIGRATION_PATH, 'utf8'));
      if (existingDemoUsers) {
        await client.query(`
          INSERT INTO users (id, full_name, email, role)
          VALUES ($1, 'Existing Owner', 'owner@freshbrew.local', 'OWNER'),
                 ($2, 'Existing Staff', 'staff@freshbrew.local', 'STAFF')
        `, [ownerId, staffId]);
      }
      const seedSql = await fs.readFile(SEED_PATH, 'utf8');
      await client.query(seedSql);

      const tables = ['users', 'categories', 'units', 'suppliers', 'inventory_items', 'stock_movements'];
      const expectedCounts = [2, 5, 5, 4, 12, 20];
      const snapshots = [];

      for (const [index, table] of tables.entries()) {
        const { rows } = await client.query(`SELECT * FROM ${table} ORDER BY id`);
        expect(rows).toHaveLength(expectedCounts[index]);
        snapshots.push(rows);
      }

      await client.query(seedSql);
      for (const [index, table] of tables.entries()) {
        const { rows } = await client.query(`SELECT * FROM ${table} ORDER BY id`);
        expect(rows).toEqual(snapshots[index]);
      }

      const { rows: users } = await client.query('SELECT id, role, is_active, password_hash FROM users ORDER BY role');
      expect(users.map(({ password_hash, ...user }) => user)).toEqual([
        { id: ownerId, role: 'OWNER', is_active: true },
        { id: staffId, role: 'STAFF', is_active: true },
      ]);
      expect(await bcrypt.compare('FreshBrewOwner123!', users[0].password_hash)).toBe(true);
      expect(await bcrypt.compare('FreshBrewStaff123!', users[1].password_hash)).toBe(true);

      const { rows: items } = await client.query('SELECT current_stock, reorder_level FROM inventory_items');
      const statuses = { OK: 0, LOW: 0, OUT: 0 };
      for (const item of items) {
        statuses[computeStockStatus(item.current_stock, item.reorder_level)] += 1;
      }
      expect(statuses).toEqual({ OK: 7, LOW: 4, OUT: 1 });

      const { rows: movementSummary } = await client.query(`
        SELECT COUNT(DISTINCT movement_type)::int AS types,
          COUNT(DISTINCT FLOOR(EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400))::int AS days,
          BOOL_AND(created_at BETWEEN NOW() - INTERVAL '7 days' AND NOW()) AS recent,
          BOOL_AND(created_by = $1) AS owner_recorded
        FROM stock_movements
      `, [ownerId]);
      expect(movementSummary[0]).toEqual({ types: 3, days: 7, recent: true, owner_recorded: true });

      const { rows: brokenChains } = await client.query(`
        WITH history AS (
          SELECT *, LAG(stock_after, 1, 0::numeric) OVER (
            PARTITION BY item_id ORDER BY created_at, id
          ) AS previous_stock
          FROM stock_movements
        )
        SELECT id FROM history WHERE stock_before <> previous_stock
      `);
      expect(brokenChains).toHaveLength(0);

      const { rows: mismatches } = await client.query(`
        SELECT i.id FROM inventory_items i
        LEFT JOIN LATERAL (
          SELECT stock_after FROM stock_movements
          WHERE item_id = i.id ORDER BY created_at DESC, id DESC LIMIT 1
        ) m ON TRUE
        WHERE m.stock_after IS DISTINCT FROM i.current_stock
      `);
      expect(mismatches).toHaveLength(0);

      const changedHash = await bcrypt.hash('ChangedDemoPassword!', 4);
      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [changedHash, ownerId]);
      await client.query(seedSql);
      const { rows: [owner] } = await client.query('SELECT password_hash FROM users WHERE id = $1', [ownerId]);
      expect(owner.password_hash).toBe(changedHash);
    } catch (error) {
      // A failed SQL script may leave a transaction open on this connection.
      await client.query('ROLLBACK');
      throw error;
    } finally {
      try {
        await client.query('RESET search_path');
        await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      } finally {
        client.release();
      }
    }
  });
});
