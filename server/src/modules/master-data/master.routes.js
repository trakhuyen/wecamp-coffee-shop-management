import { Router } from "express";
import validate from "../../middlewares/validate.js";
import { requireInventoryEdit, requireOwner } from "../../middlewares/requireAuth.js";
import {
  createSupplier,
  deleteCategory,
  deleteSupplier,
  listCategories,
  listSuppliers,
  listUnits,
  updateSupplier,
} from "./master.controller.js";
import {
  createSupplierBodySchema,
  idParamsSchema,
  updateSupplierBodySchema,
} from "./master.schemas.js";

const router = Router();

router.get("/categories", listCategories);
router.delete("/categories/:id", requireInventoryEdit, validate({ params: idParamsSchema }), deleteCategory);
router.get("/units", listUnits);
// Staff need the list to pick a supplier when receiving stock; only the owner changes it.
router.get("/suppliers", listSuppliers);
router.post("/suppliers", requireOwner, validate({ body: createSupplierBodySchema }), createSupplier);
router.put(
  "/suppliers/:id",
  requireOwner,
  validate({ params: idParamsSchema, body: updateSupplierBodySchema }),
  updateSupplier
);
router.delete("/suppliers/:id", requireOwner, validate({ params: idParamsSchema }), deleteSupplier);

export default router;
