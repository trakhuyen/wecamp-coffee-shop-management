import { Router } from "express";
import validate from "../../middlewares/validate.js";
import { requireInventoryEdit } from "../../middlewares/requireAuth.js";
import { createMovement, listItemMovements, listMovements } from "./movement.controller.js";
import {
  createMovementBodySchema,
  idParamsSchema,
  listItemMovementsQuerySchema,
  listMovementsQuerySchema,
} from "./movement.schemas.js";

const router = Router();

router.get("/", validate({ query: listMovementsQuerySchema }), listMovements);
router.post("/", requireInventoryEdit, validate({ body: createMovementBodySchema }), createMovement);

export const itemMovementRouter = Router({ mergeParams: true });

itemMovementRouter.get(
  "/",
  validate({ params: idParamsSchema, query: listItemMovementsQuerySchema }),
  listItemMovements
);

export default router;
