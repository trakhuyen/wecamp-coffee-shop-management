// Recipe HTTP controllers
import * as recipeService from "../services/recipe.service.js";

export async function listRecipes(req, res) {
  const data = await recipeService.listRecipes();
  res.json({ success: true, data, meta: { total: data.length } });
}

export async function getRecipe(req, res) {
  const data = await recipeService.getRecipeById(req.validate.params.id);
  res.json({ success: true, data });
}

export async function createRecipe(req, res) {
  const data = await recipeService.createRecipe(req.validate.body);
  res.status(201).json({ success: true, data });
}

export async function updateRecipe(req, res) {
  const data = await recipeService.updateRecipe(req.validate.params.id, req.validate.body);
  res.json({ success: true, data });
}

export async function deleteRecipe(req, res) {
  const data = await recipeService.deleteRecipe(req.validate.params.id);
  res.json({ success: true, data });
}

export async function prepareRecipe(req, res) {
  const data = await recipeService.prepareRecipe(
    req.validate.params.id,
    req.validate.body,
    req.user?.id
  );
  res.status(201).json({ success: true, data });
}
