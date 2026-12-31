// Joi schemas for the auth module
import Joi from "joi";

export const loginBodySchema = Joi.object({
  // tlds: false so demo/local addresses like owner@freshbrew.local are accepted.
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).max(150).required(),
  password: Joi.string().min(1).max(200).required(),
});
