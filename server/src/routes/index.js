// Every REST endpoint is mounted here, under /api/v1 (see app.js).
// Each feature module owns its own router: src/modules/<feature>/<feature>.routes.js
import { Router } from "express";
import healthRouter from "../modules/health/health.routes.js";
import masterRouter from "../modules/master-data/master.routes.js";
import itemRouter from "../modules/items/item.routes.js";
import movementRouter, { itemMovementRouter } from "../modules/movements/movement.routes.js";
import authRouter from "../modules/auth/auth.routes.js";
import dashboardRouter from "../modules/dashboard/dashboard.routes.js";
import requireAuth from "../middlewares/requireAuth.js";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);

// Every router below needs a signed-in user.
apiRouter.use(requireAuth);
apiRouter.use("/", masterRouter); // /categories, /units, /suppliers
apiRouter.use("/items", itemRouter);
apiRouter.use("/items/:id/movements", itemMovementRouter);
apiRouter.use("/movements", movementRouter);
apiRouter.use("/dashboard", dashboardRouter);

export default apiRouter;
