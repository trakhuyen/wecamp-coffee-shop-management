import { USE_MOCK, http } from './client';
import { mockDb } from './mock/db';
import { normalizeMovement } from './movements';

/**
 * Recipe as used by the UI (stage 2, #68 / #69):
 * { id, name, description, imageUrl, costPerServing, maxServings,
 *   lines: [{ itemId, itemName, itemSku, unit, quantity, currentStock, stockStatus, available }] }
 */
export function normalizeRecipe(r) {
  if (!r) return r;
  return {
    ...r,
    description: r.description ?? '',
    imageUrl: r.imageUrl ?? '',
    costPerServing: Number(r.costPerServing ?? 0),
    maxServings: Number(r.maxServings ?? 0),
    lines: (r.lines ?? []).map((l) => ({
      ...l,
      unit: l.unitCode ?? l.unit ?? '',
      quantity: Number(l.quantity),
      currentStock: Number(l.currentStock ?? 0),
      available: l.available !== false,
    })),
  };
}

/** Body sent to POST/PUT /recipes. Field names live only here. */
export function toRecipeBody({ name, description, imageUrl, lines }) {
  return {
    name: name.trim(),
    description: description?.trim() || null,
    imageUrl: imageUrl?.trim() || null,
    lines: lines.map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) })),
  };
}

// GET /api/v1/recipes
export async function listRecipes() {
  const { data } = USE_MOCK ? await mockDb.listRecipes() : await http('GET', '/recipes');
  return (data ?? []).map(normalizeRecipe);
}

// POST /api/v1/recipes
export async function createRecipe(form) {
  const body = toRecipeBody(form);
  const { data } = USE_MOCK ? await mockDb.createRecipe(body) : await http('POST', '/recipes', { body });
  return normalizeRecipe(data);
}

// PUT /api/v1/recipes/:id
export async function updateRecipe(id, form) {
  const body = toRecipeBody(form);
  const { data } = USE_MOCK ? await mockDb.updateRecipe(id, body) : await http('PUT', `/recipes/${id}`, { body });
  return normalizeRecipe(data);
}

// DELETE /api/v1/recipes/:id (soft delete; past movements are kept)
export const deleteRecipe = (id) => (USE_MOCK ? mockDb.deleteRecipe(id) : http('DELETE', `/recipes/${id}`));

/**
 * POST /api/v1/recipes/:id/prepare { servings, note }
 * Returns { recipe, servings, movements, alerts, alertTriggered }. 400 INSUFFICIENT_STOCK deducts nothing.
 */
export async function prepareRecipe(id, { servings, note }) {
  const body = { servings: Number(servings), note: note?.trim() || undefined };
  const { data } = USE_MOCK ? await mockDb.prepareRecipe(id, body) : await http('POST', `/recipes/${id}/prepare`, { body });
  return { ...data, movements: (data?.movements ?? []).map(normalizeMovement), alerts: data?.alerts ?? [] };
}

/** Per-ingredient preview for N servings: what is needed, what is left, and whether it is enough. */
export function planServings(recipe, servings) {
  const n = Number(servings) || 0;
  return recipe.lines.map((l) => {
    const need = Math.round(l.quantity * n * 1000) / 1000;
    const after = Math.round((l.currentStock - need) * 1000) / 1000;
    return { ...l, need, after, enough: l.available && after >= 0 };
  });
}
