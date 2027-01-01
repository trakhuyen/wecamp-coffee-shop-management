import { Router } from "express";
import validate from "../middlewares/validate.js";
import { optionalAuth } from "../middlewares/requireAuth.js";
import {
  createRecipe,
  deleteRecipe,
  getRecipe,
  listRecipes,
  prepareRecipe,
  updateRecipe,
} from "../controllers/recipe.controller.js";
import {
  createRecipeBodySchema,
  prepareRecipeBodySchema,
  recipeIdParamsSchema,
  updateRecipeBodySchema,
} from "../validations/recipe.validation.js";

const router = Router();

router.get("/", listRecipes);
router.get("/:id", validate({ params: recipeIdParamsSchema }), getRecipe);
router.post("/", validate({ body: createRecipeBodySchema }), createRecipe);
router.put("/:id", validate({ params: recipeIdParamsSchema, body: updateRecipeBodySchema }), updateRecipe);
router.delete("/:id", validate({ params: recipeIdParamsSchema }), deleteRecipe);
router.post(
  "/:id/prepare",
  optionalAuth,
  validate({ params: recipeIdParamsSchema, body: prepareRecipeBodySchema }),
  prepareRecipe
);

export default router;
