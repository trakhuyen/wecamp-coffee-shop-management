import { Router } from "express";
import validate from "../middlewares/validate.js";
import { optionalAuth } from "../middlewares/requireAuth.js";
import { createMovement, listItemMovements, listMovements } from "../controllers/movement.controller.js";
import {
  createMovementBodySchema,
  idParamsSchema,
  listItemMovementsQuerySchema,
  listMovementsQuerySchema,
} from "../validations/movement.validation.js";

const router = Router();

router.get("/", validate({ query: listMovementsQuerySchema }), listMovements);
router.post("/", optionalAuth, validate({ body: createMovementBodySchema }), createMovement);

export const itemMovementRouter = Router({ mergeParams: true });

itemMovementRouter.get(
  "/",
  validate({ params: idParamsSchema, query: listItemMovementsQuerySchema }),
  listItemMovements
);

export default router;
