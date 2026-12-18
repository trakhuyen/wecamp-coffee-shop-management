-- 001_init_core_schema.sql
-- FreshBrew Phase 1 MVP Core Schema (6 tables)

BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'STAFF',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_users_role CHECK (role IN ('OWNER', 'STAFF'))
);

CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  contact_person VARCHAR(100) NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(150) NULL,
  notes TEXT NULL,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  default_supplier_id UUID NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
  sku VARCHAR(50) NOT NULL,
  name VARCHAR(150) NOT NULL,
  current_stock NUMERIC(12, 3) NOT NULL DEFAULT 0,
  reorder_level NUMERIC(12, 3) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_items_current_stock CHECK (current_stock >= 0),
  CONSTRAINT chk_items_reorder_level CHECK (reorder_level >= 0),
  CONSTRAINT chk_items_unit_cost CHECK (unit_cost >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_items_sku_active
  ON inventory_items (sku)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_items_category
  ON inventory_items (category_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_items_low_stock
  ON inventory_items (current_stock, reorder_level)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
  supplier_id UUID NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  movement_type VARCHAR(20) NOT NULL,
  reason VARCHAR(50) NOT NULL,
  quantity_delta NUMERIC(12, 3) NOT NULL,
  stock_before NUMERIC(12, 3) NOT NULL,
  stock_after NUMERIC(12, 3) NOT NULL,
  unit_cost_at_time NUMERIC(12, 2) NULL,
  note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_movements_type CHECK (movement_type IN ('IN', 'OUT', 'ADJUST')),
  CONSTRAINT chk_movements_reason CHECK (
    reason IN ('DELIVERY', 'DAILY_USAGE', 'WASTE', 'SPOILAGE', 'CORRECTION', 'INITIAL_STOCK')
  ),
  CONSTRAINT chk_movements_quantity_delta CHECK (quantity_delta <> 0),
  CONSTRAINT chk_movements_stock_before CHECK (stock_before >= 0),
  CONSTRAINT chk_movements_stock_after CHECK (stock_after >= 0),
  CONSTRAINT chk_movements_stock_math CHECK (stock_after = stock_before + quantity_delta),
  CONSTRAINT chk_movements_type_sign CHECK (
    (movement_type = 'IN' AND quantity_delta > 0)
    OR (movement_type = 'OUT' AND quantity_delta < 0)
    OR (movement_type = 'ADJUST' AND quantity_delta <> 0)
  ),
  CONSTRAINT chk_movements_unit_cost CHECK (unit_cost_at_time IS NULL OR unit_cost_at_time >= 0)
);

CREATE INDEX IF NOT EXISTS idx_movements_item_date
  ON stock_movements (item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_movements_type_date
  ON stock_movements (movement_type, created_at DESC);

COMMIT;
