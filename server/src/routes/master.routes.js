import { Router } from "express";
import validate from "../middlewares/validate.js";
import {
  createSupplier,
  deleteCategory,
  deleteSupplier,
  listCategories,
  listSuppliers,
  listUnits,
  updateSupplier,
} from "../controllers/master.controller.js";
import {
  createSupplierBodySchema,
  idParamsSchema,
  updateSupplierBodySchema,
} from "../validations/master.validation.js";

const router = Router();

router.get("/categories", listCategories);
router.delete("/categories/:id", validate({ params: idParamsSchema }), deleteCategory);
router.get("/units", listUnits);
router.get("/suppliers", listSuppliers);
router.post("/suppliers", validate({ body: createSupplierBodySchema }), createSupplier);
router.put(
  "/suppliers/:id",
  validate({ params: idParamsSchema, body: updateSupplierBodySchema }),
  updateSupplier
);
router.delete("/suppliers/:id", validate({ params: idParamsSchema }), deleteSupplier);

export default router;
