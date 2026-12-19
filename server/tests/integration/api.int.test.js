import "dotenv/config"
import request from "supertest";
import app from "../../src/app.js"
import pool from "../../src/config/db.js"

afterAll(() => pool.end());

test("health returns 200", async () => {
  const res = await request(app).get("/api/v1/health");
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ success: true, data: { status: "ok", db: "connected" } });
})

test("unknown route returns 404", async () => {
  const res = await request(app).get("/abc");
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe("NOT_FOUND");
})