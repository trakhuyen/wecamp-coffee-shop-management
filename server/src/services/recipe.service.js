// Recipe rules: map rows, servings that current stock allows, and preparing a recipe,
// which deducts every ingredient in one transaction. SQL lives in recipe.repository.js.
import withTransaction from "../config/transaction.js";
import ApiError from "../utils/apiError.js";
import { computeStockStatus } from "../utils/stockStatus.js";
import * as recipeRepository from "../repositories/recipe.repository.js";
import * as movementRepository from "../repositories/movement.repository.js";
import { evaluateRestockAlert, resolveCreatedBy, toMovement } from "./movement.service.js";

const roundStock = (value) => Number(value.toFixed(3));
const roundMoney = (value) => Number(value.toFixed(2));

function toLine(row) {
  return {
    itemId: row.item_id,
    itemName: row.item_name,
    itemSku: row.item_sku,
    unitCode: row.unit_code,
    quantity: row.quantity,
    currentStock: row.current_stock,
    stockStatus: computeStockStatus(row.current_stock, row.reorder_level),
    available: !row.item_deleted,
  };
}

/** Whole servings the current stock covers; 0 if the recipe has no lines or a deleted ingredient. */
export function computeMaxServings(lines) {
  if (lines.length === 0 || lines.some((line) => !line.available)) return 0;
  // toFixed guards against 0.6 / 0.2 = 2.9999999999999996.
  return Math.min(...lines.map((line) => Math.floor(Number((line.currentStock / line.quantity).toFixed(6)))));
}

export function computeCostPerServing(lineRows) {
  return roundMoney(lineRows.reduce((sum, row) => sum + row.quantity * row.unit_cost, 0));
}

