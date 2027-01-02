import { Router } from "express";
import validate from "../middlewares/validate.js";
import { getSummary, getUsageStats } from "../controllers/dashboard.controller.js";
import { usageStatsQuerySchema } from "../validations/dashboard.validation.js";

const router = Router();

router.get("/summary", getSummary);
router.get("/usage-stats", validate({ query: usageStatsQuerySchema }), getUsageStats);

export default router;
