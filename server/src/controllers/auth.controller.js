// Auth HTTP controllers
import * as authService from "../services/auth.service.js";

export async function login(req, res) {
  const data = await authService.login(req.validate.body);
  res.json({ success: true, data });
}

export async function me(req, res) {
  const data = await authService.getCurrentUser(req.user.id);
  res.json({ success: true, data });
}
