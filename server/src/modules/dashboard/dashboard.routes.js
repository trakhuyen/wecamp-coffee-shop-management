import { Router } from "express";
import validate from "../../middlewares/validate.js";
import { getSummary, getUsageStats } from "./dashboard.controller.js";
import { usageStatsQuerySchema } from "./dashboard.schemas.js";

const router = Router();

router.get("/summary", getSummary);
router.get("/usage-stats", validate({ query: usageStatsQuerySchema }), getUsageStats);

export default router;
