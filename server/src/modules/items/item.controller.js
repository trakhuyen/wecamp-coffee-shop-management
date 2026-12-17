// Item HTTP controllers
import * as itemService from "./item.service.js";

export async function listItems(req, res) {
  const { data, meta } = await itemService.listItems(req.validate.query);
  res.json({ success: true, data, meta });
}
