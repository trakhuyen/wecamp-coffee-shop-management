-- Stage 2: recipes. A recipe lists the ingredients (inventory_items) and the quantity used
-- for one serving. Preparing N servings writes one OUT movement per ingredient, so the
-- six core tables stay unchanged.
BEGIN;

CREATE TABLE IF NOT EXISTS recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  image_url VARCHAR(255) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_recipes_name_active
  ON recipes (LOWER(name))
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS recipe_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
  quantity NUMERIC(12, 3) NOT NULL,
  CONSTRAINT chk_recipe_lines_quantity CHECK (quantity > 0),
  CONSTRAINT uq_recipe_lines_item UNIQUE (recipe_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_recipe_lines_item
  ON recipe_lines (item_id);

COMMIT;
