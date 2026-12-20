-- FreshBrew Phase 1 demo data. Run after 001_init_core_schema.sql.
-- Fresh databases use OWNER UUID 16000000-0000-4000-8000-000000000001.

BEGIN;

INSERT INTO users (id, full_name, email, password_hash, role, created_at, updated_at)
VALUES
  ('16000000-0000-4000-8000-000000000001', 'FreshBrew Owner', 'owner@freshbrew.local', '$2b$10$eMojj1z/l4Nmmlw9bLQRK.re/R9sF2TMCK.egy37VMoyaYkeHl7IK', 'OWNER', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days'),
  ('16000000-0000-4000-8000-000000000002', 'FreshBrew Staff', 'staff@freshbrew.local', '$2b$10$Q51CANo8GeWuyAA/2iT3derx2c3sU.Sxxg.868Nvvz9wLofESGbLq', 'STAFF', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days')
-- Reuse existing demo accounts by email and backfill only missing passwords.
ON CONFLICT (email) DO UPDATE
SET password_hash = EXCLUDED.password_hash, updated_at = NOW()
WHERE users.password_hash IS NULL AND users.role = EXCLUDED.role AND users.is_active;

INSERT INTO categories (name, description, created_at)
VALUES
  ('Coffee Beans', 'Roasted beans for espresso and brewed coffee', NOW() - INTERVAL '7 days'),
  ('Milk & Dairy', 'Fresh milk, plant-based milk and dairy ingredients', NOW() - INTERVAL '7 days'),
  ('Syrups & Sauces', 'Flavored syrups and dessert sauces', NOW() - INTERVAL '7 days'),
  ('Cups & Packaging', 'Takeaway cups and packaging supplies', NOW() - INTERVAL '7 days'),
  ('Tea & Powders', 'Tea leaves and beverage powders', NOW() - INTERVAL '7 days')
ON CONFLICT (name) DO NOTHING;

INSERT INTO units (code, name, created_at)
VALUES
  ('kg', 'Kilogram', NOW() - INTERVAL '7 days'),
  ('L', 'Liter', NOW() - INTERVAL '7 days'),
  ('pcs', 'Pieces', NOW() - INTERVAL '7 days'),
  ('bottle', 'Bottle', NOW() - INTERVAL '7 days'),
  ('bag', 'Bag', NOW() - INTERVAL '7 days')
ON CONFLICT (code) DO NOTHING;

INSERT INTO suppliers (id, name, contact_person, email, notes, created_at, updated_at)
VALUES
  ('16000000-0000-4000-8000-000000000101', 'Da Lat Coffee Roasters', 'Minh Tran', 'coffee@example.com', 'Locally roasted Arabica and Robusta beans', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days'),
  ('16000000-0000-4000-8000-000000000102', 'Green Valley Dairy', 'Linh Nguyen', 'dairy@example.com', 'Chilled dairy and plant-based milk deliveries', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days'),
  ('16000000-0000-4000-8000-000000000103', 'Saigon Beverage Supplies', 'An Pham', 'beverages@example.com', 'Syrups, sauces, tea and specialty powders', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days'),
  ('16000000-0000-4000-8000-000000000104', 'PaperCup Vietnam', 'Mai Le', 'packaging@example.com', 'Takeaway cups and packaging supplies', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days')
ON CONFLICT (id) DO NOTHING;

WITH seed_items (id, sku, name, category_name, unit_code, supplier_id, reorder_level, unit_cost) AS (
  VALUES
    ('16000000-0000-4000-8000-000000000201'::uuid, 'CF-ARA', 'Arabica Beans', 'Coffee Beans', 'kg', '16000000-0000-4000-8000-000000000101'::uuid, 4, 320000),
    ('16000000-0000-4000-8000-000000000202'::uuid, 'CF-ROB', 'Robusta Beans', 'Coffee Beans', 'kg', '16000000-0000-4000-8000-000000000101'::uuid, 3, 185000),
    ('16000000-0000-4000-8000-000000000203'::uuid, 'DA-OAT', 'Oat Milk', 'Milk & Dairy', 'L', '16000000-0000-4000-8000-000000000102'::uuid, 5, 65000),
    ('16000000-0000-4000-8000-000000000204'::uuid, 'DA-MLK', 'Fresh Milk', 'Milk & Dairy', 'L', '16000000-0000-4000-8000-000000000102'::uuid, 8, 38000),
    ('16000000-0000-4000-8000-000000000205'::uuid, 'SY-CAR', 'Caramel Syrup', 'Syrups & Sauces', 'bottle', '16000000-0000-4000-8000-000000000103'::uuid, 2, 210000),
    ('16000000-0000-4000-8000-000000000206'::uuid, 'SY-CHO', 'Chocolate Sauce', 'Syrups & Sauces', 'bottle', '16000000-0000-4000-8000-000000000103'::uuid, 2, 175000),
    ('16000000-0000-4000-8000-000000000207'::uuid, 'PK-C12', 'Cups 12oz', 'Cups & Packaging', 'pcs', '16000000-0000-4000-8000-000000000104'::uuid, 150, 950),
    ('16000000-0000-4000-8000-000000000208'::uuid, 'PK-C16', 'Cups 16oz', 'Cups & Packaging', 'pcs', '16000000-0000-4000-8000-000000000104'::uuid, 100, 1200),
    ('16000000-0000-4000-8000-000000000209'::uuid, 'TE-MAT', 'Matcha Powder', 'Tea & Powders', 'kg', '16000000-0000-4000-8000-000000000103'::uuid, 0.5, 680000),
    ('16000000-0000-4000-8000-000000000210'::uuid, 'TE-EGR', 'Earl Grey Tea', 'Tea & Powders', 'bag', '16000000-0000-4000-8000-000000000103'::uuid, 2, 115000),
    ('16000000-0000-4000-8000-000000000211'::uuid, 'DA-CDM', 'Condensed Milk', 'Milk & Dairy', 'bottle', '16000000-0000-4000-8000-000000000102'::uuid, 3, 26000),
    ('16000000-0000-4000-8000-000000000212'::uuid, 'SY-VAN', 'Vanilla Syrup', 'Syrups & Sauces', 'bottle', '16000000-0000-4000-8000-000000000103'::uuid, 2, 195000)
), seed_movements (sku, age, movement_type, reason, quantity_delta, note) AS (
  VALUES
    ('CF-ARA', INTERVAL '6 days 10 hours', 'IN', 'INITIAL_STOCK', 15, 'Opening stock'),
    ('CF-ROB', INTERVAL '6 days 9 hours', 'IN', 'INITIAL_STOCK', 8, 'Opening stock'),
    ('DA-OAT', INTERVAL '6 days 8 hours', 'IN', 'INITIAL_STOCK', 12, 'Opening stock'),
    ('DA-MLK', INTERVAL '6 days 7 hours', 'IN', 'INITIAL_STOCK', 24, 'Opening stock'),
    ('SY-CAR', INTERVAL '5 days 10 hours', 'IN', 'INITIAL_STOCK', 6, 'Opening stock'),
    ('SY-CHO', INTERVAL '5 days 9 hours', 'IN', 'INITIAL_STOCK', 4, 'Opening stock'),
    ('PK-C12', INTERVAL '5 days 8 hours', 'IN', 'INITIAL_STOCK', 300, 'Opening stock'),
    ('PK-C16', INTERVAL '5 days 7 hours', 'IN', 'INITIAL_STOCK', 250, 'Opening stock'),
    ('TE-MAT', INTERVAL '4 days 10 hours', 'IN', 'INITIAL_STOCK', 2.5, 'Opening stock'),
    ('TE-EGR', INTERVAL '4 days 9 hours', 'IN', 'INITIAL_STOCK', 5, 'Opening stock'),
    ('DA-CDM', INTERVAL '4 days 8 hours', 'IN', 'INITIAL_STOCK', 12, 'Opening stock'),
    ('SY-VAN', INTERVAL '4 days 7 hours', 'IN', 'INITIAL_STOCK', 2, 'Opening stock'),
    ('CF-ARA', INTERVAL '3 days 7 hours', 'OUT', 'DAILY_USAGE', -4.5, 'Espresso and filter coffee service'),
    ('CF-ROB', INTERVAL '3 days 6 hours', 'OUT', 'DAILY_USAGE', -6, 'Vietnamese iced coffee service'),
    ('DA-MLK', INTERVAL '2 days 9 hours', 'OUT', 'DAILY_USAGE', -8, 'Latte and cappuccino service'),
    ('PK-C12', INTERVAL '2 days 5 hours', 'OUT', 'DAILY_USAGE', -190, 'Takeaway drinks'),
    ('DA-OAT', INTERVAL '1 day 8 hours', 'OUT', 'DAILY_USAGE', -10, 'Oat milk latte service'),
    ('SY-CAR', INTERVAL '1 day 5 hours', 'OUT', 'DAILY_USAGE', -6, 'Caramel drinks promotion'),
    ('TE-MAT', INTERVAL '10 hours', 'ADJUST', 'CORRECTION', -0.3, 'Physical inventory count'),
    ('CF-ARA', INTERVAL '3 hours', 'IN', 'DELIVERY', 5, 'Fresh roasted beans delivery')
), movement_history AS (
  -- Derive each balance from the chronological movement chain to keep stock consistent.
  SELECT *,
    NOW() - age AS created_at,
    SUM(quantity_delta) OVER (PARTITION BY sku ORDER BY age DESC) AS stock_after
  FROM seed_movements
), item_balances AS (
  SELECT sku, SUM(quantity_delta) AS current_stock,
    MIN(created_at) AS created_at, MAX(created_at) AS updated_at
  FROM movement_history
  GROUP BY sku
), inserted_items AS (
  INSERT INTO inventory_items (
    id, category_id, default_supplier_id, unit_id, sku, name,
    current_stock, reorder_level, unit_cost, created_at, updated_at
  )
  SELECT s.id, c.id, s.supplier_id, u.id, s.sku, s.name,
    b.current_stock, s.reorder_level, s.unit_cost, b.created_at, b.updated_at
  FROM seed_items s
  JOIN categories c ON c.name = s.category_name
  JOIN units u ON u.code = s.unit_code
  JOIN item_balances b ON b.sku = s.sku
  ON CONFLICT DO NOTHING
  RETURNING id, sku, default_supplier_id, unit_cost
)
INSERT INTO stock_movements (
  item_id, supplier_id, created_by, movement_type, reason,
  quantity_delta, stock_before, stock_after, unit_cost_at_time, note, created_at
)
SELECT i.id,
  CASE WHEN m.movement_type = 'IN' THEN i.default_supplier_id END,
  (SELECT id FROM users WHERE email = 'owner@freshbrew.local' AND role = 'OWNER' AND is_active),
  m.movement_type, m.reason, m.quantity_delta, m.stock_after - m.quantity_delta,
  m.stock_after, i.unit_cost, m.note, m.created_at
FROM movement_history m
-- Existing items and their movement histories are preserved when the seed runs again.
JOIN inserted_items i ON i.sku = m.sku;

COMMIT;
