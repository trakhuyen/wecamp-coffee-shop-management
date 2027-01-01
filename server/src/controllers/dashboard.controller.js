// Dashboard HTTP controllers
import * as dashboardService from "../services/dashboard.service.js";

export async function getSummary(req, res) {
  const data = await dashboardService.getSummary({ role: req.user?.role });
  res.json({ success: true, data });
}

export async function getUsageStats(req, res) {
  const data = await dashboardService.getUsageStats(req.validate.query);
  res.json({ success: true, data });
}

export async function getStockValue(req, res) {
  const data = await dashboardService.getStockValue();
  res.json({ success: true, data });
}

export async function getUsageValue(req, res) {
  const data = await dashboardService.getUsageValue(req.validate.query);
  res.json({ success: true, data });
}

export async function getStockStatus(req, res) {
  const data = await dashboardService.getStockStatus();
  res.json({ success: true, data });
}

export async function getRestockItems(req, res) {
  const data = await dashboardService.getRestockItems();
  res.json({ success: true, data });
}
