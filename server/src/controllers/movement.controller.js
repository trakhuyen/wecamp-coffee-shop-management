// Movement HTTP controllers
import * as movementService from "../services/movement.service.js";

export async function listMovements(req, res) {
  const { data, meta } = await movementService.listMovements(req.validate.query);
  res.json({ success: true, data, meta });
}

export async function listItemMovements(req, res) {
  const { data, meta } = await movementService.listItemMovements(
    req.validate.params.id,
    req.validate.query
  );
  res.json({ success: true, data, meta });
}

export async function createMovement(req, res) {
  const data = await movementService.createMovement(req.validate.body, req.user?.id);
  res.status(201).json({ success: true, data });
}
