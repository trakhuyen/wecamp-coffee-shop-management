// Joi schemas for the dashboard routes
import Joi from "joi";

export const USAGE_STATS_DAYS = Object.freeze([7, 30]);
export const USAGE_VALUE_GRANULARITIES = Object.freeze(["day", "week", "month"]);

export const usageStatsQuerySchema = Joi.object({
  days: Joi.number().valid(...USAGE_STATS_DAYS).default(7),
});

export const usageValueQuerySchema = Joi.object({
  granularity: Joi.string()
    .valid(...USAGE_VALUE_GRANULARITIES)
    .default("day"),
});
