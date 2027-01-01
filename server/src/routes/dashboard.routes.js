import { Router } from "express";
import validate from "../middlewares/validate.js";
import { optionalAuth, requireRole } from "../middlewares/requireAuth.js";
import {
  getRestockItems,
  getStockStatus,
  getStockValue,
  getSummary,
  getUsageStats,
  getUsageValue,
} from "../controllers/dashboard.controller.js";
import {
  usageStatsQuerySchema,
  usageValueQuerySchema,
} from "../validations/dashboard.validation.js";

const router = Router();

router.get("/summary", optionalAuth, getSummary);
router.get("/usage-stats", validate({ query: usageStatsQuerySchema }), getUsageStats);

// Owner financial chart endpoints (401 without token, 403 for STAFF)
router.get("/stock-value", requireRole("OWNER"), getStockValue);
router.get(
  "/usage-value",
  requireRole("OWNER"),
  validate({ query: usageValueQuerySchema }),
  getUsageValue
);

// Staff & operational chart endpoints (no financial / cost fields)
router.get("/stock-status", optionalAuth, getStockStatus);
router.get("/restock-items", optionalAuth, getRestockItems);

export default router;
