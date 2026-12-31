// Joi schemas for the dashboard module
import Joi from "joi";

export const USAGE_STATS_DAYS = Object.freeze([7, 30]);

export const usageStatsQuerySchema = Joi.object({
  days: Joi.number().valid(...USAGE_STATS_DAYS).default(7),
});
