import { Router } from "express";
import { listCategories, listSuppliers, listUnits } from "./master.controller.js";

const router = Router();

router.get("/categories", listCategories);
router.get("/units", listUnits);
router.get("/suppliers", listSuppliers);

export default router;
