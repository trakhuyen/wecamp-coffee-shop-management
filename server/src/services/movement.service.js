// Stock movement rules: quantity delta, stock limits, weighted average cost, restock alerts.
// SQL lives in movement.repository.js; every write runs in one transaction.
import withTransaction from "../config/transaction.js";
import ApiError from "../utils/apiError.js";
import { computeStockStatus } from "../utils/stockStatus.js";
import { computeWeightedAverageCost } from "../utils/weightedAverageCost.js";
import { findActiveUserId, findDefaultOwnerId } from "../repositories/auth.repository.js";
import { getItemById } from "./item.service.js";
import * as movementRepository from "../repositories/movement.repository.js";
import { MAX_STOCK } from "../validations/movement.validation.js";

export function toMovement(row) {
  return {
    id: row.id,
    itemId: row.item_id,
    itemName: row.item_name,
    itemSku: row.item_sku,
    unitCode: row.unit_code,
    movementType: row.movement_type,
    reason: row.reason,
    quantityDelta: row.quantity_delta,
    stockBefore: row.stock_before,
    stockAfter: row.stock_after,
    unitCostAtTime: row.unit_cost_at_time,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    note: row.note,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
  };
}

export async function listMovements({
  itemId,
  supplierId,
  type,
  from,
  to,
  page,
  limit,
  activeItemsOnly = false,
}) {
  const { rows, total } = await movementRepository.findMovements({
    activeItemsOnly,
    itemId,
    supplierId,
    type,
    from,
    to,
    limit,
    offset: (page - 1) * limit,
  });

  return {
    data: rows.map(toMovement),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function listItemMovements(itemId, { page, limit }) {
  await getItemById(itemId);
  return listMovements({ itemId, page, limit });
}

const roundStock = (value) => Number(value.toFixed(3));

function resolveQuantityDelta({ movementType, quantity, actualCounted, quantityDelta }, currentStock) {
  if (movementType === "IN") return quantity;
  if (movementType === "OUT") return -quantity;
  if (actualCounted !== undefined) return roundStock(actualCounted - currentStock);
  return quantityDelta;
}

function computeStockAfter(currentStock, quantityDelta) {
  if (quantityDelta === 0) {
    throw new ApiError(
      400,
      "NO_STOCK_CHANGE",
      "Adjusted stock equals current stock; no movement recorded."
    );
  }

  const stockAfter = roundStock(currentStock + quantityDelta);
  if (stockAfter < 0) {
    throw new ApiError(
      400,
      "INSUFFICIENT_STOCK",
      "Stock out quantity exceeds current available stock."
    );
  }
  if (stockAfter > MAX_STOCK) {
    throw new ApiError(400, "VALIDATION_ERROR", `Resulting stock cannot exceed ${MAX_STOCK}`);
  }
  return stockAfter;
}

async function lockItem(client, itemId) {
  const item = await movementRepository.lockItemForUpdate(client, itemId);
  if (!item) throw new ApiError(404, "NOT_FOUND", "Item not found");
  return item;
}

async function resolveSupplierId(client, { movementType, supplierId }, defaultSupplierId) {
  if (movementType !== "IN") return null;

  const candidateId = supplierId ?? defaultSupplierId;
  if (!candidateId) return null;

  const activeId = await movementRepository.findActiveSupplierIdForShare(client, candidateId);
  if (activeId) return activeId;
  if (supplierId) throw new ApiError(404, "NOT_FOUND", "Supplier not found");
  return null;
}

export async function resolveCreatedBy(client, userId) {
  if (!userId) {
    const ownerId = await findDefaultOwnerId(client);
    if (!ownerId) {
      throw new ApiError(
        400,
        "DEFAULT_OWNER_NOT_FOUND",
        "No active user found to record stock movement"
      );
    }
    return ownerId;
  }

  const activeId = await findActiveUserId(userId, client);
  if (!activeId) {
    throw new ApiError(401, "UNAUTHORIZED", "Invalid or inactive user");
  }
  return activeId;
}

function resolveUnitCosts({ movementType, quantity, unitCost }, item) {
  if (movementType !== "IN" || unitCost === undefined) {
    return { newUnitCost: item.unit_cost, unitCostAtTime: item.unit_cost };
  }
  const newUnitCost = computeWeightedAverageCost({
    currentStock: item.current_stock,
    currentUnitCost: item.unit_cost,
    quantityIn: quantity,
    importUnitCost: unitCost,
  });
  return { newUnitCost, unitCostAtTime: unitCost };
}

export function evaluateRestockAlert(stockAfter, reorderLevel) {
  return {
    stockStatus: computeStockStatus(stockAfter, reorderLevel),
    alertTriggered: stockAfter <= reorderLevel,
  };
}

export async function createMovement(input, userId) {
  return withTransaction(async (client) => {
    const lockedItem = await lockItem(client, input.itemId);
    const stockBefore = lockedItem.current_stock;
    const quantityDelta = resolveQuantityDelta(input, stockBefore);
    const stockAfter = computeStockAfter(stockBefore, quantityDelta);
    const supplierId = await resolveSupplierId(client, input, lockedItem.default_supplier_id);
    const createdBy = await resolveCreatedBy(client, userId);
    const { newUnitCost, unitCostAtTime } = resolveUnitCosts(input, lockedItem);

    await movementRepository.updateItemStockAndCost(client, {
      itemId: lockedItem.id,
      currentStock: stockAfter,
      unitCost: newUnitCost,
    });

    const movementRow = await movementRepository.insertMovement(client, {
      itemId: lockedItem.id,
      supplierId,
      createdBy,
      movementType: input.movementType,
      reason: input.reason,
      quantityDelta,
      stockBefore,
      stockAfter,
      unitCostAtTime,
      note: input.note || null,
    });
    const item = await getItemById(lockedItem.id, client);
    const { stockStatus, alertTriggered } = evaluateRestockAlert(
      stockAfter,
      lockedItem.reorder_level
    );

    return { movement: toMovement(movementRow), item, stockStatus, alertTriggered };
  });
}
