// Inventory item business rules. SQL lives in item.repository.js.
import crypto from "node:crypto";
import withTransaction from "../../config/transaction.js";
import ApiError from "../../utils/apiError.js";
import { computeStockStatus } from "../../utils/stockStatus.js";
import { findDefaultOwnerId } from "../auth/auth.repository.js";
import * as itemRepository from "./item.repository.js";

function mapItemRow(row) {
  const currentStock = Number(row.current_stock);
  const reorderLevel = Number(row.reorder_level);
  const unitCost = Number(row.unit_cost);

  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    unitId: row.unit_id,
    unitCode: row.unit_code,
    unitName: row.unit_name,
    defaultSupplierId: row.default_supplier_id,
    defaultSupplierName: row.default_supplier_name ?? null,
    currentStock,
    reorderLevel,
    unitCost,
    stockStatus: computeStockStatus(currentStock, reorderLevel),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAlertItemRow(row) {
  const base = mapItemRow(row);

  return {
    ...base,
    unit: {
      id: row.unit_id,
      code: row.unit_code,
      name: row.unit_name,
    },
    defaultSupplier: row.supplier_id
      ? {
          id: row.supplier_id,
          name: row.default_supplier_name,
          contactPerson: row.supplier_contact_person ?? null,
          phone: row.supplier_phone ?? null,
          email: row.supplier_email ?? null,
        }
      : null,
  };
}

function normalizeOrGenerateSku(sku) {
  if (typeof sku === "string" && sku.trim().length > 0) {
    return sku.trim().toUpperCase();
  }
  return `FB-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function handlePgError(err) {
  if (err?.code === "23505") {
    throw new ApiError(409, "DUPLICATE_SKU", "An active item with this SKU already exists");
  }
  throw err;
}

export async function listItems({
  search,
  categoryId,
  supplierId,
  status,
  sortBy = "name",
  sortOrder = "asc",
  page = 1,
  limit = 20,
} = {}) {
  const statuses = status ? status.split(",").filter(Boolean) : [];
  const { rows, total } = await itemRepository.findItems({
    search,
    categoryId,
    supplierId,
    statuses,
    sortBy,
    sortOrder,
    limit,
    offset: (page - 1) * limit,
  });

  return {
    items: rows.map(mapItemRow),
    meta: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function listAlertItems({ status } = {}) {
  const items = (await itemRepository.findAlertItems({ status })).map(mapAlertItemRow);
  let lowCount = 0;
  let outCount = 0;

  for (const item of items) {
    if (item.stockStatus === "OUT") {
      outCount += 1;
    } else if (item.stockStatus === "LOW") {
      lowCount += 1;
    }
  }

  return {
    items,
    meta: {
      total: items.length,
      lowCount,
      outCount,
    },
  };
}

/** `db` lets a caller read the item inside its own transaction (see movement.service.js). */
export async function getItemById(id, db) {
  const row = await itemRepository.findItemById(id, db);
  if (!row) {
    throw new ApiError(404, "NOT_FOUND", "Item not found");
  }
  return mapItemRow(row);
}

export async function createItem(payload, userId) {
  const {
    name,
    sku,
    categoryId,
    unitId,
    defaultSupplierId = null,
    initialStock = 0,
    reorderLevel = 0,
    unitCost = 0,
  } = payload;

  let insertedId;

  try {
    insertedId = await withTransaction(async (client) => {
      const itemId = await itemRepository.insertItem(client, {
        categoryId,
        defaultSupplierId,
        unitId,
        sku: normalizeOrGenerateSku(sku),
        name: name.trim(),
        initialStock,
        reorderLevel,
        unitCost,
      });

      if (initialStock > 0) {
        const createdBy = userId ?? (await findDefaultOwnerId(client));
        if (!createdBy) {
          throw new ApiError(
            400,
            "DEFAULT_OWNER_NOT_FOUND",
            "No active user found to record initial stock movement"
          );
        }

        await itemRepository.insertInitialStockMovement(client, {
          itemId,
          supplierId: defaultSupplierId,
          createdBy,
          quantity: initialStock,
          unitCost,
        });
      }

      return itemId;
    });
  } catch (err) {
    handlePgError(err);
  }

  return getItemById(insertedId);
}

export async function updateItem(id, payload) {
  if (Object.hasOwn(payload, "currentStock")) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "currentStock cannot be updated directly; use /api/v1/movements"
    );
  }

  const changes = { ...payload };

  if (Object.hasOwn(changes, "sku")) {
    const trimmedSku = typeof changes.sku === "string" ? changes.sku.trim().toUpperCase() : "";
    if (!trimmedSku) {
      throw new ApiError(400, "VALIDATION_ERROR", "sku cannot be empty");
    }
    changes.sku = trimmedSku;
  }
  if (typeof changes.name === "string") {
    changes.name = changes.name.trim();
  }

  if (!itemRepository.UPDATABLE_FIELDS.some((field) => Object.hasOwn(changes, field))) {
    return getItemById(id);
  }

  try {
    const updated = await itemRepository.updateItemFields(id, changes);
    if (!updated) {
      throw new ApiError(404, "NOT_FOUND", "Item not found");
    }
  } catch (err) {
    handlePgError(err);
  }

  return getItemById(id);
}

export async function softDeleteItem(id) {
  const row = await itemRepository.softDeleteItem(id);
  if (!row) {
    throw new ApiError(404, "NOT_FOUND", "Item not found");
  }

  return {
    id: row.id,
    deletedAt: row.deleted_at,
  };
}
