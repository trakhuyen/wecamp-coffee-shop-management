import { Router } from "express";
import validate, { validatePart } from "../middlewares/validate.js";
import {
  createItemSchema,
  itemIdParamSchema,
  listAlertsQuerySchema,
  listItemsQuerySchema,
  updateItemSchema,
} from "../validations/item.validation.js";
import {
  createItem,
  deleteItem,
  getItem,
  getItemAlerts,
  getItems,
  updateItem,
} from "../controllers/item.controller.js";

const router = Router();

router.get("/", validate({ query: listItemsQuerySchema }), getItems);
router.get("/alerts", validate({ query: listAlertsQuerySchema }), getItemAlerts);
router.get("/:id", validatePart(itemIdParamSchema, "params"), getItem);
router.post("/", validatePart(createItemSchema, "body"), createItem);
router.put("/:id", validatePart(itemIdParamSchema, "params"), validatePart(updateItemSchema, "body"), updateItem);
router.delete("/:id", validatePart(itemIdParamSchema, "params"), deleteItem);

export default router;
