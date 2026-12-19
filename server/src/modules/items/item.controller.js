import * as itemService from './item.service.js';

export async function getItems(req, res) {
  const { page = 1, limit = 20 } = req.validatedQuery ?? req.query;
  const result = await itemService.listItems({
    page: Number(page),
    limit: Number(limit),
  });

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
  const item = await itemService.createItem(req.body);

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
