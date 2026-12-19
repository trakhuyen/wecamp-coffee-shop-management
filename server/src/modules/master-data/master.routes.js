import { Router } from "express";
import validate from "../../middlewares/validate.js";
import {
  createSupplier,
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
router.get("/units", listUnits);
router.get("/suppliers", listSuppliers);
router.post("/suppliers", validate({ body: createSupplierBodySchema }), createSupplier);
router.put(
  "/suppliers/:id",
  validate({ params: idParamsSchema, body: updateSupplierBodySchema }),
  updateSupplier
);

export default router;
