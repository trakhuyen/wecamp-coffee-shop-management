// Joi schemas for the items routes
import Joi from "joi";

export const ITEM_SORT_FIELDS = Object.freeze(["name", "currentStock", "updatedAt"]);
export const STOCK_STATUSES = Object.freeze(["OK", "LOW", "OUT"]);
export const ALERT_STATUSES = Object.freeze(["LOW", "OUT"]);

export const listItemsQuerySchema = Joi.object({
  search: Joi.string().trim().max(100).allow(""),
  categoryId: Joi.string().guid(),
  supplierId: Joi.string().guid(),
  status: Joi.string()
    .uppercase()
    .custom((value, helpers) => {
      const parts = value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 0 || parts.some((s) => !STOCK_STATUSES.includes(s))) {
        return helpers.error("any.invalid");
      }
      return [...new Set(parts)].join(",");
    }),
  sortBy: Joi.string().valid(...ITEM_SORT_FIELDS).default("name"),
  sortOrder: Joi.string().lowercase().valid("asc", "desc").default("asc"),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

export const listAlertsQuerySchema = Joi.object({
  status: Joi.string().uppercase().valid(...ALERT_STATUSES),
});

export const itemIdParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
});

export const createItemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(150).required(),
  sku: Joi.string().trim().max(50).allow("", null).optional(),
  categoryId: Joi.string().uuid().required(),
  unitId: Joi.string().uuid().required(),
  defaultSupplierId: Joi.string().uuid().allow(null).optional(),
  initialStock: Joi.number().min(0).default(0),
  reorderLevel: Joi.number().min(0).default(0),
  unitCost: Joi.number().min(0).default(0),
});

export const updateItemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(150),
  sku: Joi.string().trim().min(1).max(50),
  categoryId: Joi.string().uuid(),
  unitId: Joi.string().uuid(),
  defaultSupplierId: Joi.string().uuid().allow(null),
  reorderLevel: Joi.number().min(0),
  unitCost: Joi.number().min(0),
  currentStock: Joi.any().forbidden().messages({
    "any.unknown": "currentStock cannot be updated directly; use /api/v1/movements",
  }),
});
