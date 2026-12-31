import { checkDb } from "../services/health.service.js";

export async function getHealth(req, res) {
  await checkDb();
  res.json({ success: true, data: {status: "ok", db: "connected"}});
}