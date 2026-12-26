import express from "express";
import cors from "cors";
import apiRouter from "./routes/index.js";
import errorHandler from "./middlewares/errorHandler.js";
import ApiError from "./utils/apiError.js";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => res.json({ success: true, data: { status: "ok" } }));
app.use("/api/v1", apiRouter);

app.use((req, res) => {
  throw new ApiError(404, "NOT_FOUND", "Route not found");
});

app.use(errorHandler);

export default app;
