// Joi schemas for the auth module
import Joi from "joi";

// tlds: false so demo/local addresses like owner@freshbrew.local are accepted.
const email = Joi.string().trim().lowercase().email({ tlds: { allow: false } }).max(150);
// bcrypt only reads the first 72 bytes, so a longer password would be silently cut.
const fullName = Joi.string().trim().min(1).max(100);
const newPassword = Joi.string().min(8).max(72, "utf8");

export const loginBodySchema = Joi.object({
  email: email.required(),
  password: Joi.string().min(1).max(200).required(),
});

/** Owner sign-up. The role is never read from the request. */
export const createAccountBodySchema = Joi.object({
  fullName: fullName.required(),
  email: email.required(),
  password: newPassword.required(),
});

export const createStaffBodySchema = createAccountBodySchema.keys({
  canEditInventory: Joi.boolean().strict().default(false),
});

export const staffIdParamsSchema = Joi.object({
  id: Joi.string().guid().required(),
});

export const updateStaffBodySchema = Joi.object({
  fullName,
  isActive: Joi.boolean().strict(),
  canEditInventory: Joi.boolean().strict(),
  password: newPassword,
}).min(1);
