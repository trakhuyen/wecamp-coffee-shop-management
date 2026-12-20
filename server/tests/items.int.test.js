import crypto from 'node:crypto';
import request from 'supertest';
import app from '../src/app.js';
import pool, { query } from '../src/config/db.js';

describe('Items CRUD Integration Tests (/api/v1/items)', () => {
  const suffix = crypto.randomBytes(4).toString('hex');
  const createdItemIds = [];

  let userId;
  let categoryId;
  let unitId;
  let supplierId;

  beforeAll(async () => {
    const userRes = await query(
      `INSERT INTO users (full_name, email, role, is_active)
       VALUES ($1, $2, 'OWNER', TRUE)
       RETURNING id`,
      [`Test Owner ${suffix}`, `owner-${suffix}@test.local`]
    );
    userId = userRes.rows[0].id;

    const catRes = await query(
      `INSERT INTO categories (name, description)
       VALUES ($1, 'Integration test category')
       RETURNING id`,
      [`Test Category ${suffix}`]
    );
    categoryId = catRes.rows[0].id;

    const unitRes = await query(
      `INSERT INTO units (code, name)
       VALUES ($1, $2)
       RETURNING id`,
      [`T${suffix.slice(0, 6).toUpperCase()}`, `Test Unit ${suffix}`]
    );
    unitId = unitRes.rows[0].id;

    const supRes = await query(
      `INSERT INTO suppliers (name, contact_person)
       VALUES ($1, 'Test Contact')
       RETURNING id`,
      [`Test Supplier ${suffix}`]
    );
    supplierId = supRes.rows[0].id;
  });

  afterAll(async () => {
    if (createdItemIds.length > 0) {
      await query('DELETE FROM stock_movements WHERE item_id = ANY($1::uuid[])', [createdItemIds]);
      await query('DELETE FROM inventory_items WHERE id = ANY($1::uuid[])', [createdItemIds]);
    }
    if (supplierId) await query('DELETE FROM suppliers WHERE id = $1', [supplierId]);
    if (unitId) await query('DELETE FROM units WHERE id = $1', [unitId]);
    if (categoryId) await query('DELETE FROM categories WHERE id = $1', [categoryId]);
    if (userId) await query('DELETE FROM users WHERE id = $1', [userId]);

    await pool.end();
  });

  test('POST /api/v1/items with initialStock = 10 creates item and INITIAL_STOCK movement', async () => {
    const rawSku = `  arabica-${suffix}  `;
    const res = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'Arabica Beans',
        sku: rawSku,
        categoryId,
        unitId,
        defaultSupplierId: supplierId,
        initialStock: 10,
        reorderLevel: 5,
        unitCost: 120000,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const item = res.body.data;
    createdItemIds.push(item.id);

    expect(item.sku).toBe(`ARABICA-${suffix.toUpperCase()}`);
    expect(item.stockStatus).toBe('OK');
    expect(item.categoryName).toBe(`Test Category ${suffix}`);
    expect(item.defaultSupplierName).toBe(`Test Supplier ${suffix}`);
    expect(typeof item.unitCode).toBe('string');
    expect(typeof item.currentStock).toBe('number');
    expect(typeof item.reorderLevel).toBe('number');
    expect(typeof item.unitCost).toBe('number');
    expect(item.currentStock).toBe(10);

    const mvRes = await query(
      `SELECT movement_type, reason, quantity_delta, stock_before, stock_after, supplier_id
       FROM stock_movements
       WHERE item_id = $1`,
      [item.id]
    );

    expect(mvRes.rows).toHaveLength(1);
    expect(mvRes.rows[0]).toMatchObject({
      movement_type: 'IN',
      reason: 'INITIAL_STOCK',
      quantity_delta: 10,
      stock_before: 0,
      stock_after: 10,
      supplier_id: supplierId,
    });
  });

  test('POST /api/v1/items auto-generates FB- SKU when omitted', async () => {
    const res = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'Auto SKU Item',
        categoryId,
        unitId,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    createdItemIds.push(res.body.data.id);

    expect(res.body.data.sku).toMatch(/^FB-[A-F0-9]+$/);
    expect(res.body.data.currentStock).toBe(0);
    expect(res.body.data.stockStatus).toBe('OUT');
  });

  test('Duplicate active SKU returns 409 DUPLICATE_SKU on POST & PUT, but allows POST after soft delete', async () => {
    const dupSku = `DUP-${suffix.toUpperCase()}`;

    const firstRes = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'First Item',
        sku: dupSku,
        categoryId,
        unitId,
        initialStock: 3,
        reorderLevel: 5,
      });

    expect(firstRes.status).toBe(201);
    const firstId = firstRes.body.data.id;
    createdItemIds.push(firstId);
    expect(firstRes.body.data.stockStatus).toBe('LOW');

    // Duplicate on POST
    const dupPostRes = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'Second Item',
        sku: dupSku.toLowerCase(),
        categoryId,
        unitId,
      });

    expect(dupPostRes.status).toBe(409);
    expect(dupPostRes.body.success).toBe(false);
    expect(dupPostRes.body.error.code).toBe('DUPLICATE_SKU');

    // Create another item with unique SKU, then try PUT with dupSku
    const secondRes = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'Other Item',
        sku: `OTHER-${suffix.toUpperCase()}`,
        categoryId,
        unitId,
      });
    expect(secondRes.status).toBe(201);
    createdItemIds.push(secondRes.body.data.id);

    const dupPutRes = await request(app)
      .put(`/api/v1/items/${secondRes.body.data.id}`)
      .send({ sku: dupSku });

    expect(dupPutRes.status).toBe(409);
    expect(dupPutRes.body.error.code).toBe('DUPLICATE_SKU');

    // Soft-delete first item, then reuse dupSku -> 201
    const delRes = await request(app).delete(`/api/v1/items/${firstId}`);
    expect(delRes.status).toBe(200);

    const reuseRes = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'Reused SKU Item',
        sku: dupSku,
        categoryId,
        unitId,
      });

    expect(reuseRes.status).toBe(201);
    createdItemIds.push(reuseRes.body.data.id);
    expect(reuseRes.body.data.sku).toBe(dupSku);
  });

  test('DELETE /api/v1/items/:id soft-deletes item (GET -> 404) while preserving stock_movements', async () => {
    const createRes = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'Soft Delete Target',
        sku: `DEL-${suffix.toUpperCase()}`,
        categoryId,
        unitId,
        initialStock: 8,
      });

    expect(createRes.status).toBe(201);
    const itemId = createRes.body.data.id;
    createdItemIds.push(itemId);

    const delRes = await request(app).delete(`/api/v1/items/${itemId}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.success).toBe(true);
    expect(delRes.body.data.id).toBe(itemId);
    expect(delRes.body.data.deletedAt).toBeTruthy();

    const getRes = await request(app).get(`/api/v1/items/${itemId}`);
    expect(getRes.status).toBe(404);
    expect(getRes.body.success).toBe(false);
    expect(getRes.body.error.code).toBe('NOT_FOUND');

    const mvRes = await query(
      'SELECT id FROM stock_movements WHERE item_id = $1',
      [itemId]
    );
    expect(mvRes.rows).toHaveLength(1);
  });

  test('Negative reorderLevel/unitCost and currentStock on PUT return 400 VALIDATION_ERROR', async () => {
    const negReorderRes = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'Bad Reorder',
        categoryId,
        unitId,
        reorderLevel: -1,
      });

    expect(negReorderRes.status).toBe(400);
    expect(negReorderRes.body.error.code).toBe('VALIDATION_ERROR');

    const negCostRes = await request(app)
      .post('/api/v1/items')
      .send({
        name: 'Bad Cost',
        categoryId,
        unitId,
        unitCost: -10,
      });

    expect(negCostRes.status).toBe(400);
    expect(negCostRes.body.error.code).toBe('VALIDATION_ERROR');

    const validItemId = createdItemIds[0];
    const putStockRes = await request(app)
      .put(`/api/v1/items/${validItemId}`)
      .send({ currentStock: 999 });

    expect(putStockRes.status).toBe(400);
    expect(putStockRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('GET /api/v1/items and GET /api/v1/items/:id return numeric fields as JS numbers', async () => {
    const listRes = await request(app).get('/api/v1/items?page=1&limit=10');

    expect(listRes.status).toBe(200);
    expect(listRes.body.success).toBe(true);
    expect(Array.isArray(listRes.body.data)).toBe(true);
    expect(listRes.body.meta).toMatchObject({
      page: 1,
      limit: 10,
    });

    const targetId = createdItemIds[0];
    const getRes = await request(app).get(`/api/v1/items/${targetId}`);
    expect(getRes.status).toBe(200);
    expect(typeof getRes.body.data.currentStock).toBe('number');
    expect(typeof getRes.body.data.reorderLevel).toBe('number');
    expect(typeof getRes.body.data.unitCost).toBe('number');
  });
});
