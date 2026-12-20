import { Router } from "express";
import validate from "../../middlewares/validate.js";
import { listMovements } from "./movement.controller.js";
import { listMovementsQuerySchema } from "./movement.schemas.js";

const router = Router();

router.get("/", validate({ query: listMovementsQuerySchema }), listMovements);

export default router;
