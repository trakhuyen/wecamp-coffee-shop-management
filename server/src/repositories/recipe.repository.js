// SQL for recipes and recipe_lines. Returns raw rows; recipe.service.js maps them.
// Functions that take `db` (or `client`) can run inside a transaction client.
import { query } from "../config/db.js";

const defaultDb = { query };

const RECIPE_COLUMNS = "id, name, description, image_url, created_at, updated_at";

export async function findRecipes() {
  const { rows } = await query(
    `SELECT ${RECIPE_COLUMNS} FROM recipes WHERE deleted_at IS NULL ORDER BY name ASC`
  );
  return rows;
}

export async function findRecipeById(id, db = defaultDb) {
  const { rows } = await db.query(
    `SELECT ${RECIPE_COLUMNS} FROM recipes WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  return rows[0];
}

/** Lines of the given recipes, with the ingredient's name, unit, stock and cost. */
export async function findRecipeLines(recipeIds, db = defaultDb) {
  if (recipeIds.length === 0) return [];
  const { rows } = await db.query(
    `SELECT rl.recipe_id, rl.item_id, rl.quantity,
            i.name AS item_name, i.sku AS item_sku, u.code AS unit_code,
            i.current_stock, i.reorder_level, i.unit_cost,
            (i.deleted_at IS NOT NULL) AS item_deleted
     FROM recipe_lines rl
     JOIN inventory_items i ON i.id = rl.item_id
     JOIN units u ON u.id = i.unit_id
     WHERE rl.recipe_id = ANY($1::uuid[])
     ORDER BY i.name ASC`,
    [recipeIds]
  );
  return rows;
}

/** Ids from the list that belong to active (not deleted) items. */
export async function findActiveItemIds(client, itemIds) {
  const { rows } = await client.query(
    "SELECT id FROM inventory_items WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL",
    [itemIds]
  );
  return rows.map((row) => row.id);
}

export async function insertRecipe(client, { name, description, imageUrl }) {
  const { rows } = await client.query(
    `INSERT INTO recipes (name, description, image_url)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [name, description, imageUrl]
  );
  return rows[0].id;
}

// API field -> column for PUT /recipes/:id. Only these columns can be updated directly.
const UPDATABLE_COLUMNS = Object.freeze({
  name: "name",
  description: "description",
  imageUrl: "image_url",
});

/** Updates the given fields; returns false when the recipe does not exist. */
export async function updateRecipeFields(client, id, changes) {
  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(UPDATABLE_COLUMNS)) {
    if (!Object.hasOwn(changes, field)) continue;
    values.push(changes[field]);
    sets.push(`${column} = $${values.length}`);
  }
  values.push(id);
  const { rowCount } = await client.query(
    `UPDATE recipes
     SET ${[...sets, "updated_at = NOW()"].join(", ")}
     WHERE id = $${values.length} AND deleted_at IS NULL`,
    values
  );
  return rowCount > 0;
}

/**
 * Replaces every line of the recipe. Lines are inserted in item id order: each insert locks
 * its ingredient row (foreign key check), and prepare locks ingredients in the same order,
 * so an edit and a prepare sharing ingredients cannot deadlock.
 */
export async function replaceRecipeLines(client, recipeId, lines) {
  await client.query("DELETE FROM recipe_lines WHERE recipe_id = $1", [recipeId]);
  await client.query(
    `INSERT INTO recipe_lines (recipe_id, item_id, quantity)
     SELECT $1, line.item_id, line.quantity
     FROM UNNEST($2::uuid[], $3::numeric[]) AS line (item_id, quantity)
     ORDER BY line.item_id`,
    [recipeId, lines.map((l) => l.itemId), lines.map((l) => l.quantity)]
  );
}

export async function softDeleteRecipe(id) {
  const { rows } = await query(
    `UPDATE recipes
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, deleted_at`,
    [id]
  );
  return rows[0];
}
