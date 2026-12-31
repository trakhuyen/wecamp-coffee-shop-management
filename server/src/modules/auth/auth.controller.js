// Auth HTTP controllers
import * as authService from "./auth.service.js";

export async function login(req, res) {
  const data = await authService.login(req.validate.body);
  res.json({ success: true, data });
}

export async function me(req, res) {
  const data = await authService.getCurrentUser(req.user.id);
  res.json({ success: true, data });
}

export async function signupStatus(req, res) {
  res.json({ success: true, data: { open: await authService.isSignupOpen() } });
}

export async function register(req, res) {
  const data = await authService.register(req.validate.body);
  res.status(201).json({ success: true, data });
}

export async function listStaff(req, res) {
  res.json({ success: true, data: await authService.listStaff() });
}

export async function createStaff(req, res) {
  const data = await authService.createStaff(req.validate.body);
  res.status(201).json({ success: true, data });
}

export async function updateStaff(req, res) {
  const data = await authService.updateStaff(req.validate.params.id, req.validate.body);
  res.json({ success: true, data });
}
