import express from "express";
import request from "supertest";
import Joi from "joi";
import validate from "../../src/middlewares/validate.js";
import errorHandler from "../../src/middlewares/errorHandler.js";
import { computeStockStatus } from "../../src/utils/stockStatus.js";

test("computeStockStatus", () => {
  expect(computeStockStatus(0, 5)).toBe("OUT");
  expect(computeStockStatus(5, 5)).toBe("LOW");
  expect(computeStockStatus(6, 5)).toBe("OK");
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