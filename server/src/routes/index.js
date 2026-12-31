// Every REST endpoint is mounted here, under /api/v1 (see app.js).
// Each feature has its own router in this folder: <feature>.routes.js
import { Router } from "express";
import healthRouter from "./health.routes.js";
import masterRouter from "./master.routes.js";
import itemRouter from "./item.routes.js";
import movementRouter, { itemMovementRouter } from "./movement.routes.js";
import authRouter from "./auth.routes.js";
import dashboardRouter from "./dashboard.routes.js";
import recipeRouter from "./recipe.routes.js";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/", masterRouter); // /categories, /units, /suppliers
apiRouter.use("/items", itemRouter);
apiRouter.use("/items/:id/movements", itemMovementRouter);
apiRouter.use("/movements", movementRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/dashboard", dashboardRouter);
apiRouter.use("/recipes", recipeRouter);

export default apiRouter;