function toRecipe(row, lineRows) {
  const lines = lineRows.map(toLine);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    imageUrl: row.image_url,
    lines,
    maxServings: computeMaxServings(lines),
    costPerServing: computeCostPerServing(lineRows),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function groupLines(lineRows) {
  const byRecipe = new Map();
  for (const row of lineRows) {
    if (!byRecipe.has(row.recipe_id)) byRecipe.set(row.recipe_id, []);
    byRecipe.get(row.recipe_id).push(row);
  }
  return byRecipe;
}

const emptyToNull = (value) => (typeof value === "string" && value.trim() === "" ? null : value);

function handlePgError(err) {
  if (err?.code === "23505") {
    throw new ApiError(409, "DUPLICATE_RECIPE", "An active recipe with this name already exists");
  }
  throw err;
}

async function assertItemsExist(client, lines) {
  const itemIds = lines.map((line) => line.itemId);
  const activeIds = new Set(await recipeRepository.findActiveItemIds(client, itemIds));
  const missing = itemIds.filter((id) => !activeIds.has(id));
  if (missing.length > 0) {
    throw new ApiError(404, "NOT_FOUND", `Ingredient not found: ${missing.join(", ")}`);
  }
}

export async function listRecipes() {
  const recipes = await recipeRepository.findRecipes();
  const lines = groupLines(await recipeRepository.findRecipeLines(recipes.map((r) => r.id)));
  return recipes.map((recipe) => toRecipe(recipe, lines.get(recipe.id) ?? []));
}

export async function getRecipeById(id, db) {
  const recipe = await recipeRepository.findRecipeById(id, db);
  if (!recipe) throw new ApiError(404, "NOT_FOUND", "Recipe not found");
  const lines = await recipeRepository.findRecipeLines([id], db);
  return toRecipe(recipe, lines);
}

export async function createRecipe({ name, description, imageUrl, lines }) {
  try {
    return await withTransaction(async (client) => {
      await assertItemsExist(client, lines);
      const id = await recipeRepository.insertRecipe(client, {
        name,
        description: emptyToNull(description) ?? null,
        imageUrl: emptyToNull(imageUrl) ?? null,
      });
      await recipeRepository.replaceRecipeLines(client, id, lines);
      return getRecipeById(id, client);
    });
  } catch (err) {
    return handlePgError(err);
  }
}

export async function updateRecipe(id, { lines, ...fields }) {
  const changes = {};
  for (const key of ["name", "description", "imageUrl"]) {
    if (Object.hasOwn(fields, key)) changes[key] = key === "name" ? fields[key] : emptyToNull(fields[key]);
  }

  try {
    return await withTransaction(async (client) => {
      const found = await recipeRepository.updateRecipeFields(client, id, changes);
      if (!found) throw new ApiError(404, "NOT_FOUND", "Recipe not found");
      if (lines) {
        await assertItemsExist(client, lines);
        await recipeRepository.replaceRecipeLines(client, id, lines);
      }
      return getRecipeById(id, client);
    });
  } catch (err) {
    return handlePgError(err);
  }
}

export async function deleteRecipe(id) {
  const row = await recipeRepository.softDeleteRecipe(id);
  if (!row) throw new ApiError(404, "NOT_FOUND", "Recipe not found");
  return { id: row.id, deletedAt: row.deleted_at };
}

function formatShortage(item, need) {
  return `${item.name} (need ${need}, have ${item.current_stock})`;
}

/**
 * Prepares `servings` of a recipe: one OUT / DAILY_USAGE movement per ingredient, all in one
 * transaction. Items are locked in id order so two prepares sharing ingredients cannot deadlock.
 * If any ingredient is short, nothing is deducted.
 */
export async function prepareRecipe(id, { servings, note }, userId) {
  return withTransaction(async (client) => {
    const recipe = await recipeRepository.findRecipeById(id, client);
    if (!recipe) throw new ApiError(404, "NOT_FOUND", "Recipe not found");

    const lineRows = await recipeRepository.findRecipeLines([id], client);
    if (lineRows.length === 0) {
      throw new ApiError(400, "EMPTY_RECIPE", "Recipe has no ingredients");
    }

    const sortedLines = [...lineRows].sort((a, b) => a.item_id.localeCompare(b.item_id));
    const locked = [];
    for (const line of sortedLines) {
      const item = await movementRepository.lockItemForUpdate(client, line.item_id);
      if (!item) {
        throw new ApiError(400, "INGREDIENT_UNAVAILABLE", `${line.item_name} has been deleted`);
      }
      locked.push({ item, need: roundStock(line.quantity * servings) });
    }

    const shortages = locked.filter(({ item, need }) => item.current_stock < need);
    if (shortages.length > 0) {
      throw new ApiError(
        400,
        "INSUFFICIENT_STOCK",
        `Not enough stock for: ${shortages.map(({ item, need }) => formatShortage(item, need)).join("; ")}`
      );
    }

    const createdBy = await resolveCreatedBy(client, userId);
    const movementNote = note?.trim() ? `${recipe.name} x ${servings}: ${note.trim()}` : `${recipe.name} x ${servings}`;
    const movements = [];
    const alerts = [];

    for (const { item, need } of locked) {
      const stockAfter = roundStock(item.current_stock - need);
      await movementRepository.updateItemStockAndCost(client, {
        itemId: item.id,
        currentStock: stockAfter,
        unitCost: item.unit_cost,
      });
      const row = await movementRepository.insertMovement(client, {
        itemId: item.id,
        supplierId: null,
        createdBy,
        movementType: "OUT",
        reason: "DAILY_USAGE",
        quantityDelta: -need,
        stockBefore: item.current_stock,
        stockAfter,
        unitCostAtTime: item.unit_cost,
        note: movementNote,
      });
      movements.push(toMovement(row));

      const { stockStatus, alertTriggered } = evaluateRestockAlert(stockAfter, item.reorder_level);
      if (alertTriggered) alerts.push({ itemId: item.id, itemName: item.name, stockAfter, stockStatus });
    }

    return {
      recipe: { id: recipe.id, name: recipe.name },
      servings,
      movements,
      alerts,
      alertTriggered: alerts.length > 0,
    };
  });
}
