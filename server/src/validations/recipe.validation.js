// Joi schemas for the recipes routes
import Joi from "joi";
import { MAX_STOCK } from "./movement.validation.js";

export const MAX_RECIPE_LINES = 30;
export const MAX_SERVINGS = 1000;

const recipeLine = Joi.object({
  // Lowercase so the id matches what Postgres returns when we check the ingredient exists.
  itemId: Joi.string().guid().lowercase().required(),
  quantity: Joi.number().strict().greater(0).precision(3).max(MAX_STOCK).required(),
});

const lines = Joi.array()
  .items(recipeLine)
  .min(1)
  .max(MAX_RECIPE_LINES)
  .unique("itemId")
  .messages({ "array.unique": "each ingredient can appear only once in a recipe" });

const name = Joi.string().trim().min(1).max(150);
const description = Joi.string().trim().max(500).allow("", null);
const imageUrl = Joi.string().trim().max(255).allow("", null);

export const recipeIdParamsSchema = Joi.object({
  id: Joi.string().guid().required(),
});

export const createRecipeBodySchema = Joi.object({
  name: name.required(),
  description,
  imageUrl,
  lines: lines.required(),
});

export const updateRecipeBodySchema = Joi.object({
  name,
  description,
  imageUrl,
  lines,
})
  .min(1)
  .messages({ "object.min": "provide at least one field to update" });

export const prepareRecipeBodySchema = Joi.object({
  servings: Joi.number().strict().integer().min(1).max(MAX_SERVINGS).required(),
  note: Joi.string().trim().max(500).allow("", null),
});
