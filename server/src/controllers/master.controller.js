import * as masterService from "../services/master.service.js";

export async function listCategories(req, res) {
  const data = await masterService.listCategories();
  res.json({ success: true, data });
}

export async function listUnits(req, res) {
  const data = await masterService.listUnits();
  res.json({ success: true, data });
}

export async function listSuppliers(req, res) {
  const data = await masterService.listSuppliers();
  res.json({ success: true, data });
}

export async function createSupplier(req, res) {
  const data = await masterService.createSupplier(req.validate.body);
  res.status(201).json({ success: true, data });
}

export async function updateSupplier(req, res) {
  const data = await masterService.updateSupplier(req.validate.params.id, req.validate.body);
  res.json({ success: true, data });
}

export async function deleteSupplier(req, res) {
  const data = await masterService.deleteSupplier(req.validate.params.id);
  res.json({ success: true, data });
}

export async function deleteCategory(req, res) {
  const data = await masterService.deleteCategory(req.validate.params.id);
  res.json({ success: true, data });
}
