import * as itemService from './item.service.js';

export async function getItems(req, res) {
  const result = await itemService.listItems(req.validate.query);

  res.status(200).json({
    success: true,
    data: result.items,
    meta: result.meta,
  });
}

export async function getItemAlerts(req, res) {
  const result = await itemService.listAlertItems(req.validate?.query ?? {});

  res.status(200).json({
    success: true,
    data: result.items,
    meta: result.meta,
  });
}

export async function getItem(req, res) {
  const item = await itemService.getItemById(req.params.id);

  res.status(200).json({
    success: true,
    data: item,
  });
}

export async function createItem(req, res) {
  const item = await itemService.createItem(req.body, req.user?.id);

  res.status(201).json({
    success: true,
    data: item,
  });
}

export async function updateItem(req, res) {
  const item = await itemService.updateItem(req.params.id, req.body);

  res.status(200).json({
    success: true,
    data: item,
  });
}

export async function deleteItem(req, res) {
  const deleted = await itemService.softDeleteItem(req.params.id);

  res.status(200).json({
    success: true,
    data: deleted,
  });
}
