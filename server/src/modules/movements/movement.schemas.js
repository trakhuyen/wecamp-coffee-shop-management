// Joi schemas for the movements module
import Joi from "joi";

export const MOVEMENT_TYPES = Object.freeze(["IN", "OUT", "ADJUST"]);

// Calendar day YYYY-MM-DD that actually exists (rejects 2026-02-30).
const isoDay = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .custom((value, helpers) => {
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) ? value : helpers.error("any.invalid");
  })
  .messages({ "string.pattern.base": "{{#label}} must be a date in YYYY-MM-DD format", "any.invalid": "{{#label}} is not a valid date" });

export const listMovementsQuerySchema = Joi.object({
  itemId: Joi.string().guid(),
  supplierId: Joi.string().guid(),
  type: Joi.string().uppercase().valid(...MOVEMENT_TYPES),
  from: isoDay,
  to: isoDay,
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
})
  // Same-format YYYY-MM-DD strings compare correctly as text.
  .custom((value, helpers) => (value.from && value.to && value.from > value.to ? helpers.error("dateRange.order") : value))
  .messages({ "dateRange.order": '"from" must be on or before "to"' });

export const MOVEMENT_REASONS = Object.freeze({
  IN: Object.freeze(["DELIVERY"]),
  OUT: Object.freeze(["DAILY_USAGE", "WASTE", "SPOILAGE"]),
  ADJUST: Object.freeze(["CORRECTION"]),
});

export const MAX_STOCK = 999999999.999;
export const MAX_UNIT_COST = 9999999999.99;

const stockNumber = Joi.number().strict().precision(3).max(MAX_STOCK);
const unitCostNumber = Joi.number().strict().precision(2).min(0).max(MAX_UNIT_COST);

const onlyFor = (type, schema) =>
  schema.when("movementType", { is: type, otherwise: Joi.forbidden() });

export const createMovementBodySchema = Joi.object({
  itemId: Joi.string().guid().required(),
  movementType: Joi.string().valid(...MOVEMENT_TYPES).required(),
  reason: Joi.string()
    .required()
    .when("movementType", {
      switch: MOVEMENT_TYPES.map((type) => ({
        is: type,
        then: Joi.valid(...MOVEMENT_REASONS[type]),
      })),
    }),
  quantity: stockNumber.greater(0).when("movementType", {
    is: "ADJUST",
    then: Joi.forbidden(),
    otherwise: Joi.required(),
  }),
  actualCounted: onlyFor("ADJUST", stockNumber.min(0)),
  quantityDelta: onlyFor("ADJUST", stockNumber.min(-MAX_STOCK)),
  supplierId: onlyFor("IN", Joi.string().guid()),
  unitCost: onlyFor("IN", unitCostNumber),
  note: Joi.string().trim().allow(null, ""),
}).when(Joi.object({ movementType: Joi.valid("ADJUST").required() }).unknown(), {
  then: Joi.object().xor("actualCounted", "quantityDelta"),
});

export const idParamsSchema = Joi.object({
  id: Joi.string().guid().required(),
});

export const listItemMovementsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
