// Movement HTTP controllers
import * as movementService from "./movement.service.js";

export async function listMovements(req, res) {
  const { data, meta } = await movementService.listMovements(req.validate.query);
  res.json({ success: true, data, meta });
}
