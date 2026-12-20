import express from "express";
import cors from "cors";
import errorHandler from "./middlewares/errorHandler.js";
import ApiError from "./utils/apiError.js";
import healthRouter from "./modules/health/health.routes.js" ;
import masterRouter from "./modules/master-data/master.routes.js";
import itemRouter from "./modules/items/item.routes.js";
import movementRouter from "./modules/movements/movement.routes.js";


const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (req, res) => res.json({success: true, data: {status: "ok"}}));
app.use("/api/v1/health", healthRouter);
app.use("/api/v1", masterRouter);
app.use("/api/v1/items", itemRouter);
app.use("/api/v1/movements", movementRouter);

app.use((req, res) => {
  throw new ApiError(404, "NOT_FOUND", "Route not found");
});

app.use(errorHandler)

export default app;