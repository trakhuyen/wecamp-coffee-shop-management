// Dashboard HTTP controllers
import * as dashboardService from "../services/dashboard.service.js";

export async function getSummary(req, res) {
  const data = await dashboardService.getSummary();
  res.json({ success: true, data });
}

export async function getUsageStats(req, res) {
  const data = await dashboardService.getUsageStats(req.validate.query);
  res.json({ success: true, data });
}
