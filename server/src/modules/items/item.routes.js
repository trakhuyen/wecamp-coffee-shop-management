import { Router } from "express";
import validate from "../../middlewares/validate.js";
import { listItems } from "./item.controller.js";
import { listItemsQuerySchema } from "./item.schemas.js";

const router = Router();

router.get("/", validate({ query: listItemsQuerySchema }), listItems);

export default router;
