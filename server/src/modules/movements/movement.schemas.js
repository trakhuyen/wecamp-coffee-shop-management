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
