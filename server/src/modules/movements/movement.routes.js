import { Router } from "express";
import validate from "../../middlewares/validate.js";
import { createMovement, listMovements } from "./movement.controller.js";
import { createMovementBodySchema, listMovementsQuerySchema } from "./movement.schemas.js";

const router = Router();

router.get("/", validate({ query: listMovementsQuerySchema }), listMovements);
router.post("/", validate({ body: createMovementBodySchema }), createMovement);

export default router;
