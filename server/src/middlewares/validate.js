// Request validation middleware
import ApiError from "../utils/apiError.js";

// Validates several request parts and stores the results in req.validate[part].
// Reports the first error only.
export default (schemas) => (req, res, next) => {
  req.validate = {};

  for (const [part, schema] of Object.entries(schemas)) {
    const { error, value } = schema.validate(req[part] ?? {});
    if (error) throw new ApiError(400, "VALIDATION_ERROR", error.message);
    req.validate[part] = value;
  }
  next();
};

// Validates one request part and reports every error, joined with "; ".
// The validated body replaces req.body (so Joi defaults apply); a validated query goes to
// req.validatedQuery. Used by the items routes.
export function validatePart(schema, target = "body") {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[target], {
      abortEarly: false,
      stripUnknown: target === "query",
    });

    if (error) {
      const message = error.details.map((d) => d.message).join("; ");
      throw new ApiError(400, "VALIDATION_ERROR", message);
    }

    if (target === "query") {
      req.validatedQuery = value;
    } else if (target === "body") {
      req.body = value;
    }

    next();
  };
}
