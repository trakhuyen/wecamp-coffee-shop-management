import Joi from "joi";

const supplierName = Joi.string().trim().max(150);

const optionalSupplierFields = {
  contactPerson: Joi.string().trim().max(100).allow(null, ""),
  phone: Joi.string().trim().max(30).allow(null, ""),
  email: Joi.string().trim().max(150).email({ tlds: { allow: false } }).allow(null, ""),
  notes: Joi.string().trim().allow(null, ""),
};

export const idParamsSchema = Joi.object({
  id: Joi.string().guid().required(),
});

export const createSupplierBodySchema = Joi.object({
  name: supplierName.required(),
  ...optionalSupplierFields,
});

export const updateSupplierBodySchema = Joi.object({
  name: supplierName,
  ...optionalSupplierFields,
}).min(1);
