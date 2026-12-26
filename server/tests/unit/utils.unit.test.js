import express from "express";
import request from "supertest";
import Joi from "joi";
import validate from "../../src/middlewares/validate.js";
import errorHandler from "../../src/middlewares/errorHandler.js";
import { computeStockStatus } from "../../src/utils/stockStatus.js";

describe("computeStockStatus", () => {
  it.each([
    [0, 5, "OUT"],
    [0, 0, "OUT"],
    [0.001, 5, "LOW"],
    [2.5, 2.5, "LOW"],
    [5, 5, "LOW"],
    [2.501, 2.5, "OK"],
    [6, 5, "OK"],
    [0.001, 0, "OK"],
  ])("stock %d with reorder level %d is %s", (currentStock, reorderLevel, expected) => {
    expect(computeStockStatus(currentStock, reorderLevel)).toBe(expected);
  });
});

test("validate rejects a bad body", async () => {
  const app = express();
  app.use(express.json());
  app.post("/t", validate({ body: Joi.object({ name: Joi.string().required() }) }), (req, res) => res.json({}));
  app.use(errorHandler);

  const res = await request(app).post("/t").send({ name: 123 });
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe("VALIDATION_ERROR");
})